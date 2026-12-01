import { db } from "@/lib/db";
import { getSiteSettings } from "@/lib/settings";
import { getBaseUrl } from "@/lib/url";
import { llmsTxt } from "@/lib/docs";

export async function GET() {
  const [site, base, categories] = await Promise.all([
    getSiteSettings(),
    getBaseUrl(),
    db.category.findMany({ orderBy: { order: "asc" }, select: { slug: true } }),
  ]);
  return new Response(llmsTxt(base, site.name, categories.map((c) => c.slug)), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
