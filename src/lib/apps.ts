import "server-only";
import { z } from "zod";
import type { App, User } from "@prisma/client";
import { db } from "./db";
import { BUILT_WITH_IDS, MAX_SCREENSHOTS, PLATFORM_IDS } from "./constants";
import { isHttpUrl, slugify } from "./utils";
import { parseRepo } from "./github";
import { getSiteSettings } from "./settings";
import { notifyAdmins } from "./notify";

const imageRef = z
  .string()
  .trim()
  .max(2000)
  .refine((v) => v === "" || v.startsWith("/uploads/") || isHttpUrl(v), "Debe ser una URL http(s) o una imagen subida");

const optionalUrl = z
  .string()
  .trim()
  .max(2000)
  .refine((v) => v === "" || isHttpUrl(v), "URL no válida");

/** Esquema compartido por el panel, la API para IAs y el manifiesto vibecoderstore.json */
export const AppInputSchema = z.object({
  name: z.string().trim().min(2, "El nombre es muy corto").max(60),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/, "Slug inválido (minúsculas, números y guiones)")
    .optional(),
  tagline: z.string().trim().min(5, "Describe la app en una frase (mín. 5 caracteres)").max(120),
  description: z.string().max(20000).optional(),
  category: z.string().trim().max(60).optional(),
  tags: z.array(z.string().trim().min(1).max(30)).max(10).optional(),
  platforms: z.array(z.enum(PLATFORM_IDS as [string, ...string[]])).max(6).optional(),
  builtWith: z.array(z.string().refine((v) => BUILT_WITH_IDS.includes(v), "Herramienta desconocida")).max(6).optional(),
  price: z.number().min(0).max(999).optional(),
  currency: z.string().length(3).optional(),
  github: z.string().trim().max(200).optional(),
  pwaUrl: optionalUrl.optional(),
  websiteUrl: optionalUrl.optional(),
  iconUrl: imageRef.optional(),
  screenshots: z.array(imageRef).max(MAX_SCREENSHOTS).optional(),
  license: z.string().trim().max(60).optional(),
  accentColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
});

export type AppInput = z.infer<typeof AppInputSchema>;
export const AppPatchSchema = AppInputSchema.partial();
export type AppPatch = z.infer<typeof AppPatchSchema>;

export class AppError extends Error {}

export function zodMessage(err: z.ZodError): string {
  return err.issues.map((i) => `${i.path.join(".") || "datos"}: ${i.message}`).join("; ");
}

async function uniqueSlug(base: string, excludeId?: string): Promise<string> {
  const root = slugify(base) || "app";
  let candidate = root;
  for (let i = 2; ; i++) {
    const existing = await db.app.findUnique({ where: { slug: candidate }, select: { id: true } });
    if (!existing || existing.id === excludeId) return candidate;
    candidate = `${root}-${i}`;
  }
}

/** Crea o actualiza una app a partir de datos validados. */
export async function saveApp(owner: User, input: AppPatch, existing?: App | null): Promise<App> {
  const data: Record<string, unknown> = {};

  if (input.name !== undefined) data.name = input.name;
  if (input.tagline !== undefined) data.tagline = input.tagline;
  if (input.description !== undefined) data.description = input.description;
  if (input.license !== undefined) data.license = input.license || null;
  if (input.accentColor !== undefined) data.accentColor = input.accentColor;
  if (input.iconUrl !== undefined) data.iconUrl = input.iconUrl || null;
  if (input.pwaUrl !== undefined) data.pwaUrl = input.pwaUrl || null;
  if (input.websiteUrl !== undefined) data.websiteUrl = input.websiteUrl || null;
  if (input.builtWith !== undefined) data.builtWith = Array.from(new Set(input.builtWith));
  if (input.currency !== undefined) data.currency = input.currency.toLowerCase();
  if (input.price !== undefined) data.priceCents = Math.round(input.price * 100);

  if (input.platforms !== undefined) {
    const set = new Set(input.platforms);
    const pwa = input.pwaUrl !== undefined ? input.pwaUrl : existing?.pwaUrl;
    if (pwa) set.add("web");
    data.platforms = Array.from(set);
  } else if (input.pwaUrl && existing && !existing.platforms.includes("web")) {
    data.platforms = [...existing.platforms, "web"];
  }

  if (input.github !== undefined) {
    if (input.github === "") {
      data.githubOwner = null;
      data.githubRepo = null;
    } else {
      const repo = parseRepo(input.github);
      if (!repo) throw new AppError("Repositorio de GitHub no válido. Usa «usuario/repo» o la URL del repo.");
      data.githubOwner = repo.owner;
      data.githubRepo = repo.repo;
    }
  }

  if (input.category !== undefined) {
    if (!input.category) data.category = existing ? { disconnect: true } : undefined;
    else {
      const cat = await db.category.findFirst({
        where: { OR: [{ slug: input.category }, { name: { equals: input.category, mode: "insensitive" } }] },
      });
      if (!cat) throw new AppError(`Categoría desconocida: ${input.category}`);
      data.category = { connect: { id: cat.id } };
    }
  }

  if (input.tags !== undefined) {
    const tags = Array.from(new Set(input.tags.map((t) => slugify(t, 30)).filter(Boolean)));
    data.tags = {
      ...(existing ? { set: [] } : {}),
      connectOrCreate: tags.map((slug) => ({ where: { slug }, create: { slug, name: slug.replace(/-/g, " ") } })),
    };
  }

  if (input.screenshots !== undefined) {
    data.screenshots = {
      ...(existing ? { deleteMany: {} } : {}),
      create: input.screenshots.filter(Boolean).map((url, order) => ({ url, order })),
    };
  }

  if (existing) {
    if (input.slug && input.slug !== existing.slug) data.slug = await uniqueSlug(input.slug, existing.id);
    return db.app.update({ where: { id: existing.id }, data });
  }

  if (!input.name || !input.tagline) throw new AppError("Faltan nombre y descripción corta");
  const site = await getSiteSettings();
  return db.app.create({
    data: {
      ...(data as object),
      name: input.name,
      tagline: input.tagline,
      slug: await uniqueSlug(input.slug ?? input.name),
      currency: (input.currency ?? site.currency).toLowerCase(),
      owner: { connect: { id: owner.id } },
    } as never,
  });
}

