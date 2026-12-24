import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";

import { E2E_ADMIN, E2E_USER } from "./accounts";

config({ path: ".env.local" });

/** Ensures one admin and one regular user exist in the LOCAL test database. */
export default async function globalSetup() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) throw new Error("E2E membutuhkan NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SECRET_KEY lokal.");
  if (!/127\.0\.0\.1|localhost/.test(url)) throw new Error("E2E hanya boleh dijalankan terhadap Supabase lokal.");
  const supabase = createClient(url, secret, { auth: { persistSession: false } });

  for (const account of [E2E_ADMIN, E2E_USER]) {
    const { data: existing } = await supabase.from("profiles").select("id").eq("email", account.email).maybeSingle();
    let id = existing?.id;
    if (!id) {
      const { data, error } = await supabase.auth.admin.createUser({
        email: account.email,
        password: account.password,
        email_confirm: true,
        user_metadata: { full_name: account.name, user_type: account.userType },
      });
      if (error) throw error;
      id = data.user.id;
    } else {
      await supabase.auth.admin.updateUserById(id, { password: account.password });
    }
    const { error } = await supabase
      .from("profiles")
      .update({ role: account.role, status: "active" })
      .eq("id", id);
    if (error) throw error;
  }
}
