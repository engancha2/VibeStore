import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canDownload } from "@/lib/apps";

/** Abre la web app (PWA) contando el acceso como descarga */
export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const app = await db.app.findUnique({ where: { slug } });
  if (!app?.pwaUrl || app.status !== "PUBLISHED") return new Response("No encontrado", { status: 404 });
  const user = await getCurrentUser();
  if (!(await canDownload(app, user))) redirect(`/apps/${slug}`);
  if (user?.id !== app.ownerId) {
    await db.$transaction([
      db.download.create({ data: { appId: app.id, userId: user?.id, platform: "web" } }),
      db.app.update({ where: { id: app.id }, data: { downloadCount: { increment: 1 } } }),
    ]);
  }
  return new Response(null, { status: 302, headers: { Location: app.pwaUrl, "Cache-Control": "no-store" } });
}
