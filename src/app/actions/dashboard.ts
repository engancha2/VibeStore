"use server";

import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { requireUser, isValidUsername } from "@/lib/auth";
import { AppError, AppPatchSchema, saveApp, submitApp, zodMessage, type AppPatch } from "@/lib/apps";
import { syncAppFromGitHub } from "@/lib/sync";
import { saveImageFromFile, UploadError } from "@/lib/storage";
import { createApiKey } from "@/lib/api";
import { deleteAppStoredFiles } from "@/lib/uploads";
import { hashPassword, verifyPassword } from "@/lib/crypto";
import { getStripe } from "@/lib/stripe";
import { getBaseUrl } from "@/lib/url";
import { MAX_SCREENSHOTS } from "@/lib/constants";
import { FREE_ONLY_MESSAGE, LinkInputSchema, MAX_LINKS } from "@/lib/links";
import { flashUrl, isHttpUrl, str } from "@/lib/utils";

async function ownedApp(appId: string, user: User) {
  const app = await db.app.findUnique({ where: { id: appId } });
  if (!app || (app.ownerId !== user.id && user.role !== "ADMIN")) notFound();
  return app;
}

function parsePrice(raw: string): number | undefined {
  if (!raw) return 0;
  const n = Number(raw.replace(",", "."));
  return Number.isFinite(n) ? n : undefined;
}

function formToPatch(form: FormData, full: boolean): Record<string, unknown> {
  const out: Record<string, unknown> = {
    name: str(form, "name"),
    tagline: str(form, "tagline"),
    github: str(form, "github"),
    pwaUrl: str(form, "pwaUrl"),
    category: str(form, "category"),
    price: parsePrice(str(form, "price")),
    ...(str(form, "pricingModel") ? { pricingModel: str(form, "pricingModel") } : {}),
    ...(form.has("priceNote") ? { priceNote: str(form, "priceNote") } : {}),
  };
  if (full) {
    Object.assign(out, {
      description: str(form, "description"),
      websiteUrl: str(form, "websiteUrl"),
      license: str(form, "license"),
      iconUrl: str(form, "iconUrl"),
      platforms: form.getAll("platforms").map(String),
      builtWith: form.getAll("builtWith").map(String),
      tags: str(form, "tags")
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
    });
    const slug = str(form, "slug");
    if (slug) out.slug = slug;
    const accent = str(form, "accentColor");
    if (/^#[0-9a-f]{6}$/i.test(accent)) out.accentColor = accent;
  } else {
    out.builtWith = form.getAll("builtWith").map(String);
  }
  return out;
}

/** Asistente «Subir una app»: crea la ficha completa (con icono, capturas, enlaces y precio) y opcionalmente la publica */
export async function createAppWizardAction(form: FormData): Promise<{ error: string } | undefined> {
  const user = await requireUser("/dashboard/apps/new");
  const platforms = form.getAll("linkPlatform").map(String);
  const labels = form.getAll("linkLabel").map(String);
  const links = form
    .getAll("linkUrl")
    .map((u, i) => ({ platform: platforms[i], url: String(u).trim(), label: labels[i]?.trim() || undefined }))
    .filter((l) => l.url);
  const raw: Record<string, unknown> = {
    name: str(form, "name"),
    tagline: str(form, "tagline"),
    description: str(form, "description"),
    category: str(form, "category"),
    github: str(form, "github"),
    pwaUrl: str(form, "pwaUrl"),
    websiteUrl: str(form, "websiteUrl"),
    license: str(form, "license"),
    platforms: form.getAll("platforms").map(String),
    builtWith: form.getAll("builtWith").map(String),
    tags: str(form, "tags")
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean),
    pricingModel: str(form, "pricingModel") || "free",
    price: parsePrice(str(form, "price")),
    priceNote: str(form, "priceNote"),
    links,
  };
  const check = AppPatchSchema.safeParse(raw);
  if (!check.success) return { error: zodMessage(check.error) };
  if (!check.data.name || !check.data.tagline) return { error: "Nombre y descripción corta son obligatorios" };

  // Imágenes: solo después de validar el resto, para no dejar archivos huérfanos
  const screenshots = form.getAll("screenshots").filter((f): f is File => typeof f !== "string" && f.size > 0);
  if (screenshots.length > MAX_SCREENSHOTS) return { error: `Máximo ${MAX_SCREENSHOTS} capturas` };
  const patch: AppPatch = { ...check.data };
  try {
    const icon = await saveImageFromFile(form.get("iconFile") as File | null);
    if (icon) patch.iconUrl = icon;
    const urls: string[] = [];
    for (const f of screenshots) {
      const saved = await saveImageFromFile(f);
      if (saved) urls.push(saved);
    }
    if (urls.length) patch.screenshots = urls;
  } catch (e) {
    if (e instanceof UploadError) return { error: e.message };
    throw e;
  }

  let app;
  try {
    app = await saveApp(user, patch);
  } catch (e) {
    if (e instanceof AppError) return { error: e.message };
    throw e;
  }

  const notes: string[] = [];
  if (patch.github) {
    try {
      const r = await syncAppFromGitHub(app.id);
      notes.push(`GitHub sincronizado: ${r.releases} releases, ${r.assets} binarios.`);
    } catch (e) {
      notes.push(`No se pudo sincronizar GitHub: ${(e as Error).message}`);
    }
  }
  const back = `/dashboard/apps/${app.id}${str(form, "wantsUpload") ? "#subir" : ""}`;

  let tone: "ok" | "error" = "ok";
  let msg = "App guardada como borrador.";
  if (str(form, "intent") === "publish") {
    try {
      const published = await submitApp(await db.app.findUniqueOrThrow({ where: { id: app.id } }), user);
      msg = published.status === "PUBLISHED" ? "¡App publicada!" : "App enviada a revisión.";
      revalidatePath("/");
    } catch (e) {
      if (!(e instanceof AppError)) throw e;
      tone = "error";
      msg = `La app se ha guardado como borrador, pero aún no se puede publicar: ${e.message}`;
    }
  }
  redirect(flashUrl(back, tone, [msg, ...notes].join(" ")));
}

