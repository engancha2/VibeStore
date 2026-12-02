import Link from "next/link";
import { Bot, FileJson, GitBranch, KeyRound, Rocket } from "lucide-react";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getSiteSettings } from "@/lib/settings";
import { getBaseUrl } from "@/lib/url";
import { agentPrompt } from "@/lib/agent-prompt";
import { githubActionExample, manifestExample } from "@/lib/docs";
import { MANIFEST_FILE } from "@/lib/sync";
import { CopyButton } from "@/components/client";
import { formatGB, getPlans } from "@/lib/billing";
import { formatMoney } from "@/lib/utils";

export const metadata = { title: "Publica con tu IA" };

export default async function DevelopersPage() {
  const [site, base, user, categories, plans] = await Promise.all([
    getSiteSettings(),
    getBaseUrl(),
    getCurrentUser(),
    db.category.findMany({ orderBy: { order: "asc" }, select: { slug: true } }),
    getPlans(),
  ]);
  const cats = categories.map((c) => c.slug);
  const prompt = agentPrompt(base, site.name, cats);
  const manifest = manifestExample(cats);
  const action = githubActionExample(base);

  const steps = [
    { icon: <KeyRound className="size-5" />, title: "Genera una API key", text: "En tu panel, sección «API keys para IA». Se muestra una sola vez." },
    { icon: <Bot className="size-5" />, title: "Pásasela a tu agente", text: "Claude Code, Cursor, Codex… Copia el prompt de abajo y pégalo en tu proyecto." },
    { icon: <GitBranch className="size-5" />, title: "Releases en GitHub", text: "Tu IA compila y sube los binarios a una release. La tienda los detecta solos." },
    { icon: <Rocket className="size-5" />, title: "Ficha publicada", text: "La IA crea la ficha, sube icono y capturas, y la envía a publicar." },
  ];

  return (
    <div className="container-page py-14">
      <div className="max-w-3xl">
        <span className="chip">
          <Bot className="size-3.5" /> Para vibecoders
        </span>
        <h1 className="mt-4 text-4xl font-black tracking-tight text-white">Publica tu app sin salir del editor</h1>
        <p className="mt-4 text-lg text-zinc-400">
          {site.name} tiene una API pensada para agentes de IA. Tu agente crea la ficha, sube las capturas y sincroniza las descargas desde
          las releases de GitHub. Tú solo revisas.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href={user ? "/dashboard/keys" : "/register"} className="btn-primary">
            <KeyRound className="size-4" /> {user ? "Generar API key" : "Crear cuenta gratis"}
          </Link>
          <a href="/llms.txt" className="btn-secondary">
            Ver llms.txt
          </a>
        </div>
      </div>

      <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((s, i) => (
          <div key={s.title} className="card p-5">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-violet-500/15 text-violet-200">{s.icon}</span>
              <span className="text-xs font-bold text-zinc-600">0{i + 1}</span>
            </div>
            <h3 className="mt-4 font-semibold text-white">{s.title}</h3>
            <p className="mt-1 text-sm text-zinc-400">{s.text}</p>
          </div>
        ))}
      </div>

      <div className="mt-14 space-y-12">
        <DocBlock title="1. El prompt para tu agente" copy={prompt}>
          <p className="mb-3 text-sm text-zinc-400">
            Sustituye <code className="text-pink-200">{"{{API_KEY}}"}</code> por tu key (o genérala en el panel: allí el prompt ya viene relleno).
          </p>
          <Code>{prompt}</Code>
        </DocBlock>

        <section id="manifiesto" className="scroll-mt-24">
          <DocBlock title={`2. Manifiesto ${MANIFEST_FILE} (opcional)`} copy={manifest}>
            <p className="mb-3 text-sm text-zinc-400">
              Pon este archivo en la raíz del repo. Cada vez que se sincroniza (manualmente, por API o desde GitHub Actions) la ficha se actualiza
              con él. Las imágenes con ruta relativa se importan del repo, aunque sea privado.
            </p>
            <Code>{manifest}</Code>
          </DocBlock>
        </section>

        <DocBlock title="3. Actualización automática con GitHub Actions" copy={action}>
          <p className="mb-3 text-sm text-zinc-400">
            Guarda tu API key como secret <code className="text-pink-200">VIBECODERSTORE_API_KEY</code> y el slug como variable{" "}
            <code className="text-pink-200">VIBECODERSTORE_SLUG</code>. Cada release nueva aparecerá en la tienda al momento.
          </p>
          <Code>{action}</Code>
        </DocBlock>

        <section id="planes" className="scroll-mt-24">
          <h2 className="mb-2 text-xl font-bold text-white">4. ¿Sin GitHub? Sube los binarios directamente</h2>
          <p className="mb-4 text-sm text-zinc-400">
            Con un plan de almacenamiento subes tus .apk, .exe, .msi, .dmg, .AppImage… a la tienda desde la web o con tu IA, sin repos ni
            releases.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            {plans.map((p) => (
              <div key={p.id} className="card p-5">
                <div className="flex items-baseline justify-between">
                  <h3 className="font-bold text-white">{p.name}</h3>
                  <span className="text-lg font-black text-white">
                    {formatMoney(p.priceCents, p.currency)}
                    <span className="text-sm font-normal text-zinc-500">/mes</span>
                  </span>
                </div>
                <p className="mt-1 text-sm text-zinc-400">
                  {formatGB(p.storageBytes)} de almacenamiento · archivos de hasta {formatGB(p.maxFileBytes)}
                </p>
              </div>
            ))}
          </div>
          <Link href={user ? "/dashboard/storage" : "/register"} className="btn-secondary mt-4">
            Ver planes
          </Link>
        </section>

        <section id="enlaces" className="scroll-mt-24">
          <h2 className="mb-2 text-xl font-bold text-white">5. ¿Ya se descarga en tu web o en otra tienda? Enlaces externos</h2>
          <p className="text-sm text-zinc-400">
            Si tu app es gratis y ya está en tu web, Google Play, App Store, Microsoft Store, F-Droid, itch.io… no tienes que subir nada:
            añade los enlaces en la ficha (o con tu IA, campo <code className="text-pink-200">links</code>). Se muestran como «Descarga
            externa» con su dominio y cada clic cuenta como descarga. Gratis, solo para apps gratuitas.
          </p>
        </section>

        <section>
          <h2 className="mb-4 flex items-center gap-2 text-xl font-bold text-white">
            <FileJson className="size-5 text-violet-300" /> Referencia de la API
          </h2>
          <div className="card overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Método</th>
                  <th>Ruta</th>
                  <th>Qué hace</th>
                </tr>
              </thead>
              <tbody className="font-mono text-xs">
                {[
                  ["GET", "/api/v1/meta", "Categorías, plataformas y herramientas válidas (sin auth)"],
                  ["GET", "/api/v1/me", "Usuario dueño de la key"],
                  ["GET", "/api/v1/apps", "Tus apps"],
                  ["POST", "/api/v1/apps", "Crear ficha (+ sync si envías github)"],
                  ["GET", "/api/v1/apps/{slug}", "Ver ficha y releases"],
                  ["PATCH", "/api/v1/apps/{slug}", "Actualizar campos"],
                  ["DELETE", "/api/v1/apps/{slug}", "Borrar (si no tiene ventas)"],
                  ["POST", "/api/v1/apps/{slug}/sync", "Sincronizar releases y manifiesto"],
                  ["POST", "/api/v1/apps/{slug}/submit", "Publicar / enviar a revisión"],
                  ["POST", "/api/v1/uploads", "Subir imagen (multipart «file»)"],
                  ["GET", "/api/v1/storage", "Tu plan de almacenamiento y espacio usado"],
                  ["POST", "/api/v1/files", "Reservar subida directa de un binario (URL firmada)"],
                  ["POST", "/api/v1/files/{id}/complete", "Confirmar la subida"],
                  ["POST", "/api/v1/apps/{slug}/releases", "Crear versión con binarios subidos"],
                ].map(([m, p, d]) => (
                  <tr key={m + p}>
                    <td className="font-bold text-violet-300">{m}</td>
                    <td className="text-zinc-200">{p}</td>
                    <td className="font-sans text-zinc-400">{d}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-sm text-zinc-500">
            Detalle de campos, formatos de archivo reconocidos y ejemplos en{" "}
            <a href="/llms.txt" className="link">
              /llms.txt
            </a>
            .
          </p>
        </section>
      </div>
    </div>
  );
}

function DocBlock({ title, copy, children }: { title: string; copy: string; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-white">{title}</h2>
        <CopyButton text={copy} />
      </div>
      {children}
    </section>
  );
}

function Code({ children }: { children: string }) {
  return (
    <pre className="scrollbar-thin overflow-x-auto rounded-2xl border border-line bg-surface p-5 text-[13px] leading-6 text-zinc-300">{children}</pre>
  );
}
