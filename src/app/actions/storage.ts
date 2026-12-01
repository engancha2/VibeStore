"use server";

import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { devPurchasesAllowed, getStripe } from "@/lib/stripe";
import { ensureStripeCustomer, ensureStripePrice, formatGB, getPlanState, restoreBillingHiddenApps } from "@/lib/billing";
import {
  completeUpload,
  createUploadTicket,
  createUploadedRelease,
  deleteStoredFiles,
  deleteUploadedRelease,
  UploadQuotaError,
  type ReleaseFileInput,
} from "@/lib/uploads";
import { getBaseUrl } from "@/lib/url";
import { notifyAdmins } from "@/lib/notify";
import { flashUrl } from "@/lib/utils";

const BACK = "/dashboard/storage";

/* ───────────── Suscripción ───────────── */

export async function subscribeAction(planId: string) {
  const user = await requireUser(BACK);
  const plan = await db.plan.findUnique({ where: { id: planId } });
  if (!plan || !plan.active) redirect(flashUrl(BACK, "error", "Plan no disponible"));
  const state = await getPlanState(user);
  if (state.usedBytes > plan.storageBytes) {
    redirect(flashUrl(BACK, "error", `Usas ${formatGB(state.usedBytes)} y el plan ${plan.name} solo tiene ${formatGB(plan.storageBytes)}. Borra archivos antes.`));
  }

  const stripe = await getStripe();
  if (!stripe) {
    if (await devPurchasesAllowed()) {
      const data = {
        planId: plan.id,
        status: "active",
        provider: "dev",
        stripeSubscriptionId: null,
        currentPeriodEnd: new Date(Date.now() + 30 * 86400_000),
        cancelAtPeriodEnd: false,
        lapsedAt: null,
      };
      await db.subscription.upsert({ where: { userId: user.id }, create: { userId: user.id, ...data }, update: data });
      await restoreBillingHiddenApps(user.id);
      redirect(flashUrl(BACK, "ok", `Plan ${plan.name} activado (simulado: Stripe no está configurado en desarrollo)`));
    }
    redirect(flashUrl(BACK, "error", "Los pagos no están disponibles ahora mismo"));
  }

  const priceId = await ensureStripePrice(stripe, plan);
  const current = state.sub;

  // Ya tiene una suscripción de Stripe al día: cambio de plan con prorrateo
  if (current?.provider === "stripe" && current.stripeSubscriptionId && state.active && !state.unlimited) {
    if (current.planId === plan.id) redirect(flashUrl(BACK, "ok", "Ya tienes este plan"));
    const sub = await stripe.subscriptions.retrieve(current.stripeSubscriptionId);
    await stripe.subscriptions.update(sub.id, {
      items: [{ id: sub.items.data[0].id, price: priceId }],
      proration_behavior: "create_prorations",
      cancel_at_period_end: false,
      metadata: { userId: user.id, planId: plan.id },
    });
    await db.subscription.update({ where: { userId: user.id }, data: { planId: plan.id, cancelAtPeriodEnd: false } });
    redirect(flashUrl(BACK, "ok", `Cambiado al plan ${plan.name}. La diferencia se prorratea en tu próxima factura.`));
  }

  const base = await getBaseUrl();
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: await ensureStripeCustomer(stripe, user),
    client_reference_id: user.id,
    line_items: [{ price: priceId, quantity: 1 }],
    subscription_data: { metadata: { userId: user.id, planId: plan.id } },
    metadata: { userId: user.id, planId: plan.id, kind: "storage" },
    success_url: `${base}${BACK}?checkout={CHECKOUT_SESSION_ID}`,
    cancel_url: `${base}${BACK}`,
  });
  redirect(session.url!);
}

export async function billingPortalAction() {
  const user = await requireUser(BACK);
  const stripe = await getStripe();
  if (!stripe || !user.stripeCustomerId) redirect(flashUrl(BACK, "error", "No hay facturación de Stripe asociada a tu cuenta"));
  const portal = await stripe.billingPortal.sessions.create({ customer: user.stripeCustomerId, return_url: `${await getBaseUrl()}${BACK}` });
  redirect(portal.url);
}