export async function updateAppAction(appId: string, form: FormData) {
  const user = await requireUser();
  const app = await ownedApp(appId, user);
  const back = `/dashboard/apps/${appId}`;
  const raw = formToPatch(form, true);
  try {
    const icon = await saveImageFromFile(form.get("iconFile") as File | null);
    if (icon) raw.iconUrl = icon;
  } catch (e) {
    if (e instanceof UploadError) redirect(flashUrl(back, "error", `Icono: ${e.message}`));
    throw e;
  }
  const parsed = AppPatchSchema.safeParse(raw);
  if (!parsed.success) redirect(flashUrl(back, "error", zodMessage(parsed.error)));
  try {
    await saveApp(user, parsed.data as AppPatch, app);
  } catch (e) {
    if (e instanceof AppError) redirect(flashUrl(back, "error", e.message));
    throw e;
  }
  revalidatePath(`/apps/${app.slug}`);
  redirect(flashUrl(back, "ok", "Cambios guardados"));
}

export async function addScreenshotsAction(appId: string, form: FormData) {
  const user = await requireUser();
  const app = await ownedApp(appId, user);
  const back = `/dashboard/apps/${appId}#capturas`;
  const count = await db.screenshot.count({ where: { appId } });
  const files = form.getAll("files").filter((f): f is File => typeof f !== "string" && f.size > 0);
  const url = str(form, "url");
  const urls: string[] = [];
  try {
    for (const f of files) {
      const saved = await saveImageFromFile(f);
      if (saved) urls.push(saved);
    }
  } catch (e) {
    if (e instanceof UploadError) redirect(flashUrl(back, "error", e.message));
    throw e;
  }
  if (url) {
    if (!isHttpUrl(url)) redirect(flashUrl(back, "error", "URL de imagen no válida"));
    urls.push(url);
  }
  if (!urls.length) redirect(flashUrl(back, "error", "Selecciona al menos una imagen"));
  if (count + urls.length > MAX_SCREENSHOTS) redirect(flashUrl(back, "error", `Máximo ${MAX_SCREENSHOTS} capturas`));
  await db.screenshot.createMany({ data: urls.map((u, i) => ({ appId, url: u, order: count + i })) });
  revalidatePath(`/apps/${app.slug}`);
  redirect(flashUrl(back, "ok", `${urls.length} captura(s) añadida(s)`));
}

export async function deleteScreenshotAction(appId: string, screenshotId: string) {
  const user = await requireUser();
  await ownedApp(appId, user);
  await db.screenshot.deleteMany({ where: { id: screenshotId, appId } });
  redirect(flashUrl(`/dashboard/apps/${appId}#capturas`, "ok", "Captura eliminada"));
}

