import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { PROVIDERS, callbackUrl, getProviderCredentials, isProvider } from "@/lib/oauth";
import { randomToken } from "@/lib/crypto";
import { getBaseUrl, isSecureContext } from "@/lib/url";
import { flashUrl, safeNext } from "@/lib/utils";

const OAUTH_COOKIE = "vs_oauth";

/** Inicia el login/vinculación con GitHub o Google */
export async function GET(req: Request, ctx: { params: Promise<{ provider: string }> }) {
  const { provider } = await ctx.params;
  if (!isProvider(provider)) redirect("/login");
  const url = new URL(req.url);
  const next = safeNext(url.searchParams.get("next"), "/dashboard");
  const intent = url.searchParams.get("intent") === "repo" ? "repo" : "login";

  const creds = await getProviderCredentials(provider);
  if (!creds) redirect(flashUrl("/login", "error", `El acceso con ${provider} no está configurado`));

  const base = await getBaseUrl();
  const state = randomToken(16);
  (await cookies()).set(OAUTH_COOKIE, [state, provider, intent, Buffer.from(next).toString("base64url")].join("."), {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureContext(),
    path: "/",
    maxAge: 600,
  });

  const cfg = PROVIDERS[provider];
  const params = new URLSearchParams({
    client_id: creds.clientId,
    redirect_uri: callbackUrl(base, provider),
    response_type: "code",
    scope: cfg.scope(intent),
    state,
    ...cfg.extraParams,
  });
  redirect(`${cfg.authorizeUrl}?${params}`);
}
