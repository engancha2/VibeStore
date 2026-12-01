import { BUILT_WITH, PLATFORMS } from "./constants";

/** Prompt que el usuario pega en su agente (Claude Code, Cursor…) para que publique la app */
export function agentPrompt(base: string, siteName: string, categories: string[]) {
  return `Quiero publicar esta app en ${siteName} (${base}). Hazlo tú usando su API.

API key: {{API_KEY}}
(guárdala como variable de entorno VIBESTORE_API_KEY y no la subas al repo)

Documentación completa para agentes: ${base}/llms.txt

Pasos:
1. Si no existe, crea una release en GitHub con los binarios compilados
   (ej: gh release create v1.0.0 dist/app.apk dist/app-setup.exe dist/app.dmg dist/app.AppImage).
   Para una app de pago, el repo debe ser privado.
2. Crea la ficha con POST ${base}/api/v1/apps (cabecera Authorization: Bearer $VIBESTORE_API_KEY):
   name, tagline (1 frase), description (markdown con funciones, capturas y cómo usarla),
   category (una de: ${categories.join(", ")}),
   tags, builtWith (${BUILT_WITH.map((b) => b.id).join(", ")}),
   platforms (${PLATFORMS.map((p) => p.id).join(", ")}), price (0 = gratis), github ("usuario/repo"), pwaUrl si es web.
3. Sube el icono y 3-6 capturas con POST ${base}/api/v1/uploads (multipart, campo "file") y
   asígnalos con PATCH ${base}/api/v1/apps/{slug} (iconUrl, screenshots).
4. Sincroniza las descargas: POST ${base}/api/v1/apps/{slug}/sync
5. Publica: POST ${base}/api/v1/apps/{slug}/submit
6. Opcional: crea vibestore.json en la raíz del repo con la ficha y un workflow de GitHub Actions
   que llame a /sync en cada release, para que la tienda se actualice sola.

Al terminar, dame la URL de la ficha.`;
}
