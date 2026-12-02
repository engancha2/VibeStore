import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, RefreshCw, Rocket, Trash, EyeOff, Upload } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getUserGithubAccount } from "@/lib/github";
import { APP_STATUS_LABEL, BUILT_WITH, MAX_SCREENSHOTS, PLATFORMS, platformLabel } from "@/lib/constants";
import { getSiteSettings } from "@/lib/settings";
import { MANIFEST_FILE } from "@/lib/sync";
import { formatBytes, formatDate, timeAgo } from "@/lib/utils";
import {
  addLinkAction,
  addScreenshotsAction,
  deleteAppAction,
  deleteLinkAction,
  deleteScreenshotAction,
  submitAppAction,
  syncAppAction,
  unpublishAppAction,
  updateAppAction,
} from "@/app/actions/dashboard";
import { AppIcon } from "@/components/AppIcon";
import { GithubIcon, PlatformIcon } from "@/components/icons";
import { Field, Flash, Notice, StatusBadge } from "@/components/ui";
import { SubmitButton } from "@/components/client";
import { UploadRelease } from "@/components/UploadRelease";
import { formatGB, getPlanState } from "@/lib/billing";
import { storageEnabled } from "@/lib/s3";
import { deleteUploadedReleaseAction } from "@/app/actions/storage";
import { LINK_PLATFORM_IDS, linkLabel, MAX_LINKS } from "@/lib/links";
import { PRICING_MODELS, pricingModelInfo } from "@/lib/pricing";
import { HIDE_AFTER_DAYS } from "@/lib/health";

