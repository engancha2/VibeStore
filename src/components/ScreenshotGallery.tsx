"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

/** Carrusel de capturas de la ficha; al pulsar una se abre a pantalla completa en un visor (no en otra pestaña) */
export function ScreenshotGallery({ shots, appName }: { shots: { id: string; url: string }[]; appName: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const touchX = useRef<number | null>(null);
  const count = shots.length;

  const close = useCallback(() => setOpen(null), []);
  const go = useCallback((delta: number) => setOpen((i) => (i === null ? i : (i + delta + count) % count)), [count]);

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, close, go]);

  return (
    <>
      <div className="scrollbar-thin -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-3">
        {shots.map((s, i) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setOpen(i)}
            className="shrink-0 cursor-zoom-in snap-start rounded-xl focus-visible:outline-2 focus-visible:outline-violet-500"
            aria-label={`Ampliar captura ${i + 1} de ${count}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={s.url}
              alt={`Captura ${i + 1} de ${appName}`}
              className="h-80 w-auto rounded-xl border border-line object-cover transition hover:border-violet-500/50"
              loading="lazy"
            />
          </button>
        ))}
      </div>

      {open !== null &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Capturas de ${appName}`}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-sm"
            onClick={close}
            onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
            onTouchEnd={(e) => {
              if (touchX.current === null) return;
              const dx = e.changedTouches[0].clientX - touchX.current;
              touchX.current = null;
              if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={shots[open].url}
              alt={`Captura ${open + 1} de ${appName}`}
              className="max-h-[88vh] max-w-[92vw] rounded-xl object-contain shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            />

            <button
              type="button"
              onClick={close}
              className="absolute top-4 right-4 grid size-10 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
              aria-label="Cerrar"
            >
              <X className="size-5" />
            </button>

            {count > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    go(-1);
                  }}
                  className="absolute left-3 grid size-11 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20 sm:left-6"
                  aria-label="Captura anterior"
                >
                  <ChevronLeft className="size-6" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    go(1);
                  }}
                  className="absolute right-3 grid size-11 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20 sm:right-6"
                  aria-label="Captura siguiente"
                >
                  <ChevronRight className="size-6" />
                </button>
                <div className="absolute bottom-5 left-1/2 -translate-x-1/2 rounded-full bg-white/10 px-3 py-1 text-xs text-white">
                  {open + 1} / {count}
                </div>
              </>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
