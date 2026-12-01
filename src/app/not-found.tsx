import Link from "next/link";

export default function NotFound() {
  return (
    <div className="container-page flex flex-col items-center py-28 text-center">
      <div className="text-6xl">🛸</div>
      <h1 className="mt-6 text-3xl font-black text-white">Aquí no hay nada</h1>
      <p className="mt-2 text-zinc-400">La app o la página que buscas no existe o ya no está disponible.</p>
      <div className="mt-8 flex gap-3">
        <Link href="/apps" className="btn-primary">
          Explorar apps
        </Link>
        <Link href="/" className="btn-secondary">
          Ir al inicio
        </Link>
      </div>
    </div>
  );
}
