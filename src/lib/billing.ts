import "server-only";
import type Stripe from "stripe";
import type { Plan, Subscription, User } from "@prisma/client";
import { db } from "./db";
import { getStripe } from "./stripe";
import { getSiteSettings } from "./settings";

export const GRACE_DAYS = 30;
export const DELETE_AFTER_DAYS = 90;
const DAY = 86400_000;
export const GB = BigInt(1024 ** 3);

const DEFAULT_PLANS = [
  { name: "Básico", description: "Para empezar a publicar sin GitHub", priceCents: 500, storageBytes: 10n * GB, maxFileBytes: 2n * GB, order: 0 },
  { name: "Pro", description: "Para estudios y apps grandes", priceCents: 1000, storageBytes: 500n * GB, maxFileBytes: 5n * GB, order: 1 },
];

/** Crea los planes por defecto la primera vez (si el admin los borra luego, no se recrean) */
export async function ensureDefaultPlans() {
  const seeded = await db.setting.findUnique({ where: { key: "plans:seeded" } });
  if (seeded) return;
  if ((await db.plan.count()) === 0) await db.plan.createMany({ data: DEFAULT_PLANS });
  await db.setting.create({ data: { key: "plans:seeded", value: "1" } });
}

export async function getPlans(onlyActive = true) {
  await ensureDefaultPlans();
  return db.plan.findMany({ where: onlyActive ? { active: true } : {}, orderBy: [{ order: "asc" }, { priceCents: "asc" }] });
}

export type PlanState = {
  sub: (Subscription & { plan: Plan }) | null;
  /** puede subir archivos */
  active: boolean;
  /** el plan venció pero las descargas siguen disponibles */
  inGrace: boolean;
  lapsedAt: Date | null;
  graceEndsAt: Date | null;
  deleteAt: Date | null;
  usedBytes: bigint;
  quotaBytes: bigint;
  maxFileBytes: bigint;
  unlimited: boolean;
};

function isActive(sub: Subscription | null): boolean {
  if (!sub) return false;
  if (sub.status !== "active" && sub.status !== "trialing") return false;
  // Stripe nos avisa por webhook; dev/manual caducan por fecha
  if (sub.provider !== "stripe" && sub.currentPeriodEnd && sub.currentPeriodEnd < new Date()) return false;
  return true;
}

export function lapseDate(sub: Subscription | null): Date | null {
  if (!sub || isActive(sub)) return null;
  return sub.lapsedAt ?? sub.currentPeriodEnd ?? sub.updatedAt;
}

export async function usedBytes(userId: string): Promise<bigint> {
  const agg = await db.storedFile.aggregate({ where: { userId }, _sum: { size: true } });
  return agg._sum.size ?? 0n;
}

export async function getPlanState(user: Pick<User, "id" | "role">): Promise<PlanState> {
  const [sub, used] = await Promise.all([
    db.subscription.findUnique({ where: { userId: user.id }, include: { plan: true } }),
    usedBytes(user.id),
  ]);
  const unlimited = user.role === "ADMIN";
  const active = unlimited || isActive(sub);
  const lapsedAt = unlimited ? null : lapseDate(sub);
  const graceEndsAt = lapsedAt ? new Date(lapsedAt.getTime() + GRACE_DAYS * DAY) : null;
  const deleteAt = lapsedAt ? new Date(lapsedAt.getTime() + DELETE_AFTER_DAYS * DAY) : null;
  return {
    sub,
    active,
    inGrace: !active && !!graceEndsAt && graceEndsAt > new Date(),
    lapsedAt,
    graceEndsAt,
    deleteAt,
    usedBytes: used,
    quotaBytes: unlimited ? BigInt(Number.MAX_SAFE_INTEGER) : sub && isActive(sub) ? sub.plan.storageBytes : 0n,
    maxFileBytes: unlimited ? 50n * GB : sub && isActive(sub) ? sub.plan.maxFileBytes : 0n,
    unlimited,
  };
}

/** ¿Se pueden servir los binarios subidos por este usuario? (plan activo o en periodo de gracia) */
export async function canServeStoredFiles(ownerId: string): Promise<boolean> {
  const owner = await db.user.findUnique({ where: { id: ownerId }, select: { id: true, role: true } });
  if (!owner) return false;
  const s = await getPlanState(owner);
  return s.active || s.inGrace;
}

