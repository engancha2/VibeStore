import "server-only";
import Stripe from "stripe";
import { getIntegration } from "./settings";

export async function getStripe(): Promise<Stripe | null> {
  const integration = await getIntegration("stripe");
  if (!integration.values.secretKey || !integration.enabled) return null;
  return new Stripe(integration.values.secretKey, { appInfo: { name: "Vibecoder Store" } });
}

export async function getStripeWebhookSecret(): Promise<string | null> {
  const integration = await getIntegration("stripe");
  return integration.values.webhookSecret || null;
}

/** En desarrollo, sin Stripe configurado, se permite simular compras para probar el flujo. */
export async function devPurchasesAllowed(): Promise<boolean> {
  return process.env.NODE_ENV !== "production" && !(await getIntegration("stripe")).active;
}

export function isTestKey(key: string) {
  return key.startsWith("sk_test_") || key.startsWith("rk_test_");
}
