import "server-only";
import { cache } from "react";
import { db } from "./db";
import { encrypt, safeDecrypt } from "./crypto";

/* ───────────────────────── Ajustes del sitio ───────────────────────── */

export type SiteSettings = {
  name: string;
  tagline: string;
  description: string;
  requireApproval: boolean;
  allowRegistration: boolean;
  platformFeePercent: number;
  currency: string;
  announcement: string;
};

export const DEFAULT_SITE: SiteSettings = {
  name: "VibeCoder Store",
  tagline: "La tienda de apps hechas con IA",
  description:
    "Descubre, descarga y compra apps creadas por vibecoders para Android, iOS, Windows, macOS, Linux y la web.",
  requireApproval: true,
  allowRegistration: true,
  platformFeePercent: 10,
  currency: "eur",
  announcement: "",
};

export const getSiteSettings = cache(async (): Promise<SiteSettings> => {
  const row = await db.setting.findUnique({ where: { key: "site" } });
  if (!row) return DEFAULT_SITE;
  try {
    return { ...DEFAULT_SITE, ...(JSON.parse(row.value) as Partial<SiteSettings>) };
  } catch {
    return DEFAULT_SITE;
  }
});

export async function saveSiteSettings(values: Partial<SiteSettings>) {
  const current = await getSiteSettings();
  const value = JSON.stringify({ ...current, ...values });
  await db.setting.upsert({ where: { key: "site" }, create: { key: "site", value }, update: { value } });
}

/* ───────────────────────── Integraciones ───────────────────────── */

export type FieldDef = {
  key: string;
  label: string;
  secret?: boolean;
  placeholder?: string;
  help?: string;
  env?: string;
  optional?: boolean;
};

export type IntegrationDef = {
  id: IntegrationId;
  name: string;
  description: string;
  docsUrl?: string;
  docsLabel?: string;
  fields: FieldDef[];
};

export type IntegrationId = "github" | "google" | "resend" | "stripe" | "storage" | "discord" | "analytics";

export const INTEGRATIONS: IntegrationDef[] = [
  {
    id: "github",
    name: "GitHub",
    description:
      "Login con GitHub y conexión de repos: las descargas salen de las Releases. Crea una OAuth App en GitHub → Settings → Developer settings → OAuth Apps.",
    docsUrl: "https://github.com/settings/developers",
    docsLabel: "Crear OAuth App",
    fields: [
      { key: "clientId", label: "Client ID", env: "GITHUB_CLIENT_ID" },
      { key: "clientSecret", label: "Client secret", secret: true, env: "GITHUB_CLIENT_SECRET" },
      {
        key: "serverToken",
        label: "Token de servidor (opcional)",
        secret: true,
        optional: true,
        env: "GITHUB_TOKEN",
        help: "Token personal (sin permisos) para subir el límite de la API al sincronizar repos públicos.",
      },
    ],
  },
  {
    id: "google",
    name: "Google",
    description: "Login con Google. Crea un cliente OAuth 2.0 (tipo «Aplicación web») en Google Cloud Console.",
    docsUrl: "https://console.cloud.google.com/apis/credentials",
    docsLabel: "Google Cloud Console",
    fields: [
      { key: "clientId", label: "Client ID", env: "GOOGLE_CLIENT_ID" },
      { key: "clientSecret", label: "Client secret", secret: true, env: "GOOGLE_CLIENT_SECRET" },
    ],
  },
  {
    id: "resend",
    name: "Resend",
    description:
      "Emails transaccionales: enlaces mágicos de acceso, recuperar contraseña, recibos de compra y avisos de reseñas.",
    docsUrl: "https://resend.com/api-keys",
    docsLabel: "API keys de Resend",
    fields: [
      { key: "apiKey", label: "API key", secret: true, env: "RESEND_API_KEY", placeholder: "re_..." },
      {
        key: "from",
        label: "Remitente",
        env: "RESEND_FROM",
        placeholder: "VibeCoder Store <hola@tudominio.com>",
        help: "El dominio debe estar verificado en Resend.",
      },
    ],
  },
  {
    id: "stripe",
    name: "Stripe",
    description:
      "Cobros de apps de pago con Stripe Checkout. Con Stripe Connect los desarrolladores reciben su parte automáticamente (la tienda se queda la comisión).",
    docsUrl: "https://dashboard.stripe.com/apikeys",
    docsLabel: "Claves de Stripe",
    fields: [
      { key: "secretKey", label: "Secret key", secret: true, env: "STRIPE_SECRET_KEY", placeholder: "sk_live_... o sk_test_..." },
      {
        key: "webhookSecret",
        label: "Webhook signing secret",
        secret: true,
        env: "STRIPE_WEBHOOK_SECRET",
        placeholder: "whsec_...",
      },
    ],
  },
  {
    id: "storage",
    name: "Almacenamiento (Cloudflare R2 / Wasabi)",
    description:
      "Bucket S3 donde se guardan los binarios que los usuarios con plan suben directamente (sin GitHub). Funciona con Cloudflare R2, Wasabi o cualquier S3. El bucket debe ser privado: las descargas se sirven con enlaces firmados temporales.",
    docsUrl: "https://developers.cloudflare.com/r2/api/s3/tokens/",
    docsLabel: "Crear token de R2",
    fields: [
      {
        key: "endpoint",
        label: "Endpoint S3",
        env: "S3_ENDPOINT",
        placeholder: "https://<account-id>.r2.cloudflarestorage.com",
        help: "R2: https://<ACCOUNT_ID>.r2.cloudflarestorage.com · Wasabi: https://s3.<región>.wasabisys.com (p. ej. s3.eu-central-1.wasabisys.com)",
      },
      { key: "region", label: "Región", env: "S3_REGION", placeholder: "auto", help: "R2: auto · Wasabi: la de tu bucket (p. ej. eu-central-1)" },
      { key: "bucket", label: "Bucket", env: "S3_BUCKET", placeholder: "vibecoderstore-apps" },
      { key: "accessKeyId", label: "Access key ID", env: "S3_ACCESS_KEY_ID" },
      { key: "secretAccessKey", label: "Secret access key", secret: true, env: "S3_SECRET_ACCESS_KEY" },
    ],
  },
  {
    id: "discord",
    name: "Discord",
    description: "Avisos en un canal de Discord: apps enviadas a revisión, nuevas ventas y nuevos usuarios.",
    docsUrl: "https://support.discord.com/hc/es/articles/228383668",
    docsLabel: "Cómo crear un webhook",
    fields: [{ key: "webhookUrl", label: "Webhook URL", secret: true, placeholder: "https://discord.com/api/webhooks/..." }],
  },
  {
    id: "analytics",
    name: "Analítica (Umami / Plausible)",
    description: "Inserta el script de analítica respetuosa con la privacidad en todas las páginas.",
    fields: [
      { key: "scriptSrc", label: "URL del script", placeholder: "https://umami.tudominio.com/script.js" },
      { key: "websiteId", label: "Website ID (Umami)", optional: true, placeholder: "data-website-id" },
      { key: "domain", label: "Dominio (Plausible)", optional: true, placeholder: "data-domain" },
    ],
  },
];

