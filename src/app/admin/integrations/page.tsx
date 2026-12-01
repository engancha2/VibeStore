import { ExternalLink } from "lucide-react";
import { INTEGRATIONS, getIntegration, maskSecret, type IntegrationState } from "@/lib/settings";
import { getBaseUrl } from "@/lib/url";
import { resetIntegrationAction, saveIntegrationAction, testIntegrationAction } from "@/app/actions/admin";
import { Flash, Notice, PageHeader } from "@/components/ui";
import { CopyButton, SubmitButton } from "@/components/client";
import { GithubIcon, GoogleIcon } from "@/components/icons";
import { cn } from "@/lib/utils";

export const metadata = { title: "Integraciones" };

const LOGOS: Record<string, React.ReactNode> = {
  github: <GithubIcon className="size-6" />,
  google: <GoogleIcon className="size-6" />,
  resend: <span className="text-lg font-black">R</span>,
  stripe: <span className="text-lg font-black text-[#635bff]">S</span>,
  storage: <span className="text-lg">🗄️</span>,
  discord: <span className="text-lg">💬</span>,
  analytics: <span className="text-lg">📈</span>,
};

const TESTABLE = new Set(["github", "resend", "stripe", "storage", "discord"]);

export default async function IntegrationsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [sp, base, states] = await Promise.all([searchParams, getBaseUrl(), Promise.all(INTEGRATIONS.map((i) => getIntegration(i.id)))]);

  const hints: Record<string, { label: string; value: string }[]> = {
    github: [
      { label: "Homepage URL", value: base },
      { label: "Authorization callback URL", value: `${base}/auth/github/callback` },
    ],
    google: [
      { label: "Orígenes autorizados de JavaScript", value: base },
      { label: "URI de redirección autorizado", value: `${base}/auth/google/callback` },
    ],
    stripe: [
      { label: "URL del webhook", value: `${base}/api/webhooks/stripe` },
      {
        label: "Eventos",
        value:
          "checkout.session.completed, checkout.session.async_payment_succeeded, checkout.session.expired, charge.refunded, account.updated, customer.subscription.created, customer.subscription.updated, customer.subscription.deleted",
      },
    ],
    storage: [
      { label: "Origen CORS (se configura solo al pulsar «Probar»)", value: base },
      { label: "Permisos del token", value: "Object Read & Write sobre el bucket" },
    ],
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Integraciones"
        subtitle="Conecta servicios externos. Las claves se guardan cifradas (AES-256-GCM con APP_SECRET) en la base de datos."
      />
      <Flash searchParams={sp} />
      {!process.env.APP_URL && (
        <Notice tone="warn">
          No has definido <code>APP_URL</code> en el entorno. Las URLs de callback se están deduciendo de la petición ({base}). En Dokploy
          defínela con tu dominio público.
        </Notice>
      )}

      {states.map((s) => (
        <IntegrationCard key={s.def.id} state={s} hints={hints[s.def.id]} />
      ))}
    </div>
  );
}

function IntegrationCard({ state, hints }: { state: IntegrationState; hints?: { label: string; value: string }[] }) {
  const { def } = state;
  const status = state.active
    ? { label: "Activa", cls: "bg-emerald-500/15 text-emerald-300" }
    : state.configured
      ? { label: "Desactivada", cls: "bg-zinc-500/15 text-zinc-300" }
      : { label: "Sin configurar", cls: "bg-amber-500/15 text-amber-300" };

  return (
    <section id={def.id} className="card scroll-mt-24 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="grid size-12 shrink-0 place-items-center rounded-xl border border-line bg-bg">{LOGOS[def.id]}</div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-white">{def.name}</h2>
              <span className={cn("badge", status.cls)}>{status.label}</span>
            </div>
            <p className="mt-1 max-w-2xl text-sm text-zinc-400">{def.description}</p>
          </div>
        </div>
        {def.docsUrl && (
          <a href={def.docsUrl} target="_blank" rel="noopener noreferrer" className="btn-ghost btn-sm">
            {def.docsLabel ?? "Documentación"} <ExternalLink className="size-3.5" />
          </a>
        )}
      </div>

      {hints && (
        <div className="mt-5 space-y-2 rounded-xl border border-line bg-bg p-4">
          <div className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">Datos para configurar en {def.name}</div>
          {hints.map((h) => (
            <div key={h.label} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="text-zinc-400">{h.label}</span>
              <span className="flex min-w-0 items-center gap-2">
                <code className="truncate text-xs text-zinc-200">{h.value}</code>
                <CopyButton text={h.value} />
              </span>
            </div>
          ))}
        </div>
      )}

      <form action={saveIntegrationAction.bind(null, def.id)} className="mt-5 space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          {def.fields.map((f) => {
            const source = state.sources[f.key];
            const current = state.values[f.key];
            return (
              <label key={f.key} className="block">
                <span className="label flex items-center gap-2">
                  {f.label}
                  {source === "env" && <span className="badge bg-sky-500/15 text-sky-300">desde .env</span>}
                </span>
                {f.secret ? (
                  <input
                    name={f.key}
                    type="password"
                    autoComplete="off"
                    className="input font-mono"
                    placeholder={current ? `${maskSecret(current)} (déjalo vacío para no cambiarlo)` : f.placeholder}
                  />
                ) : (
                  <input
                    name={f.key}
                    defaultValue={source === "db" ? current : ""}
                    className="input"
                    placeholder={source === "env" ? current : f.placeholder}
                    autoComplete="off"
                  />
                )}
                {f.help && <span className="help block">{f.help}</span>}
              </label>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-zinc-300">
            <input type="checkbox" name="enabled" defaultChecked={state.enabled} className="size-4 accent-violet-500" />
            Activada
          </label>
          <div className="flex flex-wrap gap-2">
            {TESTABLE.has(def.id) && state.configured && (
              <SubmitButton className="btn-ghost btn-sm" formAction={testIntegrationAction.bind(null, def.id)} pendingText="Probando…">
                Probar conexión
              </SubmitButton>
            )}
            {Object.values(state.sources).includes("db") && (
              <SubmitButton
                className="btn-ghost btn-sm text-red-300"
                formAction={resetIntegrationAction.bind(null, def.id)}
                confirm={`¿Borrar la configuración de ${def.name}?`}
              >
                Borrar
              </SubmitButton>
            )}
            <SubmitButton className="btn-primary btn-sm">Guardar</SubmitButton>
          </div>
        </div>
      </form>
    </section>
  );
}
