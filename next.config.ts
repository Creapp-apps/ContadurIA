import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Permite ver el servidor de desarrollo a través del túnel para compartir (recarga en vivo incluida).
  allowedDevOrigins: ["**.trycloudflare.com"],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
