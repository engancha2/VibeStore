import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { formatDate } from "@/lib/utils";
import { setRoleAction, toggleBanAction } from "@/app/actions/admin";
import { Avatar } from "@/components/AppIcon";
import { Flash, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/client";

export const metadata = { title: "Usuarios" };

export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [sp, me] = await Promise.all([searchParams, requireAdmin()]);
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const filter = typeof sp.filter === "string" ? sp.filter : "";
  const where: Prisma.UserWhereInput = {
    ...(q
      ? {
          OR: [
            { username: { contains: q.toLowerCase() } },
            { email: { contains: q, mode: "insensitive" } },
            { name: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
    ...(filter === "admins" ? { role: "ADMIN" } : filter === "banned" ? { banned: true } : filter === "devs" ? { apps: { some: {} } } : {}),
  };
  const users = await db.user.findMany({
    where,
    include: { _count: { select: { apps: true, reviews: true, purchases: true } }, accounts: { select: { provider: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const back = `/admin/users?${new URLSearchParams({ ...(q ? { q } : {}), ...(filter ? { filter } : {}) })}`;

  return (
    <div>
      <PageHeader title="Usuarios" subtitle="Gestiona roles y suspensiones." />
      <Flash searchParams={sp} />
      <form className="mb-5 flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="Buscar por usuario, nombre o email…" className="input max-w-sm py-2" />
        <select name="filter" defaultValue={filter} className="input w-auto py-2">
          <option value="">Todos</option>
          <option value="devs">Con apps</option>
          <option value="admins">Admins</option>
          <option value="banned">Suspendidos</option>
        </select>
        <button className="btn-secondary btn-sm">Filtrar</button>
      </form>

      <div className="card overflow-x-auto">
        <table className="table-base">
          <thead>
            <tr>
              <th>Usuario</th>
              <th>Email</th>
              <th>Acceso</th>
              <th>Apps</th>
              <th>Reseñas</th>
              <th>Alta</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className={u.banned ? "opacity-60" : ""}>
                <td>
                  <Link href={`/u/${u.username}`} className="flex items-center gap-2.5">
                    <Avatar name={u.name ?? u.username} url={u.avatarUrl} size={30} />
                    <span>
                      <span className="block font-medium text-zinc-100">{u.name ?? u.username}</span>
                      <span className="text-xs text-zinc-500">
                        @{u.username} {u.role === "ADMIN" && <span className="badge ml-1 bg-violet-500/20 text-violet-200">admin</span>}
                        {u.banned && <span className="badge ml-1 bg-red-500/20 text-red-300">suspendido</span>}
                      </span>
                    </span>
                  </Link>
                </td>
                <td className="text-zinc-400">{u.email ?? "—"}</td>
                <td className="text-xs text-zinc-500">
                  {[u.passwordHash ? "email" : null, ...u.accounts.map((a) => a.provider)].filter(Boolean).join(", ")}
                </td>
                <td className="text-zinc-300">{u._count.apps}</td>
                <td className="text-zinc-300">{u._count.reviews}</td>
                <td className="text-zinc-400">{formatDate(u.createdAt)}</td>
                <td>
                  {u.id !== me.id && (
                    <div className="flex justify-end gap-2">
                      <form action={setRoleAction.bind(null, u.id, u.role === "ADMIN" ? "USER" : "ADMIN", back)}>
                        <SubmitButton className="btn-ghost btn-sm" confirm={u.role === "ADMIN" ? "¿Quitar admin?" : "¿Hacer admin?"}>
                          {u.role === "ADMIN" ? "Quitar admin" : "Hacer admin"}
                        </SubmitButton>
                      </form>
                      <form action={toggleBanAction.bind(null, u.id, back)}>
                        <SubmitButton className={u.banned ? "btn-secondary btn-sm" : "btn-danger btn-sm"} confirm={u.banned ? undefined : `¿Suspender a @${u.username}? Sus apps dejarán de mostrarse.`}>
                          {u.banned ? "Reactivar" : "Suspender"}
                        </SubmitButton>
                      </form>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
