/** Logo de Vibecoder Store: la bolsa con la «VS», el código y el anillo (original en /logo/logo.png) */
export function LogoMark({ className = "size-9" }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/brand/logo-128.png" alt="" width={128} height={128} className={`shrink-0 object-contain ${className}`} />;
}

/**
 * Nombre de la tienda con el estilo del logo: letra gruesa y redondeada (Montserrat 800),
 * primera parte en blanco y la última palabra en degradado morado → cian, con un brillo suave.
 * «Vibecoder Store» → Vibecoder + Store
 */
export function Wordmark({ name, className = "" }: { name: string; className?: string }) {
  const i = name.lastIndexOf(" ");
  const head = i > 0 ? name.slice(0, i) : name;
  const tail = i > 0 ? name.slice(i + 1) : "";
  return (
    <span
      className={`font-[family-name:var(--font-wordmark)] font-extrabold tracking-[-0.01em] text-white drop-shadow-[0_0_10px_rgba(139,92,246,0.35)] ${className}`}
    >
      {head}
      {tail && (
        <>
          {" "}
          <span className="bg-linear-to-r from-[#a855f7] via-[#7c6df7] to-[#22d3ee] bg-clip-text text-transparent">{tail}</span>
        </>
      )}
    </span>
  );
}
