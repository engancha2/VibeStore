import "server-only";
import type { App, User } from "@prisma/client";
import { db } from "./db";
import { apiError, authenticate, json, rateLimit, unauthorized } from "./api";
import { getBaseUrl } from "./url";

type Handler<C> = (req: Request, user: User, ctx: C) => Promise<Response>;

/** Envuelve un handler de /api/v1: autenticación por API key, rate limit y errores JSON */
export function withApiKey<C>(handler: Handler<C>) {
  return async (req: Request, ctx: C) => {
    const user = await authenticate(req);
    if (!user) return unauthorized();
    if (!rateLimit(`api:${user.id}`, 120, 60_000)) return apiError(429, "Demasiadas peticiones, espera un minuto");
    try {
      return await handler(req, user, ctx);
    } catch (e) {
      console.error("[api]", e);
      return apiError(500, (e as Error).message || "Error interno");
    }
  };
}

export const appInclude = {
  category: { select: { slug: true } },
  tags: { select: { slug: true } },
  screenshots: { orderBy: { order: "asc" as const }, select: { url: true } },
  links: { orderBy: { order: "asc" as const } },
};

/** Busca una app del usuario por slug o id */
export async function findOwnedApp(user: User, slugOrId: string) {
  const app = await db.app.findFirst({
    where: { OR: [{ slug: slugOrId }, { id: slugOrId }] },
    include: appInclude,
  });
  if (!app || (app.ownerId !== user.id && user.role !== "ADMIN")) return null;
  return app;
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return null;
  }
}

export { apiError, json, getBaseUrl };
export type { App };
