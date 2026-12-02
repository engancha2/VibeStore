"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { runHealthChecks } from "@/lib/health";
import { recomputeRating } from "@/lib/apps";
import { deleteAppStoredFiles } from "@/lib/uploads";
import { configureCors, getStorage, testBucket } from "@/lib/s3";
import { GB, restoreBillingHiddenApps } from "@/lib/billing";
import { runMaintenance } from "@/lib/maintenance";
import { INTEGRATIONS, getIntegration, saveIntegration, saveSiteSettings, type IntegrationId } from "@/lib/settings";
import { sendAppReviewedEmail, sendTestEmail } from "@/lib/email";
import { notifyAdmins } from "@/lib/notify";
import { getStripe, isTestKey } from "@/lib/stripe";
import { gh } from "@/lib/github";
import { getBaseUrl } from "@/lib/url";
import { flashUrl, safeNext, slugify, str } from "@/lib/utils";

/* ───────────── Integraciones ───────────── */

export async function saveIntegrationAction(id: IntegrationId, form: FormData) {
  await requireAdmin();
  const def = INTEGRATIONS.find((i) => i.id === id);
  if (!def) redirect("/admin/integrations");
  const values: Record<string, string> = {};
  for (const f of def.fields) values[f.key] = str(form, f.key);
  await saveIntegration(id, form.get("enabled") === "on", values);
  revalidatePath("/", "layout");
  redirect(flashUrl(`/admin/integrations#${id}`, "ok", `${def.name} guardado`));
}

export async function resetIntegrationAction(id: IntegrationId) {
  await requireAdmin();
  await db.setting.deleteMany({ where: { key: `integration:${id}` } });
  revalidatePath("/", "layout");
  redirect(flashUrl(`/admin/integrations#${id}`, "ok", "Configuración borrada"));
}

export async function testIntegrationAction(id: IntegrationId) {
  const admin = await requireAdmin();
  const back = `/admin/integrations#${id}`;
  const integration = await getIntegration(id);
  if (!integration.configured) redirect(flashUrl(safeNext(back, "/admin"),"error", "Completa los campos obligatorios primero"));
  let result: { ok: boolean; message: string };

  switch (id) {
    case "resend": {
      if (!admin.email) {
        result = { ok: false, message: "Tu cuenta de admin no tiene email" };
        break;
      }
      const r = await sendTestEmail(admin.email);
      result = r.ok ? { ok: true, message: `Email de prueba enviado a ${admin.email}` } : { ok: false, message: r.error ?? "Error" };
      break;
    }
    case "stripe": {
      try {
        const stripe = await getStripe();
        if (!stripe) throw new Error("Activa la integración primero");
        const balance = await stripe.balance.retrieve();
        const mode = isTestKey(integration.values.secretKey) ? "modo TEST" : "modo LIVE";
        result = { ok: true, message: `Conectado a Stripe (${mode}). Divisas: ${balance.available.map((b) => b.currency.toUpperCase()).join(", ") || "—"}` };
      } catch (e) {
        result = { ok: false, message: (e as Error).message };
      }
      break;
    }
    case "discord": {
      const r = await notifyAdmins("✅ Prueba de integración: los avisos de la tienda llegarán aquí.");
      result = r.ok ? { ok: true, message: "Mensaje enviado a Discord" } : { ok: false, message: r.error ?? "Error" };
      break;
    }
    case "storage": {
      const storage = await getStorage();
      if (!storage) {
        result = { ok: false, message: "Activa la integración primero" };
        break;
      }
      const test = await testBucket(storage);
      if (!test.ok) {
        result = test;
        break;
      }
      const base = await getBaseUrl();
      const origins = Array.from(new Set([base, ...(process.env.NODE_ENV !== "production" ? ["http://localhost:3000", "http://localhost:3001"] : [])]));
      const cors = await configureCors(storage, origins);
      result = { ok: cors.ok, message: `${test.message}. ${cors.message}` };
      break;
    }
    case "github": {
      const res = await gh("/rate_limit", integration.values.serverToken || null);
      const data = res.ok ? ((await res.json()) as { rate: { limit: number; remaining: number } }) : null;
      result = data
        ? {
            ok: true,
            message: `API de GitHub accesible. Límite: ${data.rate.remaining}/${data.rate.limit} peticiones/hora${
              integration.values.serverToken ? " (con token de servidor)" : " (sin token: añade uno para más margen)"
            }. Prueba el login para validar el OAuth.`,
          }
        : { ok: false, message: `GitHub respondió ${res.status}. Revisa el token de servidor.` };
      break;
    }
    default:
      result = { ok: true, message: "Configuración guardada. Pruébalo usando la función en la web." };
  }
  redirect(flashUrl(safeNext(back, "/admin"),result.ok ? "ok" : "error", result.message));
}