export const metadata = { title: "Editar app" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function EditAppPage({ params, searchParams }: Props) {
  const [{ id }, sp, user] = await Promise.all([params, searchParams, requireUser()]);
  const app = await db.app.findUnique({
    where: { id },
    include: {
      tags: true,
      category: true,
      screenshots: { orderBy: { order: "asc" } },
      releases: { orderBy: { publishedAt: "desc" }, include: { assets: true } },
      links: { orderBy: { order: "asc" } },
      _count: { select: { purchases: { where: { status: "PAID" } } } },
    },
  });
  if (!app || (app.ownerId !== user.id && user.role !== "ADMIN")) notFound();
  const owner = app.ownerId === user.id ? user : await db.user.findUniqueOrThrow({ where: { id: app.ownerId } });
  const [categories, github, site, plan, storageOn] = await Promise.all([
    db.category.findMany({ orderBy: { order: "asc" } }),
    getUserGithubAccount(app.ownerId),
    getSiteSettings(),
    getPlanState(owner),
    storageEnabled(),
  ]);
  const lastTag = app.releases[0]?.tag;
  const suggestedTag = lastTag?.match(/^(v?\d+\.\d+\.)(\d+)$/) ? lastTag.replace(/(\d+)$/, (n) => String(Number(n) + 1)) : "v1.0.0";

  const isPublic = app.status === "PUBLISHED";
  const canSubmit = app.status === "DRAFT" || app.status === "REJECTED" || app.status === "HIDDEN";
  const submitLabel = site.requireApproval && user.role !== "ADMIN" ? "Enviar a revisión" : "Publicar";

  return (
    <div className="space-y-8">
      <Flash searchParams={sp} />

      {/* Cabecera */}
      <div className="flex flex-wrap items-center gap-4">
        <AppIcon name={app.name} iconUrl={app.iconUrl} accentColor={app.accentColor} size={64} />
        <div className="min-w-0 flex-1 basis-48">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-2xl font-bold text-white">{app.name}</h1>
            <StatusBadge status={app.status} label={APP_STATUS_LABEL[app.status]} />
          </div>
          <p className="text-sm text-zinc-500">/apps/{app.slug}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/apps/${app.slug}`} className="btn-secondary btn-sm" target="_blank">
            <ExternalLink className="size-4" /> Ver ficha
          </Link>
          {canSubmit && (
            <form action={submitAppAction.bind(null, app.id)}>
              <SubmitButton className="btn-primary btn-sm" pendingText="Enviando…">
                <Rocket className="size-4" /> {submitLabel}
              </SubmitButton>
            </form>
          )}
          {(isPublic || app.status === "PENDING") && (
            <form action={unpublishAppAction.bind(null, app.id)}>
              <SubmitButton className="btn-secondary btn-sm" confirm="La app dejará de estar visible en el catálogo. ¿Seguro?">
                <EyeOff className="size-4" /> Despublicar
              </SubmitButton>
            </form>
          )}
        </div>
      </div>

      {app.status === "REJECTED" && app.rejectionReason && (
        <Notice tone="warn">
          <strong>Rechazada:</strong> {app.rejectionReason}. Corrige la ficha y vuelve a enviarla.
        </Notice>
      )}
      {!app.healthHidden && (app.healthFailures > 0 || app.links.some((l) => l.failures > 0)) && (
        <Notice tone="warn">
          <strong>La comprobación diaria no consigue abrir {app.healthFailures > 0 ? "ninguna de las descargas" : "algún enlace"} de tu app.</strong>{" "}
          {app.healthFailures > 0
            ? `Si sigue así ${HIDE_AFTER_DAYS - app.healthFailures} ${HIDE_AFTER_DAYS - app.healthFailures === 1 ? "día" : "días"} más, se ocultará del catálogo hasta que vuelvan a funcionar.`
            : `Los enlaces que fallan ${HIDE_AFTER_DAYS} días seguidos dejan de mostrarse en la ficha.`}
          {app.healthError && <span className="mt-1 block font-mono text-xs whitespace-pre-line opacity-80">{app.healthError}</span>}
        </Notice>
      )}
      {app.status === "HIDDEN" && app.rejectionReason && (
        <Notice tone="warn">
          <strong>Oculta:</strong> {app.rejectionReason}
        </Notice>
      )}
      {app.status === "PENDING" && <Notice>Tu app está en revisión. Te avisaremos por email cuando se publique.</Notice>}
      {app.priceCents > 0 && app.githubOwner && !app.githubPrivate && app.lastSyncedAt && (
        <Notice tone="warn">
          Esta app es de pago pero su repo es <strong>público</strong>: cualquiera podría descargarla gratis desde GitHub. Haz el repo
          privado y conecta GitHub con acceso a repos privados.
        </Notice>
      )}
      {app.githubOwner && !github?.canReadPrivate && (app.githubPrivate || app.syncError?.includes("no encontrado")) && (
        <Notice tone="warn">
          El repo es privado. <a href={`/auth/github?intent=repo&next=${encodeURIComponent(`/dashboard/apps/${app.id}`)}`} className="link">Conecta GitHub con acceso a repos privados</a> para
          poder sincronizarlo y servir las descargas.
        </Notice>
      )}

      {/* Ficha */}
      <form action={updateAppAction.bind(null, app.id)} className="card space-y-6 p-6">
        <h2 className="text-lg font-bold text-white">Ficha de la app</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Nombre">
            <input name="name" required defaultValue={app.name} maxLength={60} className="input" />
          </Field>
          <Field label="Slug (URL)">
            <input name="slug" defaultValue={app.slug} pattern="[a-z0-9\-]+" className="input" />
          </Field>
        </div>
        <Field label="Descripción corta">
          <input name="tagline" required defaultValue={app.tagline} maxLength={120} className="input" />
        </Field>
        <Field label="Descripción completa" help="Admite Markdown: títulos, listas, enlaces, tablas, código…">
          <textarea name="description" defaultValue={app.description} rows={12} className="input font-mono text-[13px]" />
        </Field>

        <div className="grid gap-5 sm:grid-cols-3">
          <Field label="Categoría">
            <select name="category" defaultValue={app.category?.slug ?? ""} className="input">
              <option value="">Sin categoría</option>
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.emoji} {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Modelo de precio" help={pricingModelInfo(app.pricingModel).help}>
            <select name="pricingModel" defaultValue={app.pricingModel} className="input">
              {PRICING_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label={`Precio del pago único (${app.currency.toUpperCase()})`} help="Solo si eliges «Pago único en la tienda».">
            <input name="price" inputMode="decimal" defaultValue={app.priceCents ? (app.priceCents / 100).toString() : ""} placeholder="4,99" className="input" />
          </Field>
          <Field label="Nota sobre el precio (opcional)" help="Se muestra en la ficha junto al precio.">
            <input name="priceNote" maxLength={80} defaultValue={app.priceNote ?? ""} placeholder="Planes desde 9 €/mes · Prueba de 14 días" className="input" />
          </Field>
          <Field label="Licencia">
            <input name="license" defaultValue={app.license ?? ""} placeholder="MIT" className="input" />
          </Field>
        </div>

        <Field label="Etiquetas" help="Separadas por comas (máx. 10).">
          <input name="tags" defaultValue={app.tags.map((t) => t.slug).join(", ")} className="input" placeholder="notas, markdown, offline" />
        </Field>

        <fieldset>
          <legend className="label">Plataformas</legend>
          <p className="help mb-2">Se detectan solas al sincronizar las releases. Marca las que falten.</p>
          <div className="flex flex-wrap gap-2">
            {PLATFORMS.map((p) => (
              <label key={p.id} className="chip cursor-pointer has-checked:border-violet-500 has-checked:bg-violet-500/15 has-checked:text-violet-200">
                <input type="checkbox" name="platforms" value={p.id} defaultChecked={app.platforms.includes(p.id)} className="sr-only" />
                <PlatformIcon platform={p.id} className="size-3.5" /> {p.label}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="label">Hecha con</legend>
          <div className="flex flex-wrap gap-2">
            {BUILT_WITH.map((b) => (
              <label key={b.id} className="chip cursor-pointer has-checked:border-violet-500 has-checked:bg-violet-500/15 has-checked:text-violet-200">
                <input type="checkbox" name="builtWith" value={b.id} defaultChecked={app.builtWith.includes(b.id)} className="sr-only" />
                {b.label}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Repositorio de GitHub" help="usuario/repo">
            <input name="github" defaultValue={app.githubOwner ? `${app.githubOwner}/${app.githubRepo}` : ""} className="input" />
          </Field>
          <Field label="URL de la web app / PWA">
            <input name="pwaUrl" type="url" defaultValue={app.pwaUrl ?? ""} className="input" placeholder="https://" />
          </Field>
          <Field label="Web del proyecto">
            <input name="websiteUrl" type="url" defaultValue={app.websiteUrl ?? ""} className="input" placeholder="https://" />
          </Field>
          <Field label="Color de acento" help="Para el icono si no subes uno.">
            <input name="accentColor" type="color" defaultValue={app.accentColor ?? "#8b5cf6"} className="input h-[42px] p-1" />
          </Field>
        </div>

        <div className="grid items-end gap-5 sm:grid-cols-[auto_1fr_1fr]">
          <AppIcon name={app.name} iconUrl={app.iconUrl} accentColor={app.accentColor} size={56} />
          <Field label="Subir icono" help="PNG/JPG/WebP cuadrado, 512×512 recomendado.">
            <input name="iconFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="input py-2 file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-1 file:text-xs file:text-zinc-200" />
          </Field>
          <Field label="…o URL del icono">
            <input name="iconUrl" defaultValue={app.iconUrl ?? ""} className="input" placeholder="https://" />
          </Field>
        </div>

        <div className="flex justify-end border-t border-line pt-5">
          <SubmitButton>Guardar cambios</SubmitButton>
        </div>
      </form>

      {/* Capturas */}
      <section id="capturas" className="card scroll-mt-24 space-y-5 p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white">Capturas</h2>
          <span className="text-xs text-zinc-500">
            {app.screenshots.length}/{MAX_SCREENSHOTS}
          </span>
        </div>
        {app.screenshots.length > 0 ? (
          <div className="scrollbar-thin flex gap-3 overflow-x-auto pb-2">
            {app.screenshots.map((s) => (
              <div key={s.id} className="relative shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s.url} alt="" className="h-48 w-auto rounded-xl border border-line object-cover" />
                <form action={deleteScreenshotAction.bind(null, app.id, s.id)} className="absolute top-2 right-2">
                  <SubmitButton className="btn-danger btn-sm bg-black/70 backdrop-blur" pendingText="…">
                    <Trash className="size-3.5" />
                  </SubmitButton>
                </form>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-zinc-500">Añade capturas para que la gente vea cómo es tu app.</p>
        )}
        <form action={addScreenshotsAction.bind(null, app.id)} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field label="Subir imágenes">
            <input name="files" type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif" className="input py-2 file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-1 file:text-xs file:text-zinc-200" />
          </Field>
          <Field label="…o pegar una URL">
            <input name="url" className="input" placeholder="https://" />
          </Field>
          <SubmitButton className="btn-secondary" pendingText="Subiendo…">
            <Upload className="size-4" /> Añadir
          </SubmitButton>
        </form>
      </section>

      {/* Releases */}
      <section id="releases" className="card scroll-mt-24 space-y-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white">Versiones y descargas</h2>
            <p className="text-xs text-zinc-500">
              {app.githubOwner ? (
                <>
                  <GithubIcon className="mr-1 inline size-3.5" />
                  {app.githubOwner}/{app.githubRepo} {app.githubPrivate && "· privado"} · última sincronización:{" "}
                  {app.lastSyncedAt ? timeAgo(app.lastSyncedAt) : "nunca"}
                </>
              ) : (
                "Conecta un repo de GitHub en la ficha o sube los binarios directamente."
              )}
            </p>
          </div>
          {app.githubOwner && (
            <form action={syncAppAction.bind(null, app.id)}>
              <SubmitButton className="btn-secondary btn-sm" pendingText="Sincronizando…">
                <RefreshCw className="size-4" /> Sincronizar ahora
              </SubmitButton>
            </form>
          )}
        </div>
        {app.syncError && <Notice tone="warn">Último error: {app.syncError}</Notice>}

        {app.releases.length > 0 ? (
          <div className="space-y-3">
            {app.releases.map((r) => (
              <div key={r.id} className="rounded-xl border border-line p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-zinc-100">
                    {r.tag}{" "}
                    {r.source === "upload" ? (
                      <span className="badge ml-1 bg-violet-500/15 text-violet-200">subida</span>
                    ) : (
                      <span className="badge ml-1 bg-zinc-500/15 text-zinc-300">GitHub</span>
                    )}
                    {r.prerelease && <span className="badge ml-1 bg-amber-500/15 text-amber-300">pre-release</span>}
                  </span>
                  <span className="flex items-center gap-3 text-xs text-zinc-500">
                    {formatDate(r.publishedAt)}
                    {r.source === "upload" && (
                      <form action={deleteUploadedReleaseAction.bind(null, app.id, r.id)}>
                        <SubmitButton
                          className="btn-ghost btn-sm text-red-300"
                          confirm={`¿Borrar la versión ${r.tag} y sus archivos? Se liberará el espacio.`}
                          pendingText="…"
                        >
                          <Trash className="size-3.5" />
                        </SubmitButton>
                      </form>
                    )}
                  </span>
                </div>
                {r.assets.length ? (
                  <ul className="mt-2 space-y-1 text-sm">
                    {r.assets.map((a) => (
                      <li key={a.id} className="flex items-center justify-between gap-3 text-zinc-400">
                        <span className="flex min-w-0 items-center gap-2">
                          <PlatformIcon platform={a.platform} className="size-4 shrink-0" />
                          <span className="truncate">{a.name}</span>
                          <span className="text-xs text-zinc-600">
                            {platformLabel(a.platform)} {a.arch}
                          </span>
                        </span>
                        <span className="shrink-0 text-xs">
                          {formatBytes(a.size)} · {a.downloadCount} desc.
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-zinc-500">Sin binarios reconocidos.</p>
                )}
              </div>
            ))}
          </div>
        ) : (
          app.githubOwner && (
            <p className="text-sm text-zinc-500">
              No hay releases sincronizadas. Crea una en GitHub (por ejemplo <code className="text-pink-200">gh release create v1.0.0 app.apk</code>) y
              pulsa «Sincronizar».
            </p>
          )
        )}
        <p className="text-xs text-zinc-500">
          Consejo: añade un <code className="text-pink-200">{MANIFEST_FILE}</code> en la raíz del repo y la ficha se actualizará sola al sincronizar.{" "}
          <Link href="/developers#manifiesto" className="link">
            Ver formato
          </Link>
        </p>
      </section>

      {/* Enlaces de descarga externos */}
      <section id="enlaces" className="card scroll-mt-24 space-y-5 p-6">
        <div>
          <h2 className="text-lg font-bold text-white">Enlaces de descarga externos</h2>
          <p className="text-xs text-zinc-500">
            ¿Tu app ya se descarga desde tu web, Google Play, App Store, Microsoft Store…? Añade el enlace, es gratis. No disponible en
            apps de pago único.
          </p>
        </div>
        {app.links.length > 0 && (
          <ul className="divide-y divide-line rounded-xl border border-line">
            {app.links.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <PlatformIcon platform={l.platform} className="size-4 shrink-0 text-zinc-400" />
                <div className="min-w-0 flex-1 basis-48">
                  <div className="truncate text-sm font-medium text-zinc-100">{linkLabel(l)}</div>
                  <a href={l.url} target="_blank" rel="noopener noreferrer nofollow" className="block truncate text-xs text-zinc-500 hover:text-zinc-300">
                    {l.url}
                  </a>
                  {l.failures > 0 && (
                    <span className="block text-xs text-red-300">
                      ⚠ {l.lastError ?? "No responde"} · {l.failures} {l.failures === 1 ? "día" : "días"}
                      {l.failures >= HIDE_AFTER_DAYS ? " · oculto en la ficha" : ""}
                    </span>
                  )}
                </div>
                <span className="shrink-0 text-xs text-zinc-500">
                  {platformLabel(l.platform)} · {l.clickCount} {l.clickCount === 1 ? "clic" : "clics"}
                </span>
                <form action={deleteLinkAction.bind(null, app.id, l.id)}>
                  <SubmitButton className="btn-ghost btn-sm" pendingText="…" confirm="¿Eliminar este enlace?">
                    <Trash className="size-3.5" />
                  </SubmitButton>
                </form>
              </li>
            ))}
          </ul>
        )}
        {app.priceCents > 0 ? (
          <Notice tone="warn">
            Los enlaces externos no están disponibles en apps de pago único: la tienda cobra la descarga y con un enlace externo cualquiera
            podría descargarla sin pagar. Usa un repo privado de GitHub o la subida directa.
          </Notice>
        ) : app.links.length < MAX_LINKS ? (
          <form action={addLinkAction.bind(null, app.id)} className="grid gap-3 sm:grid-cols-[150px_minmax(0,1fr)_170px_auto] sm:items-end">
            <Field label="Plataforma">
              <select name="platform" className="input" defaultValue="android">
                {LINK_PLATFORM_IDS.map((p) => (
                  <option key={p} value={p}>
                    {platformLabel(p)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Enlace">
              <input name="url" type="url" required pattern="https://.*" className="input" placeholder="https://play.google.com/store/apps/details?id=…" />
            </Field>
            <Field label="Texto (opcional)">
              <input name="label" maxLength={40} className="input" placeholder="Automático" />
            </Field>
            <SubmitButton className="btn-secondary" pendingText="Añadiendo…">
              Añadir
            </SubmitButton>
          </form>
        ) : null}
        <p className="text-xs text-zinc-500">
          Google Play, App Store, TestFlight, Microsoft Store, F-Droid, Flathub, itch.io… se reconocen solos. En la ficha se muestran como
          «Descarga externa» con su dominio, y cada clic cuenta como una descarga.
        </p>
      </section>

      {/* Subida directa (planes de almacenamiento) */}
      <section id="subir" className="card scroll-mt-24 space-y-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white">Subir versión directamente</h2>
            <p className="text-xs text-zinc-500">Sube tus .apk, .exe, .msi, .dmg, .AppImage… sin pasar por GitHub.</p>
          </div>
          {plan.active && !plan.unlimited && plan.sub && (
            <Link href="/dashboard/storage" className="text-xs text-zinc-400 hover:text-white">
              Plan {plan.sub.plan.name}: {formatGB(plan.usedBytes)} de {formatGB(plan.quotaBytes)}
            </Link>
          )}
        </div>
        {!storageOn ? (
          <Notice tone="warn">La subida directa aún no está disponible en la tienda (el administrador debe configurar el almacenamiento).</Notice>
        ) : plan.active ? (
          <UploadRelease appId={app.id} suggestedTag={suggestedTag} maxFileBytes={Number(plan.maxFileBytes)} />
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-violet-500/30 bg-violet-500/5 p-4">
            <p className="text-sm text-zinc-300">
              {plan.inGrace
                ? `Tu plan ha vencido: tus descargas siguen activas hasta el ${formatDate(plan.graceEndsAt)}. Renuévalo para subir versiones nuevas.`
                : "Con un plan de almacenamiento puedes subir los binarios directamente a la tienda."}
            </p>
            <Link href="/dashboard/storage" className="btn-primary btn-sm">
              Ver planes
            </Link>
          </div>
        )}
      </section>

      {/* Zona peligrosa */}
      <section className="card border-red-500/20 p-6">
        <h2 className="text-lg font-bold text-white">Eliminar app</h2>
        <p className="mt-1 text-sm text-zinc-400">
          Se borrarán la ficha, reseñas y estadísticas. {app._count.purchases > 0 && "Esta app tiene compras, así que solo puedes despublicarla."}
        </p>
        <form action={deleteAppAction.bind(null, app.id)} className="mt-4">
          <SubmitButton className="btn-danger" confirm={`¿Eliminar «${app.name}» para siempre? No se puede deshacer.`} pendingText="Eliminando…">
            <Trash className="size-4" /> Eliminar app
          </SubmitButton>
        </form>
      </section>
    </div>
  );
}
