import "server-only";
import { db } from "./db";
import { safeDecrypt } from "./crypto";
import { getIntegration } from "./settings";

const API = "https://api.github.com";

export function parseRepo(input: string | null | undefined): { owner: string; repo: string } | null {
  if (!input) return null;
  const s = input.trim().replace(/\.git$/i, "").replace(/\/+$/, "");
  const m =
    s.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+)/i) ?? s.match(/^([\w.-]+)\/([\w.-]+)$/);
  return m ? { owner: m[1], repo: m[2] } : null;
}

export async function gh(path: string, token?: string | null, accept = "application/vnd.github+json") {
  return fetch(`${API}${path}`, {
    headers: {
      Accept: accept,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "vibecoderstore",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    cache: "no-store",
  });
}

export async function getUserGithubAccount(userId: string) {
  const account = await db.account.findFirst({ where: { userId, provider: "github" } });
  if (!account) return null;
  return { ...account, token: safeDecrypt(account.accessToken), canReadPrivate: (account.scope ?? "").split(/[ ,]/).includes("repo") };
}

/** Token para leer el repo de una app: el del dueño (si conectó GitHub) o el token de servidor. */
export async function tokenForUser(userId: string): Promise<string | null> {
  const account = await getUserGithubAccount(userId);
  if (account?.token) return account.token;
  const integration = await getIntegration("github");
  return integration.values.serverToken || null;
}

export { detectPlatform } from "./platform-detect";

export type GhRelease = {
  id: number;
  tag_name: string;
  name: string | null;
  body: string | null;
  draft: boolean;
  prerelease: boolean;
  published_at: string | null;
  created_at: string;
  assets: { id: number; name: string; size: number; content_type: string; browser_download_url: string }[];
};

export type GhRepo = {
  private: boolean;
  stargazers_count: number;
  homepage: string | null;
  description: string | null;
  default_branch: string;
  license: { spdx_id: string | null } | null;
  html_url: string;
};

/** Descarga un archivo del repo (funciona con repos privados si el token tiene acceso) */
export async function fetchRepoFile(owner: string, repo: string, filePath: string, token: string | null): Promise<Buffer | null> {
  const clean = filePath.replace(/^\.?\//, "");
  if (clean.includes("..")) return null;
  const res = await gh(`/repos/${owner}/${repo}/contents/${clean.split("/").map(encodeURIComponent).join("/")}`, token, "application/vnd.github.raw+json");
  if (!res.ok) return null;
  return Buffer.from(await res.arrayBuffer());
}

/** URL firmada y temporal para descargar un asset de un repo privado */
export async function signedAssetUrl(owner: string, repo: string, assetId: string, token: string): Promise<string | null> {
  const res = await fetch(`${API}/repos/${owner}/${repo}/releases/assets/${assetId}`, {
    headers: {
      Accept: "application/octet-stream",
      Authorization: `Bearer ${token}`,
      "User-Agent": "vibecoderstore",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    redirect: "manual",
    cache: "no-store",
  });
  if (res.status >= 300 && res.status < 400) return res.headers.get("location");
  return null;
}
