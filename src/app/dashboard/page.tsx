import Link from "next/link";
import { Bot, Download, Plus, Star } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { APP_STATUS_LABEL } from "@/lib/constants";
import { formatNumber, formatMoney, timeAgo } from "@/lib/utils";
import { priceLabel } from "@/lib/pricing";
import { AppIcon } from "@/components/AppIcon";
import { Flash, PageHeader, StatCard, StatusBadge } from "@/components/ui";

export const metadata = { title: "Mis apps" };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [user, sp] = await Promise.all([requireUser(), searchParams]);
  const [apps, sales, keys] = await Promise.all([
    db.app.findMany({ where: { ownerId: user.id }, orderBy: { updatedAt: "desc" }, include: { _count: { select: { releases: true } } } }),
    db.purchase.aggregate({ where: { app: { ownerId: user.id }, status: "PAID" }, _sum: { amountCents: true, feeCents: true }, _count: true }),
    db.apiKey.count({ where: { userId: user.id, revokedAt: null } }),
  ]);
  const downloads = apps.reduce((s, a) => s + a.downloadCount, 0);
  const ratings = apps.reduce((s, a) => s + a.ratingCount, 0);
  const avg = ratings ? apps.reduce((s, a) => s + a.ratingAvg * a.ratingCount, 0) / ratings : 0;

  return (
    <div>
      <PageHeader
        title="Mis apps"
        subtitle={`Hola, ${user.name ?? user.username}. Gestiona tus apps y sus fichas.`}
        actions={
          <Link href="/dashboard/apps/new" className="btn-primary">
            <Plus className="size-4" /> Nueva app
          </Link>
        }
      />
      <Flash searchParams={sp} />

      <div className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Apps" value={apps.length} hint={`${apps.filter((a) => a.status === "PUBLISHED").length} publicadas`} />
        <StatCard label="Descargas" value={formatNumber(downloads)} />
        <StatCard label="Valoración media" value={ratings ? avg.toFixed(1) : "—"} hint={`${ratings} reseñas`} />
        <StatCard label="Ventas" value={sales._count} hint={formatMoney((sales._sum.amountCents ?? 0) - (sales._sum.feeCents ?? 0))} />
      </div>

      {keys === 0 && (
        <Link href="/dashboard/keys" className="card mb-8 flex items-center gap-4 border-violet-500/30 bg-violet-500/5 p-5 transition hover:bg-violet-500/10">
          <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-violet-500/20 text-violet-200">
            <Bot className="size-5" />
          </div>
          <div>
            <div className="font-semibold text-white">Deja que tu IA publique por ti</div>
            <div className="text-sm text-zinc-400">Genera una API key y pásasela a Claude Code, Cursor o tu agente: creará la ficha y subirá la app.</div>
          </div>
        </Link>
      )}

      {apps.length === 0 ? (
        <div className="card p-12 text-center">
          <div className="text-4xl">🚀</div>
          <h2 className="mt-4 text-lg font-semibold text-white">Aún no has subido ninguna app</h2>
          <p className="mt-1 text-sm text-zinc-400">Conecta un repo de GitHub con releases o una web app y publícala en minutos.</p>
          <Link href="/dashboard/apps/new" className="btn-primary mt-6">
            <Plus className="size-4" /> Subir mi primera app
          </Link>
        </div>
      ) : (
        <div className="card divide-y divide-line">
          {apps.map((a) => (
            <Link key={a.id} href={`/dashboard/apps/${a.id}`} className="flex items-center gap-4 p-4 transition hover:bg-white/[0.02]">
              <AppIcon name={a.name} iconUrl={a.iconUrl} accentColor={a.accentColor} size={48} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate font-semibold text-white">{a.name}</span>
                  <StatusBadge status={a.status} label={APP_STATUS_LABEL[a.status]} />
                </div>
                <div className="truncate text-sm text-zinc-500">{a.tagline}</div>
                {a.syncError && <div className="truncate text-xs text-red-300">⚠ {a.syncError}</div>}
              </div>
              <div className="hidden items-center gap-5 text-sm text-zinc-400 md:flex">
                <span className="inline-flex items-center gap-1">
                  <Download className="size-4" /> {formatNumber(a.downloadCount)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Star className="size-4" /> {a.ratingCount ? a.ratingAvg.toFixed(1) : "—"}
                </span>
                <span className="w-24 text-right">{priceLabel(a)}</span>
                <span className="w-24 text-right text-xs text-zinc-500">{timeAgo(a.updatedAt)}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
