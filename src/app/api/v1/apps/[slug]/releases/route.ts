import { z } from "zod";
import { zodMessage } from "@/lib/apps";
import { createUploadedRelease, UploadQuotaError } from "@/lib/uploads";
import { apiError, findOwnedApp, getBaseUrl, json, readJson, withApiKey } from "@/lib/api-handlers";

type Ctx = { params: Promise<{ slug: string }> };

const Body = z.object({
  tag: z.string().min(1).max(40),
  name: z.string().max(100).optional(),
  notes: z.string().max(20000).optional(),
  prerelease: z.boolean().optional(),
  files: z
    .array(
      z.union([
        z.string(),
        z.object({ id: z.string(), platform: z.string().optional(), arch: z.string().optional() }),
      ]),
    )
    .min(1)
    .max(20),
});

/** Paso 3: crea una versión de la app con archivos ya subidos */
export const POST = withApiKey<Ctx>(async (req, user, ctx) => {
  const app = await findOwnedApp(user, (await ctx.params).slug);
  if (!app) return apiError(404, "App no encontrada");
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) return apiError(422, zodMessage(parsed.error));
  try {
    const release = await createUploadedRelease(user, app, {
      ...parsed.data,
      files: parsed.data.files.map((f) => (typeof f === "string" ? { id: f } : f)),
    });
    return json(
      {
        release: {
          tag: release.tag,
          assets: release.assets.map((a) => ({ name: a.name, platform: a.platform, arch: a.arch, size: Number(a.size) })),
        },
        url: `${await getBaseUrl()}/apps/${app.slug}`,
        next: app.status === "PUBLISHED" ? "La versión ya está disponible" : `Publica la app con POST /api/v1/apps/${app.slug}/submit`,
      },
      201,
    );
  } catch (e) {
    if (e instanceof UploadQuotaError) return apiError(422, e.message);
    throw e;
  }
});
