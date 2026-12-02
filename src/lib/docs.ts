import { BUILT_WITH, PLATFORMS } from "./constants";
import { MANIFEST_FILE } from "./sync";
import { LINK_PLATFORM_IDS } from "./links";

export function manifestExample(categories: string[]) {
  return JSON.stringify(
    {
      name: "Notas Rápidas",
      tagline: "Notas en markdown que se sincronizan entre tus dispositivos",
      description: "## Qué hace\n\n- Editor markdown con vista previa\n- Funciona offline\n- Sincroniza vía GitHub Gist\n\n## Cómo se usa\n\n1. Descarga la app\n2. Crea tu primera nota",
      category: categories[0] ?? "productividad",
      tags: ["notas", "markdown", "offline"],
      platforms: ["android", "windows", "linux"],
      builtWith: ["claude-code"],
      pricingModel: "freemium",
      priceNote: "Plan Pro desde 3 €/mes",
      icon: "assets/icon.png",
      screenshots: ["docs/screen-1.png", "docs/screen-2.png"],
      websiteUrl: "https://notas.example.com",
      license: "MIT",
    },
    null,
    2,
  );
}

export function githubActionExample(base: string) {
  return `# .github/workflows/vibecoderstore.yml
name: Actualizar tienda
on:
  release:
    types: [published]
jobs:
  sync:
    runs-on: ubuntu-latest
    steps:
      - run: |
          curl -fsS -X POST "${base}/api/v1/apps/\${{ vars.VIBECODERSTORE_SLUG }}/sync" \\
            -H "Authorization: Bearer \${{ secrets.VIBECODERSTORE_API_KEY }}"`;
}

