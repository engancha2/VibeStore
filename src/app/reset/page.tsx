import { resetPasswordAction } from "@/app/actions/auth";
import { AuthCard } from "@/components/AuthCard";
import { Field, Flash } from "@/components/ui";
import { SubmitButton } from "@/components/client";

export const metadata = { title: "Nueva contraseña" };

export default async function ResetPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : "";
  return (
    <AuthCard title="Elige una nueva contraseña">
      <Flash searchParams={sp} />
      <form action={resetPasswordAction} className="space-y-4">
        <input type="hidden" name="token" value={token} />
        <Field label="Nueva contraseña" help="Mínimo 8 caracteres.">
          <input name="password" type="password" required minLength={8} className="input" autoComplete="new-password" />
        </Field>
        <SubmitButton className="btn-primary w-full">Guardar contraseña</SubmitButton>
      </form>
    </AuthCard>
  );
}
