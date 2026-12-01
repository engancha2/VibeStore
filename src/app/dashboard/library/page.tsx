import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { formatDate, formatPrice } from "@/lib/utils";
import { AppIcon } from "@/components/AppIcon";
import { Stars } from "@/components/Stars";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Mi biblioteca" };

export default async function LibraryPage() {
  const user = await requireUser("/dashboard/library");
  const [purchases, reviews, downloads] = await Promise.all([
    db.purchase.findMany({ where: { userId: user.id, status: "PAID" }, include: { app: true }, orderBy: { createdAt: "desc" } }),
    db.review.findMany({ where: { userId: user.id }, include: { app: true }, orderBy: { createdAt: "desc" } }),
    db.download.findMany({
      where: { userId: user.id },
      distinct: ["appId"],
      orderBy: { createdAt: "desc" },
      take: 24,
      include: { app: true },
    }),
  ]);

  return (
    <div className="space-y-10">
      <PageHeader title="Mi biblioteca" subtitle="Tus compras, descargas y reseñas." />

      <section>
        <h2 className="mb-4 font-semibold text-white">Compras</h2>
        {purchases.length === 0 ? (
          <p className="text-sm text-zinc-500">No has comprado ninguna app todavía.</p>
        ) : (
          <div className="card divide-y divide-line">
            {purchases.map((p) => (
              <Link key={p.id} href={`/apps/${p.app.slug}`} className="flex items-center gap-4 p-4 hover:bg-white/[0.02]">
                <AppIcon name={p.app.name} iconUrl={p.app.iconUrl} accentColor={p.app.accentColor} size={44} />
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-white">{p.app.name}</div>
                  <div className="text-xs text-zinc-500">Comprada el {formatDate(p.createdAt)}</div>
                </div>
                <span className="text-sm text-zinc-300">{formatPrice(p.amountCents, p.currency)}</span>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-4 font-semibold text-white">Descargadas recientemente</h2>
        {downloads.length === 0 ? (
          <p className="text-sm text-zinc-500">Aún no has descargado nada.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {downloads.map((d) => (
              <Link key={d.id} href={`/apps/${d.app.slug}`} className="card flex items-center gap-3 p-3 hover:border-violet-500/40">
                <AppIcon name={d.app.name} iconUrl={d.app.iconUrl} accentColor={d.app.accentColor} size={40} />
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-white">{d.app.name}</div>
                  <div className="text-xs text-zinc-500">{formatDate(d.createdAt)}</div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-4 font-semibold text-white">Mis reseñas</h2>
        {reviews.length === 0 ? (
          <p className="text-sm text-zinc-500">No has escrito reseñas.</p>
        ) : (
          <div className="space-y-3">
            {reviews.map((r) => (
              <Link key={r.id} href={`/apps/${r.app.slug}#resenas`} className="card block p-4 hover:border-violet-500/40">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">{r.app.name}</span>
                  <Stars value={r.rating} />
                </div>
                <p className="mt-1 line-clamp-2 text-sm text-zinc-400">{r.body}</p>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
