import type { NextConfig } from "next";

// Fotos de cosechas servidas desde Supabase Storage (bucket público "listing-photos")
const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
  : undefined;

// En Vercel, sin esta variable en el build las fotos de Storage quedarían bloqueadas sin aviso:
// mejor que el despliegue falle con un mensaje claro.
if (process.env.VERCEL && !supabaseHost) {
  throw new Error("Falta NEXT_PUBLIC_SUPABASE_URL en las variables de entorno de Vercel (se necesita en el build).");
}

const nextConfig: NextConfig = {
  cacheComponents: true,
  experimental: {
    // Fotos de hasta 4 MB + margen del multipart (default 1 MB)
    serverActions: { bodySizeLimit: "5mb" },
  },
  images: {
    remotePatterns: supabaseHost
      ? [{ protocol: "https", hostname: supabaseHost, pathname: "/storage/v1/object/public/**" }]
      : [],
  },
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
