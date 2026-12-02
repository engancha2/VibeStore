import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Download, ExternalLink, Flag, Globe, Lock, Pencil, ShoppingCart, Star } from "lucide-react";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canDownload } from "@/lib/apps";
import { canServeStoredFiles } from "@/lib/billing";
import { appCardSelect } from "@/lib/catalog";
import { APP_STATUS_LABEL, builtWithLabel, platformLabel, PLATFORMS } from "@/lib/constants";
import { formatBytes, formatDate, formatNumber, formatPrice, timeAgo } from "@/lib/utils";
import { checkoutAction, deleteMyReviewAction, replyReviewAction, reportAppAction, submitReviewAction } from "@/app/actions/store";
import { REPORT_REASONS } from "@/lib/reports";
import { AppIcon, Avatar } from "@/components/AppIcon";
import { AppGrid } from "@/components/AppCard";
import { GithubIcon, PlatformIcon } from "@/components/icons";
import { Stars } from "@/components/Stars";
import { Flash, MarkdownView, Notice, StatusBadge } from "@/components/ui";
import { RatingInput, SubmitButton } from "@/components/client";
import { knownStore, linkHost, linkLabel } from "@/lib/links";
import { priceLabel, pricingModelInfo } from "@/lib/pricing";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

async function loadApp(slug: string) {
  return db.app.findUnique({
    where: { slug },
    include: {
      owner: true,
      category: true,
      tags: true,
      screenshots: { orderBy: { order: "asc" } },
      releases: { orderBy: { publishedAt: "desc" }, take: 10, include: { assets: { orderBy: { name: "asc" } } } },
      links: { orderBy: { order: "asc" } },
    },
  });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const app = await loadApp((await params).slug);
  if (!app || app.status !== "PUBLISHED") return { title: "App" };
  return {
    title: app.name,
    description: app.tagline,
    openGraph: { title: app.name, description: app.tagline, images: app.iconUrl ? [app.iconUrl] : undefined },
  };
}

