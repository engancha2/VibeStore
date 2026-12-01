"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { createSession, destroySession, isValidUsername, uniqueUsername } from "@/lib/auth";
import { hashPassword, randomToken, sha256, verifyPassword } from "@/lib/crypto";
import { getSiteSettings, saveSiteSettings } from "@/lib/settings";
import { DEFAULT_CATEGORIES } from "@/lib/constants";
import { sendMagicLinkEmail, sendPasswordResetEmail, emailEnabled } from "@/lib/email";
import { getBaseUrl } from "@/lib/url";
import { rateLimit } from "@/lib/api";
import { notifyAdmins } from "@/lib/notify";
import { flashUrl, safeNext, str } from "@/lib/utils";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function clientKey(prefix: string) {
  const h = await headers();
  return `${prefix}:${h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? "local"}`;
}

/** Primer arranque: crea la cuenta de administrador y las categorías por defecto */
export async function setupAction(form: FormData) {
  if ((await db.user.count({ where: { role: "ADMIN" } })) > 0) redirect("/login");
  const email = str(form, "email").toLowerCase();
  const username = str(form, "username").toLowerCase();
  const password = str(form, "password");
  const siteName = str(form, "siteName");
  if (!EMAIL_RE.test(email)) redirect(flashUrl("/setup", "error", "Email no válido"));
  if (!isValidUsername(username)) redirect(flashUrl("/setup", "error", "Usuario no válido (3-32 caracteres: minúsculas, números y guiones)"));
  if (password.length < 10) redirect(flashUrl("/setup", "error", "La contraseña debe tener al menos 10 caracteres"));

  const user = await db.user.create({
    data: { email, username, name: username, passwordHash: await hashPassword(password), role: "ADMIN", emailVerified: new Date() },
  });
  if ((await db.category.count()) === 0) {
    await db.category.createMany({ data: DEFAULT_CATEGORIES.map((c, order) => ({ ...c, order })) });
  }
  if (siteName) await saveSiteSettings({ name: siteName });
  await createSession(user.id);
  redirect(flashUrl("/admin/integrations", "ok", "¡Tienda creada! Ahora conecta tus integraciones."));
}

export async function loginAction(form: FormData) {
  const next = safeNext(str(form, "next"), "/dashboard");
  const back = `/login?next=${encodeURIComponent(next)}`;
  if (!rateLimit(await clientKey("login"), 10, 15 * 60_000)) redirect(flashUrl(back, "error", "Demasiados intentos. Espera unos minutos."));
  const id = str(form, "email").toLowerCase();
  const password = str(form, "password");
  const user = await db.user.findFirst({ where: { OR: [{ email: id }, { username: id }] } });
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    redirect(flashUrl(back, "error", "Email o contraseña incorrectos"));
  }
  if (user.banned) redirect(flashUrl(back, "error", "Esta cuenta está suspendida"));
  await createSession(user.id);
  redirect(next);
}

export async function registerAction(form: FormData) {
  const site = await getSiteSettings();
  if (!site.allowRegistration) redirect(flashUrl("/register", "error", "El registro está cerrado"));
  if (!rateLimit(await clientKey("register"), 5, 60 * 60_000)) redirect(flashUrl("/register", "error", "Demasiados registros desde esta red"));
  const email = str(form, "email").toLowerCase();
  const username = str(form, "username").toLowerCase();
  const password = str(form, "password");
  if (!EMAIL_RE.test(email)) redirect(flashUrl("/register", "error", "Email no válido"));
  if (!isValidUsername(username)) redirect(flashUrl("/register", "error", "Usuario no válido (3-32 caracteres: minúsculas, números y guiones)"));
  if (password.length < 8) redirect(flashUrl("/register", "error", "La contraseña debe tener al menos 8 caracteres"));
  if (await db.user.findFirst({ where: { OR: [{ email }, { username }] } })) {
    redirect(flashUrl("/register", "error", "Ese email o usuario ya existe"));
  }
  const user = await db.user.create({
    data: { email, username, name: username, passwordHash: await hashPassword(password) },
  });
  await notifyAdmins(`👋 Nuevo usuario: @${user.username}`);
  await createSession(user.id);
  redirect(flashUrl("/dashboard", "ok", "¡Bienvenido! Ya puedes subir tu primera app."));
}

export async function logoutAction() {
  await destroySession();
  redirect("/");
}

