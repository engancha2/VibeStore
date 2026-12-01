import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { CalendarDays, Download, ExternalLink, Package, Pencil, Star } from "lucide-react";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { appCardSelect } from "@/lib/catalog";
import { builtWithLabel } from "@/lib/constants";
import { formatDate, formatNumber } from "@/lib/utils";
import { Avatar } from "@/components/AppIcon";
import { AppGrid } from "@/components/AppCard";
import { GithubIcon } from "@/components/icons";
import { MarkdownView } from "@/components/ui";

type Props = { params: Promise<{ username: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  const user = await db.user.findUnique({ where: { username }, select: { name: true, username: true, bio: true } });
  if (!user) return { title: "Perfil" };
  return { title: `${user.name ?? user.username} (@${user.username})`, description: user.bio ?? undefined };
}

export default async function ProfilePage({ params }: Props) {
  const { username } = await params;
  const [profile, viewer] = await Promise.all([db.user.findUnique({ where: { username } }), getCurrentUser()]);
  if (!profile || profile.banned) notFound();

  const where = { ownerId: profile.id, status: "PUBLISHED" as const };
  const [apps, agg, reviewsGiven] = await Promise.all([
    db.app.findMany({ where, select: appCardSelect, orderBy: [{ featured: "desc" }, { downloadCount: "desc" }] }),
    db.app.aggregate({ where, _sum: { downloadCount: true, ratingCount: true } }),
    db.review.count({ where: { userId: profile.id, hidden: false } }),
  ]);
  const totalRatings = agg._sum.ratingCount ?? 0;
  const weightedAvg = totalRatings ? apps.reduce((s, a) => s + a.ratingAvg * a.ratingCount, 0) / totalRatings : 0;
  const tools = Array.from(new Set(apps.flatMap((a) => a.builtWith)));
  const displayName = profile.name ?? profile.username;

  return (
    <div>
      <div className="h-40 border-b border-line bg-linear-to-r from-violet-600/30 via-fuchsia-600/20 to-transparent" />
      <div className="container-page -mt-16">
        <div className="flex flex-col gap-6 md:flex-row md:items-end">
          <Avatar name={displayName} url={profile.avatarUrl} size={128} className="border-4 border-bg" />
          <div className="flex-1">
            <h1 className="text-3xl font-black text-white">{displayName}</h1>
            <p className="text-zinc-500">@{profile.username}</p>
          </div>
          {viewer?.id === profile.id && (
            <Link href="/dashboard/profile" className="btn-secondary btn-sm self-start md:self-end">
              <Pencil className="size-4" /> Editar perfil
            </Link>
          )}
        </div>

        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[300px_minmax(0,1fr)]">
          <aside className="space-y-5">
            {profile.bio && (
              <div className="card p-5">
                <MarkdownView>{profile.bio}</MarkdownView>
              </div>
            )}
            <div className="card grid grid-cols-2 gap-4 p-5">
              <Stat icon={<Package className="size-4" />} label="Apps" value={apps.length} />
              <Stat icon={<Download className="size-4" />} label="Descargas" value={formatNumber(agg._sum.downloadCount ?? 0)} />
              <Stat icon={<Star className="size-4" />} label="Valoración" value={totalRatings ? weightedAvg.toFixed(1) : "—"} />
              <Stat icon={<Star className="size-4" />} label="Reseñas recibidas" value={totalRatings} />
            </div>
            <div className="card space-y-3 p-5 text-sm">
              {profile.website && (
                <a href={profile.website} target="_blank" rel="noopener noreferrer nofollow" className="flex items-center gap-2 text-zinc-300 hover:text-white">
                  <ExternalLink className="size-4" /> {profile.website.replace(/^https?:\/\//, "")}
                </a>
              )}
              {profile.githubLogin && (
                <a href={`https://github.com/${profile.githubLogin}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-zinc-300 hover:text-white">
                  <GithubIcon className="size-4" /> {profile.githubLogin}
                </a>
              )}
              {profile.xHandle && (
                <a href={`https://x.com/${profile.xHandle}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-zinc-300 hover:text-white">
                  <span className="w-4 text-center font-bold">𝕏</span> @{profile.xHandle}
                </a>
              )}
              <div className="flex items-center gap-2 text-zinc-500">
                <CalendarDays className="size-4" /> Desde {formatDate(profile.createdAt)}
              </div>
              <div className="text-zinc-500">{reviewsGiven} reseñas escritas</div>
            </div>
            {tools.length > 0 && (
              <div className="card p-5">
                <h3 className="mb-3 text-xs font-semibold tracking-wider text-zinc-500 uppercase">Vibecodea con</h3>
                <div className="flex flex-wrap gap-2">
                  {tools.map((t) => (
                    <span key={t} className="chip">
                      {builtWithLabel(t)}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </aside>

          <section>
            <h2 className="mb-5 text-xl font-bold text-white">Apps publicadas</h2>
            <AppGrid apps={apps} empty={`${displayName} todavía no ha publicado ninguna app.`} />
          </section>
        </div>
      </div>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center gap-1.5 text-xs text-zinc-500">
        {icon}
        {label}
      </div>
      <div className="mt-1 text-xl font-bold text-white">{value}</div>
    </div>
  );
}