export function llmsTxt(base: string, siteName: string, categories: string[]) {
  return `# ${siteName} — API para agentes de IA

> ${siteName} es una tienda de apps creadas por vibecoders (Android, iOS, Windows, macOS, Linux y web/PWA).
> Esta API permite a un agente crear y publicar la ficha de una app en nombre de su usuario.
> Las descargas pueden venir de las Releases de GitHub, de binarios subidos a la tienda (con plan de almacenamiento)
> o de enlaces externos (web del dev, Google Play, App Store…; solo apps gratuitas).

## Autenticación
Todas las rutas /api/v1 (salvo /meta) requieren la cabecera:
  Authorization: Bearer vbs_xxxxxxxx
El usuario genera la key en ${base}/dashboard/keys. Nunca la escribas en el repo: usa una variable de entorno (VIBECODERSTORE_API_KEY).

## Flujo recomendado
1. Compila la app y crea una release en GitHub con los binarios:
   gh release create v1.0.0 app.apk app-setup.exe app.dmg app.AppImage app.deb --notes "Primera versión"
   Extensiones reconocidas: .apk (Android), .ipa (iOS), .exe .msi .msix .appx (Windows), .dmg .pkg .app.zip (macOS),
   .AppImage .deb .rpm .flatpak .snap (Linux). Los .zip/.tar.gz se detectan si el nombre incluye windows/mac/linux.
   Apps de pago: el repo DEBE ser privado y el usuario debe conectar GitHub con acceso a repos privados.
   ¿Sin GitHub? Usa la subida directa (abajo) o, si la app es gratis y ya se descarga en otro sitio, enlaces externos (campo "links").
2. POST ${base}/api/v1/apps  (JSON) → crea la ficha y sincroniza las releases si envías "github".
3. POST ${base}/api/v1/uploads (multipart, campo "file") → sube icono y capturas (PNG/JPG/WebP/GIF, máx. 5 MB). Devuelve {"url"}.
4. PATCH ${base}/api/v1/apps/{slug} → {"iconUrl": "...", "screenshots": ["...", "..."]}
5. POST ${base}/api/v1/apps/{slug}/submit → publica o envía a revisión.

## Endpoints
GET    /api/v1/meta                 Categorías, plataformas y herramientas válidas (sin auth)
GET    /api/v1/me                   Usuario de la key
GET    /api/v1/apps                 Apps del usuario
POST   /api/v1/apps                 Crear ficha
GET    /api/v1/apps/{slug}          Ver ficha + últimas releases
PATCH  /api/v1/apps/{slug}          Actualizar campos enviados
DELETE /api/v1/apps/{slug}          Borrar (si no tiene ventas)
POST   /api/v1/apps/{slug}/sync     Re-sincronizar releases y ${MANIFEST_FILE} desde GitHub
POST   /api/v1/apps/{slug}/submit   Publicar / enviar a revisión
POST   /api/v1/uploads              Subir imagen
GET    /api/v1/storage              Plan de almacenamiento, espacio usado y si puede subir binarios
POST   /api/v1/files                Reservar subida directa de un binario → URL firmada
POST   /api/v1/files/{id}/complete  Confirmar que el binario se subió
POST   /api/v1/apps/{slug}/releases Crear una versión con binarios subidos

## Subida directa de binarios (sin GitHub)
Para usuarios con plan de almacenamiento (ver ${base}/dashboard/storage). Comprueba antes GET /api/v1/storage → canUpload.
1. POST /api/v1/files  {"name":"miapp-1.0.0.apk","size":12345678,"contentType":"application/vnd.android.package-archive"}
   → {"file":{"id":"..."},"upload":{"method":"PUT","url":"https://..."}}
2. Sube el archivo tal cual:  curl -X PUT -T miapp-1.0.0.apk "<upload.url>"   (la URL caduca en 1 hora)
3. POST /api/v1/files/{id}/complete
4. Repite 1-3 por cada binario y crea la versión:
   POST /api/v1/apps/{slug}/releases {"tag":"v1.0.0","notes":"Novedades en markdown","files":["<id1>","<id2>"]}
   La plataforma se detecta por la extensión; si no, envía {"id":"...","platform":"windows","arch":"x64"}.
Errores: 402 = sin plan o sin espacio, 422 = formato/tamaño no válido. Extensiones: .apk .ipa .exe .msi .msix .appx .dmg .pkg
.AppImage .deb .rpm .flatpak .snap .zip .tar.gz .tgz .tar.xz .7z

## Enlaces de descarga externos (sin GitHub ni plan)
Si la app ya se descarga desde la web del desarrollador o desde otra tienda, añade los enlaces en la ficha.
No disponible en apps de pago único (pricingModel "paid"): sí en free, freemium y subscription. Cada clic se cuenta como descarga y se muestra como «Descarga externa · dominio».
PATCH /api/v1/apps/{slug} {"links":[
  {"platform":"android","url":"https://play.google.com/store/apps/details?id=com.ejemplo.app"},
  {"platform":"ios","url":"https://apps.apple.com/app/id123456789"},
  {"platform":"windows","url":"https://ejemplo.com/descargas/app-setup.exe","label":"Instalador para Windows"}
]}
Envía siempre la lista completa (reemplaza la anterior; [] los borra). Máx. 12, solo https.
Google Play, App Store, TestFlight, Microsoft Store, F-Droid, Flathub, itch.io… se reconocen y se rotulan solos.

## Comprobación diaria
Cada día la tienda abre la web app, los enlaces externos y el repo de GitHub de cada app publicada. Un enlace que
falla 3 días seguidos deja de mostrarse; si una app no tiene ninguna descarga que funcione durante 3 días, se oculta
y se vuelve a publicar sola cuando funcionen. El estado aparece en GET /api/v1/apps/{slug} → "health".

## Campos de la ficha (POST/PATCH)
name         string 2-60 (obligatorio al crear)
tagline      string 5-120, una frase (obligatorio al crear)
description  markdown, hasta 20.000 caracteres. Incluye qué hace, funciones y cómo instalarla.
category     uno de: ${categories.join(", ")}
tags         string[] (máx. 10)
platforms    subconjunto de: ${PLATFORMS.map((p) => p.id).join(", ")} (se detectan solas al sincronizar)
builtWith    subconjunto de: ${BUILT_WITH.map((b) => b.id).join(", ")}
pricingModel free | freemium (gratis con planes o compras) | subscription | paid (pago único que cobra la tienda)
price        precio del pago único en euros (solo con pricingModel "paid", mín. 0,50)
priceNote    texto corto sobre el precio, p. ej. "Planes desde 9 €/mes" o "Prueba de 14 días" (máx. 80)
github       "usuario/repo" o URL del repo
pwaUrl       URL https de la web app (añade la plataforma "web")
websiteUrl   URL del proyecto
links        [{platform, url, label?}] enlaces de descarga externos (no en apps de pago único). platform: ${LINK_PLATFORM_IDS.join(", ")}
iconUrl      URL devuelta por /uploads o URL https
screenshots  string[] de URLs (máx. 10, en orden)
license      p. ej. "MIT"
slug         opcional; se genera a partir del nombre

## Ejemplo
curl -X POST ${base}/api/v1/apps \\
  -H "Authorization: Bearer $VIBECODERSTORE_API_KEY" -H "Content-Type: application/json" \\
  -d '{"name":"Notas Rápidas","tagline":"Notas markdown offline","category":"${categories[0] ?? "productividad"}","github":"usuario/notas","builtWith":["claude-code"],"price":0}'

## Manifiesto ${MANIFEST_FILE} (opcional)
Si el repo contiene ${MANIFEST_FILE} en la raíz, cada /sync actualiza la ficha con él. Las rutas de imágenes
relativas al repo (icon, screenshots) se importan automáticamente. Mismos campos que arriba, con "icon" en vez de "iconUrl".

## Errores
Respuestas de error: {"error": {"status": 422, "message": "..."}}. 401 = key inválida, 404 = app no encontrada,
422 = datos no válidos (el mensaje dice qué campo), 429 = rate limit (120 peticiones/min).
`;
}
