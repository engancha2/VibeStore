import Link from "next/link";
import { Download } from "lucide-react";
import type { AppCardData } from "@/lib/catalog";
import { platformLabel } from "@/lib/constants";
import { formatNumber } from "@/lib/utils";
import { priceLabel, priceTone } from "@/lib/pricing";
import { AppIcon } from "./AppIcon";
import { PlatformIcon } from "./icons";
import { RatingInline } from "./Stars";

export function AppCard({ app }: { app: AppCardData }) {
  return (
    <Link
      href={`/apps/${app.slug}`}
      className="group card flex flex-col gap-4 p-4 transition hover:-translate-y-0.5 hover:border-violet-500/40 hover:bg-surface-2"
    >
      <div className="flex items-start gap-3">
        <AppIcon name={app.name} iconUrl={app.iconUrl} accentColor={app.accentColor} size={56} />
        <div className="min-w-0 flex-1">
          {/* El nombre se ve siempre entero: si no cabe, salta de línea */}
          <h3 className="leading-snug font-semibold break-words text-zinc-100 group-hover:text-white">{app.name}</h3>
          <p className="truncate text-xs text-zinc-500">@{app.owner.username}</p>
          <div className="mt-1">
            <RatingInline avg={app.ratingAvg} count={app.ratingCount} />
          </div>
        </div>
      </div>
      <p className="line-clamp-2 min-h-10 text-sm text-zinc-400">{app.tagline}</p>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 text-zinc-500">
        <div className="flex items-center gap-1.5">
          {app.platforms.slice(0, 6).map((p) => (
            <span key={p} title={platformLabel(p)}>
              <PlatformIcon platform={p} className="size-4" />
            </span>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2.5">
          <span
            className={
              {
                paid: "badge bg-amber-400/10 text-amber-300",
                plans: "badge bg-sky-400/10 text-sky-300",
                free: "badge bg-emerald-400/10 text-emerald-300",
              }[priceTone(app)]
            }
          >
            {priceLabel(app)}
          </span>
          <span className="inline-flex items-center gap-1 text-xs">
            <Download className="size-3.5" />
            {formatNumber(app.downloadCount)}
          </span>
        </div>
      </div>
    </Link>
  );
}

export function AppGrid({ apps, empty }: { apps: AppCardData[]; empty?: React.ReactNode }) {
  if (!apps.length) return <div className="card p-10 text-center text-zinc-500">{empty ?? "No hay apps todavía."}</div>;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {apps.map((a) => (
        <AppCard key={a.id} app={a} />
      ))}
    </div>
  );
}
