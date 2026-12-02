# Vibecoder Store — tienda de apps para vibecoders

Catálogo donde cualquiera puede publicar sus apps (Android, iOS, Windows, macOS, Linux y web/PWA) hechas con IA.
Las descargas salen de las **Releases de GitHub** del repo de cada app; las apps pueden ser gratis o de pago.

## Qué incluye

- **Catálogo** con búsqueda y filtros (plataforma, categoría, precio, «hecha con» Claude Code/Cursor/…, etiquetas) y orden (populares, valoradas, nuevas, descargas).
- **Ficha de app**: capturas, descripción en Markdown, novedades (notas de cada release), descargas agrupadas por plataforma y arquitectura, info, reseñas con histograma y respuestas del desarrollador.
- **Ficha de uploader** (`/u/usuario`): bio, enlaces, estadísticas y sus apps.
- **Reseñas** 1-5★ (una por usuario y app; en apps de pago solo compradores).
- **Panel del desarrollador**: crear/editar fichas, subir icono y capturas, sincronizar releases, enviar a revisión, ventas y cobros con Stripe Connect, API keys.
- **API para agentes de IA** (`/api/v1`, `/llms.txt`): con una API key, Claude Code/Cursor/etc. crean la ficha, suben imágenes, sincronizan y publican. Soporta un manifiesto `vibecoderstore.json` en el repo y un workflow de GitHub Actions para actualizar la tienda en cada release.
- **Pagos**: Stripe Checkout; con Connect el dev cobra automáticamente y la tienda retiene su comisión. Apps de pago → repo privado: la tienda genera enlaces firmados temporales a los binarios.
- **Planes de almacenamiento** (Stripe Billing): los usuarios que no quieren usar GitHub pagan un plan mensual (por defecto 5 €/10 GB y 10 €/500 GB) y suben sus binarios directamente a Cloudflare R2 / Wasabi (S3) desde la web o por API. Cuotas, cambio de plan con prorrateo, portal de facturación, 30 días de gracia en impagos y borrado a los 90.
- **Panel de admin**: resumen con métricas, moderación de apps (aprobar/rechazar con motivo/ocultar/destacar), usuarios (roles, suspender), reseñas, ventas, **integraciones** (GitHub, Google, Resend, Stripe, Discord, analítica — cifradas en BD) y ajustes (nombre, comisión, moderación, registro, categorías).
- **Auth**: email + contraseña, GitHub, Google y enlace mágico por email (Resend).

## Stack

Next.js 16 (App Router, server actions) · React 19 · Prisma 6 + PostgreSQL · Tailwind CSS 4 · Stripe · Docker (standalone).

## Desarrollo local (Windows/macOS/Linux, sin Docker)

```bash
npm install
cp .env.example .env              # y rellena APP_SECRET
npm run db:local                  # Postgres embebido en :5433 (déjalo abierto en otra terminal)
npx prisma migrate dev            # crea las tablas
npm run db:seed                   # opcional: apps y devs de demo
npm run dev                       # http://localhost:3000 → ve a /setup para crear el admin
```

Sin Stripe configurado, en desarrollo las compras se **simulan** para poder probar el flujo completo.

## Despliegue

Ver **[DEPLOY.md](DEPLOY.md)** (Dokploy paso a paso).

## Estructura

```
prisma/schema.prisma        modelo de datos
src/lib/                    lógica: auth, settings/integraciones, github+sync, apps, stripe, email, api
src/app/                    páginas y rutas
  apps/ u/ developers/      catálogo, fichas, docs para IA
  dashboard/                panel del desarrollador
  admin/                    panel de administración
  api/v1/                   API para agentes de IA
  auth/                     OAuth GitHub/Google y enlaces mágicos
  download/ open/ uploads/  descargas, PWA, imágenes
```
