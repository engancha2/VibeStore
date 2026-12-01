import { consumeMagicLinkAction } from "@/app/actions/auth";
import { AuthCard } from "@/components/AuthCard";
import { SubmitButton } from "@/components/client";
import { safeNext } from "@/lib/utils";

export const metadata = { title: "Entrar" };

export default async function MagicPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : "";
  const next = safeNext(typeof sp.next === "string" ? sp.next : null, "/dashboard");
  return (
    <AuthCard title="Confirmar acceso" subtitle="Pulsa el botón para iniciar sesión en este dispositivo.">
      <form action={consumeMagicLinkAction}>
        <input type="hidden" name="token" value={token} />
        <input type="hidden" name="next" value={next} />
        <SubmitButton className="btn-primary w-full" pendingText="Entrando…">
          Entrar ahora
        </SubmitButton>
      </form>
    </AuthCard>
  );
}
