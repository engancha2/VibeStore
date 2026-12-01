import "server-only";
import { db } from "./db";
import { detectPlatform, fetchRepoFile, gh, tokenForUser, type GhRelease, type GhRepo } from "./github";
import { AppPatchSchema, saveApp, zodMessage, type AppPatch } from "./apps";
import { saveImage } from "./storage";
import { isHttpUrl } from "./utils";

export const MANIFEST_FILE = "vibecoderstore.json";

export type SyncResult = { releases: number; assets: number; platforms: string[]; manifest: boolean; warnings: string[] };

/**
 * Sincroniza una app con su repo de GitHub:
 *  - metadatos del repo (privado, estrellas, licencia, web)
 *  - las últimas releases y sus binarios (detectando plataforma por extensión)
 *  - el manifiesto vibecoderstore.json si existe (ficha generada por IA)
 */
export async function syncAppFromGitHub(appId: string): Promise<SyncResult> {
  const app = await db.app.findUnique({ where: { id: appId }, include: { owner: true } });
  if (!app) throw new Error("App no encontrada");
  if (!app.githubOwner || !app.githubRepo) throw new Error("La app no tiene un repositorio de GitHub conectado");
  const { githubOwner: owner, githubRepo: repo } = app;
  const token = await tokenForUser(app.ownerId);
  const warnings: string[] = [];

  try {
    const repoRes = await gh(`/repos/${owner}/${repo}`, token);
    if (repoRes.status === 404) {
      throw new Error(
        "Repositorio no encontrado. Si es privado, conecta tu GitHub con acceso a repos privados desde tu perfil.",
      );
    }
    if (repoRes.status === 403) throw new Error("GitHub ha limitado las peticiones. Prueba en unos minutos o configura un token de servidor.");
    if (!repoRes.ok) throw new Error(`GitHub respondió ${repoRes.status}`);
    const repoInfo = (await repoRes.json()) as GhRepo;

    const relRes = await gh(`/repos/${owner}/${repo}/releases?per_page=15`, token);
    if (!relRes.ok) throw new Error(`No se pudieron leer las releases (${relRes.status})`);
    const releases = ((await relRes.json()) as GhRelease[]).filter((r) => !r.draft);

    let assetCount = 0;
    const detected = new Set<string>();
    const keepTags: string[] = [];
    // Las versiones subidas directamente a la tienda no se tocan
    const uploadTags = new Set(
      (await db.release.findMany({ where: { appId, source: "upload" }, select: { tag: true } })).map((r) => r.tag),
    );

    for (const r of releases) {
      if (uploadTags.has(r.tag_name)) {
        warnings.push(`La release ${r.tag_name} de GitHub se ignora: ya existe una versión subida con ese nombre.`);
        continue;
      }
      keepTags.push(r.tag_name);
      const release = await db.release.upsert({
        where: { appId_tag: { appId, tag: r.tag_name } },
        create: {
          appId,
          tag: r.tag_name,
          githubId: String(r.id),
          name: r.name,
          notes: r.body,
          prerelease: r.prerelease,
          publishedAt: new Date(r.published_at ?? r.created_at),
        },
        update: {
          githubId: String(r.id),
          name: r.name,
          notes: r.body,
          prerelease: r.prerelease,
          publishedAt: new Date(r.published_at ?? r.created_at),
        },
      });
      const keepAssets: string[] = [];
      for (const a of r.assets) {
        const d = detectPlatform(a.name);
        if (!d) continue;
        keepAssets.push(a.name);
        assetCount++;
        if (!r.prerelease) detected.add(d.platform);
        await db.releaseAsset.upsert({
          where: { releaseId_name: { releaseId: release.id, name: a.name } },
          create: {
            releaseId: release.id,
            name: a.name,
            githubAssetId: String(a.id),
            platform: d.platform,
            arch: d.arch,
            size: BigInt(a.size),
            contentType: a.content_type,
            downloadUrl: a.browser_download_url,
          },
          update: {
            githubAssetId: String(a.id),
            platform: d.platform,
            arch: d.arch,
            size: BigInt(a.size),
            contentType: a.content_type,
            downloadUrl: a.browser_download_url,
          },
        });
      }
      await db.releaseAsset.deleteMany({ where: { releaseId: release.id, name: { notIn: keepAssets } } });
    }
    await db.release.deleteMany({ where: { appId, source: "github", tag: { notIn: keepTags } } });

    if (releases.length === 0) warnings.push("El repo no tiene releases publicadas todavía.");
    else if (assetCount === 0)
      warnings.push("Las releases no tienen binarios reconocibles (.apk, .exe, .msi, .dmg, .AppImage, .deb...).");

    // Manifiesto opcional generado por la IA
    let manifestApplied = false;
    const manifestBuf = await fetchRepoFile(owner, repo, MANIFEST_FILE, token);
    if (manifestBuf) {
      try {
        const patch = await manifestToPatch(JSON.parse(manifestBuf.toString("utf8")), owner, repo, token, warnings);
        const fresh = await db.app.findUniqueOrThrow({ where: { id: appId } });
        await saveApp(app.owner, patch, fresh);
        manifestApplied = true;
      } catch (e) {
        warnings.push(`${MANIFEST_FILE}: ${(e as Error).message}`);
      }
    }

    const current = await db.app.findUniqueOrThrow({ where: { id: appId } });
    const platforms = new Set([...current.platforms, ...detected]);
    if (current.pwaUrl) platforms.add("web");

    await db.app.update({
      where: { id: appId },
      data: {
        githubPrivate: repoInfo.private,
        githubStars: repoInfo.stargazers_count,
        license: current.license ?? (repoInfo.license?.spdx_id && repoInfo.license.spdx_id !== "NOASSERTION" ? repoInfo.license.spdx_id : null),
        websiteUrl: current.websiteUrl ?? (repoInfo.homepage && isHttpUrl(repoInfo.homepage) ? repoInfo.homepage : null),
        platforms: Array.from(platforms),
        lastSyncedAt: new Date(),
        syncError: null,
      },
    });

    return { releases: releases.length, assets: assetCount, platforms: Array.from(platforms), manifest: manifestApplied, warnings };
  } catch (e) {
    await db.app.update({ where: { id: appId }, data: { syncError: (e as Error).message, lastSyncedAt: new Date() } });
    throw e;
  }
}

