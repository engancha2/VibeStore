// Detección de plataforma y arquitectura a partir del nombre del archivo.
// Compartido entre servidor (sync de GitHub, subidas) y navegador (vista previa al elegir archivos).

export type Detected = { platform: string; arch: string | null };

export function detectPlatform(fileName: string): Detected | null {
  const n = fileName.toLowerCase();
  if (/\.(sig|asc|sha\d*|md5|blockmap|ya?ml|json|txt|sbom|pem|aab|dsym|pdb|map)$/.test(n) || n.includes("checksum")) return null;

  let arch: string | null = null;
  if (/(arm64|aarch64|arm[-_]64)/.test(n)) arch = "arm64";
  else if (/(armv7|armhf|armeabi|arm32)/.test(n)) arch = "armv7";
  else if (/(x86[-_]64|amd64|x64|win64)/.test(n)) arch = "x64";
  else if (/(i386|i686|ia32|win32|[-_.]x86[-_.])/.test(n)) arch = "x86";
  else if (/universal/.test(n)) arch = "universal";

  const by = (platform: string): Detected => ({ platform, arch });
  if (n.endsWith(".apk")) return by("android");
  if (n.endsWith(".ipa")) return by("ios");
  if (/\.(exe|msi|msix|msixbundle|appx|appxbundle|appinstaller)$/.test(n)) return by("windows");
  if (/\.(dmg|pkg)$/.test(n) || n.endsWith(".app.zip")) return by("macos");
  if (/\.(appimage|deb|rpm|flatpak|flatpakref|snap)$/.test(n) || /\.pkg\.tar\.(zst|xz)$/.test(n)) return by("linux");
  if (/\.(zip|tar\.gz|tgz|tar\.xz|tar\.bz2|7z)$/.test(n)) {
    if (/(win|windows)/.test(n)) return by("windows");
    if (/(mac|macos|darwin|osx|apple)/.test(n)) return by("macos");
    if (/linux/.test(n)) return by("linux");
    if (/android/.test(n)) return by("android");
  }
  return null;
}

/** Extensiones admitidas en la subida directa (binarios instalables y archivos comprimidos) */
export const UPLOAD_EXTENSIONS = [
  ".apk", ".ipa", ".exe", ".msi", ".msix", ".msixbundle", ".appx", ".appxbundle", ".dmg", ".pkg",
  ".appimage", ".deb", ".rpm", ".flatpak", ".snap", ".zip", ".tar.gz", ".tgz", ".tar.xz", ".7z",
];

export function isAllowedUpload(fileName: string): boolean {
  const n = fileName.toLowerCase();
  return UPLOAD_EXTENSIONS.some((ext) => n.endsWith(ext));
}
