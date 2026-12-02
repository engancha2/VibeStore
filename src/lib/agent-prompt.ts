import { BUILT_WITH, PLATFORMS } from "./constants";

/** Prompt que el usuario pega en su agente (Claude Code, Cursor…) para que publique la app */
export function agentPrompt(base: string, siteName: string, categories: string[]) {
  return `Quiero publicar esta app en ${siteName} (${base}). Hazlo tú usando su API.

API key: {{API_KEY}}
(guárdala como variable de entorno VIBECODERSTORE_API_KEY y no la subas al repo)

Documentación completa para agentes: ${base}/llms.txt

Pasos:
1. Publica los binarios compilados de una de estas formas:
   a) Release en GitHub (ej: gh release create v1.0.0 dist/app.apk dist/app-setup.exe dist/app.dmg).
      Para una app de pago, el repo debe ser privado.
   b) Subida directa a la tienda si tengo plan de almacenamiento (GET ${base}/api/v1/storage → canUpload):
      POST /api/v1/files → PUT del archivo a la URL firmada → POST /api/v1/files/{id}/complete
      y después POST /api/v1/apps/{slug}/releases con los ids (detalles en llms.txt).
   c) Si la app no es de pago único y ya se descarga desde mi web, Google Play, App Store…: no subas nada,
      añade los enlaces en la ficha con "links": [{"platform":"android","url":"https://..."}].
2. Crea la ficha con POST ${base}/api/v1/apps (cabecera Authorization: Bearer $VIBECODERSTORE_API_KEY):
   name, tagline (1 frase), description (markdown con funciones, capturas y cómo usarla),
   category (una de: ${categories.join(", ")}),
   tags, builtWith (${BUILT_WITH.map((b) => b.id).join(", ")}),
   platforms (${PLATFORMS.map((p) => p.id).join(", ")}), pricingModel (free, freemium si tiene planes o compras, subscription, o paid = pago único que cobra la tienda con price),
   priceNote (p. ej. "Planes desde 9 €/mes"), github ("usuario/repo"), pwaUrl si es web,
   links si usas enlaces externos.
3. Sube el icono y 3-6 capturas con POST ${base}/api/v1/uploads (multipart, campo "file") y
   asígnalos con PATCH ${base}/api/v1/apps/{slug} (iconUrl, screenshots).
4. Si usaste GitHub, sincroniza las descargas: POST ${base}/api/v1/apps/{slug}/sync
5. Publica: POST ${base}/api/v1/apps/{slug}/submit
6. Opcional: crea vibecoderstore.json en la raíz del repo con la ficha y un workflow de GitHub Actions
   que llame a /sync en cada release, para que la tienda se actualice sola.

Al terminar, dame la URL de la ficha.`;
}
