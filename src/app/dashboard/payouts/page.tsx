import { CreditCard, ExternalLink } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getStripe } from "@/lib/stripe";
import { getSiteSettings } from "@/lib/settings";
import { stripeConnectAction, stripeDashboardAction } from "@/app/actions/dashboard";
import { formatDate, formatMoney, formatPrice } from "@/lib/utils";
import { Flash, Notice, PageHeader, StatCard } from "@/components/ui";
import { SubmitButton } from "@/components/client";

export const metadata = { title: "Ventas y cobros" };

export default async function PayoutsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  let [user, sp] = await Promise.all([requireUser("/dashboard/payouts"), searchParams]);
  const [stripe, site] = await Promise.all([getStripe(), getSiteSettings()]);

  // Refresca el estado de la cuenta conectada al volver del onboarding
  if (stripe && user.stripeAccountId) {
    try {
      const acct = await stripe.accounts.retrieve(user.stripeAccountId);
      if (acct.charges_enabled !== user.stripeChargesEnabled) {
        user = await db.user.update({ where: { id: user.id }, data: { stripeChargesEnabled: Boolean(acct.charges_enabled) } });
      }
    } catch {
      // cuenta borrada o clave cambiada
    }
  }

  const sales = await db.purchase.findMany({
    where: { app: { ownerId: user.id }, status: { in: ["PAID", "REFUNDED"] } },
    include: { app: { select: { name: true } }, user: { select: { username: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const paid = sales.filter((s) => s.status === "PAID");
  const gross = paid.reduce((s, p) => s + p.amountCents, 0);
  const net = paid.reduce((s, p) => s + p.amountCents - p.feeCents, 0);

  return (
    <div className="space-y-8">
      <PageHeader title="Ventas y cobros" subtitle={`La tienda se queda un ${site.platformFeePercent}% de cada venta. El resto es tuyo.`} />
      <Flash searchParams={sp} />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Ventas" value={paid.length} />
        <StatCard label="Ingresos brutos" value={formatMoney(gross)} />
        <StatCard label="Tu parte" value={formatMoney(net)} />
      </div>

      <section className="card space-y-4 p-6">
        <div className="flex items-center gap-3">
          <CreditCard className="size-5 text-violet-300" />
          <h2 className="font-semibold text-white">Cuenta de cobro (Stripe)</h2>
        </div>
        {!stripe ? (
          <Notice tone="warn">Los pagos aún no están activados en esta tienda. Puedes publicar apps gratuitas mientras tanto.</Notice>
        ) : user.stripeChargesEnabled ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-emerald-300">✓ Cuenta verificada. Recibirás el dinero de tus ventas automáticamente.</p>
            <form action={stripeDashboardAction}>
              <SubmitButton className="btn-secondary btn-sm" pendingText="Abriendo…">
                <ExternalLink className="size-4" /> Panel de Stripe
              </SubmitButton>
            </form>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-zinc-400">
              Conecta una cuenta de Stripe para cobrar tus apps de pago directamente. Si no la conectas, las ventas las cobra la tienda y te
              las liquida el administrador manualmente.
            </p>
            <form action={stripeConnectAction}>
              <SubmitButton pendingText="Abriendo Stripe…">{user.stripeAccountId ? "Completar verificación" : "Conectar con Stripe"}</SubmitButton>
            </form>
          </div>
        )}
      </section>

      <section className="card overflow-hidden">
        <table className="table-base">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>App</th>
              <th>Comprador</th>
              <th className="text-right">Importe</th>
              <th className="text-right">Tu parte</th>
            </tr>
          </thead>
          <tbody>
            {sales.length === 0 && (
              <tr>
                <td colSpan={5} className="py-8 text-center text-zinc-500">
                  Todavía no hay ventas.
                </td>
              </tr>
            )}
            {sales.map((s) => (
              <tr key={s.id} className={s.status === "REFUNDED" ? "opacity-50" : ""}>
                <td className="text-zinc-400">{formatDate(s.createdAt)}</td>
                <td className="text-zinc-200">{s.app.name}</td>
                <td className="text-zinc-400">@{s.user.username}</td>
                <td className="text-right text-zinc-200">
                  {formatMoney(s.amountCents, s.currency)} {s.status === "REFUNDED" && "(reembolsada)"}
                </td>
                <td className="text-right text-zinc-200">{formatMoney(s.amountCents - s.feeCents, s.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
