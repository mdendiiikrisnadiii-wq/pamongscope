import { randomUUID } from "node:crypto";

import { type SupabaseClient, createClient } from "@supabase/supabase-js";
import { config } from "dotenv";

import type { Database } from "@/lib/supabase/database.types";

config({ path: ".env.local" });

export const URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const PUBLISHABLE = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const SECRET = process.env.SUPABASE_SECRET_KEY ?? "";

if (!URL || !PUBLISHABLE || !SECRET) throw new Error("Tes integrasi membutuhkan Supabase lokal (.env.local).");
if (!/127\.0\.0\.1|localhost/.test(URL)) throw new Error("Tes integrasi hanya boleh dijalankan terhadap Supabase lokal.");

export type Client = SupabaseClient<Database>;

export const service: Client = createClient<Database>(URL, SECRET, { auth: { persistSession: false, autoRefreshToken: false } });
export const anon = (): Client => createClient<Database>(URL, PUBLISHABLE, { auth: { persistSession: false, autoRefreshToken: false } });

export interface TestAccount {
  id: string;
  email: string;
  password: string;
  client: Client;
}

const created: string[] = [];

/** Creates a confirmed account through the Auth admin API and returns a signed-in client. */
export async function makeAccount(opts: { role?: "user" | "admin"; status?: "active" | "pending" | "suspended"; metadata?: Record<string, unknown> } = {}): Promise<TestAccount> {
  const email = `it-${randomUUID().slice(0, 8)}@pamongscope.test`;
  const password = `It-${randomUUID()}`;
  const { data, error } = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: "Akun Uji Integrasi", user_type: "dosen", ...opts.metadata },
  });
  if (error) throw error;
  const id = data.user.id;
  created.push(id);
  if (opts.role || opts.status) {
    const { error: e2 } = await service.from("profiles").update({ role: opts.role ?? "user", status: opts.status ?? "active" }).eq("id", id);
    if (e2) throw e2;
  }
  const client = anon();
  const { error: e3 } = await client.auth.signInWithPassword({ email, password });
  if (e3) throw e3;
  return { id, email, password, client };
}

export async function cleanupAccounts() {
  for (const id of created.splice(0)) {
    // Owned rows (analyses, saved, comparison) cascade with the profile.
    await service.storage.from("article-uploads").list(id).then(async ({ data }) => {
      if (data?.length) await service.storage.from("article-uploads").remove(data.map((f) => `${id}/${f.name}`));
    });
    await service.auth.admin.deleteUser(id).catch(() => undefined);
  }
}

export const MINIMAL_PDF = new TextEncoder().encode(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
);