export type IntegrationState = {
  def: IntegrationDef;
  enabled: boolean;
  values: Record<string, string>;
  /** de dónde sale cada valor */
  sources: Record<string, "db" | "env" | "none">;
  configured: boolean;
  active: boolean;
};

type StoredIntegration = { enabled: boolean; values: Record<string, string> };

async function readStored(id: IntegrationId): Promise<StoredIntegration | null> {
  const row = await db.setting.findUnique({ where: { key: `integration:${id}` } });
  if (!row) return null;
  const json = safeDecrypt(row.value);
  if (!json) return null;
  try {
    return JSON.parse(json) as StoredIntegration;
  } catch {
    return null;
  }
}

export const getIntegration = cache(async (id: IntegrationId): Promise<IntegrationState> => {
  const def = INTEGRATIONS.find((i) => i.id === id)!;
  const stored = await readStored(id);
  const values: Record<string, string> = {};
  const sources: Record<string, "db" | "env" | "none"> = {};
  for (const f of def.fields) {
    const fromDb = stored?.values?.[f.key]?.trim();
    const fromEnv = f.env ? process.env[f.env]?.trim() : undefined;
    if (fromDb) {
      values[f.key] = fromDb;
      sources[f.key] = "db";
    } else if (fromEnv) {
      values[f.key] = fromEnv;
      sources[f.key] = "env";
    } else {
      values[f.key] = "";
      sources[f.key] = "none";
    }
  }
  const configured = def.fields.filter((f) => !f.optional).every((f) => values[f.key]);
  // Si no hay nada guardado en BD pero sí en entorno, se considera activa
  const enabled = stored ? stored.enabled : configured;
  return { def, enabled, values, sources, configured, active: enabled && configured };
});

export async function saveIntegration(id: IntegrationId, enabled: boolean, newValues: Record<string, string>) {
  const def = INTEGRATIONS.find((i) => i.id === id);
  if (!def) throw new Error("Integración desconocida");
  const stored = (await readStored(id)) ?? { enabled: false, values: {} };
  const values = { ...stored.values };
  for (const f of def.fields) {
    const v = newValues[f.key];
    if (v === undefined) continue;
    // Los secretos vacíos no sobrescriben el valor guardado (se muestran enmascarados)
    if (f.secret && v === "") continue;
    values[f.key] = v.trim();
  }
  const value = encrypt(JSON.stringify({ enabled, values }));
  await db.setting.upsert({
    where: { key: `integration:${id}` },
    create: { key: `integration:${id}`, value },
    update: { value },
  });
}

export async function clearIntegrationSecret(id: IntegrationId, field: string) {
  const stored = await readStored(id);
  if (!stored) return;
  delete stored.values[field];
  const value = encrypt(JSON.stringify(stored));
  await db.setting.update({ where: { key: `integration:${id}` }, data: { value } });
}

export function maskSecret(value: string): string {
  if (!value) return "";
  if (value.length <= 8) return "••••";
  return `${value.slice(0, 4)}••••${value.slice(-4)}`;
}
