import { saveImage, UploadError } from "@/lib/storage";
import { apiError, getBaseUrl, json, withApiKey } from "@/lib/api-handlers";
import { rateLimit } from "@/lib/api";

/** Sube una imagen (icono o captura). multipart/form-data con campo «file». Devuelve la URL para usar en la ficha. */
export const POST = withApiKey(async (req, user) => {
  if (!rateLimit(`upload:${user.id}`, 60, 60 * 60_000)) return apiError(429, "Límite de subidas alcanzado (60/hora)");
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return apiError(400, "Envía multipart/form-data con el campo «file»");
  }
  const file = form.get("file");
  if (!file || typeof file === "string") return apiError(400, "Falta el campo «file»");
  try {
    const path = await saveImage(Buffer.from(await file.arrayBuffer()));
    return json({ url: path, absoluteUrl: `${await getBaseUrl()}${path}` }, 201);
  } catch (e) {
    if (e instanceof UploadError) return apiError(422, e.message);
    throw e;
  }
});
