import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { Header } from "@/components/Header";
import { getIntegration, getSiteSettings } from "@/lib/settings";

// Todo el contenido sale de la base de datos: se renderiza en cada petición
// (y así el build de Docker no necesita conexión a Postgres).
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const site = await getSiteSettings();
  return {
    title: { default: `${site.name} · ${site.tagline}`, template: `%s · ${site.name}` },
    description: site.description,
    metadataBase: process.env.APP_URL ? new URL(process.env.APP_URL) : undefined,
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [site, analytics] = await Promise.all([getSiteSettings(), getIntegration("analytics")]);
  return (
    <html lang="es">
      <head>
        {analytics.active && analytics.values.scriptSrc && (
          <script
            defer
            src={analytics.values.scriptSrc}
            {...(analytics.values.websiteId ? { "data-website-id": analytics.values.websiteId } : {})}
            {...(analytics.values.domain ? { "data-domain": analytics.values.domain } : {})}
          />
        )}
      </head>
      <body className="flex min-h-screen flex-col">
        <Header />
        <main className="flex-1">{children}</main>
        <footer className="mt-20 border-t border-line">
          <div className="container-page flex flex-col gap-6 py-10 text-sm text-zinc-500 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="font-semibold text-zinc-300">{site.name}</div>
              <div>{site.tagline}</div>
            </div>
            <nav className="flex flex-wrap gap-x-6 gap-y-2">
              <Link href="/apps" className="hover:text-zinc-300">
                Catálogo
              </Link>
              <Link href="/developers" className="hover:text-zinc-300">
                Publicar con IA
              </Link>
              <Link href="/llms.txt" className="hover:text-zinc-300">
                llms.txt
              </Link>
              <Link href="/register" className="hover:text-zinc-300">
                Crear cuenta
              </Link>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
