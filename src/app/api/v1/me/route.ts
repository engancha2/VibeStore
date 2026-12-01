import { withApiKey, json, getBaseUrl } from "@/lib/api-handlers";
import { db } from "@/lib/db";

export const GET = withApiKey(async (_req, user) => {
  const base = await getBaseUrl();
  const apps = await db.app.count({ where: { ownerId: user.id } });
  const github = await db.account.findFirst({ where: { userId: user.id, provider: "github" }, select: { login: true, scope: true } });
  return json({
    username: user.username,
    name: user.name,
    profileUrl: `${base}/u/${user.username}`,
    apps,
    github: github ? { login: github.login, privateRepos: (github.scope ?? "").split(/[ ,]/).includes("repo") } : null,
  });
});
