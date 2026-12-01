import Link from "next/link";
import { db } from "@/lib/db";
import { timeAgo } from "@/lib/utils";
import { deleteReviewAction, toggleReviewHiddenAction } from "@/app/actions/admin";
import { Stars } from "@/components/Stars";
import { Flash, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/client";

export const metadata = { title: "Reseñas" };

export default async function AdminReviewsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const onlyLow = sp.filter === "low";
  const reviews = await db.review.findMany({
    where: onlyLow ? { rating: { lte: 2 } } : {},
    include: { app: { select: { name: true, slug: true } }, user: { select: { username: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const back = onlyLow ? "/admin/reviews?filter=low" : "/admin/reviews";

  return (
    <div>
      <PageHeader
        title="Reseñas"
        subtitle="Oculta o elimina reseñas abusivas. Las ocultas no cuentan para la valoración."
        actions={
          <Link href={onlyLow ? "/admin/reviews" : "/admin/reviews?filter=low"} className="btn-secondary btn-sm">
            {onlyLow ? "Ver todas" : "Solo 1-2 estrellas"}
          </Link>
        }
      />
      <Flash searchParams={sp} />
      <div className="space-y-3">
        {reviews.length === 0 && <div className="card p-10 text-center text-zinc-500">No hay reseñas.</div>}
        {reviews.map((r) => (
          <div key={r.id} className={`card p-4 ${r.hidden ? "opacity-50" : ""}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <Stars value={r.rating} />
                  <Link href={`/apps/${r.app.slug}#resenas`} className="font-semibold text-white hover:underline">
                    {r.app.name}
                  </Link>
                  <span className="text-zinc-500">
                    por @{r.user.username} · {timeAgo(r.createdAt)}
                  </span>
                  {r.hidden && <span className="badge bg-zinc-500/20 text-zinc-300">oculta</span>}
                </div>
                {r.title && <div className="mt-2 font-medium text-zinc-200">{r.title}</div>}
                <p className="mt-1 text-sm whitespace-pre-line text-zinc-400">{r.body}</p>
              </div>
              <div className="flex gap-2">
                <form action={toggleReviewHiddenAction.bind(null, r.id, back)}>
                  <SubmitButton className="btn-secondary btn-sm">{r.hidden ? "Mostrar" : "Ocultar"}</SubmitButton>
                </form>
                <form action={deleteReviewAction.bind(null, r.id, back)}>
                  <SubmitButton className="btn-danger btn-sm" confirm="¿Eliminar la reseña?">
                    Eliminar
                  </SubmitButton>
                </form>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
