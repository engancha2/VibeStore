import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { setupAction } from "@/app/actions/auth";
import { AuthCard } from "@/components/AuthCard";
import { Field, Flash } from "@/components/ui";
import { SubmitButton } from "@/components/client";

export const metadata = { title: "Configurar tienda" };

export default async function SetupPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if ((await db.user.count({ where: { role: "ADMIN" } })) > 0) redirect("/login");
  const sp = await searchParams;
  return (
    <AuthCard
      title="Configura tu tienda"
      subtitle="Crea la cuenta de administrador. Después podrás conectar GitHub, Google, Resend y Stripe desde el panel."
    >
      <Flash searchParams={sp} />
      <form action={setupAction} className="space-y-4">
        <Field label="Nombre de la tienda">
          <input name="siteName" className="input" defaultValue="Vibecoder Store" maxLength={40} />
        </Field>
        <Field label="Email">
          <input name="email" type="email" required className="input" autoComplete="email" />
        </Field>
        <Field label="Usuario" help="Minúsculas, números y guiones.">
          <input name="username" required className="input" pattern="[a-z0-9\-]{3,32}" autoComplete="username" />
        </Field>
        <Field label="Contraseña" help="Mínimo 9 caracteres.">
          <input name="password" type="password" required minLength={9} className="input" autoComplete="new-password" />
        </Field>
        <SubmitButton className="btn-primary w-full" pendingText="Creando…">
          Crear administrador
        </SubmitButton>
      </form>
    </AuthCard>
  );
}
