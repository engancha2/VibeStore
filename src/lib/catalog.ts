import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "./db";

export const PAGE_SIZE = 24;

export type CatalogFilters = {
  q?: string;
  platform?: string;
  category?: string;
  price?: "free" | "plans" | "paid";
  builtWith?: string;
  tag?: string;
  sort?: string;
  page?: number;
};

export const appCardSelect = {
  id: true,
  slug: true,
  name: true,
  tagline: true,
  iconUrl: true,
  accentColor: true,
  platforms: true,
  priceCents: true,
  pricingModel: true,
  currency: true,
  ratingAvg: true,
  ratingCount: true,
  downloadCount: true,
  builtWith: true,
  owner: { select: { username: true, name: true } },
  category: { select: { name: true, slug: true, emoji: true } },
} satisfies Prisma.AppSelect;

export type AppCardData = Prisma.AppGetPayload<{ select: typeof appCardSelect }>;

export function buildWhere(f: CatalogFilters): Prisma.AppWhereInput {
  const where: Prisma.AppWhereInput = { status: "PUBLISHED", owner: { banned: false } };
  const and: Prisma.AppWhereInput[] = [];
  if (f.q) {
    const q = f.q.trim().slice(0, 80);
    and.push({
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { tagline: { contains: q, mode: "insensitive" } },
        { description: { contains: q, mode: "insensitive" } },
        { tags: { some: { slug: { contains: q.toLowerCase() } } } },
        { owner: { username: { contains: q.toLowerCase() } } },
      ],
    });
  }
  if (f.platform) and.push({ platforms: { has: f.platform } });
  if (f.builtWith) and.push({ builtWith: { has: f.builtWith } });
  if (f.category) and.push({ category: { slug: f.category } });
  if (f.tag) and.push({ tags: { some: { slug: f.tag } } });
  // Gratis: se puede empezar a usar sin pagar (incluye las que tienen planes). De pago: pago único o suscripción.
  if (f.price === "free") and.push({ pricingModel: { in: ["free", "freemium"] } });
  if (f.price === "plans") and.push({ pricingModel: { in: ["freemium", "subscription"] } });
  if (f.price === "paid") and.push({ pricingModel: { in: ["paid", "subscription"] } });
  if (and.length) where.AND = and;
  return where;
}

export function buildOrder(sort?: string): Prisma.AppOrderByWithRelationInput[] {
  switch (sort) {
    case "rating":
      return [{ ratingAvg: "desc" }, { ratingCount: "desc" }];
    case "new":
      return [{ publishedAt: "desc" }];
    case "downloads":
      return [{ downloadCount: "desc" }];
    default:
      return [{ featured: "desc" }, { downloadCount: "desc" }, { ratingAvg: "desc" }, { publishedAt: "desc" }];
  }
}

export async function searchApps(f: CatalogFilters) {
  const where = buildWhere(f);
  const page = Math.max(1, f.page ?? 1);
  const [items, total] = await Promise.all([
    db.app.findMany({ where, orderBy: buildOrder(f.sort), select: appCardSelect, take: PAGE_SIZE, skip: (page - 1) * PAGE_SIZE }),
    db.app.count({ where }),
  ]);
  return { items, total, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

export function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v || undefined;
}
