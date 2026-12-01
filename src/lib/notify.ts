import "server-only";
import { getIntegration } from "./settings";

/** Envía un aviso al canal de Discord configurado (si lo hay). Nunca lanza errores. */
export async function notifyAdmins(content: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const discord = await getIntegration("discord");
    if (!discord.active) return { ok: false, error: "Discord no está configurado" };
    const res = await fetch(discord.values.webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: content.slice(0, 1900), allowed_mentions: { parse: [] } }),
    });
    if (!res.ok) return { ok: false, error: `Discord respondió ${res.status}` };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
