export function slugify(input: string, max = 48): string {
  return input
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/g, "");
}

/** Precio de una app: 0 → «Gratis» */
export function formatPrice(cents: number, currency = "eur"): string {
  if (!cents) return "Gratis";
  return formatMoney(cents, currency);
}

/** Importe de dinero (ventas, comisiones): siempre con divisa */
export function formatMoney(cents: number, currency = "eur"): string {
  return new Intl.NumberFormat("es-ES", { style: "currency", currency: currency.toUpperCase() }).format(cents / 100);
}

export function formatBytes(bytes: number | bigint): string {
  if (!bytes) return "—";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  let n = Number(bytes);
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n.toFixed(n >= 10 || i === 0 ? 0 : 1)} ${units[i]}`;
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat("es-ES", { notation: n >= 10000 ? "compact" : "standard" }).format(n);
}

export function formatDate(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: "numeric" }).format(new Date(d));
}

export function timeAgo(d: Date | string): string {
  const diff = (Date.now() - new Date(d).getTime()) / 1000;
  const rtf = new Intl.RelativeTimeFormat("es", { numeric: "auto" });
  const steps: [number, Intl.RelativeTimeFormatUnit][] = [
    [60, "second"],
    [3600, "minute"],
    [86400, "hour"],
    [604800, "day"],
    [2629800, "week"],
    [31557600, "month"],
  ];
  let prev = 1;
  for (const [limit, unit] of steps) {
    if (diff < limit) return rtf.format(-Math.round(diff / prev), unit);
    prev = limit;
  }
  return rtf.format(-Math.round(diff / 31557600), "year");
}

export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}

/** Solo permite rutas internas para evitar open redirects */
export function safeNext(next: string | null | undefined, fallback = "/"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}

export function isHttpUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

/** Color estable a partir de un texto, para iconos sin imagen */
export function hueFrom(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 360;
  return h;
}

export function str(form: FormData, key: string): string {
  const v = form.get(key);
  return typeof v === "string" ? v.trim() : "";
}

export function flashUrl(path: string, kind: "ok" | "error", message: string): string {
  const [base, hash] = path.split("#");
  const clean = base.replace(/([?&])(ok|error)=[^&]*/g, "$1").replace(/[?&]+$/, "");
  const sep = clean.includes("?") ? "&" : "?";
  return `${clean}${sep}${kind}=${encodeURIComponent(message)}${hash ? `#${hash}` : ""}`;
}
