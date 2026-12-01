import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canDownload } from "@/lib/apps";
import { signedAssetUrl, tokenForUser } from "@/lib/github";
import { getStorage, presignDownload } from "@/lib/s3";
import { canServeStoredFiles } from "@/lib/billing";
import { flashUrl } from "@/lib/utils";

/** Descarga un binario: comprueba acceso (apps de pago), cuenta la descarga y redirige a GitHub */
export async function GET(_req: Request, ctx: { params: Promise<{ assetId: string }> }) {
  const { assetId } = await ctx.params;
  const asset = await db.releaseAsset.findUnique({
    where: { id: assetId },
    include: { release: { include: { app: { include: { owner: true } } } } },
  });
  if (!asset) return new Response("No encontrado", { status: 404 });
  const app = asset.release.app;
  const user = await getCurrentUser();
  const isOwnerOrAdmin = user && (user.id === app.ownerId || user.role === "ADMIN");
  if ((app.status !== "PUBLISHED" || app.owner.banned) && !isOwnerOrAdmin) return new Response("No encontrado", { status: 404 });

  if (!(await canDownload(app, user))) {
    redirect(user ? flashUrl(`/apps/${app.slug}`, "error", "Compra la app para descargarla") : `/login?next=/apps/${app.slug}`);
  }

  let target = asset.downloadUrl;
  if (asset.fileId) {
    // Binario subido directamente a la tienda (R2 / Wasabi)
    const file = await db.storedFile.findUnique({ where: { id: asset.fileId } });
    const storage = await getStorage();
    if (!file || !storage) return new Response("Archivo no disponible", { status: 404 });
    if (!(await canServeStoredFiles(app.ownerId))) {
      return new Response("Esta descarga no está disponible temporalmente: el plan de almacenamiento del desarrollador ha vencido.", {
        status: 410,
      });
    }
    target = await presignDownload(storage, file.key, file.name);
  } else if (app.githubPrivate && app.githubOwner && app.githubRepo && asset.githubAssetId) {
    const token = await tokenForUser(app.ownerId);
    const signed = token ? await signedAssetUrl(app.githubOwner, app.githubRepo, asset.githubAssetId, token) : null;
    if (!signed) {
      return new Response("No se pudo generar el enlace de descarga. El desarrollador debe reconectar su GitHub.", { status: 502 });
    }
    target = signed;
  }

  if (!isOwnerOrAdmin) {
    await db.$transaction([
      db.download.create({ data: { appId: app.id, assetId: asset.id, userId: user?.id, platform: asset.platform } }),
      db.releaseAsset.update({ where: { id: asset.id }, data: { downloadCount: { increment: 1 } } }),
      db.app.update({ where: { id: app.id }, data: { downloadCount: { increment: 1 } } }),
    ]);
  }

  return new Response(null, { status: 302, headers: { Location: target, "Cache-Control": "no-store" } });
}
