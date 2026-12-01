import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getSiteSettings } from "@/lib/settings";
import { getBaseUrl } from "@/lib/url";
import { agentPrompt } from "@/lib/agent-prompt";
import { revokeApiKeyAction } from "@/app/actions/dashboard";
import { formatDate, timeAgo } from "@/lib/utils";
import { Flash, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/client";
import { CreateKeyForm } from "./CreateKeyForm";

export const metadata = { title: "API keys" };

export default async function KeysPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [user, sp] = await Promise.all([requireUser("/dashboard/keys"), searchParams]);
  const [keys, site, base, categories] = await Promise.all([
    db.apiKey.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" } }),
    getSiteSettings(),
    getBaseUrl(),
    db.category.findMany({ orderBy: { order: "asc" }, select: { slug: true } }),
  ]);
  const prompt = agentPrompt(base, site.name, categories.map((c) => c.slug));

  return (
    <div className="space-y-8">
      <PageHeader
        title="API keys para tu IA"
        subtitle={
          <>
            Tu agente (Claude Code, Cursor, Codex…) puede crear la ficha, subir capturas y publicar la app por ti.{" "}
            <Link href="/developers" className="link">
              Ver documentación
            </Link>
          </>
        }
      />
      <Flash searchParams={sp} />

      <section className="card p-6">
        <h2 className="mb-4 font-semibold text-white">Nueva key</h2>
        <CreateKeyForm prompt={prompt} />
      </section>

      <section className="card overflow-hidden">
        <table className="table-base">
          <thead>
            <tr>
              <th>Nombre</th>
              <th>Key</th>
              <th>Creada</th>
              <th>Último uso</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {keys.length === 0 && (
              <tr>
                <td colSpan={5} className="py-8 text-center text-zinc-500">
                  Aún no tienes ninguna key.
                </td>
              </tr>
            )}
            {keys.map((k) => (
              <tr key={k.id} className={k.revokedAt ? "opacity-50" : ""}>
                <td className="font-medium text-zinc-200">{k.name}</td>
                <td>
                  <code className="text-xs text-zinc-400">{k.prefix}…</code>
                </td>
                <td className="text-zinc-400">{formatDate(k.createdAt)}</td>
                <td className="text-zinc-400">{k.lastUsedAt ? timeAgo(k.lastUsedAt) : "Nunca"}</td>
                <td className="text-right">
                  {k.revokedAt ? (
                    <span className="text-xs text-zinc-500">Revocada</span>
                  ) : (
                    <form action={revokeApiKeyAction.bind(null, k.id)}>
                      <SubmitButton className="btn-danger btn-sm" confirm="Las IAs que usen esta key dejarán de funcionar. ¿Revocar?">
                        Revocar
                      </SubmitButton>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
