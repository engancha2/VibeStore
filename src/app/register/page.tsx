import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getIntegration, getSiteSettings } from "@/lib/settings";
import { registerAction } from "@/app/actions/auth";
import { AuthCard, Divider, OAuthButtons } from "@/components/AuthCard";
import { Field, Flash, Notice } from "@/components/ui";
import { SubmitButton } from "@/components/client";

export const metadata = { title: "Crear cuenta" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (await getCurrentUser()) redirect("/dashboard");
  const sp = await searchParams;
  const [site, github, google] = await Promise.all([getSiteSettings(), getIntegration("github"), getIntegration("google")]);

  return (
    <AuthCard title="Únete a la comunidad" subtitle="Publica las apps que has creado con IA y llega a miles de usuarios.">
      <Flash searchParams={sp} />
      {!site.allowRegistration ? (
        <Notice tone="warn">El registro está cerrado temporalmente.</Notice>
      ) : (
        <>
          <OAuthButtons github={github.active} google={google.active} next="%2Fdashboard" />
          {(github.active || google.active) && <Divider label="o con tu email" />}
          <form action={registerAction} className="space-y-4">
            <Field label="Email">
              <input name="email" type="email" required className="input" autoComplete="email" />
            </Field>
            <Field label="Usuario" help="Será tu URL pública: /u/usuario">
              <input name="username" required className="input" pattern="[a-z0-9\-]{3,32}" autoComplete="username" />
            </Field>
            <Field label="Contraseña" help="Mínimo 8 caracteres.">
              <input name="password" type="password" required minLength={8} className="input" autoComplete="new-password" />
            </Field>
            <SubmitButton className="btn-primary w-full" pendingText="Creando cuenta…">
              Crear cuenta
            </SubmitButton>
          </form>
        </>
      )}
      <p className="mt-6 text-center text-sm text-zinc-500">
        ¿Ya tienes cuenta?{" "}
        <Link href="/login" className="link">
          Entrar
        </Link>
      </p>
    </AuthCard>
  );
}
