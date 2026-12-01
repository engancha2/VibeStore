import { formatGB, getPlanState } from "@/lib/billing";
import { storageEnabled } from "@/lib/s3";
import { getBaseUrl, json, withApiKey } from "@/lib/api-handlers";

/** Plan de almacenamiento y espacio usado del usuario de la key */
export const GET = withApiKey(async (_req, user) => {
  const [s, enabled] = await Promise.all([getPlanState(user), storageEnabled()]);
  return json({
    directUploads: enabled,
    canUpload: enabled && s.active,
    plan: s.unlimited ? "admin" : s.sub && s.active ? s.sub.plan.name : null,
    status: s.sub?.status ?? null,
    usedBytes: Number(s.usedBytes),
    quotaBytes: s.unlimited ? null : Number(s.quotaBytes),
    maxFileBytes: Number(s.maxFileBytes),
    summary: s.unlimited ? `${formatGB(s.usedBytes)} usados (sin límite)` : `${formatGB(s.usedBytes)} de ${formatGB(s.quotaBytes)}`,
    plansUrl: `${await getBaseUrl()}/dashboard/storage`,
  });
});
