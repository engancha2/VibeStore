/** Denuncias de apps: motivos y reglas (compartido por la ficha, la acción y el panel de admin) */

export const REPORT_REASONS = [
  { id: "malware", label: "Malware o virus", help: "Instala algo dañino, roba datos o el antivirus la detecta." },
  { id: "scam", label: "Estafa o engaño", help: "Pide pagos o datos con engaños o se hace pasar por otra app o marca." },
  { id: "copyright", label: "Copia o derechos de autor", help: "Usa código, marca o contenido de otros sin permiso." },
  { id: "inappropriate", label: "Contenido inapropiado", help: "Contenido ofensivo, ilegal o para adultos sin avisar." },
  { id: "broken", label: "No funciona o la descarga está rota", help: "El enlace no va, el archivo está dañado o no arranca." },
  { id: "other", label: "Otro motivo", help: "" },
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number]["id"];
export const REPORT_REASON_IDS = REPORT_REASONS.map((r) => r.id) as string[];

/** Motivos graves: avisan por email a los admins y cuentan para ocultar la app automáticamente */
export const SERIOUS_REASONS: string[] = ["malware", "scam"];

/** Con estas denuncias graves de usuarios distintos, la app se oculta hasta que un admin la revise */
export const AUTO_HIDE_THRESHOLD = 3;

export const reportReasonLabel = (id: string) => REPORT_REASONS.find((r) => r.id === id)?.label ?? id;
