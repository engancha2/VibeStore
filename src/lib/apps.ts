import "server-only";
import { z } from "zod";
import type { App, ExternalLink, User } from "@prisma/client";
import { db } from "./db";
import { BUILT_WITH_IDS, MAX_SCREENSHOTS, PLATFORM_IDS } from "./constants";
import { isHttpUrl, slugify } from "./utils";
import { parseRepo } from "./github";
import { getSiteSettings } from "./settings";
import { notifyAdmins } from "./notify";
import { FREE_ONLY_MESSAGE, LinkInputSchema, MAX_LINKS, serializeLink, type LinkInput } from "./links";
import { PRICING_MODEL_IDS, priceLabel } from "./pricing";

const imageRef = z
  .string()
  .trim()
  .max(2000)
  .refine((v) => v === "" || v.startsWith("/uploads/") || isHttpUrl(v), "Debe ser una URL http(s) o una imagen subida");

const optionalUrl = z
  .string()
  .trim()
  .max(2000)
  .refine((v) => v === "" || isHttpUrl(v), "URL no válida");

/** Esquema compartido por el panel, la API para IAs y el manifiesto vibecoderstore.json */
export const AppInputSchema = z.object({
  name: z.string().trim().min(2, "El nombre es muy corto").max(60),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/, "Slug inválido (minúsculas, números y guiones)")
    .optional(),
  tagline: z.string().trim().min(5, "Describe la app en una frase (mín. 5 caracteres)").max(120),
  description: z.string().max(20000).optional(),
  category: z.string().trim().max(60).optional(),
  tags: z.array(z.string().trim().min(1).max(30)).max(10).optional(),
  platforms: z.array(z.enum(PLATFORM_IDS as [string, ...string[]])).max(6).optional(),
  builtWith: z.array(z.string().refine((v) => BUILT_WITH_IDS.includes(v), "Herramienta desconocida")).max(6).optional(),
  /** free | freemium | subscription | paid. Solo «paid» cobra en la tienda (usa price). */
  pricingModel: z.enum(PRICING_MODEL_IDS).optional(),
  /** precio del pago único en la tienda (solo con pricingModel «paid») */
  price: z.number().min(0).max(999).optional(),
  /** nota libre sobre el precio: «Planes desde 9 €/mes», «Prueba de 14 días»… */
  priceNote: z.string().trim().max(80).optional(),
  currency: z.string().length(3).optional(),
  github: z.string().trim().max(200).optional(),
  pwaUrl: optionalUrl.optional(),
  websiteUrl: optionalUrl.optional(),
  iconUrl: imageRef.optional(),
  screenshots: z.array(imageRef).max(MAX_SCREENSHOTS).optional(),
  license: z.string().trim().max(60).optional(),
  /** Enlaces de descarga externos (solo apps gratuitas). Reemplaza la lista completa. */
  links: z.array(LinkInputSchema).max(MAX_LINKS).optional(),
  accentColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
});

export type AppInput = z.infer<typeof AppInputSchema>;
export const AppPatchSchema = AppInputSchema.partial();
export type AppPatch = z.infer<typeof AppPatchSchema>;

export class AppError extends Error {}

export function zodMessage(err: z.ZodError): string {
  return err.issues.map((i) => `${i.path.join(".") || "datos"}: ${i.message}`).join("; ");
}

async function uniqueSlug(base: string, excludeId?: string): Promise<string> {
  const root = slugify(base) || "app";
  let candidate = root;
  for (let i = 2; ; i++) {
    const existing = await db.app.findUnique({ where: { slug: candidate }, select: { id: true } });
    if (!existing || existing.id === excludeId) return candidate;
    candidate = `${root}-${i}`;
  }
}

