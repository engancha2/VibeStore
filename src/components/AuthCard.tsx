import { GithubIcon, GoogleIcon } from "./icons";

export function AuthCard({ title, subtitle, children }: { title: string; subtitle?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="container-page flex justify-center py-16">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-bold text-white">{title}</h1>
          {subtitle && <p className="mt-2 text-sm text-zinc-400">{subtitle}</p>}
        </div>
        <div className="card p-6 sm:p-8">{children}</div>
      </div>
    </div>
  );
}

export function OAuthButtons({ github, google, next }: { github: boolean; google: boolean; next: string }) {
  if (!github && !google) return null;
  return (
    <div className="space-y-2">
      {github && (
        <a href={`/auth/github?next=${next}`} className="btn-secondary w-full">
          <GithubIcon className="size-4" /> Continuar con GitHub
        </a>
      )}
      {google && (
        <a href={`/auth/google?next=${next}`} className="btn-secondary w-full">
          <GoogleIcon className="size-4" /> Continuar con Google
        </a>
      )}
    </div>
  );
}

export function Divider({ label }: { label: string }) {
  return (
    <div className="my-6 flex items-center gap-3 text-xs text-zinc-500">
      <span className="h-px flex-1 bg-line" />
      {label}
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}
