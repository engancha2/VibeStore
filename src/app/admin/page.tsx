import Link from "next/link";
import { CircleCheck, Circle } from "lucide-react";
import { db } from "@/lib/db";
import { INTEGRATIONS, getIntegration, getSiteSettings } from "@/lib/settings";
import { formatNumber, formatMoney, formatPrice, timeAgo } from "@/lib/utils";
import { AppIcon } from "@/components/AppIcon";
import { PageHeader, StatCard } from "@/components/ui";

export const metadata = { title: "Resumen" };

export default async function AdminHome() {
  const since = new Date(Date.now() - 30 * 86400_000);
  const [users, newUsers, published, pending, downloads30, revenue, reviews, pendingApps, integrations, site, daily] = await Promise.all([
    db.user.count(),
    db.user.count({ where: { createdAt: { gte: since } } }),
    db.app.count({ where: { status: "PUBLISHED" } }),
    db.app.count({ where: { status: "PENDING" } }),
    db.download.count({ where: { createdAt: { gte: since } } }),
    db.purchase.aggregate({ where: { status: "PAID" }, _sum: { amountCents: true, feeCents: true }, _count: true }),
    db.review.count(),
    db.app.findMany({ where: { status: "PENDING" }, include: { owner: true }, orderBy: { updatedAt: "asc" }, take: 5 }),
    Promise.all(INTEGRATIONS.map((i) => getIntegration(i.id))),
    getSiteSettings(),
    db.$queryRaw<{ day: Date; count: bigint }[]>`
      SELECT date_trunc('day', "createdAt") AS day, COUNT(*)::bigint AS count
      FROM "Download" WHERE "createdAt" >= ${since}
      GROUP BY 1 ORDER BY 1`,
  ]);

  const days = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(Date.now() - (29 - i) * 86400_000);
    const key = d.toISOString().slice(0, 10);
    const row = daily.find((r) => new Date(r.day).toISOString().slice(0, 10) === key);
    return { key, count: Number(row?.count ?? 0) };
  });
  const max = Math.max(1, ...days.map((d) => d.count));

  const checklist = [
    { done: users > 0, label: "Cuenta de administrador creada", href: "/admin/users" },
    { done: integrations.find((i) => i.def.id === "github")!.active, label: "GitHub conectado (login y descargas)", href: "/admin/integrations#github" },
    { done: integrations.find((i) => i.def.id === "resend")!.active, label: "Resend configurado (emails)", href: "/admin/integrations#resend" },
    { done: integrations.find((i) => i.def.id === "stripe")!.active, label: "Stripe configurado (apps de pago)", href: "/admin/integrations#stripe" },
    { done: integrations.find((i) => i.def.id === "google")!.active, label: "Login con Google (opcional)", href: "/admin/integrations#google" },
    { done: Boolean(process.env.APP_URL), label: "APP_URL definida en el entorno", href: "/admin/settings" },
  ];

  return (
    <div className="space-y-8">
      <PageHeader title="Resumen" subtitle={`Estado de ${site.name}`} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Usuarios" value={formatNumber(users)} hint={`+${newUsers} en 30 días`} />
        <StatCard label="Apps publicadas" value={published} hint={pending ? `${pending} pendientes de revisión` : "Nada pendiente"} />
        <StatCard label="Descargas (30 días)" value={formatNumber(downloads30)} />
        <StatCard
          label="Ventas"
          value={formatMoney(revenue._sum.amountCents ?? 0)}
          hint={`${revenue._count} ventas · comisión ${formatMoney(revenue._sum.feeCents ?? 0)}`}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <section className="card p-6">
          <h2 className="mb-4 font-semibold text-white">Descargas diarias</h2>
          <div className="flex h-40 items-end gap-1">
            {days.map((d) => (
              <div key={d.key} className="group relative flex-1">
                <div
                  className="w-full rounded-t bg-violet-500/70 transition group-hover:bg-violet-400"
                  style={{ height: `${Math.max(2, (d.count / max) * 150)}px` }}
                />
                <div className="pointer-events-none absolute bottom-full left-1/2 mb-1 hidden -translate-x-1/2 rounded bg-black px-2 py-1 text-xs whitespace-nowrap text-white group-hover:block">
                  {d.key.slice(5)}: {d.count}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-xs text-zinc-500">
            <span>hace 30 días</span>
            <span>hoy</span>
          </div>
          <p className="mt-4 text-xs text-zinc-500">{reviews} reseñas en total.</p>
        </section>

        <section className="card p-6">
          <h2 className="mb-4 font-semibold text-white">Puesta en marcha</h2>
          <ul className="space-y-2.5">
            {checklist.map((c) => (
              <li key={c.label}>
                <Link href={c.href} className="flex items-center gap-2.5 text-sm hover:text-white">
                  {c.done ? <CircleCheck className="size-4 text-emerald-400" /> : <Circle className="size-4 text-zinc-600" />}
                  <span className={c.done ? "text-zinc-400" : "text-zinc-200"}>{c.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="card p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-semibold text-white">Pendientes de revisión</h2>
          <Link href="/admin/apps?status=PENDING" className="text-sm text-zinc-400 hover:text-white">
            Ver todas →
          </Link>
        </div>
        {pendingApps.length === 0 ? (
          <p className="text-sm text-zinc-500">No hay apps esperando revisión. 🎉</p>
        ) : (
          <div className="divide-y divide-line">
            {pendingApps.map((a) => (
              <Link key={a.id} href={`/apps/${a.slug}`} className="flex items-center gap-3 py-3 hover:opacity-80">
                <AppIcon name={a.name} iconUrl={a.iconUrl} accentColor={a.accentColor} size={40} />
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-white">{a.name}</div>
                  <div className="text-xs text-zinc-500">
                    @{a.owner.username} · enviada {timeAgo(a.updatedAt)}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
