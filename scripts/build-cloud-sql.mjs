#!/usr/bin/env node
/**
 * Bundle supabase/migrations into one SQL file for the Supabase SQL Editor.
 *
 * For a Supabase Cloud project set up without the Supabase CLI. The bundle runs in
 * one transaction (all or nothing) and records each migration in
 * supabase_migrations.schema_migrations, so `supabase db push` later skips them.
 *
 *   node scripts/build-cloud-sql.mjs --out supabase-setup.sql
 *   node scripts/build-cloud-sql.mjs --since 20261224001600 --out update.sql   # only newer migrations
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const since = arg("since");
const out = arg("out");
const dir = join(process.cwd(), "supabase", "migrations");

const files = readdirSync(dir)
  .filter((f) => /^\d{14}_[\w-]+\.sql$/.test(f))
  .sort()
  .filter((f) => !since || f.slice(0, 14) > since);
if (!files.length) {
  console.error(since ? `Tidak ada migrasi setelah ${since}.` : "Tidak ada berkas migrasi.");
  process.exit(1);
}

const lit = (s) => `'${s.replaceAll("'", "''")}'`;
const versions = files.map((f) => f.slice(0, 14));
const parts = [
  `-- PAMONGSCOPE: ${since ? `pembaruan skema setelah ${since}` : "skema database lengkap"} untuk Supabase Cloud.`,
  `-- Dibuat oleh scripts/build-cloud-sql.mjs dari ${files.length} berkas di supabase/migrations.`,
  "-- Cara pakai: Supabase Dashboard → SQL Editor → New query → tempel seluruh isi berkas ini → Run.",
  "-- Semua dijalankan dalam satu transaksi: bila satu perintah gagal, tidak ada yang berubah.",
  "",
  "begin;",
  "",
  "create schema if not exists supabase_migrations;",
  "create table if not exists supabase_migrations.schema_migrations (version text not null primary key, statements text[], name text);",
  "",
  "do $guard$",
  "declare v_done text;",
  "begin",
  `  select string_agg(version, ', ') into v_done from supabase_migrations.schema_migrations where version in (${versions.map(lit).join(", ")});`,
  "  if v_done is not null then",
  "    raise exception 'Migrasi berikut sudah pernah dijalankan di database ini: %. Tidak ada yang diubah.', v_done;",
  "  end if;",
  "end",
  "$guard$;",
  "",
];
for (const f of files) {
  parts.push(`-- ===== ${f} =====`, readFileSync(join(dir, f), "utf8").trimEnd(), "");
  parts.push(
    `insert into supabase_migrations.schema_migrations (version, name) values (${lit(f.slice(0, 14))}, ${lit(f.slice(15, -4))});`,
    "",
  );
}
parts.push("commit;", "");

const sql = parts.join("\n");
if (out) {
  writeFileSync(out, sql);
  console.error(`✔ ${files.length} migrasi → ${out} (${(sql.length / 1024).toFixed(0)} KB)`);
} else {
  process.stdout.write(sql);
}
