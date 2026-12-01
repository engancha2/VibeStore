import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

export function Stars({ value, size = 14, className }: { value: number; size?: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)} aria-label={`${value.toFixed(1)} de 5 estrellas`}>
      {[1, 2, 3, 4, 5].map((i) => {
        const fill = Math.max(0, Math.min(1, value - (i - 1)));
        return (
          <span key={i} className="relative inline-block" style={{ width: size, height: size }}>
            <Star className="absolute inset-0 text-zinc-700" style={{ width: size, height: size }} fill="currentColor" strokeWidth={0} />
            <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
              <Star className="text-amber-400" style={{ width: size, height: size }} fill="currentColor" strokeWidth={0} />
            </span>
          </span>
        );
      })}
    </span>
  );
}

export function RatingInline({ avg, count }: { avg: number; count: number }) {
  if (!count) return <span className="text-xs text-zinc-500">Sin reseñas</span>;
  return (
    <span className="inline-flex items-center gap-1 text-xs text-zinc-400">
      <Star className="size-3.5 text-amber-400" fill="currentColor" strokeWidth={0} />
      <span className="font-semibold text-zinc-200">{avg.toFixed(1)}</span>
      <span>({count})</span>
    </span>
  );
}
