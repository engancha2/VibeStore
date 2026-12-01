import { db } from "@/lib/db";
import { AppError, AppPatchSchema, saveApp, serializeApp, zodMessage } from "@/lib/apps";
import { apiError, appInclude, findOwnedApp, getBaseUrl, json, readJson, withApiKey } from "@/lib/api-handlers";
import { deleteAppStoredFiles } from "@/lib/uploads";

type Ctx = { params: Promise<{ slug: string }> };

export const GET = withApiKey<Ctx>(async (_req, user, ctx) => {
  const app = await findOwnedApp(user, (await ctx.params).slug);
  if (!app) return apiError(404, "App no encontrada");
  const releases = await db.release.findMany({
    where: { appId: app.id },
    orderBy: { publishedAt: "desc" },
    take: 5,
    include: { assets: { select: { name: true, platform: true, arch: true, size: true, downloadCount: true } } },
  });
  return json({
    app: serializeApp(app, await getBaseUrl()),
    releases: releases.map((r) => ({
      tag: r.tag,
      source: r.source,
      publishedAt: r.publishedAt,
      prerelease: r.prerelease,
      assets: r.assets.map((a) => ({ ...a, size: Number(a.size) })),
    })),
  });
});

/** Actualiza campos de la ficha (solo los enviados) */
export const PATCH = withApiKey<Ctx>(async (req, user, ctx) => {
  const app = await findOwnedApp(user, (await ctx.params).slug);
  if (!app) return apiError(404, "App no encontrada");
  const parsed = AppPatchSchema.safeParse(await readJson(req));
  if (!parsed.success) return apiError(422, zodMessage(parsed.error), parsed.error.issues);
  try {
    await saveApp(user, parsed.data, app);
  } catch (e) {
    if (e instanceof AppError) return apiError(422, e.message);
    throw e;
  }
  const updated = await db.app.findUniqueOrThrow({ where: { id: app.id }, include: appInclude });
  return json({ app: serializeApp(updated, await getBaseUrl()) });
});

export const DELETE = withApiKey<Ctx>(async (_req, user, ctx) => {
  const app = await findOwnedApp(user, (await ctx.params).slug);
  if (!app) return apiError(404, "App no encontrada");
  const sold = await db.purchase.count({ where: { appId: app.id, status: "PAID" } });
  if (sold > 0) return apiError(409, "La app tiene compras y no se puede borrar. Despublícala desde el panel.");
  await deleteAppStoredFiles(app.id);
  await db.app.delete({ where: { id: app.id } });
  return json({ deleted: true });
});