/** Envía a revisión o publica directamente según los ajustes del sitio. */
export async function submitApp(app: App, actor: User): Promise<App> {
  const [withAssets, githubReleases] = await Promise.all([
    db.release.count({ where: { appId: app.id, assets: { some: {} } } }),
    db.release.count({ where: { appId: app.id, source: "github" } }),
  ]);
  if (withAssets === 0 && !app.pwaUrl) {
    throw new AppError(
      app.githubOwner
        ? "No hay releases con binarios. Crea una release en GitHub y pulsa «Sincronizar», o sube una versión directamente."
        : "Sube una versión, conecta un repo de GitHub con releases o indica la URL de la web app antes de publicar.",
    );
  }
  if (app.priceCents > 0 && app.githubOwner && !app.githubPrivate && githubReleases > 0) {
    throw new AppError("Las apps de pago deben usar un repo privado: si es público, cualquiera puede descargarla gratis desde GitHub.");
  }
  const site = await getSiteSettings();
  const autoPublish = !site.requireApproval || actor.role === "ADMIN";
  const updated = await db.app.update({
    where: { id: app.id },
    data: autoPublish
      ? { status: "PUBLISHED", publishedAt: app.publishedAt ?? new Date(), rejectionReason: null }
      : { status: "PENDING", rejectionReason: null },
  });
  await notifyAdmins(
    autoPublish
      ? `🚀 Nueva app publicada: **${app.name}** (por @${actor.username})`
      : `📝 App enviada a revisión: **${app.name}** (por @${actor.username})`,
  );
  return updated;
}

export async function recomputeRating(appId: string) {
  const agg = await db.review.aggregate({ where: { appId, hidden: false }, _avg: { rating: true }, _count: true });
  await db.app.update({
    where: { id: appId },
    data: { ratingAvg: agg._avg.rating ?? 0, ratingCount: agg._count },
  });
}

/** ¿Puede este usuario descargar la app? (gratis, comprada, dueño o admin) */
export async function canDownload(app: Pick<App, "id" | "priceCents" | "ownerId">, user: User | null): Promise<boolean> {
  if (app.priceCents === 0) return true;
  if (!user) return false;
  if (user.id === app.ownerId || user.role === "ADMIN") return true;
  const purchase = await db.purchase.findFirst({ where: { appId: app.id, userId: user.id, status: "PAID" }, select: { id: true } });
  return Boolean(purchase);
}

export function serializeApp(
  app: App & { category?: { slug: string } | null; tags?: { slug: string }[]; screenshots?: { url: string }[] },
  base: string,
) {
  return {
    id: app.id,
    slug: app.slug,
    url: `${base}/apps/${app.slug}`,
    status: app.status,
    name: app.name,
    tagline: app.tagline,
    description: app.description,
    category: app.category?.slug ?? null,
    tags: app.tags?.map((t) => t.slug) ?? [],
    platforms: app.platforms,
    builtWith: app.builtWith,
    price: app.priceCents / 100,
    currency: app.currency,
    github: app.githubOwner ? `${app.githubOwner}/${app.githubRepo}` : null,
    githubPrivate: app.githubPrivate,
    pwaUrl: app.pwaUrl,
    websiteUrl: app.websiteUrl,
    iconUrl: app.iconUrl,
    screenshots: app.screenshots?.map((s) => s.url) ?? [],
    license: app.license,
    downloads: app.downloadCount,
    rating: { average: Number(app.ratingAvg.toFixed(2)), count: app.ratingCount },
    lastSyncedAt: app.lastSyncedAt,
    syncError: app.syncError,
    rejectionReason: app.rejectionReason,
    createdAt: app.createdAt,
    updatedAt: app.updatedAt,
  };
}
