import Link from "next/link";
import { LayoutDashboard, LogOut, Plus, Search, Shield, Library, KeyRound, UserRound } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getSiteSettings } from "@/lib/settings";
import { db } from "@/lib/db";
import { logoutAction } from "@/app/actions/auth";
import { Avatar } from "./AppIcon";

export async function Header() {
  const [user, site] = await Promise.all([getCurrentUser(), getSiteSettings()]);
  const needsSetup = !user && (await db.user.count({ where: { role: "ADMIN" } })) === 0;

  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-bg/80 backdrop-blur-xl">
      {needsSetup && (
        <div className="bg-violet-600 py-2 text-center text-sm font-medium text-white">
          Tu tienda aún no está configurada.{" "}
          <Link href="/setup" className="underline underline-offset-4">
            Crear cuenta de administrador →
          </Link>
        </div>
      )}
      {site.announcement && !needsSetup && (
        <div className="border-b border-line bg-violet-500/10 py-2 text-center text-sm text-violet-200">{site.announcement}</div>
      )}
      <div className="container-page flex h-16 items-center gap-4">
        <Link href="/" className="flex shrink-0 items-center gap-2 font-black tracking-tight text-white">
          <span className="grid size-8 place-items-center rounded-xl bg-linear-to-br from-violet-500 to-fuchsia-500 text-sm shadow-lg shadow-violet-500/30">
            ✦
          </span>
          <span className="hidden text-lg sm:inline">{site.name}</span>
        </Link>

        <form action="/apps" className="relative mx-auto hidden w-full max-w-md md:block">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-500" />
          <input name="q" placeholder="Buscar apps, herramientas, devs…" className="input rounded-full py-2 pl-9" aria-label="Buscar" />
        </form>

        <nav className="ml-auto flex items-center gap-1 md:ml-0">
          <Link href="/apps" className="btn-ghost btn-sm hidden sm:inline-flex">
            Explorar
          </Link>
          <Link href="/developers" className="btn-ghost btn-sm hidden lg:inline-flex">
            Para devs
          </Link>
          {user ? (
            <>
              <Link href="/dashboard/apps/new" className="btn-primary btn-sm">
                <Plus className="size-4" /> <span className="hidden sm:inline">Subir app</span>
              </Link>
              <details className="relative">
                <summary className="flex cursor-pointer list-none items-center rounded-full p-1 hover:bg-white/5 [&::-webkit-details-marker]:hidden">
                  <Avatar name={user.name ?? user.username} url={user.avatarUrl} size={32} />
                </summary>
                <div className="card absolute right-0 mt-2 w-60 p-2 shadow-2xl shadow-black/50">
                  <div className="border-b border-line px-3 pt-1 pb-3">
                    <div className="truncate font-semibold text-white">{user.name ?? user.username}</div>
                    <div className="truncate text-xs text-zinc-500">@{user.username}</div>
                  </div>
                  <div className="py-1">
                    <MenuLink href="/dashboard" icon={<LayoutDashboard className="size-4" />}>
                      Mis apps
                    </MenuLink>
                    <MenuLink href="/dashboard/library" icon={<Library className="size-4" />}>
                      Mi biblioteca
                    </MenuLink>
                    <MenuLink href="/dashboard/keys" icon={<KeyRound className="size-4" />}>
                      API keys para IA
                    </MenuLink>
                    <MenuLink href={`/u/${user.username}`} icon={<UserRound className="size-4" />}>
                      Perfil público
                    </MenuLink>
                    {user.role === "ADMIN" && (
                      <MenuLink href="/admin" icon={<Shield className="size-4" />}>
                        Panel de admin
                      </MenuLink>
                    )}
                  </div>
                  <form action={logoutAction} className="border-t border-line pt-1">
                    <button className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-zinc-400 hover:bg-white/5 hover:text-white">
                      <LogOut className="size-4" /> Cerrar sesión
                    </button>
                  </form>
                </div>
              </details>
            </>
          ) : (
            <>
              <Link href="/login" className="btn-ghost btn-sm">
                Entrar
              </Link>
              <Link href="/register" className="btn-primary btn-sm">
                Publica tu app
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

function MenuLink({ href, icon, children }: { href: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <Link href={href} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-zinc-300 hover:bg-white/5 hover:text-white">
      {icon}
      {children}
    </Link>
  );
}
