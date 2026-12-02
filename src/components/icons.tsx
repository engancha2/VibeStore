
export function GithubIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <path d="M12 .3a12 12 0 0 0-3.8 23.38c.6.12.83-.26.83-.57L9 21.07c-3.34.72-4.04-1.61-4.04-1.61-.55-1.39-1.34-1.76-1.34-1.76-1.08-.74.09-.73.09-.73 1.2.09 1.83 1.24 1.83 1.24 1.07 1.83 2.81 1.3 3.5 1 .1-.78.42-1.31.76-1.61-2.67-.3-5.470-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.14-.3-.54-1.52.1-3.18 0 0 1-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.28-1.55 3.29-1.23 3.29-1.23.64 1.66.24 2.88.12 3.18a4.65 4.65 0 0 1 1.23 3.22c0 4.61-2.8 5.63-5.48 5.92.42.36.81 1.1.81 2.22l-.01 3.29c0 .31.2.69.82.57A12 12 0 0 0 12 .3" />
    </svg>
  );
}

export function GoogleIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2A11.9 11.9 0 0 1 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3a12 12 0 0 1-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z" />
    </svg>
  );
}

/* ───────── Iconos de plataforma con sus colores reconocibles ───────── */

const APPLE_PATH =
  "M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701";

function WindowsLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path fill="#0078D4" d="M2 3.5 10.5 2.3v8.9H2zM11.6 2.15 22 .7v10.5H11.6zM2 12.3h8.5v8.9L2 20zM11.6 12.3H22v10.5L11.6 21.4z" />
    </svg>
  );
}

function AndroidLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <g stroke="#3DDC84" strokeWidth="1.6" strokeLinecap="round">
        <path d="m6.6 8.4-1.8-3.1M17.4 8.4l1.8-3.1" />
      </g>
      <path fill="#3DDC84" d="M1.8 18.2a10.2 10.2 0 0 1 20.4 0z" />
      <circle cx="7.6" cy="14.2" r="1.15" fill="#0b0b10" />
      <circle cx="16.4" cy="14.2" r="1.15" fill="#0b0b10" />
    </svg>
  );
}

function AppleLogo({ className, color }: { className?: string; color: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path fill={color} d={APPLE_PATH} />
    </svg>
  );
}

/** iOS: un móvil con la manzana dentro, para distinguirlo de macOS */
function IosLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <rect x="4.2" y="0.9" width="15.6" height="22.2" rx="3.4" fill="none" stroke="#E5E5EA" strokeWidth="1.4" />
      <g transform="translate(6.1 5.4) scale(0.5)">
        <path fill="#E5E5EA" d={APPLE_PATH} />
      </g>
    </svg>
  );
}

function LinuxLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      {/* contorno claro para que el cuerpo negro se distinga sobre fondo oscuro */}
      <circle cx="12" cy="7.2" r="5.6" fill="#D4D4D8" />
      <ellipse cx="12" cy="14.6" rx="7.6" ry="8.2" fill="#D4D4D8" />
      <circle cx="12" cy="7.2" r="4.8" fill="#111113" />
      <ellipse cx="12" cy="14.6" rx="6.8" ry="7.4" fill="#111113" />
      <ellipse cx="12" cy="15.8" rx="4.6" ry="5.5" fill="#FAFAFA" />
      <ellipse cx="10.3" cy="6.6" rx="1.25" ry="1.5" fill="#FAFAFA" />
      <ellipse cx="13.7" cy="6.6" rx="1.25" ry="1.5" fill="#FAFAFA" />
      <circle cx="10.5" cy="6.9" r=".6" fill="#111113" />
      <circle cx="13.5" cy="6.9" r=".6" fill="#111113" />
      <ellipse cx="12" cy="9.4" rx="2.1" ry="1.15" fill="#FDB515" />
      <ellipse cx="8.2" cy="21.8" rx="3" ry="1.4" fill="#FDB515" />
      <ellipse cx="15.8" cy="21.8" rx="3" ry="1.4" fill="#FDB515" />
    </svg>
  );
}

/** Web / PWA: ventana de navegador azul con los tres puntos y un globo dentro */
function WebLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <rect x="1.2" y="2.6" width="21.6" height="18.8" rx="3.4" fill="#2563EB" />
      <path d="M1.2 8.2V6a3.4 3.4 0 0 1 3.4-3.4h14.8A3.4 3.4 0 0 1 22.8 6v2.2z" fill="#1E3A8A" />
      <circle cx="4.5" cy="5.4" r="1" fill="#F87171" />
      <circle cx="7.3" cy="5.4" r="1" fill="#FBBF24" />
      <circle cx="10.1" cy="5.4" r="1" fill="#34D399" />
      <g fill="none" stroke="#fff" strokeWidth="1.25">
        <circle cx="12" cy="14.6" r="4.3" />
        <ellipse cx="12" cy="14.6" rx="1.8" ry="4.3" />
        <path d="M7.7 14.6h8.6" />
      </g>
    </svg>
  );
}

export function PlatformIcon({ platform, className = "size-4" }: { platform: string; className?: string }) {
  switch (platform) {
    case "windows":
      return <WindowsLogo className={className} />;
    case "android":
      return <AndroidLogo className={className} />;
    case "macos":
      return <AppleLogo className={className} color="#C7C7CC" />;
    case "ios":
      return <IosLogo className={className} />;
    case "linux":
      return <LinuxLogo className={className} />;
    default:
      return <WebLogo className={className} />;
  }
}
