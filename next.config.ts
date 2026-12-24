import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; form-action 'self'" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
];

const nextConfig: NextConfig = {
  // PAMONGSCOPE is a fully authenticated, per-user application whose data is
  // scoped by Supabase RLS. We deliberately keep the request-time rendering model
  // (cacheComponents off) so no user-scoped response is ever cached across users.
  // See ARCHITECTURE.md › Rendering & caching.
  poweredByHeader: false,
  // Dev logging of Server Function arguments would print credentials (e.g. sign-in passwords).
  logging: { serverFunctions: false },
  serverExternalPackages: ["unpdf", "mammoth", "pdf-lib"],
  experimental: {
    serverActions: {
      bodySizeLimit: "2mb",
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
