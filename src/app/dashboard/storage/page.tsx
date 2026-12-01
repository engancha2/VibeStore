import Link from "next/link";
import { Check, CreditCard, HardDrive, Trash } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { formatGB, getPlanState, getPlans, upsertFromStripe } from "@/lib/billing";
import { devPurchasesAllowed, getStripe } from "@/lib/stripe";
import { storageEnabled } from "@/lib/s3";
import { billingPortalAction, cancelLocalSubscriptionAction, deleteFileAction, subscribeAction } from "@/app/actions/storage";
import { cn, formatBytes, formatDate, formatMoney } from "@/lib/utils";
import { Flash, Notice, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/client";

export const metadata = { title: "Almacenamiento" };

const STATUS: Record<string, string> = {
  active: "Activo",
  trialing: "En prueba",
  past_due: "Pago pendiente",
  unpaid: "Impagado",
  canceled: "Cancelado",
  incomplete: "Incompleto",
  incomplete_expired: "Caducado",
  paused: "Pausado",
};

export default async function StoragePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [user, sp] = await Promise.all([requireUser("/dashboard/storage"), searchParams]);

  // Vuelta del checkout de Stripe: sincronizamos sin esperar al webhook
  let checkoutOk = false;
  if (typeof sp.checkout === "string") {
    const stripe = await getStripe();
    if (stripe) {
      try {
        const session = await stripe.checkout.sessions.retrieve(sp.checkout);
        if (session.client_reference_id === user.id && typeof session.subscription === "string") {
          await upsertFromStripe(await stripe.subscriptions.retrieve(session.subscription));
          checkoutOk = true;
        }
      } catch {
        // el webhook lo hará
      }
    }
  }

  const [state, plans, files, enabled, stripe, devMode] = await Promise.all([
    getPlanState(user),
    getPlans(),
    db.storedFile.findMany({
      where: { userId: user.id, status: "ready" },
      include: { asset: { include: { release: { include: { app: { select: { name: true, id: true } } } } } } },
      orderBy: { createdAt: "desc" },
    }),
    storageEnabled(),
    getStripe(),
    devPurchasesAllowed(),
  ]);
  const sub = state.sub;
  const pct = state.quotaBytes > 0n && !state.unlimited ? Math.min(100, (Number(state.usedBytes) / Number(state.quotaBytes)) * 100) : 0;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Almacenamiento"
        subtitle="Sube tus apps directamente a la tienda (sin GitHub) con un plan mensual."
      />
      <Flash searchParams={sp} />
      {checkoutOk && <Notice>¡Suscripción activada! Ya puedes subir versiones desde la ficha de cada app.</Notice>}
      {!enabled && (
        <Notice tone="warn">La subida directa aún no está disponible: el administrador debe configurar el almacenamiento (R2 / Wasabi).</Notice>
      )}

      {/* Estado actual */}
      <section className="card space-y-4 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-xl bg-violet-500/15 text-violet-200">
              <HardDrive className="size-5" />
            </span>
            <div>
              <div className="font-semibold text-white">
                {state.unlimited ? "Administrador · sin límite" : sub ? `Plan ${sub.plan.name}` : "Sin plan"}
                {sub && !state.unlimited && (
                  <span className={cn("badge ml-2", state.active ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300")}>
                    {STATUS[sub.status] ?? sub.status}
                    {sub.provider === "dev" && " (simulado)"}
                    {sub.provider === "manual" && " (asignado)"}
                  </span>
                )}
              </div>
              <div className="text-sm text-zinc-500">
                {state.unlimited
                  ? "Los administradores pueden subir sin plan."
                  : sub && state.active
                    ? sub.cancelAtPeriodEnd
                      ? `Se cancela el ${formatDate(sub.currentPeriodEnd)}`
                      : sub.currentPeriodEnd
                        ? `Se renueva el ${formatDate(sub.currentPeriodEnd)}`
                        : "Sin fecha de caducidad"
                    : "Elige un plan para subir tus binarios."}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {user.stripeCustomerId && stripe && (
              <form action={billingPortalAction}>
                <SubmitButton className="btn-secondary btn-sm" pendingText="Abriendo…">
                  <CreditCard className="size-4" /> Facturación y cancelar
                </SubmitButton>
              </form>
            )}
            {sub && sub.provider !== "stripe" && state.active && !state.unlimited && (
              <form action={cancelLocalSubscriptionAction}>
                <SubmitButton className="btn-ghost btn-sm" confirm="¿Cancelar el plan? Tus descargas seguirán 30 días.">
                  Cancelar plan
                </SubmitButton>
              </form>
            )}
          </div>
        </div>

        {!state.unlimited && (state.active || state.usedBytes > 0n) && (
          <div>
            <div className="mb-1.5 flex justify-between text-xs text-zinc-400">
              <span>
                {formatGB(state.usedBytes)} usados{state.active && ` de ${formatGB(state.quotaBytes)}`}
              </span>
              {state.active && <span>{pct.toFixed(0)}%</span>}
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-white/5">
              <div
                className={cn("h-full rounded-full", pct > 90 ? "bg-red-500" : pct > 75 ? "bg-amber-400" : "bg-violet-500")}
                style={{ width: `${state.active ? pct : 100}%` }}
              />
            </div>
          </div>
        )}

        {!state.active && state.lapsedAt && state.usedBytes > 0n && (
          <Notice tone="warn">
            {state.inGrace
              ? `Tu plan ha vencido. Tus descargas siguen activas hasta el ${formatDate(state.graceEndsAt)}; después tus apps se ocultarán y los archivos se borrarán el ${formatDate(state.deleteAt)}. Renueva para evitarlo.`
              : `Tu plan venció y tus descargas directas están desactivadas. Los archivos se borrarán el ${formatDate(state.deleteAt)} si no renuevas.`}
          </Notice>
        )}
      </section>

      {/* Planes */}
      {!state.unlimited && (
        <section>
          <h2 className="mb-4 font-semibold text-white">Planes</h2>
          {!stripe && !devMode && <Notice tone="warn">Los pagos aún no están activados en la tienda.</Notice>}
          <div className="grid gap-4 md:grid-cols-2">
            {plans.map((p) => {
              const current = sub?.planId === p.id && state.active;
              return (
                <div key={p.id} className={cn("card flex flex-col p-6", current && "border-violet-500/60 bg-violet-500/5")}>
                  <div className="flex items-baseline justify-between">
                    <h3 className="text-lg font-bold text-white">{p.name}</h3>
                    {current && <span className="badge bg-violet-500/20 text-violet-200">Tu plan</span>}
                  </div>
                  {p.description && <p className="mt-1 text-sm text-zinc-400">{p.description}</p>}
                  <div className="mt-4">
                    <span className="text-3xl font-black text-white">{formatMoney(p.priceCents, p.currency)}</span>
                    <span className="text-zinc-500"> /mes</span>
                  </div>
                  <ul className="mt-4 space-y-2 text-sm text-zinc-300">
                    <li className="flex gap-2">
                      <Check className="size-4 text-emerald-400" /> {formatGB(p.storageBytes)} de almacenamiento
                    </li>
                    <li className="flex gap-2">
                      <Check className="size-4 text-emerald-400" /> Archivos de hasta {formatGB(p.maxFileBytes)}
                    </li>
                    <li className="flex gap-2">
                      <Check className="size-4 text-emerald-400" /> .apk, .exe, .msi, .dmg, .AppImage, .deb, .zip…
                    </li>
                    <li className="flex gap-2">
                      <Check className="size-4 text-emerald-400" /> Subida desde la web o con tu IA (API)
                    </li>
                  </ul>
                  <form action={subscribeAction.bind(null, p.id)} className="mt-6">
                    <SubmitButton className={current ? "btn-secondary w-full" : "btn-primary w-full"} pendingText="Un momento…">
                      {current ? "Plan actual" : state.active && sub ? `Cambiar a ${p.name}` : `Elegir ${p.name}`}
                    </SubmitButton>
                  </form>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-zinc-500">
            Si dejas de pagar, tus descargas siguen 30 días; después tus apps subidas se ocultan y los archivos se borran a los 90 días.
          </p>
        </section>
      )}

      {/* Archivos */}
      <section className="card overflow-x-auto">
        <div className="flex items-center justify-between px-5 pt-5">
          <h2 className="font-semibold text-white">Tus archivos</h2>
          <span className="text-xs text-zinc-500">{files.length} archivos</span>
        </div>
        <table className="table-base mt-3">
          <thead>
            <tr>
              <th>Archivo</th>
              <th>App / versión</th>
              <th>Tamaño</th>
              <th>Subido</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {files.length === 0 && (
              <tr>
                <td colSpan={5} className="py-8 text-center text-zinc-500">
                  Aún no has subido archivos. Hazlo desde la ficha de cada app, sección «Subir versión directamente».
                </td>
              </tr>
            )}
            {files.map((f) => (
              <tr key={f.id}>
                <td className="max-w-64 truncate text-zinc-200">{f.name}</td>
                <td className="text-zinc-400">
                  {f.asset ? (
                    <Link href={`/dashboard/apps/${f.asset.release.app.id}#releases`} className="hover:text-white">
                      {f.asset.release.app.name} · {f.asset.release.tag}
                    </Link>
                  ) : (
                    "Sin usar"
                  )}
                </td>
                <td className="text-zinc-400">{formatBytes(f.size)}</td>
                <td className="text-zinc-400">{formatDate(f.createdAt)}</td>
                <td className="text-right">
                  <form action={deleteFileAction.bind(null, f.id)}>
                    <SubmitButton
                      className="btn-ghost btn-sm text-red-300"
                      confirm={`¿Borrar ${f.name}? ${f.asset ? "Dejará de poder descargarse." : ""}`}
                      pendingText="…"
                    >
                      <Trash className="size-3.5" />
                    </SubmitButton>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
