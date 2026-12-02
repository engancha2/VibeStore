/**
 * Datos de demostración para desarrollo: categorías, devs ficticios, apps, releases y reseñas.
 * Uso: npm run db:seed   (no crea administrador: hazlo en /setup)
 */
import { PrismaClient } from "@prisma/client";
import { DEFAULT_CATEGORIES } from "../src/lib/constants";

const db = new PrismaClient();

const devs = [
  { username: "lucia-builds", name: "Lucía Martín", bio: "Indie hacker. Hago apps pequeñas que resuelven problemas concretos con **Claude Code**.", website: "https://example.com/lucia" },
  { username: "pablo-dev", name: "Pablo Ruiz", bio: "Diseñador que aprendió a programar hablando con IAs. Me obsesionan los detalles.", website: null },
  { username: "nora-ai", name: "Nora Vidal", bio: "Construyo herramientas para desarrolladores. Open source siempre que puedo.", website: "https://example.com/nora" },
  { username: "max-vibes", name: "Max Ortega", bio: "Juegos raros y experimentos. Todo hecho en fines de semana.", website: null },
];

type DemoApp = {
  owner: string;
  name: string;
  slug: string;
  tagline: string;
  category: string;
  platforms: string[];
  builtWith: string[];
  priceCents?: number;
  tags: string[];
  accent: string;
  featured?: boolean;
  pwaUrl?: string;
  downloads: number;
  assets: { name: string; platform: string; arch?: string; size: number }[];
};

