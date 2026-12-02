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

| **Almacenamiento (R2 / Wasabi)** | Subida directa de binarios para usuarios con plan (sin GitHub) | Ver abajo |

Cada integración tiene botón **Probar conexión** (GitHub, Resend, Stripe, Almacenamiento y Discord).

### Almacenamiento para la subida directa (planes de pago)

Los usuarios con plan (por defecto **Básico 5 €/mes · 10 GB** y **Pro 10 €/mes · 500 GB**, editables en
**Admin → Planes**) suben sus `.apk`, `.exe`, `.dmg`… directamente al bucket desde el navegador o con su IA.
El bucket debe ser **privado**: las descargas se sirven con enlaces firmados de 10 minutos.

**Cloudflare R2** (recomendado: las descargas no tienen coste de salida)
1. R2 → *Create bucket* (p. ej. `vibecoderstore-apps`).
2. R2 → *Manage API tokens* → *Create API token* con permiso **Object Read & Write** sobre ese bucket.
3. En la integración: Endpoint `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`, Región `auto`, Bucket, Access key ID y Secret.

**Wasabi**
1. Crea el bucket en la región que quieras (p. ej. `eu-central-1`).
2. *Access Keys* → crea una clave (mejor con una política limitada a ese bucket).
3. Endpoint `https://s3.<región>.wasabisys.com` (p. ej. `https://s3.eu-central-1.wasabisys.com`), Región `eu-central-1`.

Pulsa **Probar conexión**: comprueba el bucket y **configura CORS** automáticamente para tu dominio (necesario
para subir desde el navegador). Si tu proveedor no lo permite por API, añade a mano una regla CORS que permita
`PUT, GET, HEAD` desde `https://TU-DOMINIO` con cualquier cabecera.

### Stripe: suscripciones

- En el webhook añade también los eventos `customer.subscription.created`, `customer.subscription.updated`
  y `customer.subscription.deleted` (la página de integraciones muestra la lista completa).
- Activa el **portal de cliente** (Stripe → Settings → Billing → Customer portal) para que los usuarios puedan
  cambiar la tarjeta, ver facturas y cancelar.
- Los productos y precios mensuales de cada plan se crean solos en Stripe la primera vez que alguien lo contrata.

### Impagos

Si un usuario deja de pagar: sus descargas siguen **30 días**; después sus apps que solo se descargan desde la
tienda se **ocultan**, y a los **90 días** se borran los archivos. Si renueva antes, todo vuelve a publicarse.
El mantenimiento corre solo cada 6 horas (y puedes lanzarlo a mano en **Admin → Planes**).
También puedes definirlas con variables de entorno (`GITHUB_CLIENT_ID`, `RESEND_API_KEY`, `STRIPE_SECRET_KEY`…,
ver `.env.example`); lo guardado en el panel tiene prioridad.

## Actualizar

Haz push al repo → Dokploy redeploya (activa *Auto Deploy* o el webhook de GitHub). Las migraciones nuevas
se aplican solas al arrancar.

### Despliegues sin caída

Con una sola réplica, Dokploy para el contenedor viejo antes de arrancar el nuevo y la web se corta 1-2 minutos.
Para evitarlo, en la app → *Advanced* → *Swarm Settings*:

- **Health Check**: `["CMD","node","-e","fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]`,
  cada 5 s, start period de 90 s y 5 reintentos.
- **Update Config**: `{"Parallelism":1,"Order":"start-first","FailureAction":"rollback","Monitor":15000000000}`.

Así arranca el contenedor nuevo, espera a que `/api/health` responda y solo entonces apaga el viejo. Si el nuevo
falla, vuelve a la versión anterior. Las migraciones deben ser compatibles con la versión anterior (añadir, no borrar),
porque durante unos segundos conviven las dos.

### Dominio con y sin www

Añade `www.tudominio.com` como dominio de la app y, en *Redirects*, una redirección permanente con regex
`^https?://www\.tudominio\.com/(.*)` y reemplazo `https://tudominio.com/${1}`.

## Notas de escalado

- El rate limit de la API es en memoria: pensado para **una sola réplica**. Si escalas a varias, muévelo a Redis.
- Las imágenes se guardan en el volumen `/app/uploads`. Para varias réplicas, cámbialo a S3/R2.
