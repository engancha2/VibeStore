import { forgotPasswordAction } from "@/app/actions/auth";
import { AuthCard } from "@/components/AuthCard";
import { Field, Flash } from "@/components/ui";
import { SubmitButton } from "@/components/client";

export const metadata = { title: "Recuperar contraseña" };

export default async function ForgotPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  return (
    <AuthCard title="Recuperar contraseña" subtitle="Te enviaremos un enlace para elegir una nueva.">
      <Flash searchParams={sp} />
      <form action={forgotPasswordAction} className="space-y-4">
        <Field label="Email">
          <input name="email" type="email" required className="input" autoComplete="email" />
        </Field>
        <SubmitButton className="btn-primary w-full" pendingText="Enviando…">
          Enviar enlace
        </SubmitButton>
      </form>
    </AuthCard>
  );
}
