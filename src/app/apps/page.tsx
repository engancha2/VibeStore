import Link from "next/link";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { db } from "@/lib/db";
import { first, searchApps, type CatalogFilters } from "@/lib/catalog";
import { BUILT_WITH, PLATFORMS, SORTS, builtWithLabel, platformLabel } from "@/lib/constants";
import { AppGrid } from "@/components/AppCard";
import { PlatformIcon } from "@/components/icons";
import { cn } from "@/lib/utils";

export const metadata = { title: "Explorar apps" };

type SP = Record<string, string | string[] | undefined>;

export default async function CatalogPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const filters: CatalogFilters = {
    q: first(sp.q),
    platform: first(sp.platform),
    category: first(sp.category),
    price: (["free", "plans", "paid"] as const).find((v) => v === first(sp.price)),
    builtWith: first(sp.built),
    tag: first(sp.tag),
    sort: first(sp.sort),
    page: Number(first(sp.page)) || 1,
  };
  const [result, categories, builtRows] = await Promise.all([
    searchApps(filters),
    db.category.findMany({ orderBy: { order: "asc" } }),
    db.app.findMany({ where: { status: "PUBLISHED" }, select: { builtWith: true } }),
  ]);
  // «Hecha con»: solo las herramientas que usa alguna app publicada, con su número
  const builtCount = new Map<string, number>();
  for (const r of builtRows) for (const b of r.builtWith) builtCount.set(b, (builtCount.get(b) ?? 0) + 1);
  const builtOptions = BUILT_WITH.filter((b) => builtCount.has(b.id) || filters.builtWith === b.id);

  const current: Record<string, string | undefined> = {
    q: filters.q,
    platform: filters.platform,
    category: filters.category,
    price: filters.price,
    built: filters.builtWith,
    tag: filters.tag,
    sort: filters.sort,
  };
  const href = (changes: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...current, ...changes, page: changes.page })) if (v) params.set(k, v);
    const s = params.toString();
    return s ? `/apps?${s}` : "/apps";
  };
  const toggle = (key: string, value: string) => href({ [key]: current[key] === value ? undefined : value });

  const activeChips: { label: string; key: string }[] = [];
  if (filters.q) activeChips.push({ label: `"${filters.q}"`, key: "q" });
  if (filters.platform) activeChips.push({ label: platformLabel(filters.platform), key: "platform" });
  if (filters.category) activeChips.push({ label: categories.find((c) => c.slug === filters.category)?.name ?? filters.category, key: "category" });
  if (filters.price) activeChips.push({ label: { free: "Gratis", plans: "Con planes", paid: "De pago" }[filters.price], key: "price" });
  const PRICE_TABS = [
    { id: undefined, label: "Todas" },
    { id: "free", label: "Gratis" },
    { id: "paid", label: "De pago" },
  ] as const;
  if (filters.builtWith) activeChips.push({ label: `Hecha con ${builtWithLabel(filters.builtWith)}`, key: "built" });
  if (filters.tag) activeChips.push({ label: `#${filters.tag}`, key: "tag" });

  const sidebar = (
    <div className="space-y-7">
      <FilterGroup title="Plataforma">
        {PLATFORMS.map((p) => (
          <FilterLink key={p.id} href={toggle("platform", p.id)} active={filters.platform === p.id}>
            <PlatformIcon platform={p.id} className="size-4" /> {p.label}
          </FilterLink>
        ))}
      </FilterGroup>
      <FilterGroup title="Precio">
        <FilterLink href={href({ price: undefined })} active={!filters.price}>
          Todas
        </FilterLink>
        <FilterLink href={toggle("price", "free")} active={filters.price === "free"}>
          Gratis
        </FilterLink>
        <FilterLink href={toggle("price", "paid")} active={filters.price === "paid"}>
          De pago
        </FilterLink>
      </FilterGroup>
      <FilterGroup title="Categoría">
        {categories.map((c) => (
          <FilterLink key={c.id} href={toggle("category", c.slug)} active={filters.category === c.slug}>
            <span className="w-4 text-center">{c.emoji}</span> {c.name}
          </FilterLink>
        ))}
      </FilterGroup>
      {builtOptions.length > 0 && (
        <FilterGroup title="Hecha con">
          {builtOptions.map((b) => (
            <FilterLink key={b.id} href={toggle("built", b.id)} active={filters.builtWith === b.id}>
              {b.label} <span className="ml-auto text-xs text-zinc-600">{builtCount.get(b.id) ?? 0}</span>
            </FilterLink>
          ))}
        </FilterGroup>
      )}
    </div>
  );

  return (
    <div className="container-page py-10">
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white">Explorar apps</h1>
          <p className="mt-1 text-sm text-zinc-500">
            {result.total} {result.total === 1 ? "resultado" : "resultados"}
          </p>
        </div>
        <form action="/apps" className="relative w-full sm:max-w-sm">
          {Object.entries(current).map(([k, v]) => (k !== "q" && v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-500" />
          <input name="q" defaultValue={filters.q} placeholder="Buscar…" className="input pl-9" />
        </form>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[230px_minmax(0,1fr)]">
        <aside>
          <details className="card p-4 lg:hidden">
            <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
              <SlidersHorizontal className="size-4" /> Filtros
            </summary>
            <div className="mt-4">{sidebar}</div>
          </details>
          <div className="sticky top-24 hidden lg:block">{sidebar}</div>
        </aside>

        <div>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {activeChips.map((c) => (
                <Link key={c.key} href={href({ [c.key]: undefined })} className="chip border-violet-500/40 bg-violet-500/10 text-violet-200">
                  {c.label} <X className="size-3" />
                </Link>
              ))}
              {activeChips.length > 1 && (
                <Link href="/apps" className="chip hover:text-white">
                  Limpiar todo
                </Link>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
            <div className="flex gap-1 rounded-xl border border-line bg-surface p-1" aria-label="Precio">
              {PRICE_TABS.map((t) => (
                <Link
                  key={t.label}
                  href={href({ price: t.id, page: undefined })}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-xs font-medium",
                    filters.price === t.id ? "bg-violet-500/20 text-violet-200" : "text-zinc-400 hover:text-white",
                  )}
                >
                  {t.label}
                </Link>
              ))}
            </div>
            <div className="flex flex-wrap gap-1 rounded-xl border border-line bg-surface p-1">
              {SORTS.map((s) => (
                <Link
                  key={s.id}
                  href={href({ sort: s.id === "popular" ? undefined : s.id })}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-xs font-medium",
                    (filters.sort ?? "popular") === s.id ? "bg-violet-500/20 text-violet-200" : "text-zinc-400 hover:text-white",
                  )}
                >
                  {s.label}
                </Link>
              ))}
            </div>
            </div>
          </div>

          <AppGrid
            apps={result.items}
            empty={
              <div>
                <p className="text-zinc-300">No hemos encontrado apps con esos filtros.</p>
                <Link href="/apps" className="link mt-2 inline-block text-sm">
                  Ver todo el catálogo
                </Link>
              </div>
            }
          />

          {result.pages > 1 && (
            <nav className="mt-10 flex items-center justify-center gap-2">
              {result.page > 1 && (
                <Link href={href({ page: String(result.page - 1) })} className="btn-secondary btn-sm">
                  ← Anterior
                </Link>
              )}
              <span className="px-3 text-sm text-zinc-500">
                Página {result.page} de {result.pages}
              </span>
              {result.page < result.pages && (
                <Link href={href({ page: String(result.page + 1) })} className="btn-secondary btn-sm">
                  Siguiente →
                </Link>
              )}
            </nav>
          )}
        </div>
      </div>
    </div>
  );
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="mb-2 px-2 text-xs font-semibold tracking-wider text-zinc-500 uppercase">{title}</h3>
      <div className="flex flex-col">{children}</div>
    </div>
  );
}

function FilterLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={cn(
        "flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm",
        active ? "bg-violet-500/15 font-medium text-violet-200" : "text-zinc-400 hover:bg-white/5 hover:text-white",
      )}
    >
      {children}
    </Link>
  );
}