/** Convierte vibecoderstore.json en un parche de la ficha. Las imágenes con ruta relativa se importan del repo. */
async function manifestToPatch(
  raw: Record<string, unknown>,
  owner: string,
  repo: string,
  token: string | null,
  warnings: string[],
): Promise<AppPatch> {
  const importImage = async (ref: unknown): Promise<string | undefined> => {
    if (typeof ref !== "string" || !ref) return undefined;
    if (isHttpUrl(ref)) return ref;
    const buf = await fetchRepoFile(owner, repo, ref, token);
    if (!buf) {
      warnings.push(`No se encontró la imagen ${ref} en el repo`);
      return undefined;
    }
    try {
      return await saveImage(buf);
    } catch (e) {
      warnings.push(`${ref}: ${(e as Error).message}`);
      return undefined;
    }
  };

  const icon = await importImage(raw.icon ?? raw.iconUrl);
  const screenshots = Array.isArray(raw.screenshots)
    ? (await Promise.all(raw.screenshots.slice(0, 10).map(importImage))).filter((s): s is string => Boolean(s))
    : undefined;

  const candidate = { ...raw } as Record<string, unknown>;
  delete candidate.icon;
  delete candidate.github; // el repo ya está conectado
  delete candidate.slug;
  delete candidate.$schema;
  if (icon) candidate.iconUrl = icon;
  else delete candidate.iconUrl;
  if (screenshots) candidate.screenshots = screenshots;

  const parsed = AppPatchSchema.safeParse(candidate);
  if (!parsed.success) throw new Error(zodMessage(parsed.error));
  return parsed.data;
}
