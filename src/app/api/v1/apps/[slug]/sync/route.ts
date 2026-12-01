import { syncAppFromGitHub } from "@/lib/sync";
import { apiError, findOwnedApp, json, withApiKey } from "@/lib/api-handlers";

type Ctx = { params: Promise<{ slug: string }> };

/** Sincroniza releases (y vibecoderstore.json) desde GitHub. Ideal para llamarlo desde GitHub Actions. */
export const POST = withApiKey<Ctx>(async (_req, user, ctx) => {
  const app = await findOwnedApp(user, (await ctx.params).slug);
  if (!app) return apiError(404, "App no encontrada");
  if (!app.githubOwner) return apiError(422, "La app no tiene repo de GitHub. Envía «github» con PATCH primero.");
  try {
    return json({ sync: await syncAppFromGitHub(app.id) });
  } catch (e) {
    return apiError(502, (e as Error).message);
  }
});
