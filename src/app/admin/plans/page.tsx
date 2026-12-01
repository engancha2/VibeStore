import Link from "next/link";
import { db } from "@/lib/db";
import { formatGB, getPlans, lapseDate, GRACE_DAYS } from "@/lib/billing";
import { storageEnabled } from "@/lib/s3";
import {
  assignPlanAction,
  cancelSubscriptionAction,
  deletePlanAction,
  runMaintenanceAction,
  savePlanAction,
} from "@/app/actions/admin";
import { formatDate, formatMoney } from "@/lib/utils";
import { Field, Flash, Notice, PageHeader, StatCard } from "@/components/ui";
import { SubmitButton } from "@/components/client";

export const metadata = { title: "Planes" };

const gb = (b: bigint) => (Number(b) / 1024 ** 3).toString();

export default async function AdminPlansPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const [plans, subs, enabled, usage] = await Promise.all([
    getPlans(false),
    db.subscription.findMany({ include: { plan: true, user: { select: { username: true, id: true } } }, orderBy: { updatedAt: "desc" }, take: 200 }),
    storageEnabled(),
    db.storedFile.groupBy({ by: ["userId"], _sum: { size: true } }),
  ]);
  const usedBy = (userId: string) => usage.find((u) => u.userId === userId)?._sum.size ?? 0n;
  const active = subs.filter((s) => s.status === "active" || s.status === "trialing");
  const mrr = active.filter((s) => s.provider === "stripe").reduce((n, s) => n + s.plan.priceCents, 0);
  const totalUsed = usage.reduce((n, u) => n + (u._sum.size ?? 0n), 0n);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Planes de almacenamiento"
        subtitle="Suscripciones mensuales para subir binarios directamente (sin GitHub)."
        actions={
          <form action={runMaintenanceAction}>
            <SubmitButton className="btn-secondary btn-sm" pendingText="Ejecutando…">
              Ejecutar mantenimiento
            </SubmitButton>
          </form>
        }
      />
      <Flash searchParams={sp} />
      {!enabled && (
        <Notice tone="warn">
          Configura el almacenamiento (R2 / Wasabi) en{" "}
          <Link href="/admin/integrations#storage" className="link">
            Integraciones
          </Link>{" "}
          para activar la subida directa.
        </Notice>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Suscriptores activos" value={active.length} />
        <StatCard label="Ingresos mensuales (Stripe)" value={formatMoney(mrr)} />
        <StatCard label="Almacenamiento usado" value={formatGB(totalUsed)} />
      </div>

      <section className="space-y-4">
        <h2 className="font-semibold text-white">Planes</h2>
        {plans.map((p) => (
          <form key={p.id} action={savePlanAction.bind(null, p.id)} className="card grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-6 lg:items-end">
            <Field label="Nombre" className="lg:col-span-1">
              <input name="name" defaultValue={p.name} required className="input" />
            </Field>
            <Field label="Precio (€/mes)">
              <input name="price" defaultValue={(p.priceCents / 100).toString()} inputMode="decimal" className="input" />
            </Field>
            <Field label="Almacenamiento (GB)">
              <input name="storageGB" defaultValue={gb(p.storageBytes)} inputMode="decimal" className="input" />
            </Field>
            <Field label="Máx. por archivo (GB)">
              <input name="maxFileGB" defaultValue={gb(p.maxFileBytes)} inputMode="decimal" className="input" />
            </Field>
            <Field label="Orden">
              <input name="order" type="number" defaultValue={p.order} className="input" />
            </Field>
            <label className="flex items-center gap-2 pb-3 text-sm text-zinc-300">
              <input type="checkbox" name="active" defaultChecked={p.active} className="accent-violet-500" /> Contratable
            </label>
            <Field label="Descripción" className="sm:col-span-2 lg:col-span-4">
              <input name="description" defaultValue={p.description ?? ""} className="input" />
            </Field>
            <div className="flex gap-2 lg:col-span-2 lg:justify-end">
              <SubmitButton className="btn-primary btn-sm">Guardar</SubmitButton>
              <SubmitButton
                className="btn-ghost btn-sm text-red-300"
                formAction={deletePlanAction.bind(null, p.id)}
                confirm={`¿Eliminar el plan ${p.name}? Si tiene suscriptores solo se desactivará.`}
              >
                Eliminar
              </SubmitButton>
            </div>
          </form>
        ))}
        <details className="card p-5">
          <summary className="cursor-pointer text-sm font-semibold text-violet-300">+ Nuevo plan</summary>
          <form action={savePlanAction.bind(null, null)} className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
            <Field label="Nombre">
              <input name="name" required className="input" placeholder="Estudio" />
            </Field>
            <Field label="Precio (€/mes)">
              <input name="price" inputMode="decimal" className="input" placeholder="20" />
            </Field>
            <Field label="Almacenamiento (GB)">
              <input name="storageGB" inputMode="decimal" className="input" placeholder="1000" />
            </Field>
            <Field label="Máx. por archivo (GB)">
              <input name="maxFileGB" inputMode="decimal" className="input" placeholder="5" />
            </Field>
            <SubmitButton className="btn-primary">Crear plan</SubmitButton>
          </form>
        </details>
        <p className="text-xs text-zinc-500">
          Al cambiar el precio, los nuevos suscriptores pagan el precio nuevo; los existentes mantienen el suyo hasta que cambien de plan.
        </p>
      </section>

      <section className="card space-y-4 p-6">
        <h2 className="font-semibold text-white">Asignar un plan manualmente</h2>
        <p className="text-sm text-zinc-400">Para regalar almacenamiento o cobrarlo por otra vía. No pasa por Stripe.</p>
        <form action={assignPlanAction} className="grid gap-3 sm:grid-cols-[1fr_1fr_140px_auto] sm:items-end">
          <Field label="Usuario">
            <input name="username" required placeholder="@usuario" className="input" />
          </Field>
          <Field label="Plan">
            <select name="planId" className="input">
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {formatGB(p.storageBytes)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Meses (0 = siempre)">
            <input name="months" type="number" min={0} defaultValue={1} className="input" />
          </Field>
          <SubmitButton className="btn-secondary">Asignar</SubmitButton>
        </form>
      </section>

      <section className="card overflow-x-auto">
        <h2 className="px-5 pt-5 font-semibold text-white">Suscripciones</h2>
        <table className="table-base mt-3">
          <thead>
            <tr>
              <th>Usuario</th>
              <th>Plan</th>
              <th>Estado</th>
              <th>Origen</th>
              <th>Renueva / vence</th>
              <th>Uso</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {subs.length === 0 && (
              <tr>
                <td colSpan={7} className="py-8 text-center text-zinc-500">
                  Todavía no hay suscripciones.
                </td>
              </tr>
            )}
            {subs.map((s) => {
              const lapsed = lapseDate(s);
              const isActive = !lapsed;
              return (
                <tr key={s.id}>
                  <td>
                    <Link href={`/u/${s.user.username}`} className="text-zinc-200 hover:underline">
                      @{s.user.username}
                    </Link>
                  </td>
                  <td className="text-zinc-300">{s.plan.name}</td>
                  <td>
                    <span className={isActive ? "badge bg-emerald-500/15 text-emerald-300" : "badge bg-amber-500/15 text-amber-300"}>{s.status}</span>
                    {lapsed && (
                      <div className="mt-1 text-xs text-zinc-500">
                        gracia hasta {formatDate(new Date(lapsed.getTime() + GRACE_DAYS * 86400_000))}
                      </div>
                    )}
                  </td>
                  <td className="text-xs text-zinc-500">{s.provider}</td>
                  <td className="text-zinc-400">{s.currentPeriodEnd ? formatDate(s.currentPeriodEnd) : "—"}</td>
                  <td className="text-zinc-400">
                    {formatGB(usedBy(s.userId))} / {formatGB(s.plan.storageBytes)}
                  </td>
                  <td className="text-right">
                    {isActive && (
                      <form action={cancelSubscriptionAction.bind(null, s.id)}>
                        <SubmitButton className="btn-ghost btn-sm text-red-300" confirm={`¿Cancelar la suscripción de @${s.user.username}?`}>
                          Cancelar
                        </SubmitButton>
                      </form>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}
