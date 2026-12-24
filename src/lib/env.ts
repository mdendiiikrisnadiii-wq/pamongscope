/**
 * Centralised environment access.
 * Public values (NEXT_PUBLIC_*) are safe for the browser. Everything else is
 * server-only and must never be imported into a Client Component.
 */

function readPublicSupabaseKey(): string | undefined {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    undefined
  );
}

export const publicEnv = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
  supabaseKey: readPublicSupabaseKey(),
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL || "http://127.0.0.1:3000",
};

export function isSupabaseConfigured(): boolean {
  return Boolean(publicEnv.supabaseUrl && publicEnv.supabaseKey);
}

export function requireSupabaseEnv(): { url: string; key: string } {
  if (!publicEnv.supabaseUrl || !publicEnv.supabaseKey) {
    throw new Error(
      "Supabase belum dikonfigurasi. Isi NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (lihat ENVIRONMENT_SETUP.md).",
    );
  }
  return { url: publicEnv.supabaseUrl, key: publicEnv.supabaseKey };
}
