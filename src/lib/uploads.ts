import "server-only";
import type { App, User } from "@prisma/client";
import { db } from "./db";
import { randomToken } from "./crypto";
import { deleteObject, getStorage, headObject, presignUpload } from "./s3";
import { formatGB, getPlanState } from "./billing";
import { detectPlatform, isAllowedUpload, UPLOAD_EXTENSIONS } from "./platform-detect";
import { PLATFORM_IDS } from "./constants";

/** status: 402 = sin plan o sin espacio; 422 = datos no válidos */
export class UploadQuotaError extends Error {
  constructor(
    message: string,
    public status = 422,
  ) {
    super(message);
  }
}

function safeName(name: string) {
  const base = name.split(/[\\/]/).pop() ?? "archivo";
  return base.replace(/[^\w.\-]+/g, "_").replace(/^\.+/, "").slice(0, 120) || "archivo";
}

/** Paso 1: reserva espacio y devuelve una URL firmada para subir el archivo con PUT */
export async function createUploadTicket(user: User, input: { name: string; size: number; contentType?: string | null }) {
  const storage = await getStorage();
  if (!storage) throw new UploadQuotaError("La subida directa no está disponible: el administrador no ha configurado el almacenamiento.");
  const name = safeName(input.name);
  if (!isAllowedUpload(name)) {
    throw new UploadQuotaError(`Formato no admitido. Usa: ${UPLOAD_EXTENSIONS.join(", ")}`);
  }
  if (!Number.isFinite(input.size) || input.size <= 0) throw new UploadQuotaError("Tamaño de archivo no válido");
  const size = BigInt(Math.ceil(input.size));

  const state = await getPlanState(user);
  if (!state.active) {
    throw new UploadQuotaError("Necesitas un plan de almacenamiento activo para subir apps directamente. Mira los planes en /dashboard/storage", 402);
  }
  if (size > state.maxFileBytes) {
    throw new UploadQuotaError(`El archivo supera el máximo de tu plan (${formatGB(state.maxFileBytes)} por archivo)`, 402);
  }
  if (state.usedBytes + size > state.quotaBytes) {
    throw new UploadQuotaError(
      `No te queda espacio: usas ${formatGB(state.usedBytes)} de ${formatGB(state.quotaBytes)}. Borra archivos o sube de plan.`,
      402,
    );
  }

  const key = `apps/${user.id}/${randomToken(12)}/${name}`;
  const file = await db.storedFile.create({
    data: { userId: user.id, key, name, size, contentType: input.contentType || null, status: "pending" },
  });
  return { file, uploadUrl: await presignUpload(storage, key) };
}

/** Paso 2: comprueba que el archivo está en el bucket y su tamaño real */
export async function completeUpload(user: User, fileId: string) {
  const file = await db.storedFile.findUnique({ where: { id: fileId } });
  if (!file || file.userId !== user.id) throw new UploadQuotaError("Archivo no encontrado");
  if (file.status === "ready") return file;
  const storage = await getStorage();
  if (!storage) throw new UploadQuotaError("Almacenamiento no configurado");
  const head = await headObject(storage, file.key);
  if (!head) throw new UploadQuotaError("El archivo no se ha subido todavía (o la subida falló). Haz el PUT a uploadUrl primero.");
  const real = BigInt(head.size);
  if (real > file.size) {
    // subió más de lo reservado: comprobamos cuota con el tamaño real
    const state = await getPlanState(user);
    if (state.usedBytes - file.size + real > state.quotaBytes || real > state.maxFileBytes) {
      await deleteObject(storage, file.key);
      await db.storedFile.delete({ where: { id: file.id } });
      throw new UploadQuotaError("El archivo subido es mayor que lo indicado y supera tu cuota. Se ha descartado.");
    }
  }
  return db.storedFile.update({ where: { id: file.id }, data: { status: "ready", size: real } });
}

export type ReleaseFileInput = { id: string; platform?: string | null; arch?: string | null };

