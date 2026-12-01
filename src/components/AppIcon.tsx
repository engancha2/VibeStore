import { cn, hueFrom } from "@/lib/utils";

export function AppIcon({
  name,
  iconUrl,
  accentColor,
  size = 64,
  className,
}: {
  name: string;
  iconUrl?: string | null;
  accentColor?: string | null;
  size?: number;
  className?: string;
}) {
  const radius = Math.round(size * 0.24);
  if (iconUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={iconUrl}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        className={cn("shrink-0 border border-white/10 bg-surface-2 object-cover", className)}
        style={{ width: size, height: size, borderRadius: radius }}
      />
    );
  }
  const hue = hueFrom(name);
  const bg = accentColor
    ? `linear-gradient(135deg, ${accentColor}, ${accentColor}99)`
    : `linear-gradient(135deg, hsl(${hue} 80% 60%), hsl(${(hue + 50) % 360} 75% 45%))`;
  return (
    <div
      aria-hidden
      className={cn("grid shrink-0 place-items-center border border-white/10 font-black text-white/95 select-none", className)}
      style={{ width: size, height: size, borderRadius: radius, background: bg, fontSize: size * 0.42 }}
    >
      {name.trim().charAt(0).toUpperCase() || "?"}
    </div>
  );
}

export function Avatar({ name, url, size = 40, className }: { name: string; url?: string | null; size?: number; className?: string }) {
  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={url} alt="" width={size} height={size} className={cn("shrink-0 rounded-full object-cover", className)} style={{ width: size, height: size }} />
    );
  }
  const hue = hueFrom(name);
  return (
    <div
      aria-hidden
      className={cn("grid shrink-0 place-items-center rounded-full font-bold text-white", className)}
      style={{ width: size, height: size, fontSize: size * 0.42, background: `hsl(${hue} 55% 45%)` }}
    >
      {name.charAt(0).toUpperCase()}
    </div>
  );
}
