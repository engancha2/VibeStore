import Link from "next/link";
import { Bot } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getSiteSettings } from "@/lib/settings";
import { getPlanState } from "@/lib/billing";
import { storageEnabled } from "@/lib/s3";
import { Flash, PageHeader } from "@/components/ui";
import { NewAppWizard } from "./NewAppWizard";

export const metadata = { title: "Nueva app" };

export default async function NewAppPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [sp, user] = await Promise.all([searchParams, requireUser("/dashboard/apps/new")]);
  const [categories, site, plan, storageOn] = await Promise.all([
    db.category.findMany({ orderBy: { order: "asc" }, select: { slug: true, name: true, emoji: true } }),
    getSiteSettings(),
    getPlanState(user),
    storageEnabled(),
  ]);
  const submitLabel = site.requireApproval && user.role !== "ADMIN" ? "Enviar a revisión" : "Publicar";

  return (
    <div className="max-w-3xl">
      <PageHeader title="Subir una app" subtitle="Cuatro pasos y tu app estará en la tienda. Todo se puede cambiar después." />
      <Flash searchParams={sp} />

      <Link href="/developers" className="card mb-6 flex items-center gap-3 p-4 text-sm text-zinc-300 hover:border-violet-500/40">
        <Bot className="size-5 shrink-0 text-violet-300" />
        <span>
          ¿Prefieres que lo haga tu IA? <span className="link">Mira cómo publicar con una API key →</span>
        </span>
      </Link>

      <NewAppWizard
        categories={categories}
        submitLabel={submitLabel}
        hasPlan={plan.active}
        storageOn={storageOn}
        currency={site.currency}
      />
    </div>
  );
}