/** Crea o actualiza una app a partir de datos validados. */
export async function saveApp(owner: User, input: AppPatch, existing?: App | null): Promise<App> {
  const data: Record<string, unknown> = {};

  if (input.name !== undefined) data.name = input.name;
  if (input.tagline !== undefined) data.tagline = input.tagline;
  if (input.description !== undefined) data.description = input.description;
  if (input.license !== undefined) data.license = input.license || null;
  if (input.accentColor !== undefined) data.accentColor = input.accentColor;
  if (input.iconUrl !== undefined) data.iconUrl = input.iconUrl || null;
  if (input.pwaUrl !== undefined) data.pwaUrl = input.pwaUrl || null;
  if (input.websiteUrl !== undefined) data.websiteUrl = input.websiteUrl || null;
  if (input.builtWith !== undefined) data.builtWith = Array.from(new Set(input.builtWith));
  if (input.currency !== undefined) data.currency = input.currency.toLowerCase();

  // Modelo de precio. Compatibilidad: sin pricingModel, price > 0 significa «pago único».
  let model: string = input.pricingModel ?? existing?.pricingModel ?? "free";
  if (input.pricingModel === undefined && input.price !== undefined) {
    if (input.price > 0) model = "paid";
    else if (model === "paid") model = "free";
  }
  if (model === "paid") {
    const cents = input.price !== undefined ? Math.round(input.price * 100) : (existing?.priceCents ?? 0);
    if (cents < 50) throw new AppError("Indica el precio del pago único (mínimo 0,50).");
    data.priceCents = cents;
  } else {
    data.priceCents = 0;
  }
  data.pricingModel = model;
  if (input.priceNote !== undefined) data.priceNote = input.priceNote || null;

  // Con URL de web app la plataforma «web» se marca siempre (también al crear sin lista de plataformas)
  let platforms: Set<string> | null = null;
  const pwa = input.pwaUrl !== undefined ? input.pwaUrl : existing?.pwaUrl;
  if (input.platforms !== undefined) {
    platforms = new Set(input.platforms);
    if (pwa) platforms.add("web");
  } else if (pwa && !existing?.platforms.includes("web")) {
    platforms = new Set([...(existing?.platforms ?? []), "web"]);
  }
  if (input.links?.length) {
    platforms ??= new Set(existing?.platforms ?? []);
    for (const l of input.links) platforms.add(l.platform);
  }
  if (platforms) data.platforms = Array.from(platforms);

  // Enlaces externos: solo en apps gratuitas
  const finalPrice = (data.priceCents as number | undefined) ?? existing?.priceCents ?? 0;
  if (finalPrice > 0) {
    const links = input.links?.length ?? (existing ? await db.externalLink.count({ where: { appId: existing.id } }) : 0);
    if (links > 0) {
      throw new AppError(
        input.links?.length ? FREE_ONLY_MESSAGE : "Para cobrar un pago único en la tienda, primero elimina los enlaces de descarga externos.",
      );
    }
  }

  if (input.github !== undefined) {
    if (input.github === "") {
      data.githubOwner = null;
      data.githubRepo = null;
    } else {
      const repo = parseRepo(input.github);
      if (!repo) throw new AppError("Repositorio de GitHub no válido. Usa «usuario/repo» o la URL del repo.");
      data.githubOwner = repo.owner;
      data.githubRepo = repo.repo;
    }
  }

  if (input.category !== undefined) {
    if (!input.category) data.category = existing ? { disconnect: true } : undefined;
    else {
      const cat = await db.category.findFirst({
        where: { OR: [{ slug: input.category }, { name: { equals: input.category, mode: "insensitive" } }] },
      });
      if (!cat) throw new AppError(`Categoría desconocida: ${input.category}`);
      data.category = { connect: { id: cat.id } };
    }
  }

  if (input.tags !== undefined) {
    const tags = Array.from(new Set(input.tags.map((t) => slugify(t, 30)).filter(Boolean)));
    data.tags = {
      ...(existing ? { set: [] } : {}),
      connectOrCreate: tags.map((slug) => ({ where: { slug }, create: { slug, name: slug.replace(/-/g, " ") } })),
    };
  }

  if (input.screenshots !== undefined) {
    data.screenshots = {
      ...(existing ? { deleteMany: {} } : {}),
      create: input.screenshots.filter(Boolean).map((url, order) => ({ url, order })),
    };
  }

  if (existing) {
    if (input.slug && input.slug !== existing.slug) data.slug = await uniqueSlug(input.slug, existing.id);
    const updated = await db.app.update({ where: { id: existing.id }, data });
    if (input.links !== undefined) await setAppLinks(existing.id, input.links);
    return updated;
  }

  if (!input.name || !input.tagline) throw new AppError("Faltan nombre y descripción corta");
  const site = await getSiteSettings();
  if (input.links?.length) {
    data.links = { create: input.links.map((l, order) => ({ platform: l.platform, url: l.url, label: l.label || null, order })) };
  }
  return db.app.create({
    data: {
      ...(data as object),
      name: input.name,
      tagline: input.tagline,
      slug: await uniqueSlug(input.slug ?? input.name),
      currency: (input.currency ?? site.currency).toLowerCase(),
      owner: { connect: { id: owner.id } },
    } as never,
  });
}

/** Reemplaza los enlaces externos de una app conservando los que no cambian (y sus clics). */
export async function setAppLinks(appId: string, links: LinkInput[]) {
  const current = await db.externalLink.findMany({ where: { appId } });
  const keep = new Set<string>();
  const ops = links.map((l, order) => {
    const match = current.find((c) => !keep.has(c.id) && c.platform === l.platform && c.url === l.url);
    if (!match) return db.externalLink.create({ data: { appId, platform: l.platform, url: l.url, label: l.label || null, order } });
    keep.add(match.id);
    return db.externalLink.update({ where: { id: match.id }, data: { label: l.label || null, order } });
  });
  await db.$transaction([db.externalLink.deleteMany({ where: { appId, id: { notIn: Array.from(keep) } } }), ...ops]);
}