export async function addLinkAction(appId: string, form: FormData) {
  const user = await requireUser();
  const app = await ownedApp(appId, user);
  const back = `/dashboard/apps/${appId}#enlaces`;
  if (app.priceCents > 0) redirect(flashUrl(back, "error", FREE_ONLY_MESSAGE));
  const parsed = LinkInputSchema.safeParse({ platform: str(form, "platform"), url: str(form, "url"), label: str(form, "label") || undefined });
  if (!parsed.success) redirect(flashUrl(back, "error", parsed.error.issues.map((i) => i.message).join(". ")));
  const existing = await db.externalLink.findMany({ where: { appId }, orderBy: { order: "asc" } });
  if (existing.length >= MAX_LINKS) redirect(flashUrl(back, "error", `Máximo ${MAX_LINKS} enlaces por app`));
  const { platform, url, label } = parsed.data;
  if (existing.some((l) => l.platform === platform && l.url === url)) redirect(flashUrl(back, "error", "Ese enlace ya está añadido"));
  await db.externalLink.create({ data: { appId, platform, url, label: label || null, order: existing.length } });
  if (!app.platforms.includes(platform)) await db.app.update({ where: { id: appId }, data: { platforms: [...app.platforms, platform] } });
  revalidatePath(`/apps/${app.slug}`);
  redirect(flashUrl(back, "ok", "Enlace añadido"));
}

export async function deleteLinkAction(appId: string, linkId: string) {
  const user = await requireUser();
  const app = await ownedApp(appId, user);
  await db.externalLink.deleteMany({ where: { id: linkId, appId } });
  revalidatePath(`/apps/${app.slug}`);
  redirect(flashUrl(`/dashboard/apps/${appId}#enlaces`, "ok", "Enlace eliminado"));
}

export async function syncAppAction(appId: string) {
  const user = await requireUser();
  const app = await ownedApp(appId, user);
  const back = `/dashboard/apps/${appId}#releases`;
  let msg: string;
  try {
    const r = await syncAppFromGitHub(appId);
    msg = `Sincronizado: ${r.releases} releases, ${r.assets} binarios${r.manifest ? ", ficha actualizada desde vibecoderstore.json" : ""}.${
      r.warnings.length ? ` Avisos: ${r.warnings.join(" ")}` : ""
    }`;
  } catch (e) {
    redirect(flashUrl(back, "error", (e as Error).message));
  }
  revalidatePath(`/apps/${app.slug}`);
  redirect(flashUrl(back, "ok", msg));
}

export async function submitAppAction(appId: string) {
  const user = await requireUser();
  const app = await ownedApp(appId, user);
  const back = `/dashboard/apps/${appId}`;
  let status: string;
  try {
    status = (await submitApp(app, user)).status;
  } catch (e) {
    if (e instanceof AppError) redirect(flashUrl(back, "error", e.message));
    throw e;
  }
  revalidatePath("/");
  redirect(flashUrl(back, "ok", status === "PUBLISHED" ? "¡Tu app ya está publicada! 🎉" : "Enviada a revisión. Te avisaremos cuando se apruebe."));
}

export async function unpublishAppAction(appId: string) {
  const user = await requireUser();
  await ownedApp(appId, user);
  await db.app.update({ where: { id: appId }, data: { status: "DRAFT" } });
  revalidatePath("/");
  redirect(flashUrl(`/dashboard/apps/${appId}`, "ok", "La app ya no es pública (borrador)"));
}

export async function deleteAppAction(appId: string) {
  const user = await requireUser();
  await ownedApp(appId, user);
  const sold = await db.purchase.count({ where: { appId, status: "PAID" } });
  if (sold > 0) {
    redirect(flashUrl(`/dashboard/apps/${appId}`, "error", "Esta app tiene compras: no se puede borrar (los compradores perderían el acceso). Despublícala."));
  }
  await deleteAppStoredFiles(appId);
  await db.app.delete({ where: { id: appId } });
  revalidatePath("/");
  redirect(flashUrl("/dashboard", "ok", "App eliminada"));
}

/* ───────────── API keys ───────────── */

export type KeyState = { token?: string; error?: string };

export async function createApiKeyAction(_prev: KeyState, form: FormData): Promise<KeyState> {
  const user = await requireUser("/dashboard/keys");
  const active = await db.apiKey.count({ where: { userId: user.id, revokedAt: null } });
  if (active >= 10) return { error: "Máximo 10 keys activas. Revoca alguna." };
  const { token } = await createApiKey(user.id, str(form, "name").slice(0, 40));
  revalidatePath("/dashboard/keys");
  return { token };
}

