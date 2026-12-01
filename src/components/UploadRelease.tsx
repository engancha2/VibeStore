"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Upload, X } from "lucide-react";
import { PLATFORMS } from "@/lib/constants";
import { detectPlatform, UPLOAD_EXTENSIONS } from "@/lib/platform-detect";
import { abortUploadAction, completeUploadAction, createReleaseAction, requestUploadAction } from "@/app/actions/storage";
import { cn, formatBytes } from "@/lib/utils";

type Item = { file: File; platform: string; progress: number; status: "waiting" | "uploading" | "done" | "error" };

function putWithProgress(url: string, file: File, onProgress: (p: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`El almacenamiento respondió ${xhr.status}`)));
    xhr.onerror = () => reject(new Error("Error de red o CORS del bucket sin configurar (Admin → Integraciones → Almacenamiento → Probar)"));
    xhr.send(file);
  });
}

export function UploadRelease({ appId, suggestedTag, maxFileBytes }: { appId: string; suggestedTag: string; maxFileBytes: number }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [tag, setTag] = useState(suggestedTag);
  const [notes, setNotes] = useState("");
  const [prerelease, setPrerelease] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const addFiles = (files: FileList | null) => {
    if (!files) return;
    setError(null);
    const next = Array.from(files).map((file) => ({
      file,
      platform: detectPlatform(file.name)?.platform ?? "",
      progress: 0,
      status: "waiting" as const,
    }));
    const tooBig = next.find((i) => i.file.size > maxFileBytes);
    if (tooBig) setError(`${tooBig.file.name} supera el máximo de tu plan (${formatBytes(maxFileBytes)} por archivo)`);
    setItems((prev) => [...prev, ...next.filter((i) => i.file.size <= maxFileBytes)]);
    if (inputRef.current) inputRef.current.value = "";
  };

  const update = (idx: number, patch: Partial<Item>) => setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));

  const submit = async () => {
    setError(null);
    setSuccess(null);
    if (!tag.trim()) return setError("Indica la versión (ej. v1.0.0)");
    if (!items.length) return setError("Añade al menos un archivo");
    if (items.some((i) => !i.platform)) return setError("Elige la plataforma de cada archivo");
    setBusy(true);
    const uploaded: { id: string; platform: string }[] = [];
    try {
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        update(i, { status: "uploading", progress: 0 });
        const ticket = await requestUploadAction(appId, { name: it.file.name, size: it.file.size, type: it.file.type });
        if (!ticket.ok) throw new Error(ticket.error);
        try {
          await putWithProgress(ticket.url, it.file, (p) => update(i, { progress: p }));
          const done = await completeUploadAction(ticket.fileId);
          if (!done.ok) throw new Error(done.error);
        } catch (e) {
          await abortUploadAction(ticket.fileId);
          throw e;
        }
        update(i, { status: "done", progress: 1 });
        uploaded.push({ id: ticket.fileId, platform: it.platform });
      }
      const res = await createReleaseAction(appId, { tag, name: tag, notes, prerelease, files: uploaded });
      if (!res.ok) throw new Error(res.error);
      setSuccess(`Versión ${res.tag} publicada con ${uploaded.length} archivo(s)`);
      setItems([]);
      setNotes("");
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
      setItems((prev) => prev.map((it) => (it.status === "uploading" ? { ...it, status: "error" } : it)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
        <label className="block">
          <span className="label">Versión</span>
          <input value={tag} onChange={(e) => setTag(e.target.value)} className="input" placeholder="v1.0.0" disabled={busy} />
        </label>
        <label className="block">
          <span className="label">Novedades (Markdown)</span>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className="input" placeholder="- Nueva función…" disabled={busy} />
        </label>
      </div>

      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (!busy) addFiles(e.dataTransfer.files);
        }}
        onClick={() => !busy && inputRef.current?.click()}
        className="cursor-pointer rounded-xl border-2 border-dashed border-line bg-bg p-6 text-center transition hover:border-violet-500/50"
      >
        <Upload className="mx-auto size-6 text-violet-300" />
        <p className="mt-2 text-sm text-zinc-300">Arrastra aquí tus binarios o haz clic para elegirlos</p>
        <p className="mt-1 text-xs text-zinc-500">
          {UPLOAD_EXTENSIONS.slice(0, 12).join(" ")} … · máx. {formatBytes(maxFileBytes)} por archivo
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple
          hidden
          accept={UPLOAD_EXTENSIONS.join(",")}
          onChange={(e) => addFiles(e.target.files)}
        />
      </div>

      {items.length > 0 && (
        <ul className="space-y-2">
          {items.map((it, i) => (
            <li key={`${it.file.name}-${i}`} className="rounded-xl border border-line p-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="min-w-0 flex-1 truncate text-sm text-zinc-200">{it.file.name}</span>
                <span className="text-xs text-zinc-500">{formatBytes(it.file.size)}</span>
                <select
                  value={it.platform}
                  onChange={(e) => update(i, { platform: e.target.value })}
                  disabled={busy}
                  className={cn("input w-36 py-1.5 text-xs", !it.platform && "border-amber-500/60")}
                >
                  <option value="">¿Plataforma?</option>
                  {PLATFORMS.filter((p) => p.id !== "web").map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
                {!busy && (
                  <button type="button" onClick={() => setItems((prev) => prev.filter((_, j) => j !== i))} className="text-zinc-500 hover:text-white">
                    <X className="size-4" />
                  </button>
                )}
              </div>
              {it.status !== "waiting" && (
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/5">
                  <div
                    className={cn("h-full rounded-full transition-all", it.status === "error" ? "bg-red-500" : "bg-violet-500")}
                    style={{ width: `${Math.round(it.progress * 100)}%` }}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm text-zinc-400">
          <input type="checkbox" checked={prerelease} onChange={(e) => setPrerelease(e.target.checked)} className="accent-violet-500" disabled={busy} />
          Es una beta (pre-release)
        </label>
        <button type="button" onClick={submit} disabled={busy || !items.length} className="btn-primary">
          <Upload className="size-4" /> {busy ? "Subiendo…" : "Subir y publicar versión"}
        </button>
      </div>
      {error && <p className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-200">{error}</p>}
      {success && <p className="rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">{success}</p>}
    </div>
  );
}