/** Envía a revisión o publica directamente según los ajustes del sitio. */
export async function submitApp(app: App, actor: User): Promise<App> {
  const [withAssets, githubReleases, links] = await Promise.all([
    db.release.count({ where: { appId: app.id, assets: { some: {} } } }),
    db.release.count({ where: { appId: app.id, source: "github" } }),
    db.externalLink.count({ where: { appId: app.id } }),
  ]);
  if (links > 0 && app.priceCents > 0) throw new AppError(FREE_ONLY_MESSAGE);
  if (withAssets === 0 && !app.pwaUrl && links === 0) {
    throw new AppError(
      app.githubOwner
        ? "No hay releases con binarios. Crea una release en GitHub y pulsa «Sincronizar», sube una versión directamente o añade un enlace de descarga externo."
        : "Sube una versión, conecta un repo de GitHub con releases, añade un enlace de descarga externo o indica la URL de la web app antes de publicar.",
    );
  }
  if (app.priceCents > 0 && app.githubOwner && !app.githubPrivate && githubReleases > 0) {
    throw new AppError("Las apps de pago deben usar un repo privado: si es público, cualquiera puede descargarla gratis desde GitHub.");
  }
  const site = await getSiteSettings();
  const autoPublish = !site.requireApproval || actor.role === "ADMIN";
  const updated = await db.app.update({
    where: { id: app.id },
    data: autoPublish
      ? { status: "PUBLISHED", publishedAt: app.publishedAt ?? new Date(), rejectionReason: null, healthHidden: false, healthFailures: 0 }
      : { status: "PENDING", rejectionReason: null, healthHidden: false, healthFailures: 0 },
  });
  await notifyAdmins(
    autoPublish
      ? `🚀 Nueva app publicada: **${app.name}** (por @${actor.username})`
      : `📝 App enviada a revisión: **${app.name}** (por @${actor.username})`,
  );
  return updated;
}

export async function recomputeRating(appId: string) {
  const agg = await db.review.aggregate({ where: { appId, hidden: false }, _avg: { rating: true }, _count: true });
  await db.app.update({
    where: { id: appId },
    data: { ratingAvg: agg._avg.rating ?? 0, ratingCount: agg._count },
  });
}

/** ¿Puede este usuario descargar la app? (gratis, comprada, dueño o admin) */
export async function canDownload(app: Pick<App, "id" | "priceCents" | "ownerId">, user: User | null): Promise<boolean> {
  if (app.priceCents === 0) return true;
  if (!user) return false;
  if (user.id === app.ownerId || user.role === "ADMIN") return true;
  const purchase = await db.purchase.findFirst({ where: { appId: app.id, userId: user.id, status: "PAID" }, select: { id: true } });
  return Boolean(purchase);
}

export function serializeApp(
  app: App & {
    category?: { slug: string } | null;
    tags?: { slug: string }[];
    screenshots?: { url: string }[];
    links?: ExternalLink[];
  },
  base: string,
) {
  return {
    id: app.id,
    slug: app.slug,
    url: `${base}/apps/${app.slug}`,
    status: app.status,
    name: app.name,
    tagline: app.tagline,
    description: app.description,
    category: app.category?.slug ?? null,
    tags: app.tags?.map((t) => t.slug) ?? [],
    platforms: app.platforms,
    builtWith: app.builtWith,
    pricingModel: app.pricingModel,
    price: app.priceCents / 100,
    currency: app.currency,
    priceNote: app.priceNote,
    priceLabel: priceLabel(app),
    github: app.githubOwner ? `${app.githubOwner}/${app.githubRepo}` : null,
    githubPrivate: app.githubPrivate,
    pwaUrl: app.pwaUrl,
    websiteUrl: app.websiteUrl,
    links: app.links?.map(serializeLink) ?? [],
    iconUrl: app.iconUrl,
    screenshots: app.screenshots?.map((s) => s.url) ?? [],
    license: app.license,
    downloads: app.downloadCount,
    rating: { average: Number(app.ratingAvg.toFixed(2)), count: app.ratingCount },
    lastSyncedAt: app.lastSyncedAt,
    health: { checkedAt: app.healthCheckedAt, failingDays: app.healthFailures, hiddenByCheck: app.healthHidden, error: app.healthError },
    syncError: app.syncError,
    rejectionReason: app.rejectionReason,
    createdAt: app.createdAt,
    updatedAt: app.updatedAt,
  };
}
