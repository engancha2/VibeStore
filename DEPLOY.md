# Desplegar en Dokploy

La tienda es una app Next.js con Postgres. En Dokploy tienes dos opciones; la **A** es la recomendada
(Postgres gestionado por Dokploy, con sus backups).

## Opción A — Postgres de Dokploy + Application (Dockerfile)

1. **Crea la base de datos**: en tu proyecto de Dokploy → *Create Service* → *Database* → **PostgreSQL 17**.
   - Usuario/BD: `vibestore` (o lo que quieras). Copia la **Internal Connection URL**.
   - Activa los *Backups* (S3/R2) desde la pestaña Backups.

2. **Crea la app**: *Create Service* → *Application*.
   - Source: tu repo de GitHub (o Git genérico) y rama.
   - Build Type: **Dockerfile** (ruta `./Dockerfile`).

3. **Variables de entorno** (pestaña *Environment*):

   ```env
   DATABASE_URL=postgresql://vibestore:CONTRASEÑA@NOMBRE-SERVICIO-POSTGRES:5432/vibestore
   APP_SECRET=<genera uno: node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))">
   APP_URL=https://tienda.tudominio.com
   UPLOAD_DIR=/app/uploads
   ```

   > ⚠️ **No cambies nunca `APP_SECRET`** una vez configuradas las integraciones: con él se cifran las claves
   > guardadas en la base de datos (y los tokens de GitHub de los usuarios).

4. **Volumen para iconos y capturas** (pestaña *Advanced* → *Volumes/Mounts*):
   - Tipo *Volume*, nombre `vibestore-uploads`, mount path **`/app/uploads`**.

5. **Dominio** (pestaña *Domains*): añade tu dominio, puerto **3000**, HTTPS con Let's Encrypt.

6. **Deploy**. Al arrancar, el contenedor aplica las migraciones (`prisma migrate deploy`) automáticamente.
   El healthcheck es `GET /api/health`.

7. Abre `https://tienda.tudominio.com/setup` y crea la **cuenta de administrador**.

## Opción B — Docker Compose

*Create Service* → *Compose* → apunta al repo (usa `docker-compose.yml`). Define en *Environment*:

```env
POSTGRES_PASSWORD=una-contraseña-larga
APP_SECRET=...
APP_URL=https://tienda.tudominio.com
```

En *Domains*, asigna el dominio al servicio `app`, puerto `3000`.

## Después del despliegue: integraciones

Todo se configura desde **Admin → Integraciones** (`/admin/integrations`). La propia página te muestra las URLs
exactas de callback/webhook para copiar y pegar.

| Integración | Para qué | Dónde se crea |
|---|---|---|
| **GitHub** | Login con GitHub + leer releases (descargas). Imprescindible. | github.com → Settings → Developer settings → OAuth Apps. Callback: `https://TU-DOMINIO/auth/github/callback` |
| **Google** | Login con Google | console.cloud.google.com → Credenciales → ID de cliente OAuth (Aplicación web). Redirect: `https://TU-DOMINIO/auth/google/callback` |
| **Resend** | Enlaces mágicos, recuperar contraseña, recibos, avisos de reseñas y aprobaciones | resend.com → API Keys (verifica tu dominio para el remitente) |
| **Stripe** | Apps de pago (Checkout) + pagos a desarrolladores (Connect Express) | dashboard.stripe.com → API keys. Webhook: `https://TU-DOMINIO/api/webhooks/stripe` con los eventos que indica la página. Activa Connect en tu cuenta para los pagos a devs |
| **Discord** | Avisos de nuevas apps, ventas y usuarios | Ajustes del canal → Integraciones → Webhooks |
| **Analítica** | Umami / Plausible | URL de tu script |

Cada integración tiene botón **Probar conexión** (GitHub, Resend, Stripe y Discord).
También puedes definirlas con variables de entorno (`GITHUB_CLIENT_ID`, `RESEND_API_KEY`, `STRIPE_SECRET_KEY`…,
ver `.env.example`); lo guardado en el panel tiene prioridad.

## Actualizar

Haz push al repo → Dokploy redeploya (activa *Auto Deploy* o el webhook de GitHub). Las migraciones nuevas
se aplican solas al arrancar.

## Notas de escalado

- El rate limit de la API es en memoria: pensado para **una sola réplica**. Si escalas a varias, muévelo a Redis.
- Las imágenes se guardan en el volumen `/app/uploads`. Para varias réplicas, cámbialo a S3/R2.
