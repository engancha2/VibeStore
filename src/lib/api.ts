import "server-only";
import type { User } from "@prisma/client";
import { db } from "./db";
import { randomToken, sha256 } from "./crypto";

export const API_KEY_PREFIX = "vbs_";

export async function createApiKey(userId: string, name: string) {
  const token = `${API_KEY_PREFIX}${randomToken(24)}`;
  const key = await db.apiKey.create({
    data: { userId, name: name || "Mi IA", prefix: token.slice(0, 10), hash: sha256(token) },
  });
  return { key, token };
}

/** Autentica una petición a /api/v1 con «Authorization: Bearer vbs_...» */
export async function authenticate(req: Request): Promise<User | null> {
  const header = req.headers.get("authorization") ?? "";
  const token = header.replace(/^Bearer\s+/i, "").trim() || req.headers.get("x-api-key")?.trim() || "";
  if (!token.startsWith(API_KEY_PREFIX)) return null;
  const key = await db.apiKey.findUnique({ where: { hash: sha256(token) }, include: { user: true } });
  if (!key || key.revokedAt || key.user.banned) return null;
  // no bloqueamos la respuesta por esto
  db.apiKey.update({ where: { id: key.id }, data: { lastUsedAt: new Date() } }).catch(() => {});
  return key.user;
}

export function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function apiError(status: number, message: string, details?: unknown) {
  return json({ error: { status, message, ...(details ? { details } : {}) } }, status);
}

export const unauthorized = () =>
  apiError(401, "API key no válida. Genera una en /dashboard/keys y envíala como «Authorization: Bearer vbs_...».");

/** Rate limit simple en memoria (suficiente para una sola instancia) */
const buckets = new Map<string, { count: number; reset: number }>();
export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset < now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    if (buckets.size > 10_000) {
      for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
    }
    return true;
  }
  b.count++;
  return b.count <= limit;
}