export default async function AppPage({ params, searchParams }: Props) {
  const [{ slug }, sp, user] = await Promise.all([params, searchParams, getCurrentUser()]);
  const app = await loadApp(slug);
  if (!app) notFound();
  const isOwner = user?.id === app.ownerId;
  const isAdmin = user?.role === "ADMIN";
  if ((app.status !== "PUBLISHED" || app.owner.banned) && !isOwner && !isAdmin) notFound();

  const [allowed, reviews, histogram, myReview, moreFromDev] = await Promise.all([
    canDownload(app, user),
    db.review.findMany({
      where: { appId: app.id, hidden: false },
      include: { user: { select: { username: true, name: true, avatarUrl: true } } },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    db.review.groupBy({ by: ["rating"], where: { appId: app.id, hidden: false }, _count: true }),
    user ? db.review.findUnique({ where: { appId_userId: { appId: app.id, userId: user.id } } }) : null,
    db.app.findMany({
      where: { ownerId: app.ownerId, status: "PUBLISHED", id: { not: app.id } },
      select: appCardSelect,
      take: 4,
      orderBy: { downloadCount: "desc" },
    }),
  ]);

  // Binarios subidos a la tienda: solo si el plan del dev está activo o en periodo de gracia
  const hasStored = app.releases.some((r) => r.assets.some((a) => a.fileId));
  const storedOk = hasStored ? await canServeStoredFiles(app.ownerId) : true;
  const releases = app.releases.map((r) => ({ ...r, assets: r.assets.filter((a) => !a.fileId || storedOk) }));
  const latest = releases.find((r) => !r.prerelease && r.assets.length) ?? releases.find((r) => r.assets.length) ?? releases[0];
  // Enlaces externos: solo en apps gratuitas
  const links = app.priceCents === 0 ? app.links : [];
  const assetsByPlatform = PLATFORMS.map((p) => ({
    ...p,
    assets: latest?.assets.filter((a) => a.platform === p.id) ?? [],
    links: links.filter((l) => l.platform === p.id),
  })).filter((g) => g.assets.length || g.links.length);
  const latestSize = latest?.assets.reduce((m, a) => Math.max(m, Number(a.size)), 0) ?? 0;
  const isPaid = app.priceCents > 0;
  const canReview = user && !isOwner && allowed;
  const histTotal = histogram.reduce((s, h) => s + h._count, 0);

  return (
    <div className="container-page py-10">
      <Flash searchParams={sp} />
      {app.status !== "PUBLISHED" && (
        <Notice tone="warn" className="mb-6">
          Esta app no es pública (estado: <strong>{APP_STATUS_LABEL[app.status]}</strong>). Solo la ves tú
          {isAdmin && !isOwner ? " porque eres admin" : ""}.
          {app.rejectionReason && <> Motivo: {app.rejectionReason}</>}
        </Notice>
      )}

      {/* Cabecera */}
      <div className="flex flex-col gap-6 md:flex-row md:items-start">
        <AppIcon name={app.name} iconUrl={app.iconUrl} accentColor={app.accentColor} size={112} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">{app.name}</h1>
            {app.featured && <span className="badge bg-violet-500/20 text-violet-200">Destacada</span>}
            {app.status !== "PUBLISHED" && <StatusBadge status={app.status} label={APP_STATUS_LABEL[app.status]} />}
          </div>
          <p className="mt-2 text-lg text-zinc-400">{app.tagline}</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-zinc-400">
            <Link href={`/u/${app.owner.username}`} className="inline-flex items-center gap-2 hover:text-white">
              <Avatar name={app.owner.name ?? app.owner.username} url={app.owner.avatarUrl} size={22} />
              {app.owner.name ?? app.owner.username}
            </Link>
            {app.category && (
              <Link href={`/apps?category=${app.category.slug}`} className="hover:text-white">
                {app.category.emoji} {app.category.name}
              </Link>
            )}
            <span className="inline-flex items-center gap-1.5">
              <Stars value={app.ratingAvg} />
              {app.ratingCount ? `${app.ratingAvg.toFixed(1)} (${app.ratingCount})` : "Sin reseñas"}
            </span>
            <span className="inline-flex items-center gap-1">
              <Download className="size-4" /> {formatNumber(app.downloadCount)} descargas
            </span>
          </div>
          {app.builtWith.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {app.builtWith.map((b) => (
                <Link key={b} href={`/apps?built=${b}`} className="chip hover:text-white">
                  ✦ Hecha con {builtWithLabel(b)}
                </Link>
              ))}
            </div>
          )}
        </div>
        {(isOwner || isAdmin) && (
          <Link href={`/dashboard/apps/${app.id}`} className="btn-secondary btn-sm shrink-0">
            <Pencil className="size-4" /> Editar
          </Link>
        )}
      </div>

      <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-10">
          {/* Capturas */}
          {app.screenshots.length > 0 && (
            <div className="scrollbar-thin -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-3">
              {app.screenshots.map((s) => (
                <a key={s.id} href={s.url} target="_blank" rel="noopener noreferrer" className="shrink-0 snap-start">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.url} alt={`Captura de ${app.name}`} className="h-80 w-auto rounded-xl border border-line object-cover" loading="lazy" />
                </a>
              ))}
            </div>
          )}

          <section>
            <h2 className="mb-3 text-lg font-bold text-white">Acerca de esta app</h2>
            {app.description ? <MarkdownView>{app.description}</MarkdownView> : <p className="text-zinc-500">Sin descripción.</p>}
            {app.tags.length > 0 && (
              <div className="mt-5 flex flex-wrap gap-2">
                {app.tags.map((t) => (
                  <Link key={t.id} href={`/apps?tag=${t.slug}`} className="chip hover:text-white">
                    #{t.slug}
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* Novedades */}
          {app.releases.length > 0 && (
            <section>
              <h2 className="mb-3 text-lg font-bold text-white">Novedades</h2>
              <div className="space-y-3">
                {app.releases.slice(0, 5).map((r, i) => (
                  <details key={r.id} open={i === 0} className="card group p-4">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-2 [&::-webkit-details-marker]:hidden">
                      <span className="font-semibold text-zinc-100">
                        {r.name || r.tag}{" "}
                        {r.prerelease && <span className="badge ml-1 bg-amber-500/15 text-amber-300">pre-release</span>}
                      </span>
                      <span className="text-xs text-zinc-500">{formatDate(r.publishedAt)}</span>
                    </summary>
                    <div className="mt-3">
                      {r.notes ? <MarkdownView>{r.notes}</MarkdownView> : <p className="text-sm text-zinc-500">Sin notas.</p>}
                    </div>
                  </details>
                ))}
              </div>
            </section>
          )}

          {/* Reseñas */}
          <section id="resenas" className="scroll-mt-24">
            <h2 className="mb-4 text-lg font-bold text-white">Reseñas</h2>
            <div className="card mb-6 grid gap-6 p-5 sm:grid-cols-[160px_1fr]">
              <div className="text-center">
                <div className="text-5xl font-black text-white">{app.ratingCount ? app.ratingAvg.toFixed(1) : "–"}</div>
                <Stars value={app.ratingAvg} size={16} className="mt-2" />
                <div className="mt-1 text-xs text-zinc-500">{app.ratingCount} reseñas</div>
              </div>
              <div className="space-y-1.5">
                {[5, 4, 3, 2, 1].map((n) => {
                  const c = histogram.find((h) => h.rating === n)?._count ?? 0;
                  return (
                    <div key={n} className="flex items-center gap-2 text-xs text-zinc-400">
                      <span className="w-3">{n}</span>
                      <Star className="size-3 text-amber-400" fill="currentColor" strokeWidth={0} />
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/5">
                        <div className="h-full rounded-full bg-amber-400" style={{ width: `${histTotal ? (c / histTotal) * 100 : 0}%` }} />
                      </div>
                      <span className="w-6 text-right">{c}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {canReview && app.status === "PUBLISHED" ? (
              <form action={submitReviewAction.bind(null, app.id)} className="card mb-6 space-y-3 p-5">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-white">{myReview ? "Edita tu reseña" : "Escribe una reseña"}</h3>
                  <RatingInput defaultValue={myReview?.rating ?? 0} />
                </div>
                <input name="title" defaultValue={myReview?.title ?? ""} placeholder="Título (opcional)" className="input" maxLength={120} />
                <textarea
                  name="body"
                  defaultValue={myReview?.body ?? ""}
                  required
                  minLength={10}
                  rows={4}
                  placeholder="¿Qué te ha parecido? ¿Qué mejorarías?"
                  className="input"
                />
                <div className="flex justify-end gap-2">
                  {myReview && (
                    <SubmitButton
                      className="btn-ghost btn-sm"
                      pendingText="Eliminando…"
                      confirm="¿Eliminar tu reseña?"
                      formAction={deleteMyReviewAction.bind(null, app.id)}
                    >
                      Eliminar
                    </SubmitButton>
                  )}
                  <SubmitButton className="btn-primary btn-sm">{myReview ? "Actualizar" : "Publicar reseña"}</SubmitButton>
                </div>
              </form>
            ) : !user ? (
              <p className="mb-6 text-sm text-zinc-500">
                <Link href={`/login?next=/apps/${app.slug}%23resenas`} className="link">
                  Entra
                </Link>{" "}
                para dejar una reseña.
              </p>
            ) : !isOwner && !allowed ? (
              <p className="mb-6 text-sm text-zinc-500">Compra la app para poder dejar una reseña.</p>
            ) : null}

            <div className="space-y-4">
              {reviews.length === 0 && <p className="text-sm text-zinc-500">Todavía no hay reseñas. ¡Sé el primero!</p>}
              {reviews.map((r) => (
                <article key={r.id} className="card p-5">
                  <div className="flex items-start justify-between gap-3">
                    <Link href={`/u/${r.user.username}`} className="flex items-center gap-3">
                      <Avatar name={r.user.name ?? r.user.username} url={r.user.avatarUrl} size={36} />
                      <div>
                        <div className="text-sm font-semibold text-zinc-100">{r.user.name ?? r.user.username}</div>
                        <div className="text-xs text-zinc-500">
                          {timeAgo(r.createdAt)}
                          {r.version && ` · ${r.version}`}
                        </div>
                      </div>
                    </Link>
                    <Stars value={r.rating} />
                  </div>
                  {r.title && <h4 className="mt-3 font-semibold text-zinc-100">{r.title}</h4>}
                  <p className="mt-2 text-sm leading-6 whitespace-pre-line text-zinc-300">{r.body}</p>
                  {r.reply && (
                    <div className="mt-4 rounded-xl border-l-2 border-violet-500 bg-violet-500/5 px-4 py-3">
                      <div className="text-xs font-semibold text-violet-300">Respuesta del desarrollador</div>
                      <p className="mt-1 text-sm whitespace-pre-line text-zinc-300">{r.reply}</p>
                    </div>
                  )}
                  {isOwner && (
                    <details className="mt-3">
                      <summary className="cursor-pointer text-xs text-zinc-500 hover:text-zinc-300">
                        {r.reply ? "Editar respuesta" : "Responder"}
                      </summary>
                      <form action={replyReviewAction.bind(null, r.id)} className="mt-2 space-y-2">
                        <textarea name="reply" defaultValue={r.reply ?? ""} rows={3} className="input" placeholder="Gracias por tu reseña…" />
                        <SubmitButton className="btn-secondary btn-sm">Publicar respuesta</SubmitButton>
                      </form>
                    </details>
                  )}
                </article>
              ))}
            </div>
          </section>
        </div>

        {/* Lateral: descarga / compra + info */}
        <aside className="order-first space-y-6 lg:order-none">
          <div className="card space-y-4 p-5 lg:sticky lg:top-24">
            <div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-2xl font-black text-white">{priceLabel(app)}</span>
                {latest && <span className="text-xs text-zinc-500">{latest.tag}</span>}
              </div>
              {(app.priceNote || pricingModelInfo(app.pricingModel).buyer) && (
                <p className="mt-1 text-sm text-zinc-400">
                  {[pricingModelInfo(app.pricingModel).buyer, app.priceNote].filter(Boolean).join(" ")}
                </p>
              )}
            </div>

            {isPaid && !allowed ? (
              user ? (
                <form action={checkoutAction.bind(null, app.id)}>
                  <SubmitButton className="btn-primary w-full" pendingText="Redirigiendo al pago…">
                    <ShoppingCart className="size-4" /> Comprar por {formatPrice(app.priceCents, app.currency)}
                  </SubmitButton>
                </form>
              ) : (
                <Link href={`/login?next=/apps/${app.slug}`} className="btn-primary w-full">
                  <ShoppingCart className="size-4" /> Entra para comprar
                </Link>
              )
            ) : null}

            {assetsByPlatform.length > 0 && (
              <div className="space-y-3">
                {assetsByPlatform.map((g) => (
                  <div key={g.id}>
                    <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-zinc-500 uppercase">
                      <PlatformIcon platform={g.id} className="size-3.5" /> {g.label}
                    </div>
                    <div className="space-y-1.5">
                      {g.assets.map((a) =>
                        allowed ? (
                          <a
                            key={a.id}
                            href={`/download/${a.id}`}
                            className="flex items-center justify-between gap-2 rounded-xl border border-line bg-bg px-3 py-2 text-sm transition hover:border-violet-500/50"
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <Download className="size-4 shrink-0 text-violet-300" />
                              <span className="truncate text-zinc-200">{a.name}</span>
                            </span>
                            <span className="shrink-0 text-xs text-zinc-500">
                              {a.arch && `${a.arch} · `}
                              {formatBytes(a.size)}
                            </span>
                          </a>
                        ) : (
                          <div
                            key={a.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-line bg-bg px-3 py-2 text-sm text-zinc-500"
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <Lock className="size-4 shrink-0" />
                              <span className="truncate">{a.name}</span>
                            </span>
                            <span className="shrink-0 text-xs">{formatBytes(a.size)}</span>
                          </div>
                        ),
                      )}
                      {g.links.map((l) => (
                        <a
                          key={l.id}
                          href={`/out/${l.id}`}
                          target="_blank"
                          rel="noopener nofollow"
                          className="flex items-center gap-2 rounded-xl border border-line bg-bg px-3 py-2 text-sm transition hover:border-violet-500/50"
                        >
                          <ExternalLink className="size-4 shrink-0 text-violet-300" />
                          <span className="min-w-0">
                            <span className="block truncate text-zinc-200">{knownStore(l.url) && !l.label ? `Descargar en ${linkLabel(l)}` : linkLabel(l)}</span>
                            <span className="block truncate text-xs text-zinc-500">Descarga externa · {linkHost(l.url)}</span>
                          </span>
                        </a>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {app.pwaUrl && (
              <a href={allowed ? `/open/${app.slug}` : undefined} target="_blank" rel="noopener" className={allowed ? "btn-secondary w-full" : "btn-secondary pointer-events-none w-full opacity-50"}>
                <Globe className="size-4" /> Abrir web app
              </a>
            )}

            {!assetsByPlatform.length && !app.pwaUrl && <p className="text-sm text-zinc-500">Aún no hay descargas disponibles.</p>}

            <div className="flex flex-wrap gap-2 border-t border-line pt-4">
              {app.githubOwner && !app.githubPrivate && (
                <a
                  href={`https://github.com/${app.githubOwner}/${app.githubRepo}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-ghost btn-sm"
                >
                  <GithubIcon className="size-4" /> Código fuente
                  {app.githubStars > 0 && <span className="text-zinc-500">★ {formatNumber(app.githubStars)}</span>}
                </a>
              )}
              {app.websiteUrl && (
                <a href={app.websiteUrl} target="_blank" rel="noopener noreferrer nofollow" className="btn-ghost btn-sm">
                  <ExternalLink className="size-4" /> Web
                </a>
              )}
            </div>
          </div>

          <div className="card p-5">
            <h3 className="mb-3 text-sm font-semibold text-white">Información</h3>
            <dl className="space-y-2.5 text-sm">
              <Info label="Versión" value={latest?.tag ?? "—"} />
              <Info label="Actualizada" value={formatDate(latest?.publishedAt ?? app.updatedAt)} />
              <Info label="Tamaño" value={latestSize ? formatBytes(latestSize) : "—"} />
              <Info label="Plataformas" value={app.platforms.map(platformLabel).join(", ") || "—"} />
              <Info label="Licencia" value={app.license ?? "—"} />
              <Info label="Publicada" value={formatDate(app.publishedAt)} />
            </dl>
          </div>

          {!isOwner && (
            <details id="denunciar" className="card scroll-mt-24 p-5">
              <summary className="flex cursor-pointer list-none items-center gap-2 text-sm text-zinc-400 hover:text-white [&::-webkit-details-marker]:hidden">
                <Flag className="size-4" /> Denunciar esta app
              </summary>
              {user ? (
                <form action={reportAppAction.bind(null, app.id)} className="mt-4 space-y-3">
                  <fieldset className="space-y-2.5">
                    <legend className="sr-only">Motivo</legend>
                    {REPORT_REASONS.map((r) => (
                      <label key={r.id} className="flex cursor-pointer items-start gap-2.5 text-sm">
                        <input type="radio" name="reason" value={r.id} required className="mt-1 accent-violet-500" />
                        <span>
                          <span className="text-zinc-200">{r.label}</span>
                          {r.help && <span className="block text-xs text-zinc-500">{r.help}</span>}
                        </span>
                      </label>
                    ))}
                  </fieldset>
                  <textarea name="details" rows={3} maxLength={2000} className="input text-sm" placeholder="Cuéntanos qué has visto (opcional)" />
                  <SubmitButton className="btn-danger btn-sm w-full" pendingText="Enviando…">
                    Enviar denuncia
                  </SubmitButton>
                  <p className="text-xs text-zinc-500">Es confidencial: el desarrollador no sabe quién la ha enviado.</p>
                </form>
              ) : (
                <p className="mt-3 text-sm text-zinc-400">
                  <Link href={`/login?next=${encodeURIComponent(`/apps/${app.slug}#denunciar`)}`} className="link">
                    Inicia sesión
                  </Link>{" "}
                  para denunciar esta app.
                </p>
              )}
            </details>
          )}
        </aside>
      </div>

      {moreFromDev.length > 0 && (
        <section className="mt-16">
          <h2 className="mb-5 text-xl font-bold text-white">Más de {app.owner.name ?? app.owner.username}</h2>
          <AppGrid apps={moreFromDev} />
        </section>
      )}
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-zinc-500">{label}</dt>
      <dd className="text-right text-zinc-200">{value}</dd>
    </div>
  );
}
