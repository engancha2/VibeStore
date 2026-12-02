"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { canDownload, recomputeRating } from "@/lib/apps";
import { devPurchasesAllowed, getStripe } from "@/lib/stripe";
import { getSiteSettings } from "@/lib/settings";
import { getBaseUrl } from "@/lib/url";
import { sendNewReviewEmail, sendReportEmail } from "@/lib/email";
import { notifyAdmins } from "@/lib/notify";
import { rateLimit } from "@/lib/api";
import { AUTO_HIDE_THRESHOLD, REPORT_REASON_IDS, reportReasonLabel, SERIOUS_REASONS } from "@/lib/reports";
import { flashUrl, str } from "@/lib/utils";

/** Denunciar una app (malware, estafa…). Varias denuncias graves de usuarios distintos la ocultan hasta revisión. */
export async function reportAppAction(appId: string, form: FormData) {
  const app = await db.app.findUnique({ where: { id: appId } });
  if (!app) redirect("/apps");
  const back = `/apps/${app.slug}`;
  const user = await requireUser(`${back}#denunciar`);
  if (user.id === app.ownerId) redirect(flashUrl(back, "error", "No puedes denunciar tu propia app"));
  if (!rateLimit(`report:${user.id}`, 10, 3600_000)) redirect(flashUrl(back, "error", "Has enviado muchas denuncias seguidas. Espera un rato."));

  const reason = str(form, "reason");
  const details = str(form, "details").slice(0, 2000);
  if (!REPORT_REASON_IDS.includes(reason)) redirect(flashUrl(`${back}#denunciar`, "error", "Elige el motivo de la denuncia"));
  if (reason === "other" && details.length < 10) redirect(flashUrl(`${back}#denunciar`, "error", "Cuéntanos qué pasa (mín. 10 caracteres)"));

  const existing = await db.report.findFirst({ where: { appId, userId: user.id, status: "open" } });
  if (existing) await db.report.update({ where: { id: existing.id }, data: { reason, details, createdAt: new Date() } });
  else await db.report.create({ data: { appId, userId: user.id, reason, details } });

  const serious = SERIOUS_REASONS.includes(reason);
  let autoHidden = false;
  if (serious && app.status === "PUBLISHED") {
    const reporters = await db.report.groupBy({
      by: ["userId"],
      where: { appId, status: "open", reason: { in: SERIOUS_REASONS }, userId: { not: null } },
    });
    if (reporters.length >= AUTO_HIDE_THRESHOLD) {
      await db.app.update({
        where: { id: appId },
        data: {
          status: "HIDDEN",
          rejectionReason: "Oculta automáticamente por varias denuncias de malware o estafa. Un administrador la está revisando.",
        },
      });
      autoHidden = true;
      revalidatePath("/");
    }
  }

  const base = await getBaseUrl();
  const label = reportReasonLabel(reason);
  await notifyAdmins(
    `🚩 Denuncia (${label}) de **${app.name}** por @${user.username}${autoHidden ? " — **app ocultada automáticamente**" : ""}${
      details ? `: ${details.slice(0, 300)}` : ""
    }\n${base}/admin/reports`,
  );
  if (serious) {
    const admins = await db.user.findMany({ where: { role: "ADMIN", banned: false }, select: { email: true } });
    for (const a of admins) {
      if (!a.email) continue;
      await sendReportEmail(a.email, app.name, label, details, autoHidden, `${base}/admin/reports`).catch(() => null);
    }
  }
  // Si se acaba de ocultar, la ficha ya no es visible para quien denuncia
  redirect(flashUrl(autoHidden ? "/apps" : back, "ok", "Gracias. Hemos recibido tu denuncia y la revisaremos."));
}

export async function submitReviewAction(appId: string, form: FormData) {
  const app = await db.app.findUnique({ where: { id: appId }, include: { owner: true } });
  if (!app || app.status !== "PUBLISHED") redirect("/apps");
  const path = `/apps/${app.slug}`;
  const user = await requireUser(path);
  if (user.id === app.ownerId) redirect(flashUrl(path, "error", "No puedes reseñar tu propia app"));
  if (!(await canDownload(app, user))) redirect(flashUrl(path, "error", "Compra la app para poder reseñarla"));

  const rating = Number(str(form, "rating"));
  const body = str(form, "body").slice(0, 4000);
  const title = str(form, "title").slice(0, 120) || null;
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) redirect(flashUrl(`${path}#resenas`, "error", "Elige de 1 a 5 estrellas"));
  if (body.length < 10) redirect(flashUrl(`${path}#resenas`, "error", "Cuéntanos un poco más (mín. 10 caracteres)"));

  const latest = await db.release.findFirst({ where: { appId }, orderBy: { publishedAt: "desc" }, select: { tag: true } });
  const existing = await db.review.findUnique({ where: { appId_userId: { appId, userId: user.id } } });
  await db.review.upsert({
    where: { appId_userId: { appId, userId: user.id } },
    create: { appId, userId: user.id, rating, title, body, version: latest?.tag },
    update: { rating, title, body, version: latest?.tag },
  });
  await recomputeRating(appId);
  if (!existing && app.owner.email) {
    await sendNewReviewEmail(app.owner.email, app.name, rating, body, `${await getBaseUrl()}${path}#resenas`);
  }
  revalidatePath(path);
  redirect(flashUrl(`${path}#resenas`, "ok", existing ? "Reseña actualizada" : "¡Gracias por tu reseña!"));
}