const apps: DemoApp[] = [
  {
    owner: "lucia-builds", name: "Notas Rápidas", slug: "notas-rapidas", tagline: "Notas en markdown offline que se sincronizan entre tus dispositivos",
    category: "productividad", platforms: ["android", "windows", "macos", "linux"], builtWith: ["claude-code"], tags: ["notas", "markdown", "offline"],
    accent: "#8b5cf6", featured: true, downloads: 1840,
    assets: [
      { name: "notas-rapidas-1.4.0.apk", platform: "android", size: 18_400_000 },
      { name: "NotasRapidas-Setup-1.4.0.exe", platform: "windows", arch: "x64", size: 92_000_000 },
      { name: "NotasRapidas-1.4.0-universal.dmg", platform: "macos", arch: "universal", size: 104_000_000 },
      { name: "NotasRapidas-1.4.0.AppImage", platform: "linux", arch: "x64", size: 98_000_000 },
    ],
  },
  {
    owner: "nora-ai", name: "CommitBuddy", slug: "commitbuddy", tagline: "Genera mensajes de commit claros a partir de tu diff, en local",
    category: "herramientas-dev", platforms: ["windows", "macos", "linux"], builtWith: ["cursor", "claude-code"], tags: ["git", "cli", "productividad"],
    accent: "#10b981", featured: true, downloads: 3210,
    assets: [
      { name: "commitbuddy-windows-x64.zip", platform: "windows", arch: "x64", size: 8_200_000 },
      { name: "commitbuddy-darwin-arm64.tar.gz", platform: "macos", arch: "arm64", size: 7_900_000 },
      { name: "commitbuddy_2.1.0_amd64.deb", platform: "linux", arch: "x64", size: 8_000_000 },
    ],
  },
  {
    owner: "max-vibes", name: "Pixel Gravity", slug: "pixel-gravity", tagline: "Puzzle de gravedad con 120 niveles hechos a mano",
    category: "juegos", platforms: ["android", "windows", "web"], builtWith: ["claude-code"], tags: ["puzzle", "pixel-art"],
    accent: "#f59e0b", priceCents: 299, featured: true, pwaUrl: "https://example.com/pixel-gravity", downloads: 960,
    assets: [
      { name: "pixel-gravity-v3.apk", platform: "android", size: 45_000_000 },
      { name: "PixelGravity-win64.zip", platform: "windows", arch: "x64", size: 61_000_000 },
    ],
  },
  {
    owner: "pablo-dev", name: "Paleta", slug: "paleta", tagline: "Extrae paletas de color de cualquier imagen y expórtalas a Figma o CSS",
    category: "diseno", platforms: ["macos", "windows", "web"], builtWith: ["v0", "cursor"], tags: ["color", "figma", "css"],
    accent: "#ec4899", pwaUrl: "https://example.com/paleta", downloads: 720,
    assets: [
      { name: "Paleta-2.0.0.dmg", platform: "macos", arch: "universal", size: 52_000_000 },
      { name: "Paleta-Setup-2.0.0.msi", platform: "windows", arch: "x64", size: 48_000_000 },
    ],
  },
  {
    owner: "lucia-builds", name: "Hábitos Zen", slug: "habitos-zen", tagline: "Seguimiento de hábitos minimalista, sin cuentas ni anuncios",
    category: "salud", platforms: ["android", "ios"], builtWith: ["claude-code", "lovable"], tags: ["habitos", "minimalista"],
    accent: "#06b6d4", downloads: 2450,
    assets: [{ name: "habitos-zen-0.9.2.apk", platform: "android", size: 12_000_000 }],
  },
  {
    owner: "nora-ai", name: "Prompt Vault", slug: "prompt-vault", tagline: "Organiza, versiona y comparte tus mejores prompts",
    category: "ia", platforms: ["windows", "macos", "linux", "web"], builtWith: ["claude-code"], tags: ["prompts", "llm", "organizacion"],
    accent: "#a855f7", priceCents: 499, pwaUrl: "https://example.com/prompt-vault", downloads: 410,
    assets: [
      { name: "PromptVault-1.2.0-x64.exe", platform: "windows", arch: "x64", size: 88_000_000 },
      { name: "PromptVault-1.2.0-arm64.dmg", platform: "macos", arch: "arm64", size: 95_000_000 },
      { name: "prompt-vault_1.2.0_amd64.AppImage", platform: "linux", arch: "x64", size: 91_000_000 },
    ],
  },
  {
    owner: "pablo-dev", name: "Gasto Claro", slug: "gasto-claro", tagline: "Controla tus gastos compartidos con amigos sin hojas de cálculo",
    category: "finanzas", platforms: ["android", "web"], builtWith: ["bolt"], tags: ["gastos", "amigos", "viajes"],
    accent: "#22c55e", pwaUrl: "https://example.com/gasto-claro", downloads: 1330,
    assets: [{ name: "gasto-claro-1.0.5.apk", platform: "android", size: 21_000_000 }],
  },
  {
    owner: "max-vibes", name: "Lo-fi Focus", slug: "lofi-focus", tagline: "Temporizador pomodoro con música lo-fi generativa",
    category: "multimedia", platforms: ["windows", "macos", "linux"], builtWith: ["windsurf"], tags: ["pomodoro", "musica", "focus"],
    accent: "#f97316", downloads: 880,
    assets: [
      { name: "LofiFocus-Setup.exe", platform: "windows", arch: "x64", size: 70_000_000 },
      { name: "LofiFocus.dmg", platform: "macos", arch: "universal", size: 75_000_000 },
      { name: "lofi-focus.flatpak", platform: "linux", arch: "x64", size: 69_000_000 },
    ],
  },
  {
    owner: "nora-ai", name: "Snippetly", slug: "snippetly", tagline: "Gestor de snippets con búsqueda semántica y atajos globales",
    category: "herramientas-dev", platforms: ["macos", "linux"], builtWith: ["codex", "claude-code"], tags: ["snippets", "productividad"],
    accent: "#3b82f6", downloads: 540,
    assets: [
      { name: "Snippetly-0.6.0.pkg", platform: "macos", arch: "universal", size: 33_000_000 },
      { name: "snippetly-0.6.0.x86_64.rpm", platform: "linux", arch: "x64", size: 31_000_000 },
    ],
  },
  {
    owner: "lucia-builds", name: "Flashcards IA", slug: "flashcards-ia", tagline: "Convierte tus apuntes en tarjetas de estudio automáticamente",
    category: "educacion", platforms: ["android", "web"], builtWith: ["claude-code", "replit"], tags: ["estudio", "memoria", "ia"],
    accent: "#eab308", priceCents: 199, pwaUrl: "https://example.com/flashcards", downloads: 620,
    assets: [{ name: "flashcards-ia-2.3.apk", platform: "android", size: 16_000_000 }],
  },
];

const reviewTexts = [
  { rating: 5, title: "Justo lo que necesitaba", body: "Rápida, sin cuentas ni tonterías. La uso todos los días desde hace un mes." },
  { rating: 4, title: "Muy buena", body: "Funciona genial. Echo de menos un modo oscuro más contrastado, pero por lo demás perfecta." },
  { rating: 5, title: null, body: "Increíble que esto lo haya hecho una sola persona con IA. Se nota el cariño en los detalles." },
  { rating: 3, title: "Bien, pero mejorable", body: "Cumple, aunque la primera sincronización tardó bastante. Esperando la siguiente versión." },
  { rating: 4, title: null, body: "Sencilla y efectiva. La recomiendo a cualquiera que busque algo ligero." },
];