export async function revokeApiKeyAction(keyId: string) {
  const user = await requireUser();
  await db.apiKey.updateMany({ where: { id: keyId, userId: user.id }, data: { revokedAt: new Date() } });
  redirect(flashUrl("/dashboard/keys", "ok", "Key revocada"));
}

/* ───────────── Perfil ───────────── */

export async function updateProfileAction(form: FormData) {
  const user = await requireUser("/dashboard/profile");
  const back = "/dashboard/profile";
  const username = str(form, "username").toLowerCase();
  const website = str(form, "website");
  const xHandle = str(form, "xHandle").replace(/^@/, "").replace(/^https?:\/\/(x|twitter)\.com\//, "");
  if (!isValidUsername(username)) redirect(flashUrl(back, "error", "Usuario no válido"));
  if (username !== user.username && (await db.user.findUnique({ where: { username } }))) {
    redirect(flashUrl(back, "error", "Ese usuario ya está cogido"));
  }
  if (website && !isHttpUrl(website)) redirect(flashUrl(back, "error", "La web debe empezar por https://"));
  if (xHandle && !/^\w{1,15}$/.test(xHandle)) redirect(flashUrl(back, "error", "Usuario de X no válido"));
  let avatarUrl = user.avatarUrl;
  try {
    avatarUrl = (await saveImageFromFile(form.get("avatar") as File | null)) ?? avatarUrl;
  } catch (e) {
    if (e instanceof UploadError) redirect(flashUrl(back, "error", e.message));
    throw e;
  }
  await db.user.update({
    where: { id: user.id },
    data: {
      username,
      name: str(form, "name").slice(0, 60) || null,
      bio: str(form, "bio").slice(0, 2000) || null,
      website: website || null,
      xHandle: xHandle || null,
      avatarUrl,
    },
  });
  redirect(flashUrl(back, "ok", "Perfil actualizado"));
}

export async function changePasswordAction(form: FormData) {
  const user = await requireUser("/dashboard/profile");
  const back = "/dashboard/profile";
  const current = str(form, "current");
  const next = str(form, "password");
  if (user.passwordHash && !(await verifyPassword(current, user.passwordHash))) redirect(flashUrl(back, "error", "La contraseña actual no es correcta"));
  if (next.length < 8) redirect(flashUrl(back, "error", "La nueva contraseña debe tener al menos 8 caracteres"));
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(next) } });
  redirect(flashUrl(back, "ok", "Contraseña actualizada"));
}

export async function unlinkAccountAction(provider: string) {
  const user = await requireUser("/dashboard/profile");
  const accounts = await db.account.count({ where: { userId: user.id } });
  if (!user.passwordHash && accounts <= 1) {
    redirect(flashUrl("/dashboard/profile", "error", "Pon una contraseña antes de desvincular tu único método de acceso"));
  }
  await db.account.deleteMany({ where: { userId: user.id, provider } });
  redirect(flashUrl("/dashboard/profile", "ok", "Cuenta desvinculada"));
}

/* ───────────── Cobros (Stripe Connect) ───────────── */

export async function stripeConnectAction() {
  const user = await requireUser("/dashboard/payouts");
  const stripe = await getStripe();
  if (!stripe) redirect(flashUrl("/dashboard/payouts", "error", "Los pagos no están configurados en la tienda"));
  const base = await getBaseUrl();
  let accountId = user.stripeAccountId;
  if (!accountId) {
    const account = await stripe.accounts.create({
      type: "express",
      email: user.email ?? undefined,
      capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
      business_profile: { url: `${base}/u/${user.username}` },
      metadata: { userId: user.id },
    });
    accountId = account.id;
    await db.user.update({ where: { id: user.id }, data: { stripeAccountId: accountId } });
  }
  const link = await stripe.accountLinks.create({
    account: accountId,
    type: "account_onboarding",
    refresh_url: `${base}/dashboard/payouts`,
    return_url: `${base}/dashboard/payouts?ok=${encodeURIComponent("Datos de cobro actualizados")}`,
  });
  redirect(link.url);
}

export async function stripeDashboardAction() {
  const user = await requireUser("/dashboard/payouts");
  const stripe = await getStripe();
  if (!stripe || !user.stripeAccountId) redirect("/dashboard/payouts");
  const link = await stripe.accounts.createLoginLink(user.stripeAccountId);
  redirect(link.url);
}