/** Enlace mágico por email (requiere Resend) */
export async function magicLinkAction(form: FormData) {
  const next = safeNext(str(form, "next"), "/dashboard");
  const back = `/login?next=${encodeURIComponent(next)}`;
  const email = str(form, "email").toLowerCase();
  if (!EMAIL_RE.test(email)) redirect(flashUrl(back, "error", "Email no válido"));
  if (!(await emailEnabled())) redirect(flashUrl(back, "error", "El acceso por email no está disponible"));
  if (!rateLimit(`magic:${email}`, 3, 15 * 60_000) || !rateLimit(await clientKey("magic"), 10, 15 * 60_000)) {
    redirect(flashUrl(back, "error", "Ya te hemos enviado un enlace. Revisa tu correo."));
  }
  const site = await getSiteSettings();
  const exists = await db.user.findUnique({ where: { email } });
  if (exists || site.allowRegistration) {
    const token = randomToken(32);
    await db.verificationToken.create({
      data: { id: sha256(token), email, type: "magic", expiresAt: new Date(Date.now() + 15 * 60_000) },
    });
    const url = `${await getBaseUrl()}/auth/magic?token=${token}&next=${encodeURIComponent(next)}`;
    await sendMagicLinkEmail(email, url);
  }
  redirect(flashUrl(back, "ok", "Si el email es válido, te hemos enviado un enlace para entrar. Caduca en 15 minutos."));
}

export async function consumeMagicLinkAction(form: FormData) {
  const token = str(form, "token");
  const next = safeNext(str(form, "next"), "/dashboard");
  const vt = await db.verificationToken.findUnique({ where: { id: sha256(token) } });
  if (!vt || vt.type !== "magic" || vt.expiresAt < new Date()) {
    redirect(flashUrl("/login", "error", "El enlace no es válido o ha caducado"));
  }
  await db.verificationToken.delete({ where: { id: vt.id } });

  let user = await db.user.findUnique({ where: { email: vt.email } });
  if (!user) {
    const site = await getSiteSettings();
    if (!site.allowRegistration) redirect(flashUrl("/login", "error", "El registro está cerrado"));
    user = await db.user.create({
      data: { email: vt.email, emailVerified: new Date(), username: await uniqueUsername(vt.email.split("@")[0]) },
    });
    await notifyAdmins(`👋 Nuevo usuario: @${user.username}`);
  } else if (!user.emailVerified) {
    user = await db.user.update({ where: { id: user.id }, data: { emailVerified: new Date() } });
  }
  if (user.banned) redirect(flashUrl("/login", "error", "Esta cuenta está suspendida"));
  await createSession(user.id);
  redirect(next);
}

export async function forgotPasswordAction(form: FormData) {
  const email = str(form, "email").toLowerCase();
  if (!(await emailEnabled())) redirect(flashUrl("/forgot", "error", "La recuperación por email no está configurada. Contacta con el administrador."));
  if (!rateLimit(`reset:${email}`, 3, 60 * 60_000)) redirect(flashUrl("/forgot", "ok", "Revisa tu correo."));
  const user = await db.user.findUnique({ where: { email } });
  if (user) {
    const token = randomToken(32);
    await db.verificationToken.create({
      data: { id: sha256(token), email, type: "reset", expiresAt: new Date(Date.now() + 60 * 60_000) },
    });
    await sendPasswordResetEmail(email, `${await getBaseUrl()}/reset?token=${token}`);
  }
  redirect(flashUrl("/forgot", "ok", "Si existe una cuenta con ese email, te hemos enviado un enlace."));
}

export async function resetPasswordAction(form: FormData) {
  const token = str(form, "token");
  const password = str(form, "password");
  const back = `/reset?token=${encodeURIComponent(token)}`;
  if (password.length < 8) redirect(flashUrl(back, "error", "La contraseña debe tener al menos 8 caracteres"));
  const vt = await db.verificationToken.findUnique({ where: { id: sha256(token) } });
  if (!vt || vt.type !== "reset" || vt.expiresAt < new Date()) redirect(flashUrl("/forgot", "error", "El enlace ha caducado. Pide otro."));
  const user = await db.user.findUnique({ where: { email: vt.email } });
  await db.verificationToken.delete({ where: { id: vt.id } });
  if (!user) redirect("/forgot");
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(password), emailVerified: user.emailVerified ?? new Date() } });
  await db.session.deleteMany({ where: { userId: user.id } });
  await createSession(user.id);
  redirect(flashUrl("/dashboard", "ok", "Contraseña actualizada"));
}
