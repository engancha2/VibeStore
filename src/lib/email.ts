import "server-only";
import { getIntegration, getSiteSettings } from "./settings";

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export async function emailEnabled() {
  return (await getIntegration("resend")).active;
}

export async function sendEmail(opts: { to: string; subject: string; html: string; text?: string }): Promise<{ ok: boolean; error?: string }> {
  const resend = await getIntegration("resend");
  if (!resend.active) {
    console.info(`[email] Resend no configurado. Email para ${opts.to}: ${opts.subject}\n${opts.text ?? ""}`);
    return { ok: false, error: "Resend no está configurado" };
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resend.values.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: resend.values.from, to: [opts.to], subject: opts.subject, html: opts.html, text: opts.text }),
    });
    if (!res.ok) {
      const body = await res.text();
      console.error("[email] Error de Resend", res.status, body);
      return { ok: false, error: `Resend respondió ${res.status}: ${body.slice(0, 200)}` };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

async function layout(title: string, bodyHtml: string) {
  const site = await getSiteSettings();
  return `<!doctype html><html><body style="margin:0;background:#0b0b10;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#e4e4e7">
  <div style="max-width:520px;margin:0 auto;padding:32px 24px">
    <div style="font-weight:800;font-size:20px;margin-bottom:24px;background:linear-gradient(90deg,#a78bfa,#f472b6);-webkit-background-clip:text;color:#c4b5fd">${escapeHtml(site.name)}</div>
    <div style="background:#15151d;border:1px solid #27272f;border-radius:16px;padding:28px">
      <h1 style="font-size:20px;margin:0 0 16px;color:#fafafa">${escapeHtml(title)}</h1>
      ${bodyHtml}
    </div>
    <p style="font-size:12px;color:#71717a;margin-top:20px">${escapeHtml(site.tagline)}</p>
  </div></body></html>`;
}

const button = (href: string, label: string) =>
  `<a href="${href}" style="display:inline-block;background:#8b5cf6;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:600">${escapeHtml(label)}</a>`;

const p = (text: string) => `<p style="line-height:1.6;color:#d4d4d8;margin:0 0 16px">${text}</p>`;

export async function sendMagicLinkEmail(to: string, url: string) {
  return sendEmail({
    to,
    subject: "Tu enlace para entrar",
    html: await layout("Entra en tu cuenta", p("Pulsa el botón para iniciar sesión. El enlace caduca en 15 minutos.") + button(url, "Entrar")),
    text: `Entra en tu cuenta: ${url}`,
  });
}

export async function sendPasswordResetEmail(to: string, url: string) {
  return sendEmail({
    to,
    subject: "Restablece tu contraseña",
    html: await layout("Restablecer contraseña", p("Has pedido cambiar tu contraseña. El enlace caduca en 1 hora. Si no fuiste tú, ignora este email.") + button(url, "Cambiar contraseña")),
    text: `Cambia tu contraseña: ${url}`,
  });
}

export async function sendPurchaseReceiptEmail(to: string, appName: string, amount: string, url: string) {
  return sendEmail({
    to,
    subject: `Recibo: ${appName}`,
    html: await layout(
      "¡Gracias por tu compra!",
      p(`Has comprado <strong>${escapeHtml(appName)}</strong> por <strong>${escapeHtml(amount)}</strong>. Ya puedes descargarla cuando quieras desde tu biblioteca.`) +
        button(url, "Ir a la app"),
    ),
    text: `Has comprado ${appName} por ${amount}. ${url}`,
  });
}

export async function sendNewReviewEmail(to: string, appName: string, rating: number, body: string, url: string) {
  return sendEmail({
    to,
    subject: `Nueva reseña en ${appName} (${"★".repeat(rating)})`,
    html: await layout(
      `Nueva reseña en ${appName}`,
      p(`${"★".repeat(rating)}${"☆".repeat(5 - rating)}`) + p(`«${escapeHtml(body.slice(0, 400))}»`) + button(url, "Ver y responder"),
    ),
  });
}

export async function sendReportEmail(to: string, appName: string, reason: string, details: string, autoHidden: boolean, url: string) {
  return sendEmail({
    to,
    subject: `🚩 Denuncia: ${appName} (${reason})`,
    html: await layout(
      `Denuncia de ${appName}`,
      p(`Motivo: <strong>${escapeHtml(reason)}</strong>`) +
        (details ? p(`«${escapeHtml(details.slice(0, 600))}»`) : "") +
        (autoHidden ? p("La app se ha <strong>ocultado automáticamente</strong> por acumular varias denuncias graves.") : "") +
        button(url, "Revisar denuncias"),
    ),
  });
}

/** Aviso de la comprobación diaria: descargas caídas, app ocultada o app recuperada */
export async function sendAppHealthEmail(to: string, appName: string, kind: "warning" | "hidden" | "restored", errors: string[], url: string) {
  const list = errors.length
    ? `<ul style="color:#d4d4d8;line-height:1.6;padding-left:18px">${errors
        .slice(0, 8)
        .map((e) => `<li>${escapeHtml(e)}</li>`)
        .join("")}</ul>`
    : "";
  const content = {
    warning: {
      subject: `⚠️ Las descargas de ${appName} no funcionan`,
      title: `No hemos podido abrir las descargas de ${appName}`,
      body:
        p("En la comprobación diaria de hoy no ha funcionado ninguna de las descargas de tu app:") +
        list +
        p("Si sigue así 3 días seguidos, la ocultaremos del catálogo hasta que vuelvan a funcionar. Revisa los enlaces en tu panel."),
    },
    hidden: {
      subject: `${appName} se ha ocultado del catálogo`,
      title: `Hemos ocultado ${appName}`,
      body:
        p("Sus descargas llevan varios días sin funcionar:") +
        list +
        p("En cuanto vuelvan a funcionar (o cambies los enlaces), la volveremos a publicar automáticamente en la siguiente comprobación."),
    },
    restored: {
      subject: `${appName} vuelve a estar publicada`,
      title: `${appName} vuelve a estar en el catálogo`,
      body: p("Sus descargas vuelven a funcionar, así que la hemos publicado de nuevo. ¡Gracias por mantenerla al día!"),
    },
  }[kind];
  return sendEmail({ to, subject: content.subject, html: await layout(content.title, content.body + button(url, "Abrir mi app")) });
}

export async function sendAppReviewedEmail(to: string, appName: string, approved: boolean, reason: string | null, url: string) {
  return sendEmail({
    to,
    subject: approved ? `${appName} ya está publicada 🎉` : `${appName} necesita cambios`,
    html: await layout(
      approved ? "¡Tu app está publicada!" : "Tu app no se ha aprobado",
      (approved
        ? p(`<strong>${escapeHtml(appName)}</strong> ya aparece en el catálogo.`)
        : p(`<strong>${escapeHtml(appName)}</strong> no se ha aprobado.${reason ? ` Motivo: ${escapeHtml(reason)}` : ""}`)) + button(url, approved ? "Ver ficha" : "Editar app"),
    ),
  });
}

export async function sendTestEmail(to: string) {
  return sendEmail({
    to,
    subject: "Email de prueba ✅",
    html: await layout("Resend funciona", p("Si lees esto, la integración con Resend está bien configurada.")),
    text: "Resend funciona.",
  });
}
