import Link from "next/link";
import { ArrowRight, Bot, Search, Sparkles } from "lucide-react";
import { db } from "@/lib/db";
import { appCardSelect, buildWhere } from "@/lib/catalog";
import { PLATFORMS } from "@/lib/constants";
import { getSiteSettings } from "@/lib/settings";
import { AppGrid } from "@/components/AppCard";
import { PlatformIcon } from "@/components/icons";
import { formatNumber } from "@/lib/utils";

export default async function HomePage() {
  const where = buildWhere({});
  const [site, featured, fresh, topRated, categories, stats] = await Promise.all([
    getSiteSettings(),
    db.app.findMany({ where: { ...where, featured: true }, select: appCardSelect, take: 4, orderBy: { downloadCount: "desc" } }),
    db.app.findMany({ where, select: appCardSelect, take: 8, orderBy: { publishedAt: "desc" } }),
    db.app.findMany({ where: { ...where, ratingCount: { gt: 0 } }, select: appCardSelect, take: 8, orderBy: [{ ratingAvg: "desc" }, { ratingCount: "desc" }] }),
    db.category.findMany({ orderBy: { order: "asc" }, include: { _count: { select: { apps: { where } } } } }),
    Promise.all([db.app.count({ where }), db.user.count({ where: { apps: { some: where } } }), db.app.aggregate({ where, _sum: { downloadCount: true } })]),
  ]);
  const [appCount, devCount, downloads] = stats;

  return (
    <>
      <section className="relative overflow-hidden border-b border-line">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(139,92,246,0.25),transparent_60%)]" />
        <div className="pointer-events-none absolute -top-40 right-0 size-[500px] rounded-full bg-fuchsia-500/10 blur-3xl" />
        <div className="container-page relative py-20 text-center sm:py-28">
          <span className="chip border-violet-500/30 bg-violet-500/10 text-violet-200">
            <Sparkles className="size-3.5" /> Apps creadas con IA por vibecoders
          </span>
          <h1 className="mx-auto mt-6 max-w-3xl text-4xl font-black tracking-tight text-white sm:text-6xl">
            {site.tagline.split(" ").slice(0, -1).join(" ")}{" "}
            <span className="bg-linear-to-r from-violet-400 to-fuchsia-400 bg-clip-text text-transparent">
              {site.tagline.split(" ").slice(-1)}
            </span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-zinc-400">{site.description}</p>

          <form action="/apps" className="relative mx-auto mt-8 max-w-xl">
            <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-zinc-500" />
            <input name="q" placeholder="¿Qué app buscas?" className="input h-14 rounded-2xl pl-12 text-base" />
            <button className="btn-primary absolute top-2 right-2 h-10">Buscar</button>
          </form>

          <div className="mt-6 flex flex-wrap justify-center gap-2">
            {PLATFORMS.map((p) => (
              <Link key={p.id} href={`/apps?platform=${p.id}`} className="chip hover:border-violet-500/50 hover:text-white">
                <PlatformIcon platform={p.id} className="size-3.5" /> {p.label}
              </Link>
            ))}
          </div>

          <div className="mt-10 flex justify-center gap-10 text-sm text-zinc-500">
            <div>
              <div className="text-2xl font-bold text-white">{formatNumber(appCount)}</div>apps
            </div>
            <div>
              <div className="text-2xl font-bold text-white">{formatNumber(devCount)}</div>vibecoders
            </div>
            <div>
              <div className="text-2xl font-bold text-white">{formatNumber(downloads._sum.downloadCount ?? 0)}</div>descargas
            </div>
          </div>
        </div>
      </section>

      <div className="container-page space-y-16 py-14">
        {featured.length > 0 && (
          <Section title="Destacadas" href="/apps">
            <AppGrid apps={featured} />
          </Section>
        )}

        <Section title="Categorías">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {categories.map((c) => (
              <Link
                key={c.id}
                href={`/apps?category=${c.slug}`}
                className="card flex flex-col gap-1 p-4 transition hover:border-violet-500/40 hover:bg-surface-2"
              >
                <span className="text-2xl">{c.emoji}</span>
                <span className="text-sm font-semibold text-zinc-200">{c.name}</span>
                <span className="text-xs text-zinc-500">{c._count.apps} apps</span>
              </Link>
            ))}
          </div>
        </Section>

        <Section title="Recién llegadas" href="/apps?sort=new">
          <AppGrid apps={fresh} empty="Todavía no hay apps publicadas. ¡Sé el primero!" />
        </Section>

        {topRated.length > 0 && (
          <Section title="Mejor valoradas" href="/apps?sort=rating">
            <AppGrid apps={topRated} />
          </Section>
        )}

        <section className="card relative overflow-hidden p-8 sm:p-12">
          <div className="pointer-events-none absolute -right-20 -bottom-20 size-80 rounded-full bg-violet-500/20 blur-3xl" />
          <div className="relative grid items-center gap-8 lg:grid-cols-2">
            <div>
              <span className="chip">
                <Bot className="size-3.5" /> Para vibecoders
              </span>
              <h2 className="mt-4 text-3xl font-bold text-white">Deja que tu IA publique la app por ti</h2>
              <p className="mt-3 text-zinc-400">
                Genera una API key, pásasela a Claude Code, Cursor o tu agente favorito, y él creará la ficha, subirá capturas y
                sincronizará las descargas desde las releases de GitHub. Gratis o de pago.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link href="/developers" className="btn-primary">
                  Cómo funciona <ArrowRight className="size-4" />
                </Link>
                <Link href="/dashboard/keys" className="btn-secondary">
                  Generar API key
                </Link>
              </div>
            </div>
            <pre className="scrollbar-thin overflow-x-auto rounded-xl border border-line bg-bg p-5 text-xs leading-6 text-zinc-300">
{`> Publica esta app en ${site.name}.
  Usa la API key de $VIBECODERSTORE_API_KEY

● Creando release v1.0.0 en GitHub…
● POST /api/v1/apps  → "mi-app" creada
● POST /api/v1/uploads → icono y 4 capturas
● POST /api/v1/apps/mi-app/sync
  ✓ 3 binarios: android, windows, linux
● POST /api/v1/apps/mi-app/submit
  ✓ Enviada a revisión`}
            </pre>
          </div>
        </section>
      </div>
    </>
  );
}

function Section({ title, href, children }: { title: string; href?: string; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-5 flex items-end justify-between">
        <h2 className="text-xl font-bold text-white">{title}</h2>
        {href && (
          <Link href={href} className="inline-flex items-center gap-1 text-sm text-zinc-400 hover:text-white">
            Ver todas <ArrowRight className="size-4" />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}