/* ───────────── Ajustes del sitio ───────────── */

export async function saveSiteSettingsAction(form: FormData) {
  await requireAdmin();
  const fee = Number(str(form, "platformFeePercent").replace(",", "."));
  if (!Number.isFinite(fee) || fee < 0 || fee > 90) redirect(flashUrl("/admin/settings", "error", "Comisión no válida (0-90%)"));
  const currency = str(form, "currency").toLowerCase();
  if (!/^[a-z]{3}$/.test(currency)) redirect(flashUrl("/admin/settings", "error", "Divisa no válida (código ISO de 3 letras)"));
  await saveSiteSettings({
    name: str(form, "name").slice(0, 40) || "VibeCoder Store",
    tagline: str(form, "tagline").slice(0, 80),
    description: str(form, "description").slice(0, 300),
    announcement: str(form, "announcement").slice(0, 200),
    requireApproval: form.get("requireApproval") === "on",
    allowRegistration: form.get("allowRegistration") === "on",
    platformFeePercent: fee,
    currency,
  });
  revalidatePath("/", "layout");
  redirect(flashUrl("/admin/settings", "ok", "Ajustes guardados"));
}

export async function createCategoryAction(form: FormData) {
  await requireAdmin();
  const name = str(form, "name");
  const slug = slugify(str(form, "slug") || name);
  if (!name || !slug) redirect(flashUrl("/admin/settings#categorias", "error", "Nombre obligatorio"));
  if (await db.category.findUnique({ where: { slug } })) redirect(flashUrl("/admin/settings#categorias", "error", "Ya existe esa categoría"));
  const max = await db.category.aggregate({ _max: { order: true } });
  await db.category.create({ data: { name, slug, emoji: str(form, "emoji") || null, order: (max._max.order ?? 0) + 1 } });
  redirect(flashUrl("/admin/settings#categorias", "ok", "Categoría creada"));
}

export async function updateCategoryAction(id: string, form: FormData) {
  await requireAdmin();
  await db.category.update({
    where: { id },
    data: { name: str(form, "name"), emoji: str(form, "emoji") || null, order: Number(str(form, "order")) || 0 },
  });
  redirect(flashUrl("/admin/settings#categorias", "ok", "Categoría actualizada"));
}

export async function deleteCategoryAction(id: string) {
  await requireAdmin();
  await db.category.delete({ where: { id } });
  redirect(flashUrl("/admin/settings#categorias", "ok", "Categoría eliminada (sus apps quedan sin categoría)"));
}

/* ───────────── Moderación de apps ───────────── */

async function emailOwner(appId: string, approved: boolean, reason: string | null) {
  const app = await db.app.findUnique({ where: { id: appId }, include: { owner: true } });
  if (!app?.owner.email) return;
  const base = await getBaseUrl();
  await sendAppReviewedEmail(app.owner.email, app.name, approved, reason, approved ? `${base}/apps/${app.slug}` : `${base}/dashboard/apps/${app.id}`);
}

export async function approveAppAction(appId: string, back: string) {
  await requireAdmin();
  const app = await db.app.update({
    where: { id: appId },
    data: { status: "PUBLISHED", rejectionReason: null },
  });
  if (!app.publishedAt) await db.app.update({ where: { id: appId }, data: { publishedAt: new Date() } });
  await emailOwner(appId, true, null);
  revalidatePath("/");
  redirect(flashUrl(safeNext(back, "/admin"),"ok", `«${app.name}» publicada`));
}

export async function rejectAppAction(appId: string, back: string, form: FormData) {
  await requireAdmin();
  const reason = str(form, "reason").slice(0, 500) || "No cumple las normas de la tienda";
  const app = await db.app.update({ where: { id: appId }, data: { status: "REJECTED", rejectionReason: reason } });
  await emailOwner(appId, false, reason);
  revalidatePath("/");
  redirect(flashUrl(safeNext(back, "/admin"),"ok", `«${app.name}» rechazada`));
}

export async function hideAppAction(appId: string, back: string) {
  await requireAdmin();
  const app = await db.app.update({ where: { id: appId }, data: { status: "HIDDEN" } });
  revalidatePath("/");
  redirect(flashUrl(safeNext(back, "/admin"),"ok", `«${app.name}» oculta del catálogo`));
}

/* ───────────── Denuncias ───────────── */

export async function setReportStatusAction(reportId: string, status: "resolved" | "dismissed", back: string) {
  await requireAdmin();
  await db.report.update({ where: { id: reportId }, data: { status, resolvedAt: new Date() } });
  redirect(flashUrl(safeNext(back, "/admin/reports"), "ok", status === "resolved" ? "Denuncia resuelta" : "Denuncia descartada"));
}

