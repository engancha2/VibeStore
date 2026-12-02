import Link from "next/link";
import { Bot } from "lucide-react";
import { db } from "@/lib/db";
import { BUILT_WITH } from "@/lib/constants";
import { createAppAction } from "@/app/actions/dashboard";
import { Field, Flash, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/client";

export const metadata = { title: "Nueva app" };

export default async function NewAppPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [sp, categories] = await Promise.all([searchParams, db.category.findMany({ orderBy: { order: "asc" } })]);
  return (
    <div className="max-w-2xl">
      <PageHeader title="Subir una app" subtitle="Empieza con lo básico. Después podrás añadir capturas, descripción y publicar." />
      <Flash searchParams={sp} />

      <Link href="/developers" className="card mb-6 flex items-center gap-3 p-4 text-sm text-zinc-300 hover:border-violet-500/40">
        <Bot className="size-5 shrink-0 text-violet-300" />
        <span>
          ¿Prefieres que lo haga tu IA? <span className="link">Mira cómo publicar con una API key →</span>
        </span>
      </Link>

      <form action={createAppAction} className="card space-y-5 p-6">
        <Field label="Nombre de la app">
          <input name="name" required maxLength={60} className="input" placeholder="Mi app increíble" />
        </Field>
        <Field label="Descripción corta" help="Una frase que explique qué hace (máx. 120 caracteres).">
          <input name="tagline" required minLength={5} maxLength={120} className="input" placeholder="Toma notas en markdown y sincronízalas entre dispositivos" />
        </Field>
        <Field
          label="Repositorio de GitHub (opcional)"
          help="usuario/repo o la URL. Las descargas salen de sus Releases (.apk, .exe, .msi, .dmg, .AppImage, .deb…). Para apps de pago usa un repo privado. ¿Sin GitHub? Después podrás subir los binarios o añadir enlaces de descarga externos (tu web, Google Play, App Store…)."
        >
          <input name="github" className="input" placeholder="usuario/mi-app" />
        </Field>
        <Field label="URL de la web app / PWA (opcional)">
          <input name="pwaUrl" type="url" className="input" placeholder="https://mi-app.com" />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Categoría">
            <select name="category" className="input" defaultValue="">
              <option value="">Sin categoría</option>
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.emoji} {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Precio (€)" help="0 = gratis">
            <input name="price" inputMode="decimal" defaultValue="0" className="input" />
          </Field>
        </div>
        <fieldset>
          <legend className="label">Hecha con</legend>
          <div className="flex flex-wrap gap-2">
            {BUILT_WITH.map((b) => (
              <label key={b.id} className="chip cursor-pointer has-checked:border-violet-500 has-checked:bg-violet-500/15 has-checked:text-violet-200">
                <input type="checkbox" name="builtWith" value={b.id} className="sr-only" />
                {b.label}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex justify-end">
          <SubmitButton pendingText="Creando y sincronizando…">Crear app</SubmitButton>
        </div>
      </form>
    </div>
  );
}
