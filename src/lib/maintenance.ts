import "server-only";
import { createHash } from "node:crypto";
import { db } from "./db";
import { DELETE_AFTER_DAYS, GRACE_DAYS, lapseDate, restoreBillingHiddenApps } from "./billing";
import { deleteStoredFiles } from "./uploads";
import { notifyAdmins } from "./notify";
import { runHealthChecks, type HealthReport } from "./health";

const DAY = 86400_000;

/** Secreto para la ruta de mantenimiento, derivado de APP_SECRET (no hace falta otra variable) */
export function cronSecret() {
  return createHash("sha256").update(`cron:${process.env.APP_SECRET ?? ""}`).digest("hex");
}

/**
 * Tareas periódicas:
 *  - borra subidas a medias (> 24 h en «pending»)
 *  - planes vencidos: marca la fecha, oculta las apps tras 30 días de gracia y borra los binarios a los 90
 *  - planes renovados: vuelve a publicar lo que se ocultó
 *  - una vez al día: comprobación de las descargas de las apps publicadas (ver health.ts)
 */
export async function runMaintenance() {
  const now = Date.now();
  const report: { abandoned: number; hiddenApps: number; deletedFiles: number; restoredUsers: number; health?: HealthReport | null } = {
    abandoned: 0,
    hiddenApps: 0,
    deletedFiles: 0,
    restoredUsers: 0,
  };

  const abandoned = await db.storedFile.findMany({
    where: { status: "pending", createdAt: { lt: new Date(now - DAY) } },
    select: { id: true },
  });
  await deleteStoredFiles(abandoned.map((f) => f.id));
  report.abandoned = abandoned.length;

  // Usuarios con binarios subidos (los admins no tienen límite)
  const owners = await db.user.findMany({
    where: { files: { some: { status: "ready" } }, role: "USER" },
    include: { subscription: true },
  });

  for (const owner of owners) {
    const sub = owner.subscription;
    const lapsed = lapseDate(sub);
    if (sub && !lapsed) {
      // plan al día
      if (await db.app.count({ where: { ownerId: owner.id, billingHidden: true } })) {
        await restoreBillingHiddenApps(owner.id);
        report.restoredUsers++;
      }
      continue;
    }
    // Sin suscripción (p. ej. admin degradado): cuenta desde el último archivo subido
    const since =
      lapsed ??
      (await db.storedFile.findFirst({ where: { userId: owner.id }, orderBy: { createdAt: "desc" } }))?.createdAt ??
      new Date();
    if (sub && !sub.lapsedAt) {
      await db.subscription.update({ where: { id: sub.id }, data: { lapsedAt: since } });
    }
    const age = now - since.getTime();

    if (age > GRACE_DAYS * DAY) {
      // Ocultamos las apps que solo se descargan desde la tienda (sin GitHub, web ni enlaces externos)
      const res = await db.app.updateMany({
        where: {
          ownerId: owner.id,
          status: "PUBLISHED",
          githubOwner: null,
          pwaUrl: null,
          links: { none: {} },
          releases: { some: { source: "upload" } },
        },
        data: { status: "HIDDEN", billingHidden: true },
      });
      report.hiddenApps += res.count;
    }
    if (age > DELETE_AFTER_DAYS * DAY) {
      const files = await db.storedFile.findMany({ where: { userId: owner.id }, select: { id: true } });
      await deleteStoredFiles(files.map((f) => f.id));
      await db.release.deleteMany({ where: { app: { ownerId: owner.id }, source: "upload", assets: { none: {} } } });
      report.deletedFiles += files.length;
    }
  }

  report.health = await runHealthChecks();

  if (report.hiddenApps || report.deletedFiles) {
    await notifyAdmins(`🧹 Mantenimiento: ${report.hiddenApps} apps ocultadas por impago, ${report.deletedFiles} archivos borrados.`);
  }
  return report;
}
