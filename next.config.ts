import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Build autocontenido para Docker / Dokploy
  output: "standalone",
  poweredByHeader: false,
  experimental: {
    serverActions: {
      // subida de iconos y capturas desde el panel
      bodySizeLimit: "12mb",
    },
  },
};

export default nextConfig;
