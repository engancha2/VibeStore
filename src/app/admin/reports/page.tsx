import Link from "next/link";
import { Check, EyeOff, RotateCcw, X } from "lucide-react";
import { db } from "@/lib/db";
import { APP_STATUS_LABEL } from "@/lib/constants";
import { reportReasonLabel, SERIOUS_REASONS } from "@/lib/reports";
import { cn, timeAgo } from "@/lib/utils";
import { hideReportedAppAction, restoreReportedAppAction, setReportStatusAction } from "@/app/actions/admin";
import { AppIcon } from "@/components/AppIcon";
import { Flash, PageHeader, StatusBadge } from "@/components/ui";
import { SubmitButton } from "@/components/client";

export const metadata = { title: "Denuncias" };

const TABS = [
  { id: "open", label: "Abiertas" },
  { id: "resolved", label: "Resueltas" },
  { id: "dismissed", label: "Descartadas" },
] as const;

export default async function AdminReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const status = TABS.find((t) => t.id === sp.status)?.id ?? "open";
  const back = `/admin/reports?status=${status}`;
  const [reports, counts] = await Promise.all([
    db.report.findMany({
      where: { status },
      include: {
        app: { select: { id: true, slug: true, name: true, iconUrl: true, accentColor: true, status: true, owner: { select: { username: true } } } },
        user: { select: { username: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    db.report.groupBy({ by: ["status"], _count: true }),
  ]);

  // Agrupadas por app: lo importante es cuántas denuncias acumula cada una
  const groups = new Map<string, { app: (typeof reports)[number]["app"]; items: typeof reports }>();
  for (const r of reports) {
    const g = groups.get(r.appId) ?? { app: r.app, items: [] };
    g.items.push(r);
    groups.set(r.appId, g);
  }
  const sorted = Array.from(groups.values()).sort(
    (a, b) =>
      b.items.filter((r) => SERIOUS_REASONS.includes(r.reason)).length - a.items.filter((r) => SERIOUS_REASONS.includes(r.reason)).length ||
      b.items.length - a.items.length,
  );

  return (
    <div>
      <PageHeader title="Denuncias" subtitle="Apps denunciadas por los usuarios: malware, estafas, copias, enlaces rotos…" />
      <Flash searchParams={sp} />

      <div className="mb-5 flex flex-wrap gap-1 rounded-xl border border-line bg-surface p-1">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={`/admin/reports?status=${t.id}`}
            className={cn("rounded-lg px-3 py-1.5 text-xs font-medium", status === t.id ? "bg-violet-500/20 text-violet-200" : "text-zinc-400 hover:text-white")}
          >
            {t.label} ({counts.find((c) => c.status === t.id)?._count ?? 0})
          </Link>
        ))}
      </div>

      <div className="space-y-4">
        {sorted.length === 0 && <div className="card p-10 text-center text-zinc-500">No hay denuncias {TABS.find((t) => t.id === status)?.label.toLowerCase()}.</div>}
        {sorted.map(({ app, items }) => (
          <div key={app.id} className="card p-4">
            <div className="flex flex-wrap items-center gap-4">
              <AppIcon name={app.name} iconUrl={app.iconUrl} accentColor={app.accentColor} size={44} />
              <div className="min-w-0 flex-1 basis-56">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/apps/${app.slug}`} target="_blank" className="font-semibold text-white hover:underline">
                    {app.name}
                  </Link>
                  <StatusBadge status={app.status} label={APP_STATUS_LABEL[app.status]} />
                  <span className="badge bg-red-500/15 text-red-300">
                    {items.length} {items.length === 1 ? "denuncia" : "denuncias"}
                  </span>
                </div>
                <div className="text-xs text-zinc-500">
                  de @{app.owner.username} ·{" "}
                  <Link href={`/admin/apps?status=ALL&q=${encodeURIComponent(app.name)}`} className="hover:text-zinc-300">
                    ver en Apps
                  </Link>
                </div>
              </div>
              {status === "open" && (
                <div className="flex flex-wrap gap-2">
                  {app.status !== "HIDDEN" ? (
                    <form action={hideReportedAppAction.bind(null, app.id, back)}>
                      <SubmitButton className="btn-danger btn-sm" confirm={`¿Ocultar «${app.name}» del catálogo y cerrar sus denuncias?`}>
                        <EyeOff className="size-4" /> Ocultar app
                      </SubmitButton>
                    </form>
                  ) : null}
                  <form action={restoreReportedAppAction.bind(null, app.id, back)}>
                    <SubmitButton className="btn-secondary btn-sm" confirm={`¿La app es correcta? Se publicará y se descartarán sus denuncias abiertas.`}>
                      <RotateCcw className="size-4" /> {app.status === "PUBLISHED" ? "Es correcta" : "Es correcta: publicar"}
                    </SubmitButton>
                  </form>
                </div>
              )}
            </div>
            <ul className="mt-4 divide-y divide-line rounded-xl border border-line">
              {items.map((r) => (
                <li key={r.id} className="flex flex-wrap items-start gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1 basis-64">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className={cn("badge", SERIOUS_REASONS.includes(r.reason) ? "bg-red-500/15 text-red-300" : "bg-white/5 text-zinc-300")}>
                        {reportReasonLabel(r.reason)}
                      </span>
                      <span className="text-xs text-zinc-500">
                        {r.user ? `@${r.user.username}` : "usuario eliminado"} · {timeAgo(r.createdAt)}
                      </span>
                    </div>
                    {r.details && <p className="mt-1.5 text-sm whitespace-pre-line text-zinc-300">{r.details}</p>}
                    {r.resolution && <p className="mt-1 text-xs text-zinc-500">{r.resolution}</p>}
                  </div>
                  {status === "open" && (
                    <div className="flex gap-1">
                      <form action={setReportStatusAction.bind(null, r.id, "resolved", back)}>
                        <SubmitButton className="btn-ghost btn-sm" pendingText="…">
                          <Check className="size-4" /> Resuelta
                        </SubmitButton>
                      </form>
                      <form action={setReportStatusAction.bind(null, r.id, "dismissed", back)}>
                        <SubmitButton className="btn-ghost btn-sm" pendingText="…">
                          <X className="size-4" /> Descartar
                        </SubmitButton>
                      </form>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