/** Cancelar planes simulados (dev) o manuales. Los de Stripe se gestionan en el portal de facturación. */
export async function cancelLocalSubscriptionAction() {
  const user = await requireUser(BACK);
  const sub = await db.subscription.findUnique({ where: { userId: user.id } });
  if (!sub || sub.provider === "stripe") redirect(BACK);
  await db.subscription.update({ where: { id: sub.id }, data: { status: "canceled", lapsedAt: new Date() } });
  redirect(flashUrl(BACK, "ok", "Plan cancelado. Tus descargas seguirán disponibles 30 días."));
}

export async function deleteFileAction(fileId: string) {
  const user = await requireUser(BACK);
  const file = await db.storedFile.findUnique({ where: { id: fileId }, include: { asset: { include: { release: true } } } });
  if (!file || file.userId !== user.id) notFound();
  await deleteStoredFiles([file.id]);
  // si la versión se queda sin archivos, la quitamos
  if (file.asset) await db.release.deleteMany({ where: { id: file.asset.releaseId, assets: { none: {} } } });
  redirect(flashUrl(BACK, "ok", `${file.name} eliminado`));
}

/* ───────────── Subida de versiones desde la web ───────────── */

async function ownedApp(appId: string, user: User) {
  const app = await db.app.findUnique({ where: { id: appId } });
  if (!app || (app.ownerId !== user.id && user.role !== "ADMIN")) return null;
  return app;
}

type Result<T> = ({ ok: true } & T) | { ok: false; error: string };

export async function requestUploadAction(
  appId: string,
  file: { name: string; size: number; type: string },
): Promise<Result<{ fileId: string; url: string }>> {
  const user = await requireUser();
  if (!(await ownedApp(appId, user))) return { ok: false, error: "App no encontrada" };
  try {
    const { file: f, uploadUrl } = await createUploadTicket(user, { name: file.name, size: file.size, contentType: file.type });
    return { ok: true, fileId: f.id, url: uploadUrl };
  } catch (e) {
    if (e instanceof UploadQuotaError) return { ok: false, error: e.message };
    throw e;
  }
}

export async function completeUploadAction(fileId: string): Promise<Result<object>> {
  const user = await requireUser();
  try {
    await completeUpload(user, fileId);
    return { ok: true };
  } catch (e) {
    if (e instanceof UploadQuotaError) return { ok: false, error: e.message };
    throw e;
  }
}

/** Descarta una subida que falló a mitad (libera la cuota reservada) */
export async function abortUploadAction(fileId: string) {
  const user = await requireUser();
  const file = await db.storedFile.findUnique({ where: { id: fileId } });
  if (file && file.userId === user.id && file.status === "pending") await deleteStoredFiles([file.id]);
}

export async function createReleaseAction(
  appId: string,
  input: { tag: string; name: string; notes: string; prerelease: boolean; files: ReleaseFileInput[] },
): Promise<Result<{ tag: string }>> {
  const user = await requireUser();
  const app = await ownedApp(appId, user);
  if (!app) return { ok: false, error: "App no encontrada" };
  try {
    const release = await createUploadedRelease(user, app, input);
    revalidatePath(`/apps/${app.slug}`);
    revalidatePath(`/dashboard/apps/${app.id}`);
    if (app.status === "PUBLISHED") await notifyAdmins(`📦 Nueva versión subida: **${app.name}** ${release.tag} (@${user.username})`);
    return { ok: true, tag: release.tag };
  } catch (e) {
    if (e instanceof UploadQuotaError) return { ok: false, error: e.message };
    throw e;
  }
}

export async function deleteUploadedReleaseAction(appId: string, releaseId: string) {
  const user = await requireUser();
  const app = await ownedApp(appId, user);
  if (!app) notFound();
  const release = await db.release.findUnique({ where: { id: releaseId } });
  if (!release || release.appId !== app.id) notFound();
  await deleteUploadedRelease(releaseId);
  revalidatePath(`/apps/${app.slug}`);
  redirect(flashUrl(`/dashboard/apps/${app.id}#releases`, "ok", `Versión ${release.tag} eliminada`));
}
