import { db } from "@/lib/db";
import { AppError, AppInputSchema, saveApp, serializeApp, zodMessage } from "@/lib/apps";
import { syncAppFromGitHub } from "@/lib/sync";
import { apiError, appInclude, getBaseUrl, json, readJson, withApiKey } from "@/lib/api-handlers";

/** Lista las apps del usuario */
export const GET = withApiKey(async (_req, user) => {
  const base = await getBaseUrl();
  const apps = await db.app.findMany({ where: { ownerId: user.id }, include: appInclude, orderBy: { updatedAt: "desc" } });
  return json({ apps: apps.map((a) => serializeApp(a, base)) });
});

/** Crea una ficha. Si incluye «github», sincroniza las releases automáticamente. */
export const POST = withApiKey(async (req, user) => {
  const body = await readJson(req);
  const parsed = AppInputSchema.safeParse(body);
  if (!parsed.success) return apiError(422, zodMessage(parsed.error), parsed.error.issues);
  const count = await db.app.count({ where: { ownerId: user.id } });
  if (count >= 100) return apiError(403, "Límite de 100 apps por usuario");

  let app;
  try {
    app = await saveApp(user, parsed.data);
  } catch (e) {
    if (e instanceof AppError) return apiError(422, e.message);
    throw e;
  }

  let sync: unknown = null;
  if (app.githubOwner) {
    try {
      sync = await syncAppFromGitHub(app.id);
    } catch (e) {
      sync = { error: (e as Error).message };
    }
  }
  const base = await getBaseUrl();
  const full = await db.app.findUniqueOrThrow({ where: { id: app.id }, include: appInclude });
  return json(
    {
      app: serializeApp(full, base),
      sync,
      next: `Revisa la ficha y publícala con POST ${base}/api/v1/apps/${full.slug}/submit`,
    },
    201,
  );
});
