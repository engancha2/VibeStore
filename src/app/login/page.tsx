import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getIntegration } from "@/lib/settings";
import { loginAction, magicLinkAction } from "@/app/actions/auth";
import { AuthCard, Divider, OAuthButtons } from "@/components/AuthCard";
import { Field, Flash } from "@/components/ui";
import { SubmitButton } from "@/components/client";
import { safeNext } from "@/lib/utils";

export const metadata = { title: "Entrar" };

type SP = Record<string, string | string[] | undefined>;

export default async function LoginPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : null, "/dashboard");
  if (await getCurrentUser()) redirect(next);
  const [github, google, resend] = await Promise.all([getIntegration("github"), getIntegration("google"), getIntegration("resend")]);
  const n = encodeURIComponent(next);

  return (
    <AuthCard title="Entra en tu cuenta" subtitle="Publica tus apps, deja reseñas y accede a tus compras.">
      <Flash searchParams={sp} />
      <OAuthButtons github={github.active} google={google.active} next={n} />
      {(github.active || google.active) && <Divider label="o con tu email" />}

      <form action={loginAction} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        <Field label="Email o usuario">
          <input name="email" required className="input" autoComplete="username" />
        </Field>
        <Field label="Contraseña">
          <input name="password" type="password" required className="input" autoComplete="current-password" />
        </Field>
        <SubmitButton className="btn-primary w-full" pendingText="Entrando…">
          Entrar
        </SubmitButton>
      </form>

      {resend.active && (
        <>
          <Divider label="o sin contraseña" />
          <form action={magicLinkAction} className="flex gap-2">
            <input type="hidden" name="next" value={next} />
            <input name="email" type="email" required placeholder="tu@email.com" className="input" />
            <SubmitButton className="btn-secondary shrink-0" pendingText="Enviando…">
              Enviar enlace
            </SubmitButton>
          </form>
        </>
      )}

      <div className="mt-6 flex justify-between text-sm">
        <Link href={`/register?next=${n}`} className="link">
          Crear cuenta
        </Link>
        {resend.active && (
          <Link href="/forgot" className="text-zinc-500 hover:text-zinc-300">
            ¿Olvidaste tu contraseña?
          </Link>
        )}
      </div>
    </AuthCard>
  );
}
