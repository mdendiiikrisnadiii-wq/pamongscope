"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "./database.types";

let browserClient: ReturnType<typeof createBrowserClient<Database>> | undefined;

/** Browser client (publishable key only). Used for direct-to-storage uploads; RLS applies. */
export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error("Supabase belum dikonfigurasi pada environment aplikasi.");
  }
  browserClient ??= createBrowserClient<Database>(url, key);
  return browserClient;
}
