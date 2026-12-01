import "server-only";
import { getIntegration } from "./settings";

export type OAuthProviderId = "github" | "google";

export type OAuthProfile = {
  id: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
  avatarUrl: string | null;
  login: string | null;
};

type ProviderConfig = {
  authorizeUrl: string;
  tokenUrl: string;
  scope: (intent: string) => string;
  extraParams?: Record<string, string>;
  fetchProfile: (accessToken: string) => Promise<OAuthProfile>;
};

const GITHUB_LOGIN_SCOPE = "read:user user:email";
/** Para apps de pago en repos privados: lectura de repos privados */
const GITHUB_REPO_SCOPE = "read:user user:email repo";

export const PROVIDERS: Record<OAuthProviderId, ProviderConfig> = {
  github: {
    authorizeUrl: "https://github.com/login/oauth/authorize",
    tokenUrl: "https://github.com/login/oauth/access_token",
    scope: (intent) => (intent === "repo" ? GITHUB_REPO_SCOPE : GITHUB_LOGIN_SCOPE),
    extraParams: { allow_signup: "true" },
    async fetchProfile(token) {
      const headers = { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "User-Agent": "vibecoderstore" };
      const user = await fetch("https://api.github.com/user", { headers }).then((r) => r.json());
      let email: string | null = null;
      let verified = false;
      try {
        const emails = (await fetch("https://api.github.com/user/emails", { headers }).then((r) => r.json())) as {
          email: string;
          primary: boolean;
          verified: boolean;
        }[];
        const primary = Array.isArray(emails) ? emails.find((e) => e.primary) ?? emails[0] : null;
        if (primary) {
          email = primary.email;
          verified = primary.verified;
        }
      } catch {
        // sin permiso de emails
      }
      return {
        id: String(user.id),
        email: email ?? user.email ?? null,
        emailVerified: verified,
        name: user.name ?? user.login ?? null,
        avatarUrl: user.avatar_url ?? null,
        login: user.login ?? null,
      };
    },
  },
  google: {
    authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: "https://oauth2.googleapis.com/token",
    scope: () => "openid email profile",
    extraParams: { prompt: "select_account" },
    async fetchProfile(token) {
      const u = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
        headers: { Authorization: `Bearer ${token}` },
      }).then((r) => r.json());
      return {
        id: String(u.sub),
        email: u.email ?? null,
        emailVerified: Boolean(u.email_verified),
        name: u.name ?? null,
        avatarUrl: u.picture ?? null,
        login: null,
      };
    },
  },
};

export function isProvider(p: string): p is OAuthProviderId {
  return p === "github" || p === "google";
}

export async function getProviderCredentials(provider: OAuthProviderId) {
  const integration = await getIntegration(provider);
  if (!integration.active) return null;
  return { clientId: integration.values.clientId, clientSecret: integration.values.clientSecret };
}

export function callbackUrl(base: string, provider: OAuthProviderId) {
  return `${base}/auth/${provider}/callback`;
}

export async function exchangeCode(provider: OAuthProviderId, code: string, redirectUri: string) {
  const creds = await getProviderCredentials(provider);
  if (!creds) throw new Error("Proveedor no configurado");
  const res = await fetch(PROVIDERS[provider].tokenUrl, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      code,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  const data = (await res.json()) as { access_token?: string; scope?: string; error?: string; error_description?: string };
  if (!data.access_token) throw new Error(data.error_description ?? data.error ?? "No se pudo obtener el token");
  return { accessToken: data.access_token, scope: data.scope ?? "" };
}
