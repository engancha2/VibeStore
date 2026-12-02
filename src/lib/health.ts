import "server-only";
import { db } from "./db";
import { gh, tokenForUser } from "./github";
import { getBaseUrl } from "./url";
import { notifyAdmins } from "./notify";
import { sendAppHealthEmail } from "./email";

/**
 * Comprobación diaria de las apps publicadas: ¿siguen funcionando sus descargas?
 *
 * Fuentes que se comprueban: web app (pwaUrl), enlaces externos y repo de GitHub. Los binarios subidos
 * a la tienda cuentan siempre como fuente válida (su disponibilidad depende del plan, no del creador).
 * - Un enlace que falla HIDE_AFTER_DAYS días seguidos deja de mostrarse en la ficha.
 * - Si una app no tiene NINGUNA fuente que funcione durante HIDE_AFTER_DAYS días seguidos, se oculta.
 * - Si vuelve a funcionar, se republica sola.
 * Solo cuentan como fallo los errores claros (dominio inexistente, conexión rechazada, tiempo de espera,
 * 404/410 o errores 5xx). Un 401/403/429 suele ser un bloqueo antibots y no se considera caída.
 */

export const HIDE_AFTER_DAYS = 3;
const RUN_EVERY_MS = 20 * 3600_000;
const LAST_RUN_KEY = "health:lastRun";
const UA = "Mozilla/5.0 (compatible; VibeCoderStore-LinkCheck/1.0)";

type Probe = { ok: boolean; error?: string };

function describeError(e: unknown): string {
  const err = e as { name?: string; cause?: { code?: string } };
  if (err?.name === "TimeoutError" || err?.name === "AbortError") return "no responde (tiempo de espera agotado)";
  const code = err?.cause?.code;
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") return "el dominio no existe";
  if (code === "ECONNREFUSED") return "conexión rechazada";
  if (code?.startsWith("ERR_TLS") || code?.includes("CERT")) return "certificado HTTPS no válido";
  return code ? `error de conexión (${code})` : "error de conexión";
}

/** Abre una URL como un navegador y descarta el cuerpo en cuanto llegan las cabeceras */
export async function probeUrl(url: string): Promise<Probe> {
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(20_000),
      headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml,*/*;q=0.8" },
      cache: "no-store",
    });
    await res.body?.cancel().catch(() => {});
    if (res.status === 404 || res.status === 410) return { ok: false, error: `no existe (HTTP ${res.status})` };
    if (res.status >= 500) return { ok: false, error: `error del servidor (HTTP ${res.status})` };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: describeError(e) };
  }
}

async function probeGithub(ownerId: string, owner: string, repo: string): Promise<Probe> {
  try {
    const res = await gh(`/repos/${owner}/${repo}`, await tokenForUser(ownerId));
    if (res.status === 404) return { ok: false, error: "el repositorio de GitHub ya no existe o no es accesible" };
    if (!res.ok) return { ok: true }; // límite de la API u otro problema de GitHub: no es culpa del creador
    const data = (await res.json()) as { archived?: boolean; disabled?: boolean };
    if (data.disabled) return { ok: false, error: "el repositorio de GitHub está deshabilitado" };
    return { ok: true };
  } catch {
    return { ok: true };
  }
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        out[idx] = await fn(items[idx]);
      }
    }),
  );
  return out;
}

export type HealthReport = { checked: number; ok: number; failing: number; hidden: number; restored: number; brokenLinks: number };

export async function runHealthChecks(opts: { force?: boolean } = {}): Promise<HealthReport | null> {
  if (!opts.force) {
    const last = await db.setting.findUnique({ where: { key: LAST_RUN_KEY } });
    if (last && Date.now() - Number(last.value) < RUN_EVERY_MS) return null;
  }
  await db.setting.upsert({
    where: { key: LAST_RUN_KEY },
    create: { key: LAST_RUN_KEY, value: String(Date.now()) },
    update: { value: String(Date.now()) },
  });

  const apps = await db.app.findMany({
    where: { OR: [{ status: "PUBLISHED" }, { status: "HIDDEN", healthHidden: true }] },
    include: {
      owner: { select: { id: true, email: true, username: true, banned: true } },
      links: true,
      releases: { where: { source: "upload", assets: { some: {} } }, select: { id: true }, take: 1 },
    },
  });
  const base = await getBaseUrl();
  const report: HealthReport = { checked: 0, ok: 0, failing: 0, hidden: 0, restored: 0, brokenLinks: 0 };

  await mapLimit(apps, 4, async (app) => {
    const hasUploads = app.releases.length > 0;
    const sources: Probe[] = [];
    const errors: string[] = [];

    for (const link of app.links) {
      const r = await probeUrl(link.url);
      const failures = r.ok ? 0 : link.failures + 1;
      await db.externalLink.update({
        where: { id: link.id },
        data: { failures, lastError: r.ok ? null : r.error, checkedAt: new Date() },
      });
      if (failures === HIDE_AFTER_DAYS) report.brokenLinks++;
      sources.push(r);
      if (!r.ok) errors.push(`${link.url}: ${r.error}`);
    }
    if (app.pwaUrl) {
      const r = await probeUrl(app.pwaUrl);
      sources.push(r);
      if (!r.ok) errors.push(`${app.pwaUrl}: ${r.error}`);
    }
    if (app.githubOwner && app.githubRepo) {
      const r = await probeGithub(app.ownerId, app.githubOwner, app.githubRepo);
      sources.push(r);
      if (!r.ok) errors.push(`github.com/${app.githubOwner}/${app.githubRepo}: ${r.error}`);
    }

    // Sin fuentes externas que comprobar (solo binarios subidos o nada): no se toca
    if (!sources.length) return;
    report.checked++;
    const url = `${base}/dashboard/apps/${app.id}`;
    const alive = hasUploads || sources.some((s) => s.ok);

    if (alive) {
      report.ok++;
      await db.app.update({
        where: { id: app.id },
        data: {
          healthFailures: 0,
          healthError: errors.length ? errors.join("\n") : null,
          healthCheckedAt: new Date(),
          ...(app.healthHidden ? { status: "PUBLISHED", healthHidden: false, rejectionReason: null } : {}),
        },
      });
      if (app.healthHidden) {
        report.restored++;
        if (app.owner.email) await sendAppHealthEmail(app.owner.email, app.name, "restored", [], url).catch(() => null);
      }
      return;
    }

    report.failing++;
    const failures = app.healthFailures + 1;
    const hide = failures >= HIDE_AFTER_DAYS && app.status === "PUBLISHED";
    await db.app.update({
      where: { id: app.id },
      data: {
        healthFailures: failures,
        healthError: errors.join("\n"),
        healthCheckedAt: new Date(),
        ...(hide
          ? {
              status: "HIDDEN",
              healthHidden: true,
              rejectionReason: `Oculta automáticamente: sus descargas no funcionan desde hace ${failures} días. Se volverá a publicar sola cuando funcionen.`,
            }
          : {}),
      },
    });
    if (hide) report.hidden++;
    if (app.owner.email && (failures === 1 || hide)) {
      await sendAppHealthEmail(app.owner.email, app.name, hide ? "hidden" : "warning", errors, url).catch(() => null);
    }
  });

  if (report.hidden || report.restored || report.brokenLinks) {
    await notifyAdmins(
      `🩺 Comprobación diaria: ${report.checked} apps revisadas, ${report.failing} con descargas caídas, ${report.hidden} ocultadas, ${report.restored} republicadas, ${report.brokenLinks} enlaces rotos retirados de las fichas.`,
    );
  }
  return report;
}