/** Oculta la app denunciada y cierra sus denuncias abiertas */
export async function hideReportedAppAction(appId: string, back: string) {
  await requireAdmin();
  const app = await db.app.update({
    where: { id: appId },
    data: { status: "HIDDEN", rejectionReason: "Ocultada por el equipo de la tienda tras revisar las denuncias recibidas." },
  });
  await db.report.updateMany({
    where: { appId, status: "open" },
    data: { status: "resolved", resolution: "App ocultada", resolvedAt: new Date() },
  });
  revalidatePath("/");
  redirect(flashUrl(safeNext(back, "/admin/reports"), "ok", `«${app.name}» ocultada y denuncias cerradas`));
}

/** La app es legítima: se vuelve a publicar y se descartan sus denuncias abiertas */
export async function restoreReportedAppAction(appId: string, back: string) {
  await requireAdmin();
  const app = await db.app.update({
    where: { id: appId },
    data: { status: "PUBLISHED", rejectionReason: null },
  });
  if (!app.publishedAt) await db.app.update({ where: { id: appId }, data: { publishedAt: new Date() } });
  await db.report.updateMany({
    where: { appId, status: "open" },
    data: { status: "dismissed", resolution: "Revisada: la app es correcta", resolvedAt: new Date() },
  });
  revalidatePath("/");
  redirect(flashUrl(safeNext(back, "/admin/reports"), "ok", `«${app.name}» publicada de nuevo y denuncias descartadas`));
}

export async function toggleFeaturedAction(appId: string, back: string) {
  await requireAdmin();
  const app = await db.app.findUniqueOrThrow({ where: { id: appId } });
  await db.app.update({ where: { id: appId }, data: { featured: !app.featured } });
  revalidatePath("/");
  redirect(flashUrl(safeNext(back, "/admin"),"ok", app.featured ? "Ya no es destacada" : "Marcada como destacada"));
}

export async function adminDeleteAppAction(appId: string, back: string) {
  await requireAdmin();
  const sold = await db.purchase.count({ where: { appId, status: "PAID" } });
  if (sold > 0) redirect(flashUrl(safeNext(back, "/admin"),"error", "Tiene ventas: ocúltala en lugar de borrarla"));
  await deleteAppStoredFiles(appId);
  await db.app.delete({ where: { id: appId } });
  revalidatePath("/");
  redirect(flashUrl(safeNext(back, "/admin"),"ok", "App eliminada"));
}

/* ───────────── Usuarios ───────────── */

export async function setRoleAction(userId: string, role: "USER" | "ADMIN", back: string) {
  const admin = await requireAdmin();
  if (userId === admin.id && role !== "ADMIN") redirect(flashUrl(safeNext(back, "/admin"),"error", "No puedes quitarte el rol de admin a ti mismo"));
  await db.user.update({ where: { id: userId }, data: { role } });
  redirect(flashUrl(safeNext(back, "/admin"),"ok", "Rol actualizado"));
}

export async function toggleBanAction(userId: string, back: string) {
  const admin = await requireAdmin();
  if (userId === admin.id) redirect(flashUrl(safeNext(back, "/admin"),"error", "No puedes suspenderte a ti mismo"));
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  await db.user.update({ where: { id: userId }, data: { banned: !user.banned } });
  if (!user.banned) {
    await db.session.deleteMany({ where: { userId } });
    await db.apiKey.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
  }
  revalidatePath("/");
  redirect(flashUrl(safeNext(back, "/admin"),"ok", user.banned ? `@${user.username} reactivado` : `@${user.username} suspendido (sesiones y API keys revocadas)`));
}

/* ───────────── Planes de almacenamiento ───────────── */

const PLANS = "/admin/plans";

export async function savePlanAction(planId: string | null, form: FormData) {
  await requireAdmin();
  const name = str(form, "name").slice(0, 40);
  const price = Number(str(form, "price").replace(",", "."));
  const storageGB = Number(str(form, "storageGB").replace(",", "."));
  const maxFileGB = Number(str(form, "maxFileGB").replace(",", "."));
  if (!name) redirect(flashUrl(PLANS, "error", "El plan necesita un nombre"));
  if (!Number.isFinite(price) || price < 0.5) redirect(flashUrl(PLANS, "error", "Precio no válido (mínimo 0,50)"));
  if (!Number.isFinite(storageGB) || storageGB <= 0 || !Number.isFinite(maxFileGB) || maxFileGB <= 0) {
    redirect(flashUrl(PLANS, "error", "Almacenamiento y tamaño máximo deben ser mayores que 0"));
  }
  if (maxFileGB > 5) redirect(flashUrl(PLANS, "error", "El tamaño máximo por archivo es 5 GB (límite de una subida S3)"));
  const data = {
    name,
    description: str(form, "description").slice(0, 120) || null,
    priceCents: Math.round(price * 100),
    storageBytes: BigInt(Math.round(storageGB * 1024)) * (GB / 1024n),
    maxFileBytes: BigInt(Math.round(maxFileGB * 1024)) * (GB / 1024n),
    active: form.get("active") === "on",
    order: Number(str(form, "order")) || 0,
  };
  if (planId) await db.plan.update({ where: { id: planId }, data });
  else await db.plan.create({ data: { ...data, active: true } });
  redirect(flashUrl(PLANS, "ok", planId ? `Plan ${name} actualizado` : `Plan ${name} creado`));
}

