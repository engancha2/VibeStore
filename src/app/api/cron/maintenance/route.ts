import { timingSafeEqual } from "node:crypto";
import { cronSecret, runMaintenance } from "@/lib/maintenance";

/** Mantenimiento periódico. Lo llama el propio servidor (instrumentation.ts) o un cron externo. */
export async function POST(req: Request) {
  const given = Buffer.from((req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""));
  const expected = Buffer.from(cronSecret());
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return Response.json({ error: "No autorizado" }, { status: 401 });
  }
  return Response.json({ ok: true, report: await runMaintenance() });
}
