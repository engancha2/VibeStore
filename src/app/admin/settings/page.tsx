import { db } from "@/lib/db";
import { getSiteSettings } from "@/lib/settings";
import {
  createCategoryAction,
  deleteCategoryAction,
  saveSiteSettingsAction,
  updateCategoryAction,
} from "@/app/actions/admin";
import { Field, Flash, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/client";

export const metadata = { title: "Ajustes" };

export default async function AdminSettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [sp, site, categories] = await Promise.all([
    searchParams,
    getSiteSettings(),
    db.category.findMany({ orderBy: { order: "asc" }, include: { _count: { select: { apps: true } } } }),
  ]);

  return (
    <div className="space-y-8">
      <PageHeader title="Ajustes" subtitle="Nombre, moderación, comisiones y categorías." />
      <Flash searchParams={sp} />

      <form action={saveSiteSettingsAction} className="card space-y-5 p-6">
        <h2 className="font-semibold text-white">General</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Nombre de la tienda">
            <input name="name" defaultValue={site.name} maxLength={40} className="input" />
          </Field>
          <Field label="Eslogan">
            <input name="tagline" defaultValue={site.tagline} maxLength={80} className="input" />
          </Field>
        </div>
        <Field label="Descripción (portada y SEO)">
          <textarea name="description" defaultValue={site.description} maxLength={300} rows={2} className="input" />
        </Field>
        <Field label="Anuncio en la cabecera" help="Déjalo vacío para no mostrar nada.">
          <input name="announcement" defaultValue={site.announcement} maxLength={200} className="input" />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Comisión de la tienda (%)" help="Se aplica a cada venta de apps de pago.">
            <input name="platformFeePercent" inputMode="decimal" defaultValue={site.platformFeePercent} className="input" />
          </Field>
          <Field label="Divisa por defecto" help="Código ISO: eur, usd, gbp…">
            <input name="currency" defaultValue={site.currency} maxLength={3} className="input" />
          </Field>
        </div>
        <div className="space-y-3">
          <label className="flex cursor-pointer items-start gap-3 text-sm">
            <input type="checkbox" name="requireApproval" defaultChecked={site.requireApproval} className="mt-0.5 size-4 accent-violet-500" />
            <span>
              <span className="font-medium text-zinc-200">Revisar las apps antes de publicarlas</span>
              <span className="block text-zinc-500">Si lo desactivas, las apps se publican al instante.</span>
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-3 text-sm">
            <input type="checkbox" name="allowRegistration" defaultChecked={site.allowRegistration} className="mt-0.5 size-4 accent-violet-500" />
            <span>
              <span className="font-medium text-zinc-200">Permitir nuevos registros</span>
              <span className="block text-zinc-500">Desactívalo para cerrar la tienda a nuevos usuarios.</span>
            </span>
          </label>
        </div>
        <div className="flex justify-end">
          <SubmitButton>Guardar ajustes</SubmitButton>
        </div>
      </form>

      <section id="categorias" className="card scroll-mt-24 space-y-4 p-6">
        <h2 className="font-semibold text-white">Categorías</h2>
        <div className="space-y-2">
          {categories.map((c) => (
            <form key={c.id} action={updateCategoryAction.bind(null, c.id)} className="flex flex-wrap items-center gap-2">
              <input name="emoji" defaultValue={c.emoji ?? ""} className="input w-14 text-center" maxLength={4} />
              <input name="name" defaultValue={c.name} required className="input min-w-40 flex-1" />
              <input name="order" type="number" defaultValue={c.order} className="input w-20" title="Orden" />
              <span className="w-28 text-xs text-zinc-500">
                /{c.slug} · {c._count.apps} apps
              </span>
              <SubmitButton className="btn-secondary btn-sm">Guardar</SubmitButton>
              <SubmitButton
                className="btn-ghost btn-sm text-red-300"
                formAction={deleteCategoryAction.bind(null, c.id)}
                confirm={`¿Eliminar «${c.name}»? Sus apps quedarán sin categoría.`}
              >
                Eliminar
              </SubmitButton>
            </form>
          ))}
        </div>
        <form action={createCategoryAction} className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <input name="emoji" placeholder="🎯" className="input w-14 text-center" maxLength={4} />
          <input name="name" placeholder="Nueva categoría" required className="input min-w-40 flex-1" />
          <input name="slug" placeholder="slug (opcional)" className="input w-40" />
          <SubmitButton className="btn-primary btn-sm">Añadir</SubmitButton>
        </form>
      </section>
    </div>
  );
}
