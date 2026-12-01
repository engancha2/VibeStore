import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { createSession, getCurrentUser, uniqueUsername } from "@/lib/auth";
import { PROVIDERS, callbackUrl, exchangeCode, isProvider, type OAuthProfile } from "@/lib/oauth";
import { encrypt } from "@/lib/crypto";
import { getBaseUrl } from "@/lib/url";
import { getSiteSettings } from "@/lib/settings";
import { notifyAdmins } from "@/lib/notify";
import { flashUrl, safeNext } from "@/lib/utils";

const OAUTH_COOKIE = "vs_oauth";

export async function GET(req: Request, ctx: { params: Promise<{ provider: string }> }) {
  const { provider } = await ctx.params;
  if (!isProvider(provider)) redirect("/login");
  const url = new URL(req.url);
  const jar = await cookies();
  const raw = jar.get(OAUTH_COOKIE)?.value ?? "";
  jar.delete(OAUTH_COOKIE);
  const [state, cookieProvider, intent, nextB64] = raw.split(".");
  const next = safeNext(nextB64 ? Buffer.from(nextB64, "base64url").toString() : null, "/dashboard");

  if (url.searchParams.get("error")) redirect(flashUrl("/login", "error", "Has cancelado el acceso"));
  if (!state || state !== url.searchParams.get("state") || cookieProvider !== provider) {
    redirect(flashUrl("/login", "error", "La sesión de acceso ha caducado. Inténtalo de nuevo."));
  }

  const code = url.searchParams.get("code") ?? "";
  let profile: OAuthProfile;
  let token: { accessToken: string; scope: string };
  try {
    token = await exchangeCode(provider, code, callbackUrl(await getBaseUrl(), provider));
    profile = await PROVIDERS[provider].fetchProfile(token.accessToken);
  } catch (e) {
    console.error("[oauth]", e);
    redirect(flashUrl("/login", "error", `No se pudo completar el acceso con ${provider}`));
  }

  const current = await getCurrentUser();
  const accountData = {
    login: profile.login,
    accessToken: provider === "github" ? encrypt(token.accessToken) : null,
    scope: token.scope,
  };

  const existing = await db.account.findUnique({
    where: { provider_providerAccountId: { provider, providerAccountId: profile.id } },
    include: { user: true },
  });

  let user: User | null = null;
  if (existing) {
    if (current && current.id !== existing.userId) {
      redirect(flashUrl("/dashboard/profile", "error", "Esa cuenta ya está vinculada a otro usuario"));
    }
    await db.account.update({ where: { id: existing.id }, data: accountData });
    user = existing.user;
  } else {
    if (current) user = current;
    else if (profile.email && profile.emailVerified) {
      user = await db.user.findUnique({ where: { email: profile.email.toLowerCase() } });
    }
    if (!user) {
      const site = await getSiteSettings();
      if (!site.allowRegistration) redirect(flashUrl("/login", "error", "El registro está cerrado"));
      // Si aún no hay administrador (instalación nueva configurada por .env), el primero en entrar lo es
      const isFirst = (await db.user.count({ where: { role: "ADMIN" } })) === 0;
      user = await db.user.create({
        data: {
          email: profile.email && profile.emailVerified ? profile.email.toLowerCase() : null,
          emailVerified: profile.emailVerified ? new Date() : null,
          username: await uniqueUsername(profile.login ?? profile.email?.split("@")[0] ?? profile.name ?? "dev"),
          name: profile.name,
          avatarUrl: profile.avatarUrl,
          role: isFirst ? "ADMIN" : "USER",
        },
      });
      await notifyAdmins(`👋 Nuevo usuario vía ${provider}: @${user.username}`);
    }
    await db.account.create({ data: { ...accountData, provider, providerAccountId: profile.id, userId: user.id } });
  }

  if (user.banned) redirect(flashUrl("/login", "error", "Esta cuenta está suspendida"));

  const updates: Record<string, unknown> = {};
  if (provider === "github" && profile.login) updates.githubLogin = profile.login;
  if (!user.avatarUrl && profile.avatarUrl) updates.avatarUrl = profile.avatarUrl;
  if (Object.keys(updates).length) await db.user.update({ where: { id: user.id }, data: updates });

  if (!current) await createSession(user.id);
  if (intent === "repo") redirect(flashUrl(next, "ok", "GitHub conectado con acceso a repos privados"));
  redirect(current ? flashUrl(next, "ok", `Cuenta de ${provider === "github" ? "GitHub" : "Google"} vinculada`) : next);
}
