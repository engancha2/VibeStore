import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getIntegration } from "@/lib/settings";
import { changePasswordAction, unlinkAccountAction, updateProfileAction } from "@/app/actions/dashboard";
import { Avatar } from "@/components/AppIcon";
import { GithubIcon, GoogleIcon } from "@/components/icons";
import { Field, Flash, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/client";

export const metadata = { title: "Perfil" };

export default async function ProfileSettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [user, sp] = await Promise.all([requireUser("/dashboard/profile"), searchParams]);
  const [accounts, github, google] = await Promise.all([
    db.account.findMany({ where: { userId: user.id } }),
    getIntegration("github"),
    getIntegration("google"),
  ]);
  const gh = accounts.find((a) => a.provider === "github");
  const gg = accounts.find((a) => a.provider === "google");
  const ghPrivate = (gh?.scope ?? "").split(/[ ,]/).includes("repo");

  return (
    <div className="space-y-8">
      <PageHeader title="Perfil" subtitle="Así te verán en tu ficha de desarrollador." />
      <Flash searchParams={sp} />

      <form action={updateProfileAction} className="card space-y-5 p-6">
        <div className="flex items-center gap-4">
          <Avatar name={user.name ?? user.username} url={user.avatarUrl} size={64} />
          <Field label="Foto de perfil" className="flex-1">
            <input name="avatar" type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="input py-2 file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-1 file:text-xs file:text-zinc-200" />
          </Field>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Nombre">
            <input name="name" defaultValue={user.name ?? ""} maxLength={60} className="input" />
          </Field>
          <Field label="Usuario" help={`Tu ficha: /u/${user.username}`}>
            <input name="username" defaultValue={user.username} required pattern="[a-z0-9\-]{3,32}" className="input" />
          </Field>
          <Field label="Web">
            <input name="website" type="url" defaultValue={user.website ?? ""} className="input" placeholder="https://" />
          </Field>
          <Field label="Usuario de X">
            <input name="xHandle" defaultValue={user.xHandle ?? ""} className="input" placeholder="@usuario" />
          </Field>
        </div>
        <Field label="Bio" help="Markdown. Cuenta quién eres y qué construyes.">
          <textarea name="bio" defaultValue={user.bio ?? ""} rows={5} maxLength={2000} className="input" />
        </Field>
        <div className="flex justify-end">
          <SubmitButton>Guardar perfil</SubmitButton>
        </div>
      </form>

      <section className="card space-y-4 p-6">
        <h2 className="font-semibold text-white">Cuentas conectadas</h2>
        {github.active && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-4">
            <div className="flex items-center gap-3">
              <GithubIcon className="size-6" />
              <div>
                <div className="font-medium text-zinc-100">GitHub {gh?.login && <span className="text-zinc-500">@{gh.login}</span>}</div>
                <div className="text-xs text-zinc-500">
                  {gh ? (ghPrivate ? "Con acceso a repos privados (apps de pago)" : "Solo repos públicos") : "Necesario para sincronizar repos privados"}
                </div>
              </div>
            </div>
            <div className="flex gap-2">
              {(!gh || !ghPrivate) && (
                <a href="/auth/github?intent=repo&next=%2Fdashboard%2Fprofile" className="btn-secondary btn-sm">
                  {gh ? "Dar acceso a repos privados" : "Conectar"}
                </a>
              )}
              {gh && (
                <form action={unlinkAccountAction.bind(null, "github")}>
                  <SubmitButton className="btn-ghost btn-sm" confirm="¿Desvincular GitHub? Las apps de repos privados dejarán de poder descargarse.">
                    Desvincular
                  </SubmitButton>
                </form>
              )}
            </div>
          </div>
        )}
        {google.active && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-line p-4">
            <div className="flex items-center gap-3">
              <GoogleIcon className="size-6" />
              <div className="font-medium text-zinc-100">Google</div>
            </div>
            {gg ? (
              <form action={unlinkAccountAction.bind(null, "google")}>
                <SubmitButton className="btn-ghost btn-sm">Desvincular</SubmitButton>
              </form>
            ) : (
              <a href="/auth/google?next=%2Fdashboard%2Fprofile" className="btn-secondary btn-sm">
                Conectar
              </a>
            )}
          </div>
        )}
        {!github.active && !google.active && <p className="text-sm text-zinc-500">El administrador aún no ha activado el acceso con GitHub o Google.</p>}
      </section>

      <form action={changePasswordAction} className="card space-y-5 p-6">
        <h2 className="font-semibold text-white">{user.passwordHash ? "Cambiar contraseña" : "Crear contraseña"}</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          {user.passwordHash && (
            <Field label="Contraseña actual">
              <input name="current" type="password" required className="input" autoComplete="current-password" />
            </Field>
          )}
          <Field label="Nueva contraseña">
            <input name="password" type="password" required minLength={8} className="input" autoComplete="new-password" />
          </Field>
        </div>
        <div className="flex justify-end">
          <SubmitButton className="btn-secondary">Guardar contraseña</SubmitButton>
        </div>
      </form>
    </div>
  );
}
