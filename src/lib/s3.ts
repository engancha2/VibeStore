import "server-only";
import { createHash } from "node:crypto";
import { AwsClient } from "aws4fetch";
import { getIntegration } from "./settings";

/** Cliente S3 genérico (Cloudflare R2, Wasabi, AWS…) con URLs prefirmadas. Bucket privado. */
export type StorageConfig = { client: AwsClient; endpoint: string; bucket: string };

export async function getStorage(): Promise<StorageConfig | null> {
  const s = await getIntegration("storage");
  if (!s.active) return null;
  const client = new AwsClient({
    accessKeyId: s.values.accessKeyId,
    secretAccessKey: s.values.secretAccessKey,
    service: "s3",
    region: s.values.region || "auto",
  });
  return { client, endpoint: s.values.endpoint.replace(/\/+$/, ""), bucket: s.values.bucket };
}

export async function storageEnabled(): Promise<boolean> {
  return (await getIntegration("storage")).active;
}

function objectUrl(cfg: StorageConfig, key: string) {
  return `${cfg.endpoint}/${encodeURIComponent(cfg.bucket)}/${key.split("/").map(encodeURIComponent).join("/")}`;
}

async function presign(cfg: StorageConfig, method: "GET" | "PUT", key: string, expiresSeconds: number, query: Record<string, string> = {}) {
  const url = new URL(objectUrl(cfg, key));
  for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
  url.searchParams.set("X-Amz-Expires", String(expiresSeconds));
  const signed = await cfg.client.sign(url.toString(), { method, aws: { signQuery: true } });
  return signed.url;
}

/** URL para que el navegador o la IA suba el archivo con un PUT (válida 1 hora) */
export async function presignUpload(cfg: StorageConfig, key: string) {
  return presign(cfg, "PUT", key, 3600);
}

/** URL temporal de descarga (10 minutos) que fuerza el nombre de archivo original */
export async function presignDownload(cfg: StorageConfig, key: string, fileName: string) {
  const safe = fileName.replace(/["\\\r\n]/g, "_");
  return presign(cfg, "GET", key, 600, {
    "response-content-disposition": `attachment; filename="${safe}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
  });
}

export async function headObject(cfg: StorageConfig, key: string): Promise<{ size: number } | null> {
  const res = await cfg.client.fetch(objectUrl(cfg, key), { method: "HEAD" });
  if (!res.ok) return null;
  return { size: Number(res.headers.get("content-length") ?? 0) };
}

export async function deleteObject(cfg: StorageConfig, key: string): Promise<boolean> {
  const res = await cfg.client.fetch(objectUrl(cfg, key), { method: "DELETE" });
  return res.ok || res.status === 404;
}

/** Comprueba credenciales y bucket */
export async function testBucket(cfg: StorageConfig): Promise<{ ok: boolean; message: string }> {
  try {
    const res = await cfg.client.fetch(`${cfg.endpoint}/${encodeURIComponent(cfg.bucket)}?list-type=2&max-keys=1`, { method: "GET" });
    if (res.ok) return { ok: true, message: "Conexión con el bucket correcta" };
    const body = await res.text();
    const code = body.match(/<Code>([^<]+)<\/Code>/)?.[1];
    return { ok: false, message: `El bucket respondió ${res.status}${code ? ` (${code})` : ""}. Revisa endpoint, región, bucket y claves.` };
  } catch (e) {
    return { ok: false, message: `No se pudo conectar: ${(e as Error).message}` };
  }
}

/** Permite que el navegador suba directamente al bucket desde la web de la tienda */
export async function configureCors(cfg: StorageConfig, origins: string[]): Promise<{ ok: boolean; message: string }> {
  const xml =
    `<?xml version="1.0" encoding="UTF-8"?><CORSConfiguration><CORSRule>` +
    origins.map((o) => `<AllowedOrigin>${o}</AllowedOrigin>`).join("") +
    `<AllowedMethod>PUT</AllowedMethod><AllowedMethod>GET</AllowedMethod><AllowedMethod>HEAD</AllowedMethod>` +
    `<AllowedHeader>*</AllowedHeader><ExposeHeader>ETag</ExposeHeader><MaxAgeSeconds>3600</MaxAgeSeconds>` +
    `</CORSRule></CORSConfiguration>`;
  const md5 = createHash("md5").update(xml).digest("base64");
  try {
    const res = await cfg.client.fetch(`${cfg.endpoint}/${encodeURIComponent(cfg.bucket)}?cors`, {
      method: "PUT",
      body: xml,
      headers: { "Content-Type": "application/xml", "Content-MD5": md5 },
    });
    if (res.ok) return { ok: true, message: `CORS configurado para ${origins.join(", ")}` };
    return { ok: false, message: `No se pudo configurar CORS automáticamente (${res.status}). Configúralo en el panel del proveedor permitiendo PUT/GET desde ${origins.join(", ")}.` };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}
