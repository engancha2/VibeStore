import { z } from "zod";
import { createUploadTicket, serializeFile, UploadQuotaError } from "@/lib/uploads";
import { zodMessage } from "@/lib/apps";
import { apiError, getBaseUrl, json, readJson, withApiKey } from "@/lib/api-handlers";
import { rateLimit } from "@/lib/api";

const Body = z.object({
  name: z.string().min(1).max(200),
  size: z.number().int().positive(),
  contentType: z.string().max(120).optional(),
});

/**
 * Paso 1 de la subida directa: reserva espacio y devuelve una URL firmada.
 * Después: PUT del archivo a upload.url → POST /api/v1/files/{id}/complete
 */
export const POST = withApiKey(async (req, user) => {
  if (!rateLimit(`files:${user.id}`, 100, 60 * 60_000)) return apiError(429, "Demasiadas subidas, espera un poco");
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) return apiError(422, zodMessage(parsed.error));
  try {
    const { file, uploadUrl } = await createUploadTicket(user, parsed.data);
    const base = await getBaseUrl();
    return json(
      {
        file: serializeFile(file),
        upload: {
          method: "PUT",
          url: uploadUrl,
          expiresIn: 3600,
          example: `curl -X PUT -T "${file.name}" "<upload.url>"`,
        },
        next: `POST ${base}/api/v1/files/${file.id}/complete`,
      },
      201,
    );
  } catch (e) {
    if (e instanceof UploadQuotaError) return apiError(e.status, e.message);
    throw e;
  }
});
