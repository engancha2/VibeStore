import { z } from "zod";
import type { ExternalLink } from "@prisma/client";

/** Enlaces de descarga externos: la web del dev, Google Play, App Store… No en apps de pago único (las que cobra la tienda). */

export const MAX_LINKS = 12;

/** Plataformas que admiten enlace externo (para web/PWA ya existe la URL de la web app) */
export const LINK_PLATFORM_IDS = ["android", "ios", "windows", "macos", "linux"] as const;

export const FREE_ONLY_MESSAGE =
  "Los enlaces de descarga externos no están disponibles en apps de pago único: la tienda cobra la descarga y con un enlace externo cualquiera podría descargarla sin pagar.";

export const linkUrl = z
  .string()
  .trim()
  .max(2000)
  .refine((v) => {
    try {
      const u = new URL(v);
      return u.protocol === "https:" && !u.username && !u.password && u.hostname.includes(".");
    } catch {
      return false;
    }
  }, "El enlace debe ser una URL https:// válida");

export const LinkInputSchema = z.object({
  platform: z.enum(LINK_PLATFORM_IDS, { message: `Plataforma no válida (${LINK_PLATFORM_IDS.join(", ")})` }),
  url: linkUrl,
  label: z.string().trim().max(40).optional(),
});

export type LinkInput = z.infer<typeof LinkInputSchema>;

const KNOWN_STORES: { match: RegExp; label: string }[] = [
  { match: /(^|\.)play\.google\.com$/, label: "Google Play" },
  { match: /(^|\.)testflight\.apple\.com$/, label: "TestFlight" },
  { match: /(^|\.)(apps|itunes)\.apple\.com$/, label: "App Store" },
  { match: /(^|\.)apps\.microsoft\.com$/, label: "Microsoft Store" },
  { match: /(^|\.)f-droid\.org$/, label: "F-Droid" },
  { match: /(^|\.)flathub\.org$/, label: "Flathub" },
  { match: /(^|\.)snapcraft\.io$/, label: "Snap Store" },
  { match: /(^|\.)itch\.io$/, label: "itch.io" },
  { match: /(^|\.)galaxy\.store$|(^|\.)galaxystore\.samsung\.com$/, label: "Galaxy Store" },
  { match: /(^|\.)appgallery\.huawei\.com$/, label: "AppGallery" },
  { match: /(^|\.)amazon\.[a-z.]+$/, label: "Amazon Appstore" },
  { match: /(^|\.)store\.steampowered\.com$/, label: "Steam" },
];

export function linkHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Nombre de la tienda si el enlace es de una conocida (Google Play, App Store…) */
export function knownStore(url: string): string | null {
  const host = linkHost(url);
  return KNOWN_STORES.find((s) => s.match.test(host))?.label ?? null;
}

/** Texto del botón: el que puso el dev, la tienda conocida o «Descargar desde dominio» */
export function linkLabel(link: Pick<ExternalLink, "url" | "label">): string {
  return link.label || knownStore(link.url) || `Descargar desde ${linkHost(link.url)}`;
}

export function serializeLink(link: ExternalLink) {
  return {
    id: link.id,
    platform: link.platform,
    url: link.url,
    label: link.label,
    displayLabel: linkLabel(link),
    host: linkHost(link.url),
    clicks: link.clickCount,
  };
}
