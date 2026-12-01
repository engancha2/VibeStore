// Programa el mantenimiento cada 6 horas (planes vencidos, periodo de gracia, subidas abandonadas)
// llamando a la ruta interna /api/cron/maintenance. Solo en producción.
import { createHash } from "node:crypto";

if (process.env.NODE_ENV === "production") {
  const secret = createHash("sha256").update(`cron:${process.env.APP_SECRET ?? ""}`).digest("hex");
  const port = process.env.PORT || "3000";
  const run = () =>
    fetch(`http://127.0.0.1:${port}/api/cron/maintenance`, { method: "POST", headers: { authorization: `Bearer ${secret}` } })
      .then((r) => r.json())
      .then((r) => console.log("[mantenimiento]", JSON.stringify(r)))
      .catch((e) => console.error("[mantenimiento] error", e));
  setTimeout(run, 2 * 60_000);
  setInterval(run, 6 * 3600_000);
}
