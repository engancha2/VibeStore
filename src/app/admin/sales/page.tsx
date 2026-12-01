import Link from "next/link";
import { db } from "@/lib/db";
import { formatDate, formatMoney, formatPrice } from "@/lib/utils";
import { PageHeader, StatCard } from "@/components/ui";

export const metadata = { title: "Ventas" };

const STATUS: Record<string, string> = { PAID: "Pagada", PENDING: "Pendiente", REFUNDED: "Reembolsada" };

export default async function AdminSalesPage() {
  const [purchases, totals] = await Promise.all([
    db.purchase.findMany({
      include: { app: { select: { name: true, slug: true, owner: { select: { username: true, stripeChargesEnabled: true } } } }, user: { select: { username: true } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    db.purchase.aggregate({ where: { status: "PAID" }, _sum: { amountCents: true, feeCents: true }, _count: true }),
  ]);
  const gross = totals._sum.amountCents ?? 0;
  const fees = totals._sum.feeCents ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader title="Ventas" subtitle="Compras de apps de pago. Las de desarrolladores sin Stripe Connect debes liquidarlas tú." />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Ventas" value={totals._count} />
        <StatCard label="Facturado" value={formatMoney(gross)} />
        <StatCard label="Comisión de la tienda" value={formatMoney(fees)} />
      </div>
      <div className="card overflow-x-auto">
        <table className="table-base">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>App</th>
              <th>Dev</th>
              <th>Comprador</th>
              <th>Estado</th>
              <th>Cobro al dev</th>
              <th className="text-right">Importe</th>
            </tr>
          </thead>
          <tbody>
            {purchases.length === 0 && (
              <tr>
                <td colSpan={7} className="py-8 text-center text-zinc-500">
                  Todavía no hay ventas.
                </td>
              </tr>
            )}
            {purchases.map((p) => (
              <tr key={p.id}>
                <td className="text-zinc-400">{formatDate(p.createdAt)}</td>
                <td>
                  <Link href={`/apps/${p.app.slug}`} className="text-zinc-200 hover:underline">
                    {p.app.name}
                  </Link>
                </td>
                <td className="text-zinc-400">@{p.app.owner.username}</td>
                <td className="text-zinc-400">@{p.user.username}</td>
                <td className="text-zinc-300">
                  {STATUS[p.status]} {p.provider === "dev" && <span className="badge bg-sky-500/15 text-sky-300">simulada</span>}
                </td>
                <td className="text-xs text-zinc-500">{p.app.owner.stripeChargesEnabled ? "Automático (Connect)" : "Manual"}</td>
                <td className="text-right text-zinc-200">{formatMoney(p.amountCents, p.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
