"use client";

import { useActionState } from "react";
import { KeyRound } from "lucide-react";
import { createApiKeyAction, type KeyState } from "@/app/actions/dashboard";
import { CopyButton } from "@/components/client";

export function CreateKeyForm({ prompt }: { prompt: string }) {
  const [state, action, pending] = useActionState<KeyState, FormData>(createApiKeyAction, {});
  return (
    <div className="space-y-4">
      <form action={action} className="flex flex-col gap-2 sm:flex-row">
        <input name="name" placeholder="Nombre (p. ej. Claude Code en mi portátil)" maxLength={40} className="input" />
        <button className="btn-primary shrink-0" disabled={pending}>
          <KeyRound className="size-4" /> {pending ? "Generando…" : "Generar API key"}
        </button>
      </form>
      {state.error && <p className="text-sm text-red-300">{state.error}</p>}
      {state.token && (
        <div className="space-y-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
          <div>
            <div className="mb-2 text-sm font-semibold text-emerald-200">Tu nueva API key (cópiala ahora, no se volverá a mostrar)</div>
            <div className="flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-lg bg-bg px-3 py-2 font-mono text-sm text-zinc-100">{state.token}</code>
              <CopyButton text={state.token} />
            </div>
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-semibold text-zinc-200">Prompt listo para pegar en tu IA</span>
              <CopyButton text={prompt.replace("{{API_KEY}}", state.token)} label="Copiar prompt" />
            </div>
            <pre className="scrollbar-thin max-h-56 overflow-auto rounded-lg bg-bg p-3 text-xs whitespace-pre-wrap text-zinc-400">
              {prompt.replace("{{API_KEY}}", `${state.token.slice(0, 10)}…`)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
