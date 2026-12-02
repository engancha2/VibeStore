import type { MetadataRoute } from "next";
import { getSiteSettings } from "@/lib/settings";

// Lee el nombre de la base de datos: se genera en cada petición, no al compilar (en Docker no hay BD)
export const dynamic = "force-dynamic";

/** Manifiesto web: nombre e iconos al instalar la tienda en el móvil o el escritorio */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const site = await getSiteSettings();
  return {
    name: site.name,
    short_name: site.name.split(" ")[0],
    description: site.tagline,
    start_url: "/",
    display: "standalone",
    background_color: "#0b0b10",
    theme_color: "#0b0b10",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
