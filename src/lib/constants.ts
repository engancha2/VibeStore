export const PLATFORMS = [
  { id: "android", label: "Android" },
  { id: "ios", label: "iOS" },
  { id: "windows", label: "Windows" },
  { id: "macos", label: "macOS" },
  { id: "linux", label: "Linux" },
  { id: "web", label: "Web / PWA" },
] as const;

export type PlatformId = (typeof PLATFORMS)[number]["id"];
export const PLATFORM_IDS = PLATFORMS.map((p) => p.id) as PlatformId[];

export const platformLabel = (id: string) => PLATFORMS.find((p) => p.id === id)?.label ?? id;

/** Herramientas de IA con las que se ha "vibecodeado" la app */
export const BUILT_WITH = [
  { id: "claude-code", label: "Claude Code" },
  { id: "cursor", label: "Cursor" },
  { id: "windsurf", label: "Windsurf" },
  { id: "copilot", label: "GitHub Copilot" },
  { id: "codex", label: "Codex" },
  { id: "gemini", label: "Gemini" },
  { id: "lovable", label: "Lovable" },
  { id: "bolt", label: "Bolt" },
  { id: "v0", label: "v0" },
  { id: "replit", label: "Replit" },
  { id: "other", label: "Otra" },
] as const;

export const BUILT_WITH_IDS = BUILT_WITH.map((b) => b.id) as string[];
export const builtWithLabel = (id: string) => BUILT_WITH.find((b) => b.id === id)?.label ?? id;

export const DEFAULT_CATEGORIES = [
  { slug: "productividad", name: "Productividad", emoji: "⚡" },
  { slug: "herramientas-dev", name: "Herramientas dev", emoji: "🛠️" },
  { slug: "ia", name: "IA", emoji: "🤖" },
  { slug: "juegos", name: "Juegos", emoji: "🎮" },
  { slug: "utilidades", name: "Utilidades", emoji: "🧰" },
  { slug: "finanzas", name: "Finanzas", emoji: "💸" },
  { slug: "salud", name: "Salud y bienestar", emoji: "🧘" },
  { slug: "educacion", name: "Educación", emoji: "📚" },
  { slug: "multimedia", name: "Foto, vídeo y audio", emoji: "🎧" },
  { slug: "social", name: "Social", emoji: "💬" },
  { slug: "diseno", name: "Diseño", emoji: "🎨" },
  { slug: "negocios", name: "Negocios", emoji: "💼" },
];

export const SORTS = [
  { id: "popular", label: "Populares" },
  { id: "rating", label: "Mejor valoradas" },
  { id: "new", label: "Más recientes" },
  { id: "downloads", label: "Más descargadas" },
] as const;

export const APP_STATUS_LABEL: Record<string, string> = {
  DRAFT: "Borrador",
  PENDING: "En revisión",
  PUBLISHED: "Publicada",
  REJECTED: "Rechazada",
  HIDDEN: "Oculta",
};

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_SCREENSHOTS = 10;