export async function deleteMyReviewAction(appId: string) {
  const user = await requireUser();
  const app = await db.app.findUniqueOrThrow({ where: { id: appId } });
  await db.review.deleteMany({ where: { appId, userId: user.id } });
  await recomputeRating(appId);
  redirect(flashUrl(`/apps/${app.slug}#resenas`, "ok", "Reseña eliminada"));
}

export async function replyReviewAction(reviewId: string, form: FormData) {
  const user = await requireUser();
  const review = await db.review.findUnique({ where: { id: reviewId }, include: { app: true } });
  if (!review) redirect("/dashboard");
  const path = `/apps/${review.app.slug}#resenas`;
  if (review.app.ownerId !== user.id && user.role !== "ADMIN") redirect(flashUrl(path, "error", "Solo el autor puede responder"));
  const reply = str(form, "reply").slice(0, 2000);
  await db.review.update({ where: { id: reviewId }, data: { reply: reply || null, repliedAt: reply ? new Date() : null } });
  redirect(flashUrl(path, "ok", reply ? "Respuesta publicada" : "Respuesta eliminada"));
}

/** Compra: Stripe Checkout (con Connect si el dev lo tiene) o compra simulada en desarrollo */
export async function checkoutAction(appId: string) {
  const app = await db.app.findUnique({ where: { id: appId }, include: { owner: true } });
  if (!app || app.status !== "PUBLISHED") redirect("/apps");
  const path = `/apps/${app.slug}`;
  const user = await requireUser(path);
  if (app.priceCents <= 0) redirect(path);
  if (await canDownload(app, user)) redirect(flashUrl(path, "ok", "Ya tienes esta app"));

  const stripe = await getStripe();
  if (!stripe) {
    if (await devPurchasesAllowed()) {
      await db.purchase.create({
        data: {
          appId,
          userId: user.id,
          amountCents: app.priceCents,
          feeCents: Math.round((app.priceCents * (await getSiteSettings()).platformFeePercent) / 100),
          currency: app.currency,
          status: "PAID",
          provider: "dev",
        },
      });
      redirect(flashUrl(path, "ok", "Compra simulada (modo desarrollo, Stripe no está configurado)"));
    }
    redirect(flashUrl(path, "error", "Los pagos no están disponibles ahora mismo"));
  }

  const site = await getSiteSettings();
  const base = await getBaseUrl();
  const fee = Math.round((app.priceCents * site.platformFeePercent) / 100);
  const connected = app.owner.stripeAccountId && app.owner.stripeChargesEnabled ? app.owner.stripeAccountId : null;
  const icon = app.iconUrl ? (app.iconUrl.startsWith("/") ? `${base}${app.iconUrl}` : app.iconUrl) : null;

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    customer_email: user.email ?? undefined,
    client_reference_id: user.id,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: app.currency,
          unit_amount: app.priceCents,
          product_data: {
            name: app.name,
            description: app.tagline,
            ...(icon?.startsWith("https://") ? { images: [icon] } : {}),
          },
        },
      },
    ],
    metadata: { appId: app.id, userId: user.id },
    payment_intent_data: {
      metadata: { appId: app.id, userId: user.id },
      ...(connected ? { application_fee_amount: fee, transfer_data: { destination: connected } } : {}),
    },
    success_url: `${base}${path}?ok=${encodeURIComponent("¡Compra completada! Ya puedes descargarla.")}`,
    cancel_url: `${base}${path}`,
  });

  await db.purchase.create({
    data: {
      appId,
      userId: user.id,
      amountCents: app.priceCents,
      feeCents: fee,
      currency: app.currency,
      status: "PENDING",
      stripeSessionId: session.id,
    },
  });
  redirect(session.url!);
}
