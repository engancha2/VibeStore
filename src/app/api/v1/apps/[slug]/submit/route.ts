import { AppError, submitApp } from "@/lib/apps";
import { apiError, findOwnedApp, getBaseUrl, json, withApiKey } from "@/lib/api-handlers";

type Ctx = { params: Promise<{ slug: string }> };

/** Publica la app (o la envía a revisión si la tienda modera) */
export const POST = withApiKey<Ctx>(async (_req, user, ctx) => {
  const app = await findOwnedApp(user, (await ctx.params).slug);
  if (!app) return apiError(404, "App no encontrada");
  if (app.status === "PUBLISHED") return json({ status: app.status, url: `${await getBaseUrl()}/apps/${app.slug}` });
  try {
    const updated = await submitApp(app, user);
    return json({
      status: updated.status,
      url: `${await getBaseUrl()}/apps/${updated.slug}`,
      message: updated.status === "PUBLISHED" ? "Publicada" : "Enviada a revisión: un administrador la aprobará pronto",
    });
  } catch (e) {
    if (e instanceof AppError) return apiError(422, e.message);
    throw e;
  }
});
