"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, Globe, ImagePlus, Link2, Plus, Rocket, Save, Trash, Upload, X } from "lucide-react";
import { BUILT_WITH, MAX_IMAGE_BYTES, MAX_SCREENSHOTS, PLATFORMS, platformLabel } from "@/lib/constants";
import { PRICING_MODELS, type PricingModel } from "@/lib/pricing";
import { createAppWizardAction } from "@/app/actions/dashboard";
import { GithubIcon, PlatformIcon } from "@/components/icons";
import { cn } from "@/lib/utils";

const LINK_PLATFORMS = ["android", "ios", "windows", "macos", "linux"] as const;
const STEPS = ["Lo básico", "Descargas", "Precio", "Capturas y publicar"];
type Source = "github" | "links" | "web" | "upload";
type LinkRow = { key: number; platform: string; url: string; label: string };

type Props = {
  categories: { slug: string; name: string; emoji: string | null }[];
  submitLabel: string;
  hasPlan: boolean;
  storageOn: boolean;
  currency: string;
};

export function NewAppWizard({ categories, submitLabel, hasPlan, storageOn, currency }: Props) {
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const [name, setName] = useState("");
  const [tagline, setTagline] = useState("");
  const [iconPreview, setIconPreview] = useState<string | null>(null);
  const [sources, setSources] = useState<Set<Source>>(new Set());
  const [links, setLinks] = useState<LinkRow[]>([{ key: 1, platform: "android", url: "", label: "" }]);
  const [model, setModel] = useState<PricingModel>("free");
  const [price, setPrice] = useState("");
  const [shots, setShots] = useState<{ url: string; name: string }[]>([]);

  const toggleSource = (s: Source) =>
    setSources((prev) => {
      const next = new Set(prev);
      if (next.has(s)) next.delete(s);
      else next.add(s);
      return next;
    });
  const filledLinks = sources.has("links") ? links.filter((l) => l.url.trim()) : [];

  /** Devuelve un error si el paso no se puede dar por bueno */
  function validate(i: number): string | null {
    if (i === 0) {
      if (name.trim().length < 2) return "Ponle un nombre a la app (mín. 2 caracteres).";
      if (tagline.trim().length < 5) return "Describe la app en una frase (mín. 5 caracteres).";
    }
    if (i === 1) {
      for (const l of filledLinks) {
        try {
          if (new URL(l.url.trim()).protocol !== "https:") throw new Error();
        } catch {
          return `El enlace «${l.url}» debe empezar por https://`;
        }
      }
    }
    if (i === 2 && model === "paid") {
      const n = Number(price.replace(",", "."));
      if (!Number.isFinite(n) || n < 0.5) return "Indica el precio del pago único (mínimo 0,50).";
      if (filledLinks.length) return "Las apps de pago único no pueden usar enlaces externos: la tienda cobra la descarga. Quita los enlaces o elige otro modelo.";
    }
    return null;
  }

  function goTo(target: number) {
    if (target > step) {
      for (let i = step; i < target; i++) {
        const err = validate(i);
        if (err) {
          setStep(i);
          setError(err);
          return;
        }
      }
    }
    setError(null);
    setStep(target);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    for (let i = 0; i < STEPS.length - 1; i++) {
      const err = validate(i);
      if (err) {
        setStep(i);
        setError(err);
        return;
      }
    }
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const fd = new FormData(e.currentTarget, submitter);
    setError(null);
    startTransition(async () => {
      const res = await createAppWizardAction(fd);
      if (res?.error) setError(res.error);
    });
  }

  function onShots(files: FileList | null) {
    shots.forEach((s) => URL.revokeObjectURL(s.url));
    const list = Array.from(files ?? []);
    const big = list.find((f) => f.size > MAX_IMAGE_BYTES);
    if (big) setError(`«${big.name}» supera los 5 MB.`);
    else if (list.length > MAX_SCREENSHOTS) setError(`Máximo ${MAX_SCREENSHOTS} capturas.`);
    else setError(null);
    setShots(list.map((f) => ({ url: URL.createObjectURL(f), name: f.name })));
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      {/* Progreso */}
      <ol className="grid grid-cols-4 gap-2">
        {STEPS.map((label, i) => (
          <li key={label}>
            <button
              type="button"
              onClick={() => goTo(i)}
              className={cn(
                "w-full rounded-xl border px-3 py-2 text-left transition",
                i === step ? "border-violet-500/60 bg-violet-500/10" : "border-line hover:border-zinc-600",
              )}
            >
              <span
                className={cn(
                  "mb-1 grid size-6 place-items-center rounded-full text-xs font-bold",
                  i < step ? "bg-violet-500 text-white" : i === step ? "bg-violet-500/25 text-violet-200" : "bg-white/5 text-zinc-500",
                )}
              >
                {i < step ? <Check className="size-3.5" /> : i + 1}
              </span>
              <span className={cn("block truncate text-xs font-medium", i === step ? "text-white" : "text-zinc-500")}>{label}</span>
            </button>
          </li>
        ))}
      </ol>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          <X className="mt-0.5 size-4 shrink-0" /> <span>{error}</span>
        </div>
      )}

      {/* Paso 1: lo básico */}
      <section className={cn("card space-y-5 p-6", step !== 0 && "hidden")}>
        <h2 className="text-lg font-bold text-white">Lo básico</h2>
        <div className="flex items-start gap-4">
          <label className="grid size-20 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-2xl border border-dashed border-line bg-bg text-zinc-500 hover:border-violet-500/50">
            {iconPreview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={iconPreview} alt="" className="size-full object-cover" />
            ) : (
              <ImagePlus className="size-6" />
            )}
            <input
              type="file"
              name="iconFile"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (iconPreview) URL.revokeObjectURL(iconPreview);
                setIconPreview(f ? URL.createObjectURL(f) : null);
              }}
            />
          </label>
          <div className="min-w-0 flex-1 space-y-4">
            <label className="block">
              <span className="label">Nombre de la app</span>
              <input name="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="input" placeholder="Mi app increíble" />
            </label>
            <p className="text-xs text-zinc-500">Icono: PNG, JPG o WebP cuadrado (512×512 recomendado). Pulsa el cuadro para elegirlo.</p>
          </div>
        </div>
        <label className="block">
          <span className="label">Descripción corta</span>
          <input
            name="tagline"
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            maxLength={120}
            className="input"
            placeholder="Toma notas en markdown y sincronízalas entre dispositivos"
          />
          <span className="mt-1 block text-xs text-zinc-500">Una frase que explique qué hace ({tagline.length}/120).</span>
        </label>
        <div className="grid gap-5 sm:grid-cols-2">
          <label className="block">
            <span className="label">Categoría</span>
            <select name="category" className="input" defaultValue="">
              <option value="">Sin categoría</option>
              {categories.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.emoji} {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label">Etiquetas (opcional)</span>
            <input name="tags" className="input" placeholder="notas, markdown, offline" />
          </label>
        </div>
        <fieldset>
          <legend className="label">Plataformas</legend>
          <div className="flex flex-wrap gap-2">
            {PLATFORMS.map((p) => (
              <label key={p.id} className="chip cursor-pointer has-checked:border-violet-500 has-checked:bg-violet-500/15 has-checked:text-violet-200">
                <input type="checkbox" name="platforms" value={p.id} className="sr-only" />
                <PlatformIcon platform={p.id} className="size-3.5" /> {p.label}
              </label>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-zinc-500">Las de las descargas que añadas se marcan solas.</p>
        </fieldset>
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
      </section>

      {/* Paso 2: descargas */}
      <section className={cn("card space-y-5 p-6", step !== 1 && "hidden")}>
        <div>
          <h2 className="text-lg font-bold text-white">¿Cómo se consigue tu app?</h2>
          <p className="text-sm text-zinc-500">Elige una o varias. Puedes cambiarlo después desde el editor.</p>
        </div>

        <SourceCard
          active={sources.has("github")}
          onToggle={() => toggleSource("github")}
          icon={<GithubIcon className="size-5" />}
          title="Releases de GitHub"
          text="Gratis. Las descargas salen de las releases de tu repo (.apk, .exe, .dmg, .AppImage…)."
        >
          <input name="github" className="input" placeholder="usuario/mi-app o https://github.com/usuario/mi-app" />
          <p className="mt-1.5 text-xs text-zinc-500">Para una app de pago único, el repo debe ser privado y tendrás que conectar GitHub con acceso a repos privados.</p>
        </SourceCard>

        <SourceCard
          active={sources.has("links")}
          onToggle={() => toggleSource("links")}
          icon={<Link2 className="size-5" />}
          title="Enlaces externos"
          text="Gratis. Si ya se descarga desde tu web, Google Play, App Store, Microsoft Store… No disponible en apps de pago único."
        >
          <div className="space-y-2">
            {links.map((l, i) => (
              <div key={l.key} className="grid gap-2 sm:grid-cols-[130px_minmax(0,1fr)_150px_auto]">
                <select
                  name="linkPlatform"
                  value={l.platform}
                  onChange={(e) => setLinks(links.map((x) => (x.key === l.key ? { ...x, platform: e.target.value } : x)))}
                  className="input"
                >
                  {LINK_PLATFORMS.map((p) => (
                    <option key={p} value={p}>
                      {platformLabel(p)}
                    </option>
                  ))}
                </select>
                <input
                  name="linkUrl"
                  value={l.url}
                  onChange={(e) => setLinks(links.map((x) => (x.key === l.key ? { ...x, url: e.target.value } : x)))}
                  className="input"
                  placeholder="https://play.google.com/store/apps/details?id=…"
                />
                <input
                  name="linkLabel"
                  value={l.label}
                  onChange={(e) => setLinks(links.map((x) => (x.key === l.key ? { ...x, label: e.target.value } : x)))}
                  maxLength={40}
                  className="input"
                  placeholder="Texto (opcional)"
                />
                <button
                  type="button"
                  onClick={() => setLinks(links.length > 1 ? links.filter((x) => x.key !== l.key) : [{ ...l, url: "", label: "" }])}
                  className="btn-ghost btn-sm self-center"
                  aria-label={`Quitar enlace ${i + 1}`}
                >
                  <Trash className="size-4" />
                </button>
              </div>
            ))}
            {links.length < 12 && (
              <button
                type="button"
                onClick={() => setLinks([...links, { key: Date.now(), platform: "windows", url: "", label: "" }])}
                className="btn-ghost btn-sm"
              >
                <Plus className="size-4" /> Añadir otro enlace
              </button>
            )}
          </div>
        </SourceCard>

        <SourceCard
          active={sources.has("web")}
          onToggle={() => toggleSource("web")}
          icon={<Globe className="size-5" />}
          title="Web app / PWA"
          text="Se usa en el navegador: la ficha muestra un botón «Abrir web app»."
        >
          <input name="pwaUrl" type="url" className="input" placeholder="https://mi-app.com" />
        </SourceCard>

        <SourceCard
          active={sources.has("upload")}
          onToggle={() => toggleSource("upload")}
          icon={<Upload className="size-5" />}
          title="Subir los archivos a la tienda"
          text="Sube tus .apk, .exe, .msi, .dmg… sin GitHub. Necesita un plan de almacenamiento."
        >
          <input type="hidden" name="wantsUpload" value="1" />
          <p className="text-sm text-zinc-400">
            {!storageOn
              ? "La subida directa aún no está disponible en la tienda."
              : hasPlan
                ? "Tienes plan: al crear la app te llevaremos a la sección para subir la primera versión."
                : "Al crear la app podrás elegir un plan y subir la primera versión."}{" "}
            {storageOn && !hasPlan && (
              <Link href="/dashboard/storage" target="_blank" className="link">
                Ver planes
              </Link>
            )}
          </p>
        </SourceCard>
      </section>

      {/* Paso 3: precio */}
      <section className={cn("card space-y-5 p-6", step !== 2 && "hidden")}>
        <div>
          <h2 className="text-lg font-bold text-white">Precio</h2>
          <p className="text-sm text-zinc-500">La tienda solo cobra el pago único; en el resto, si cobras, lo haces tú en tu web o en otra tienda.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {PRICING_MODELS.map((m) => (
            <label
              key={m.id}
              className={cn(
                "cursor-pointer rounded-xl border p-4 transition",
                model === m.id ? "border-violet-500/60 bg-violet-500/10" : "border-line hover:border-zinc-600",
              )}
            >
              <input type="radio" name="pricingModel" value={m.id} checked={model === m.id} onChange={() => setModel(m.id)} className="sr-only" />
              <span className="block font-semibold text-zinc-100">{m.label}</span>
              <span className="mt-1 block text-xs text-zinc-400">{m.help}</span>
            </label>
          ))}
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          {model === "paid" && (
            <label className="block">
              <span className="label">Precio ({currency.toUpperCase()})</span>
              <input name="price" value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" className="input" placeholder="4,99" />
            </label>
          )}
          <label className={cn("block", model !== "paid" && "sm:col-span-2")}>
            <span className="label">Nota sobre el precio (opcional)</span>
            <input name="priceNote" maxLength={80} className="input" placeholder="Planes desde 9 €/mes · Prueba de 14 días" />
          </label>
        </div>
      </section>

      {/* Paso 4: capturas y publicar */}
      <section className={cn("card space-y-5 p-6", step !== 3 && "hidden")}>
        <h2 className="text-lg font-bold text-white">Capturas y publicar</h2>
        <div>
          <span className="label">Capturas de pantalla</span>
          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line bg-bg px-4 py-6 text-sm text-zinc-400 hover:border-violet-500/50">
            <ImagePlus className="size-6 text-zinc-500" />
            <span>Elige de 3 a 6 capturas (PNG, JPG o WebP, máx. 5 MB cada una)</span>
            <input
              type="file"
              name="screenshots"
              multiple
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="sr-only"
              onChange={(e) => onShots(e.target.files)}
            />
          </label>
          {shots.length > 0 && (
            <div className="scrollbar-thin mt-3 flex gap-3 overflow-x-auto pb-2">
              {shots.map((s) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={s.url} src={s.url} alt={s.name} className="h-36 w-auto shrink-0 rounded-lg border border-line object-cover" />
              ))}
            </div>
          )}
          <p className="mt-1.5 text-xs text-zinc-500">Salen en la ficha, en un carrusel encima de la descripción. Puedes añadir más después.</p>
        </div>
        <label className="block">
          <span className="label">Descripción (opcional)</span>
          <textarea name="description" rows={8} className="input font-mono text-sm" placeholder={"## Qué hace\n\n- Función 1\n- Función 2\n\n## Cómo se usa\n\n1. …"} />
          <span className="mt-1 block text-xs text-zinc-500">Admite Markdown: títulos, listas, enlaces…</span>
        </label>
        <div className="grid gap-5 sm:grid-cols-2">
          <label className="block">
            <span className="label">Web del proyecto (opcional)</span>
            <input name="websiteUrl" type="url" className="input" placeholder="https://" />
          </label>
          <label className="block">
            <span className="label">Licencia (opcional)</span>
            <input name="license" className="input" placeholder="MIT" />
          </label>
        </div>
      </section>

      {/* Navegación */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={() => goTo(step - 1)} className={cn("btn-ghost", step === 0 && "invisible")}>
          <ArrowLeft className="size-4" /> Atrás
        </button>
        {step < STEPS.length - 1 ? (
          <button type="button" onClick={() => goTo(step + 1)} className="btn-primary">
            Siguiente <ArrowRight className="size-4" />
          </button>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button type="submit" name="intent" value="draft" disabled={pending} className="btn-secondary">
              <Save className="size-4" /> Guardar borrador
            </button>
            <button type="submit" name="intent" value="publish" disabled={pending} className="btn-primary">
              <Rocket className="size-4" /> {pending ? "Creando…" : submitLabel}
            </button>
          </div>
        )}
      </div>
    </form>
  );
}

function SourceCard({
  active,
  onToggle,
  icon,
  title,
  text,
  children,
}: {
  active: boolean;
  onToggle: () => void;
  icon: React.ReactNode;
  title: string;
  text: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("rounded-xl border transition", active ? "border-violet-500/60 bg-violet-500/5" : "border-line")}>
      <button type="button" onClick={onToggle} className="flex w-full items-start gap-3 p-4 text-left">
        <span className={cn("mt-0.5", active ? "text-violet-300" : "text-zinc-500")}>{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-zinc-100">{title}</span>
          <span className="block text-xs text-zinc-400">{text}</span>
        </span>
        <span
          className={cn(
            "grid size-5 shrink-0 place-items-center rounded-md border",
            active ? "border-violet-500 bg-violet-500 text-white" : "border-zinc-600",
          )}
        >
          {active && <Check className="size-3.5" />}
        </span>
      </button>
      {active && <div className="border-t border-line/60 p-4">{children}</div>}
    </div>
  );
}