export async function deletePlanAction(planId: string) {
  await requireAdmin();
  const subs = await db.subscription.count({ where: { planId } });
  if (subs > 0) {
    await db.plan.update({ where: { id: planId }, data: { active: false } });
    redirect(flashUrl(PLANS, "ok", "El plan tiene suscriptores: se ha desactivado (ya no se puede contratar)"));
  }
  await db.plan.delete({ where: { id: planId } });
  redirect(flashUrl(PLANS, "ok", "Plan eliminado"));
}

/** Regala o asigna un plan sin pasar por Stripe */
export async function assignPlanAction(form: FormData) {
  await requireAdmin();
  const username = str(form, "username").replace(/^@/, "").toLowerCase();
  const planId = str(form, "planId");
  const months = Number(str(form, "months")) || 0;
  const user = await db.user.findUnique({ where: { username } });
  if (!user) redirect(flashUrl(PLANS, "error", `No existe @${username}`));
  const existing = await db.subscription.findUnique({ where: { userId: user.id } });
  if (existing?.provider === "stripe" && (existing.status === "active" || existing.status === "trialing")) {
    redirect(flashUrl(PLANS, "error", `@${username} ya paga una suscripción en Stripe. Cancélala antes desde Stripe.`));
  }
  const data = {
    planId,
    status: "active",
    provider: "manual",
    stripeSubscriptionId: null,
    currentPeriodEnd: months > 0 ? new Date(Date.now() + months * 30 * 86400_000) : null,
    cancelAtPeriodEnd: false,
    lapsedAt: null,
  };
  await db.subscription.upsert({ where: { userId: user.id }, create: { userId: user.id, ...data }, update: data });
  await restoreBillingHiddenApps(user.id);
  redirect(flashUrl(PLANS, "ok", `Plan asignado a @${username}${months ? ` durante ${months} mes(es)` : " sin caducidad"}`));
}

export async function cancelSubscriptionAction(subscriptionId: string) {
  await requireAdmin();
  const sub = await db.subscription.findUniqueOrThrow({ where: { id: subscriptionId }, include: { user: true } });
  if (sub.provider === "stripe" && sub.stripeSubscriptionId) {
    const stripe = await getStripe();
    if (stripe) await stripe.subscriptions.cancel(sub.stripeSubscriptionId).catch(() => null);
  }
  await db.subscription.update({ where: { id: sub.id }, data: { status: "canceled", lapsedAt: new Date() } });
  redirect(flashUrl(PLANS, "ok", `Suscripción de @${sub.user.username} cancelada (30 días de gracia)`));
}

export async function runMaintenanceAction() {
  await requireAdmin();
  const r = await runMaintenance();
  redirect(
    flashUrl(
      PLANS,
      "ok",
      `Mantenimiento hecho: ${r.abandoned} subidas abandonadas borradas, ${r.hiddenApps} apps ocultadas, ${r.deletedFiles} archivos borrados, ${r.restoredUsers} usuarios restaurados.`,
    ),
  );
}

/** Lanza ya la comprobación de descargas de todas las apps publicadas */
export async function runHealthChecksAction() {
  await requireAdmin();
  const r = await runHealthChecks({ force: true });
  revalidatePath("/");
  redirect(
    flashUrl(
      "/admin/apps?status=ALL",
      "ok",
      r
        ? `Comprobación hecha: ${r.checked} apps revisadas, ${r.failing} con descargas caídas, ${r.hidden} ocultadas, ${r.restored} republicadas.`
        : "Comprobación hecha.",
    ),
  );
}

/* ───────────── Reseñas ───────────── */

export async function toggleReviewHiddenAction(reviewId: string, back: string) {
  await requireAdmin();
  const review = await db.review.findUniqueOrThrow({ where: { id: reviewId } });
  await db.review.update({ where: { id: reviewId }, data: { hidden: !review.hidden } });
  await recomputeRating(review.appId);
  redirect(flashUrl(safeNext(back, "/admin"),"ok", review.hidden ? "Reseña visible" : "Reseña oculta"));
}

export async function deleteReviewAction(reviewId: string, back: string) {
  await requireAdmin();
  const review = await db.review.delete({ where: { id: reviewId } });
  await recomputeRating(review.appId);
  redirect(flashUrl(safeNext(back, "/admin"),"ok", "Reseña eliminada"));
}
