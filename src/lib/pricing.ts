import { formatPrice } from "./utils";

/**
 * Modelo de precio de una app. Solo «paid» lo cobra la tienda (pago único con Stripe);
 * el resto se descarga gratis y el desarrollador cobra, si quiere, en su web o en otra tienda.
 */
export const PRICING_MODELS = [
  { id: "free", label: "Gratis", short: "Gratis", help: "Se descarga y se usa gratis.", buyer: "" },
  {
    id: "freemium",
    label: "Gratis con planes o compras",
    short: "Gratis + planes",
    help: "Se descarga gratis y tiene planes de pago o compras dentro de la app.",
    buyer: "Descarga gratis. Tiene planes de pago o compras dentro de la app.",
  },
  {
    id: "subscription",
    label: "Suscripción",
    short: "Suscripción",
    help: "Para usarla hace falta una suscripción (puede tener prueba gratis). El cobro lo gestionas tú.",
    buyer: "Necesita una suscripción para usarla.",
  },
  {
    id: "paid",
    label: "Pago único en la tienda",
    short: "De pago",
    help: "La tienda cobra la descarga con Stripe y te paga tu parte.",
    buyer: "Pago único: pagas una vez y la descargas cuando quieras.",
  },
] as const;

export type PricingModel = (typeof PRICING_MODELS)[number]["id"];
export const PRICING_MODEL_IDS = PRICING_MODELS.map((m) => m.id) as [PricingModel, ...PricingModel[]];

export function pricingModelInfo(id: string) {
  return PRICING_MODELS.find((m) => m.id === id) ?? PRICING_MODELS[0];
}

type Priced = { pricingModel: string; priceCents: number; currency: string };

/** Etiqueta corta para tarjetas y listados: «Gratis», «Gratis + planes», «Suscripción», «2,99 €» */
export function priceLabel(app: Priced): string {
  if (app.pricingModel === "paid" && app.priceCents > 0) return formatPrice(app.priceCents, app.currency);
  return pricingModelInfo(app.pricingModel).short;
}

/** Tono del distintivo de precio */
export function priceTone(app: Priced): "free" | "plans" | "paid" {
  if (app.pricingModel === "paid" && app.priceCents > 0) return "paid";
  return app.pricingModel === "freemium" || app.pricingModel === "subscription" ? "plans" : "free";
}
