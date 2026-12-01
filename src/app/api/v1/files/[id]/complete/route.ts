import { completeUpload, serializeFile, UploadQuotaError } from "@/lib/uploads";
import { apiError, json, withApiKey } from "@/lib/api-handlers";

type Ctx = { params: Promise<{ id: string }> };

/** Paso 2: confirma que el archivo ya está subido al almacenamiento */
export const POST = withApiKey<Ctx>(async (_req, user, ctx) => {
  try {
    const file = await completeUpload(user, (await ctx.params).id);
    return json({ file: serializeFile(file) });
  } catch (e) {
    if (e instanceof UploadQuotaError) return apiError(409, e.message);
    throw e;
  }
});
