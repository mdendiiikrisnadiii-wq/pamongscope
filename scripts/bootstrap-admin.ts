/**
 * Secure first-administrator bootstrap.
 *
 * Public registration can never create an administrator (the database trigger
 * forces role = 'user'). The first administrator is created or promoted here,
 * from a trusted machine, with the Supabase secret (service-role) key.
 *
 * Usage:
 *   BOOTSTRAP_ADMIN_PASSWORD='…' npm run bootstrap:admin -- --email admin@example.ac.id --name "Nama Admin"
 *   npm run bootstrap:admin -- --email existing.user@example.ac.id --promote
 *
 * Flags:
 *   --email <email>     required
 *   --name <full name>  required when creating a new account
 *   --promote           promote an existing account instead of creating one
 *   --force             allow running when an active administrator already exists
 *
 * The password is read from BOOTSTRAP_ADMIN_PASSWORD (never from argv, which
 * leaks into shell history and process lists). If it is not set, a strong
 * random password is generated and printed once; change it after first login.
 */
import { randomBytes } from "node:crypto";

import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";

config({ path: ".env.local" });
config();

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const has = (name: string) => process.argv.includes(`--${name}`);

function fail(message: string): never {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !secret) fail("NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SECRET_KEY wajib diisi (lihat ENVIRONMENT_SETUP.md).");

  const email = arg("email")?.trim().toLowerCase();
  const name = arg("name")?.trim();
  const promote = has("promote");
  const force = has("force");
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("Gunakan --email dengan alamat email yang valid.");
  if (!promote && (!name || name.length < 3)) fail("Gunakan --name \"Nama Lengkap\" (minimal 3 karakter) untuk akun baru.");

  const supabase = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

  const { count: adminCount, error: countError } = await supabase
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("role", "admin")
    .eq("status", "active");
  if (countError) fail(`Tidak dapat membaca tabel profiles: ${countError.message}. Sudahkah migrasi dijalankan?`);
  if ((adminCount ?? 0) > 0 && !force) {
    fail("Sudah ada administrator aktif. Tambah administrator lain melalui User Management, atau jalankan ulang dengan --force bila memang disengaja.");
  }

  let userId: string;
  let generatedPassword: string | null = null;

  if (promote) {
    const { data: profile } = await supabase.from("profiles").select("id").eq("email", email).maybeSingle();
    if (!profile) fail(`Akun ${email} tidak ditemukan. Daftarkan akun terlebih dahulu atau buat akun baru tanpa --promote.`);
    userId = profile.id;
  } else {
    let password = process.env.BOOTSTRAP_ADMIN_PASSWORD ?? "";
    if (!password) {
      password = randomBytes(18).toString("base64url");
      generatedPassword = password;
    }
    if (password.length < 12 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      fail("BOOTSTRAP_ADMIN_PASSWORD minimal 12 karakter dan memuat huruf serta angka.");
    }
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: name, user_type: "lainnya" },
    });
    if (error) {
      if (/already|registered|exists/i.test(error.message)) {
        fail(`Email ${email} sudah terdaftar. Gunakan --promote untuk menjadikannya administrator.`);
      }
      fail(`Gagal membuat akun: ${error.message}`);
    }
    userId = data.user.id;
  }

  const { error: updateError } = await supabase
    .from("profiles")
    .update({ role: "admin", status: "active", status_reason: "Bootstrap administrator pertama" })
    .eq("id", userId);
  if (updateError) fail(`Gagal menetapkan peran administrator: ${updateError.message}`);

  await supabase.from("audit_logs").insert({
    actor_id: null,
    action: "bootstrap_admin",
    table_name: "profiles",
    record_id: userId,
    context: { email, promoted: promote, forced: force },
  });

  console.log(`\n✔ Administrator siap: ${email}`);
  if (generatedPassword) {
    console.log("\n  Kata sandi sementara (ditampilkan sekali, segera ganti setelah masuk):");
    console.log(`  ${generatedPassword}\n`);
  }
}

main().catch((error) => fail(error instanceof Error ? error.message : String(error)));