/** Paso 3: crea una versión de la app con los archivos subidos */
export async function createUploadedRelease(
  user: User,
  app: App,
  input: { tag: string; name?: string | null; notes?: string | null; prerelease?: boolean; files: ReleaseFileInput[] },
) {
  const tag = input.tag.trim();
  if (!/^[\w.\-+]{1,40}$/.test(tag)) throw new UploadQuotaError("Versión no válida (ej. v1.2.0)");
  if (!input.files.length) throw new UploadQuotaError("Añade al menos un archivo");
  if (input.files.length > 20) throw new UploadQuotaError("Máximo 20 archivos por versión");
  if (await db.release.findUnique({ where: { appId_tag: { appId: app.id, tag } } })) {
    throw new UploadQuotaError(`Ya existe la versión ${tag}`);
  }

  const files = await db.storedFile.findMany({ where: { id: { in: input.files.map((f) => f.id) }, userId: user.id }, include: { asset: true } });
  if (files.length !== input.files.length) throw new UploadQuotaError("Algún archivo no existe o no es tuyo");
  for (const f of files) {
    if (f.status !== "ready") throw new UploadQuotaError(`${f.name} no ha terminado de subirse (llama a /complete)`);
    if (f.asset) throw new UploadQuotaError(`${f.name} ya pertenece a otra versión`);
  }
  const names = new Set<string>();
  const assets = input.files.map((fi) => {
    const f = files.find((x) => x.id === fi.id)!;
    if (names.has(f.name)) throw new UploadQuotaError(`Archivo repetido: ${f.name}`);
    names.add(f.name);
    const detected = detectPlatform(f.name);
    const platform = fi.platform && (PLATFORM_IDS as string[]).includes(fi.platform) ? fi.platform : detected?.platform;
    if (!platform) throw new UploadQuotaError(`No sé para qué plataforma es ${f.name}: indícala (android, windows, macos, linux, ios)`);
    return {
      name: f.name,
      platform,
      arch: fi.arch || detected?.arch || null,
      size: f.size,
      contentType: f.contentType,
      downloadUrl: "",
      fileId: f.id,
    };
  });

  const release = await db.release.create({
    data: {
      appId: app.id,
      tag,
      name: input.name?.trim() || tag,
      notes: input.notes?.trim() || null,
      prerelease: Boolean(input.prerelease),
      publishedAt: new Date(),
      source: "upload",
      assets: { create: assets },
    },
    include: { assets: true },
  });

  const platforms = new Set([...app.platforms, ...assets.map((a) => a.platform)]);
  await db.app.update({ where: { id: app.id }, data: { platforms: Array.from(platforms) } });
  return release;
}

/** Borra archivos del bucket y de la BD (las descargas asociadas desaparecen) */
export async function deleteStoredFiles(fileIds: string[]) {
  if (!fileIds.length) return;
  const files = await db.storedFile.findMany({ where: { id: { in: fileIds } } });
  const storage = await getStorage();
  if (storage) await Promise.all(files.map((f) => deleteObject(storage, f.key).catch(() => false)));
  await db.storedFile.deleteMany({ where: { id: { in: files.map((f) => f.id) } } });
}

/** Borra una versión subida y sus archivos */
export async function deleteUploadedRelease(releaseId: string) {
  const release = await db.release.findUnique({ where: { id: releaseId }, include: { assets: true } });
  if (!release || release.source !== "upload") return;
  await deleteStoredFiles(release.assets.map((a) => a.fileId).filter((x): x is string => Boolean(x)));
  await db.release.deleteMany({ where: { id: releaseId } });
}

/** Antes de borrar una app: libera sus binarios del bucket */
export async function deleteAppStoredFiles(appId: string) {
  const assets = await db.releaseAsset.findMany({ where: { release: { appId }, fileId: { not: null } }, select: { fileId: true } });
  await deleteStoredFiles(assets.map((a) => a.fileId!));
}

export function serializeFile(f: { id: string; name: string; size: bigint; status: string; createdAt: Date }) {
  return { id: f.id, name: f.name, size: Number(f.size), status: f.status, createdAt: f.createdAt };
}