function markdownFor(app: DemoApp) {
  return `${app.tagline}.

## Funciones

- Interfaz rápida y limpia, pensada para el día a día
- Funciona sin conexión y no recoge datos personales
- Disponible para ${app.platforms.join(", ")}
- Actualizaciones frecuentes desde GitHub Releases

## Cómo empezar

1. Descarga la versión para tu plataforma
2. Ábrela y sigue el asistente inicial
3. ¡Listo!

> Hecha con ${app.builtWith.join(" + ")} en unos pocos fines de semana.`;
}

async function main() {
  for (const [order, c] of DEFAULT_CATEGORIES.entries()) {
    await db.category.upsert({ where: { slug: c.slug }, create: { ...c, order }, update: {} });
  }

  const users: Record<string, string> = {};
  for (const d of devs) {
    const u = await db.user.upsert({
      where: { username: d.username },
      create: { ...d, githubLogin: d.username },
      update: {},
    });
    users[d.username] = u.id;
  }
  const reviewers = await Promise.all(
    ["ana", "jorge", "carla", "sergio", "irene"].map((n) =>
      db.user.upsert({ where: { username: `${n}-demo` }, create: { username: `${n}-demo`, name: n[0].toUpperCase() + n.slice(1) }, update: {} }),
    ),
  );

  for (const [i, a] of apps.entries()) {
    const category = await db.category.findUniqueOrThrow({ where: { slug: a.category } });
    const exists = await db.app.findUnique({ where: { slug: a.slug } });
    if (exists) continue;
    const publishedAt = new Date(Date.now() - (i + 1) * 4 * 86400_000);
    const app = await db.app.create({
      data: {
        slug: a.slug,
        name: a.name,
        tagline: a.tagline,
        description: markdownFor(a),
        accentColor: a.accent,
        platforms: a.platforms,
        builtWith: a.builtWith,
        priceCents: a.priceCents ?? 0,
        pricingModel: a.priceCents ? "paid" : "free",
        status: "PUBLISHED",
        featured: a.featured ?? false,
        githubOwner: "demo",
        githubRepo: a.slug,
        githubPrivate: Boolean(a.priceCents),
        githubStars: Math.round(a.downloads / 7),
        pwaUrl: a.pwaUrl,
        license: a.priceCents ? null : "MIT",
        downloadCount: a.downloads,
        publishedAt,
        lastSyncedAt: new Date(),
        ownerId: users[a.owner],
        categoryId: category.id,
        tags: { connectOrCreate: a.tags.map((t) => ({ where: { slug: t }, create: { slug: t, name: t } })) },
      },
    });
    for (const [ri, version] of ["v1.0.0", "v1.1.0"].entries()) {
      await db.release.create({
        data: {
          appId: app.id,
          tag: version,
          name: `${a.name} ${version}`,
          notes: ri === 1 ? "### Novedades\n\n- Rendimiento mejorado\n- Corrección de errores\n- Nuevos atajos de teclado" : "Primera versión pública 🎉",
          publishedAt: new Date(publishedAt.getTime() + ri * 2 * 86400_000),
          assets: {
            create: a.assets.map((as) => ({
              name: as.name.replace(/\d+\.\d+\.\d+/, version.slice(1)),
              platform: as.platform,
              arch: as.arch ?? null,
              size: as.size,
              downloadUrl: `https://example.com/demo/${a.slug}/${as.name}`,
              downloadCount: Math.round(a.downloads / a.assets.length / (ri === 1 ? 1.5 : 3)),
            })),
          },
        },
      });
    }
    const n = 2 + (i % 4);
    for (let r = 0; r < n; r++) {
      const t = reviewTexts[(i + r) % reviewTexts.length];
      await db.review.create({
        data: {
          appId: app.id,
          userId: reviewers[r].id,
          rating: t.rating,
          title: t.title,
          body: t.body,
          version: "v1.1.0",
          reply: r === 0 ? "¡Muchas gracias! Me alegra mucho que te sea útil 🙌" : null,
          repliedAt: r === 0 ? new Date() : null,
          createdAt: new Date(Date.now() - r * 86400_000 * 2),
        },
      });
    }
    const agg = await db.review.aggregate({ where: { appId: app.id }, _avg: { rating: true }, _count: true });
    await db.app.update({ where: { id: app.id }, data: { ratingAvg: agg._avg.rating ?? 0, ratingCount: agg._count } });
  }
  console.log(`Seed listo: ${apps.length} apps de demo, ${devs.length} devs, ${reviewers.length} reseñadores.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
