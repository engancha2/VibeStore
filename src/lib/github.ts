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
      "User-Agent": "vibestore",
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

type Detected = { platform: string; arch: string | null };

/** Deduce plataforma y arquitectura a partir del nombre del archivo de la release */
export function detectPlatform(fileName: string): Detected | null {
  const n = fileName.toLowerCase();
  if (/\.(sig|asc|sha\d*|md5|blockmap|ya?ml|json|txt|sbom|pem|aab|dsym|pdb|map)$/.test(n) || n.includes("checksum")) return null;

  let arch: string | null = null;
  if (/(arm64|aarch64|arm[-_]64)/.test(n)) arch = "arm64";
  else if (/(armv7|armhf|armeabi|arm32)/.test(n)) arch = "armv7";
  else if (/(x86[-_]64|amd64|x64|win64)/.test(n)) arch = "x64";
  else if (/(i386|i686|ia32|win32|[-_.]x86[-_.])/.test(n)) arch = "x86";
  else if (/universal/.test(n)) arch = "universal";

  const by = (platform: string): Detected => ({ platform, arch });
  if (n.endsWith(".apk")) return by("android");
  if (n.endsWith(".ipa")) return by("ios");
  if (/\.(exe|msi|msix|msixbundle|appx|appxbundle|appinstaller)$/.test(n)) return by("windows");
  if (/\.(dmg|pkg)$/.test(n) || n.endsWith(".app.zip")) return by("macos");
  if (/\.(appimage|deb|rpm|flatpak|flatpakref|snap)$/.test(n) || /\.pkg\.tar\.(zst|xz)$/.test(n)) return by("linux");
  if (/\.(zip|tar\.gz|tgz|tar\.xz|tar\.bz2|7z)$/.test(n)) {
    if (/(win|windows)/.test(n)) return by("windows");
    if (/(mac|macos|darwin|osx|apple)/.test(n)) return by("macos");
    if (/linux/.test(n)) return by("linux");
    if (/android/.test(n)) return by("android");
  }
  return null;
}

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
      "User-Agent": "vibestore",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    redirect: "manual",
    cache: "no-store",
  });
  if (res.status >= 300 && res.status < 400) return res.headers.get("location");
  return null;
}
