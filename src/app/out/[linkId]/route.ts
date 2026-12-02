import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

/** Enlace de descarga externo: cuenta la descarga y redirige a la web del dev / Google Play / App Store… */
export async function GET(_req: Request, ctx: { params: Promise<{ linkId: string }> }) {
  const { linkId } = await ctx.params;
  const link = await db.externalLink.findUnique({ where: { id: linkId }, include: { app: { include: { owner: true } } } });
  if (!link) return new Response("No encontrado", { status: 404 });
  const app = link.app;
  const user = await getCurrentUser();
  const isOwnerOrAdmin = user && (user.id === app.ownerId || user.role === "ADMIN");
  if ((app.status !== "PUBLISHED" || app.owner.banned) && !isOwnerOrAdmin) return new Response("No encontrado", { status: 404 });
  // Solo se permiten en apps gratuitas; si la app pasó a ser de pago, el enlace deja de servirse
  if (app.priceCents > 0 && !isOwnerOrAdmin) return new Response("No disponible", { status: 404 });

  if (!isOwnerOrAdmin) {
    await db.$transaction([
      db.download.create({ data: { appId: app.id, userId: user?.id, platform: link.platform } }),
      db.externalLink.update({ where: { id: link.id }, data: { clickCount: { increment: 1 } } }),
      db.app.update({ where: { id: app.id }, data: { downloadCount: { increment: 1 } } }),
    ]);
  }

  return new Response(null, {
    status: 302,
    headers: { Location: link.url, "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
  });
}
