import Link from "next/link";
import { Check, EyeOff, Star, Trash, X } from "lucide-react";
import type { AppStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { APP_STATUS_LABEL } from "@/lib/constants";
import { formatNumber, timeAgo, cn } from "@/lib/utils";
import { priceLabel } from "@/lib/pricing";
import { adminDeleteAppAction, approveAppAction, hideAppAction, rejectAppAction, runHealthChecksAction, toggleFeaturedAction } from "@/app/actions/admin";
import { AppIcon } from "@/components/AppIcon";
import { Flash, PageHeader, StatusBadge } from "@/components/ui";
import { SubmitButton } from "@/components/client";
import { linkHost } from "@/lib/links";

export const metadata = { title: "Apps" };

const TABS: (AppStatus | "ALL")[] = ["PENDING", "PUBLISHED", "REJECTED", "HIDDEN", "DRAFT", "ALL"];

export default async function AdminAppsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const status = (TABS as string[]).includes(String(sp.status)) ? (sp.status as AppStatus | "ALL") : "PENDING";
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const where: Prisma.AppWhereInput = {
    ...(status !== "ALL" ? { status } : {}),
    ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { owner: { username: { contains: q.toLowerCase() } } }] } : {}),
  };
  const [apps, counts] = await Promise.all([
    db.app.findMany({ where, include: { owner: true, links: { select: { url: true } }, _count: { select: { releases: true } } }, orderBy: { updatedAt: "desc" }, take: 100 }),
    db.app.groupBy({ by: ["status"], _count: true }),
  ]);
  const back = `/admin/apps?status=${status}${q ? `&q=${encodeURIComponent(q)}` : ""}`;
  const countFor = (s: string) => (s === "ALL" ? counts.reduce((n, c) => n + c._count, 0) : counts.find((c) => c.status === s)?._count ?? 0);

  return (
    <div>
      <PageHeader
        title="Apps"
        subtitle="Modera, destaca u oculta apps del catálogo. Cada día se comprueba que sus descargas sigan funcionando."
        actions={
          <form action={runHealthChecksAction}>
            <SubmitButton className="btn-secondary btn-sm" pendingText="Comprobando descargas…">
              Comprobar descargas ahora
            </SubmitButton>
          </form>
        }
      />
      <Flash searchParams={sp} />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-xl border border-line bg-surface p-1">
          {TABS.map((t) => (
            <Link
              key={t}
              href={`/admin/apps?status=${t}`}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-medium",
                status === t ? "bg-violet-500/20 text-violet-200" : "text-zinc-400 hover:text-white",
              )}
            >
              {t === "ALL" ? "Todas" : APP_STATUS_LABEL[t]} ({countFor(t)})
            </Link>
          ))}
        </div>
        <form className="w-full sm:w-64">
          <input type="hidden" name="status" value={status} />
          <input name="q" defaultValue={q} placeholder="Buscar app o usuario…" className="input py-2" />
        </form>
      </div>

      <div className="space-y-3">
        {apps.length === 0 && <div className="card p-10 text-center text-zinc-500">No hay apps en este estado.</div>}
        {apps.map((a) => (
          <div key={a.id} className="card p-4">
            <div className="flex flex-wrap items-center gap-4">
              <AppIcon name={a.name} iconUrl={a.iconUrl} accentColor={a.accentColor} size={48} />
              <div className="min-w-0 flex-1 basis-56">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/apps/${a.slug}`} className="font-semibold text-white hover:underline" target="_blank">
                    {a.name}
                  </Link>
                  <StatusBadge status={a.status} label={APP_STATUS_LABEL[a.status]} />
                  {a.healthHidden ? (
                    <span className="badge bg-red-500/15 text-red-300">Oculta: descargas caídas</span>
                  ) : a.healthFailures > 0 ? (
                    <span className="badge bg-red-500/15 text-red-300">
                      Descargas caídas ({a.healthFailures} {a.healthFailures === 1 ? "día" : "días"})
                    </span>
                  ) : a.healthError ? (
                    <span className="badge bg-amber-500/15 text-amber-300">Algún enlace falla</span>
                  ) : null}
                  {a.featured && <span className="badge bg-violet-500/20 text-violet-200">Destacada</span>}
                </div>
                <div className="truncate text-sm text-zinc-400">{a.tagline}</div>
                <div className="mt-1 text-xs text-zinc-500">
                  <Link href={`/u/${a.owner.username}`} className="hover:text-zinc-300">
                    @{a.owner.username}
                  </Link>{" "}
                  · {priceLabel(a)}{a.priceNote ? ` (${a.priceNote})` : ""} · {a._count.releases} releases · {formatNumber(a.downloadCount)} descargas ·{" "}
                  {[
                    a.githubOwner && `GitHub ${a.githubOwner}/${a.githubRepo}${a.githubPrivate ? " (privado)" : ""}`,
                    a.pwaUrl && `web ${linkHost(a.pwaUrl)}`,
                    a.links.length > 0 && `enlaces externos: ${Array.from(new Set(a.links.map((l) => linkHost(l.url)))).join(", ")}`,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "sin fuente externa"}{" "}
                  · actualizada{" "}
                  {timeAgo(a.updatedAt)}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {a.status !== "PUBLISHED" && (
                  <form action={approveAppAction.bind(null, a.id, back)}>
                    <SubmitButton className="btn-primary btn-sm" pendingText="…">
                      <Check className="size-4" /> Aprobar
                    </SubmitButton>
                  </form>
                )}
                {a.status === "PUBLISHED" && (
                  <>
                    <form action={toggleFeaturedAction.bind(null, a.id, back)}>
                      <SubmitButton className="btn-secondary btn-sm" pendingText="…">
                        <Star className="size-4" /> {a.featured ? "Quitar destacada" : "Destacar"}
                      </SubmitButton>
                    </form>
                    <form action={hideAppAction.bind(null, a.id, back)}>
                      <SubmitButton className="btn-secondary btn-sm" pendingText="…" confirm="¿Ocultar del catálogo?">
                        <EyeOff className="size-4" /> Ocultar
                      </SubmitButton>
                    </form>
                  </>
                )}
                <form action={adminDeleteAppAction.bind(null, a.id, back)}>
                  <SubmitButton className="btn-danger btn-sm" pendingText="…" confirm={`¿Eliminar «${a.name}» definitivamente?`}>
                    <Trash className="size-4" />
                  </SubmitButton>
                </form>
              </div>
            </div>
            {(a.status === "PENDING" || a.status === "PUBLISHED") && (
              <details className="mt-3">
                <summary className="cursor-pointer text-xs text-zinc-500 hover:text-zinc-300">Rechazar con motivo…</summary>
                <form action={rejectAppAction.bind(null, a.id, back)} className="mt-2 flex gap-2">
                  <input name="reason" required placeholder="Motivo (se enviará al desarrollador)" className="input py-2" />
                  <SubmitButton className="btn-danger btn-sm shrink-0">
                    <X className="size-4" /> Rechazar
                  </SubmitButton>
                </form>
              </details>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
