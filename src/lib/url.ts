import "server-only";
import { headers } from "next/headers";

/** URL pública de la tienda. Usa APP_URL si existe; si no, la deduce de las cabeceras del proxy. */
export async function getBaseUrl(): Promise<string> {
  const env = process.env.APP_URL?.replace(/\/+$/, "");
  if (env) return env;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export function isSecureContext(): boolean {
  return (process.env.APP_URL ?? "").startsWith("https://");
}
