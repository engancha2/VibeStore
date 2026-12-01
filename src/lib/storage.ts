import "server-only";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomToken } from "./crypto";
import { MAX_IMAGE_BYTES } from "./constants";

export const UPLOAD_DIR = path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR || "./uploads");

const MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
};

/** Detecta el tipo real de la imagen por sus bytes (no nos fiamos de la extensión). SVG no se admite. */
export function sniffImage(buf: Buffer): keyof typeof MIME | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "png";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf.toString("ascii", 0, 3) === "GIF") return "gif";
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "webp";
  return null;
}

export class UploadError extends Error {}

/** Guarda una imagen y devuelve su URL pública (/uploads/...) */
export async function saveImage(buf: Buffer): Promise<string> {
  if (buf.length > MAX_IMAGE_BYTES) throw new UploadError("La imagen supera los 5 MB");
  const ext = sniffImage(buf);
  if (!ext) throw new UploadError("Formato no admitido (usa PNG, JPG, WebP o GIF)");
  const now = new Date();
  const dir = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const file = `${randomToken(12)}.${ext}`;
  await mkdir(path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, dir), { recursive: true });
  await writeFile(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, dir, file), buf);
  return `/uploads/${dir}/${file}`;
}

export async function saveImageFromFile(file: File | null | undefined): Promise<string | null> {
  if (!file || typeof file === "string" || file.size === 0) return null;
  return saveImage(Buffer.from(await file.arrayBuffer()));
}

export async function readUpload(parts: string[]): Promise<{ data: Buffer; type: string } | null> {
  const rel = parts.join("/");
  if (!/^[\w\-/]+\.(png|jpg|webp|gif)$/.test(rel) || rel.includes("..")) return null;
  const full = path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, rel);
  if (!full.startsWith(UPLOAD_DIR)) return null;
  try {
    const s = await stat(/*turbopackIgnore: true*/ full);
    if (!s.isFile()) return null;
    const ext = rel.split(".").pop()!;
    return { data: await readFile(/*turbopackIgnore: true*/ full), type: MIME[ext] };
  } catch {
    return null;
  }
}