export function formatGB(bytes: bigint | number): string {
  const n = Number(bytes) / 1024 ** 3;
  if (n >= 1000) return `${(n / 1024).toFixed(n % 1024 === 0 ? 0 : 1)} TB`;
  if (n >= 1) return `${Number.isInteger(n) ? n : n.toFixed(1)} GB`;
  return `${(Number(bytes) / 1024 ** 2).toFixed(0)} MB`;
}

/* ───────────────────── Stripe ───────────────────── */

/** Producto + precio mensual en Stripe para el plan (se crea uno nuevo si cambia el importe) */
export async function ensureStripePrice(stripe: Stripe, plan: Plan): Promise<string> {
  const key = `${plan.priceCents}-${plan.currency}`;
  if (plan.stripePriceId && plan.stripePriceKey === key) return plan.stripePriceId;
  const site = await getSiteSettings();
  let productId = plan.stripeProductId;
  if (!productId) {
    const product = await stripe.products.create({ name: `${site.name} · Plan ${plan.name}`, metadata: { planId: plan.id } });
    productId = product.id;
  }
  const price = await stripe.prices.create({
    product: productId,
    currency: plan.currency,
    unit_amount: plan.priceCents,
    recurring: { interval: "month" },
    metadata: { planId: plan.id },
  });
  await db.plan.update({ where: { id: plan.id }, data: { stripeProductId: productId, stripePriceId: price.id, stripePriceKey: key } });
  return price.id;
}

export async function ensureStripeCustomer(stripe: Stripe, user: User): Promise<string> {
  if (user.stripeCustomerId) return user.stripeCustomerId;
  const customer = await stripe.customers.create({
    email: user.email ?? undefined,
    name: user.name ?? user.username,
    metadata: { userId: user.id },
  });
  await db.user.update({ where: { id: user.id }, data: { stripeCustomerId: customer.id } });
  return customer.id;
}

function periodEnd(sub: Stripe.Subscription): Date | null {
  const legacy = (sub as unknown as { current_period_end?: number }).current_period_end;
  const fromItem = sub.items?.data?.[0]?.current_period_end;
  const ts = legacy ?? fromItem;
  return ts ? new Date(ts * 1000) : null;
}

/** Sincroniza nuestra suscripción con la de Stripe (webhooks y retorno del checkout) */
export async function upsertFromStripe(sub: Stripe.Subscription) {
  const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  let userId: string | undefined = sub.metadata?.userId;
  if (!userId) userId = (await db.user.findFirst({ where: { stripeCustomerId: customerId }, select: { id: true } }))?.id;
  if (!userId) return;

  const priceId = sub.items?.data?.[0]?.price?.id;
  let planId = sub.metadata?.planId;
  if (priceId) {
    const byPrice = await db.plan.findFirst({ where: { stripePriceId: priceId }, select: { id: true } });
    if (byPrice) planId = byPrice.id;
  }
  if (!planId) return;

  const existing = await db.subscription.findUnique({ where: { userId } });
  // Una suscripción antigua cancelada no debe pisar una nueva activa
  if (existing?.stripeSubscriptionId && existing.stripeSubscriptionId !== sub.id && existing.status === "active" && sub.status !== "active") return;

  const active = sub.status === "active" || sub.status === "trialing";
  const data = {
    planId,
    status: sub.status,
    provider: "stripe",
    stripeSubscriptionId: sub.id,
    currentPeriodEnd: periodEnd(sub),
    cancelAtPeriodEnd: Boolean(sub.cancel_at_period_end),
    lapsedAt: active ? null : existing?.lapsedAt ?? new Date(),
  };
  await db.subscription.upsert({ where: { userId }, create: { userId, ...data }, update: data });
  await db.user.update({ where: { id: userId }, data: { stripeCustomerId: customerId } });
  if (active) await restoreBillingHiddenApps(userId);
}

/** Vuelve a publicar las apps que se ocultaron por impago cuando el usuario renueva */
export async function restoreBillingHiddenApps(userId: string) {
  await db.app.updateMany({ where: { ownerId: userId, billingHidden: true }, data: { status: "PUBLISHED", billingHidden: false } });
  await db.subscription.updateMany({ where: { userId }, data: { lapsedAt: null } });
}
