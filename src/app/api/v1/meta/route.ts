import { db } from "@/lib/db";
import { BUILT_WITH, PLATFORMS } from "@/lib/constants";
import { getSiteSettings } from "@/lib/settings";
import { MANIFEST_FILE } from "@/lib/sync";

/** Valores permitidos para crear fichas (público, sin API key) */
export async function GET() {
  const [categories, site] = await Promise.all([db.category.findMany({ orderBy: { order: "asc" } }), getSiteSettings()]);
  return Response.json({
    store: site.name,
    currency: site.currency,
    requireApproval: site.requireApproval,
    platformFeePercent: site.platformFeePercent,
    categories: categories.map((c) => ({ slug: c.slug, name: c.name })),
    platforms: PLATFORMS,
    builtWith: BUILT_WITH,
    manifestFile: MANIFEST_FILE,
    limits: { screenshots: 10, imageMaxBytes: 5 * 1024 * 1024, tags: 10 },
  });
}
