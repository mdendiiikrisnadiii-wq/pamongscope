import { randomUUID } from "node:crypto";

import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { expect, test } from "@playwright/test";

import { E2E_ADMIN } from "./accounts";
import { signIn } from "./helpers";

config({ path: ".env.local" });
const service = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

const applicant = { email: `pendaftar.${randomUUID().slice(0, 8)}@pamongscope.test`, password: "PrajaUji2026", name: "Praja Pendaftar Uji" };

test.afterAll(async () => {
  await service.from("application_settings").update({ value: "open" }).eq("key", "registration_mode");
  const { data } = await service.from("profiles").select("id").eq("email", applicant.email).maybeSingle();
  if (data) await service.auth.admin.deleteUser(data.id);
});

test("approval-based registration: admin switches mode, new account waits, admin approves", async ({ browser }) => {
  const adminCtx = await browser.newContext();
  const admin = await adminCtx.newPage();
  await signIn(admin, E2E_ADMIN.email, E2E_ADMIN.password);
  await admin.goto("/admin/settings");
  await admin.getByRole("radio", { name: /Perlu persetujuan/ }).check();
  await admin.getByRole("button", { name: "Simpan pengaturan" }).click();
  await expect(admin.getByText("Pengaturan aplikasi disimpan.")).toBeVisible();

  // Upload limit cannot exceed the storage bucket ceiling.
  await admin.getByLabel("Ukuran maksimum PDF SK (MB)").fill("80");
  await admin.getByRole("button", { name: "Simpan pengaturan" }).click();
  await expect(admin.getByText("Batas SK maksimal 50.")).toBeVisible();

  const userCtx = await browser.newContext();
  const user = await userCtx.newPage();
  await user.goto("/register");
  await expect(user.getByText("Pendaftaran memerlukan persetujuan")).toBeVisible();
  await user.getByLabel("Nama lengkap").fill(applicant.name);
  await user.getByLabel("Email").fill(applicant.email);
  await user.getByLabel("Jenis pengguna").selectOption("praja");
  await user.locator("#password").fill(applicant.password);
  await user.locator("#confirmPassword").fill(applicant.password);
  await user.locator("#consent").check();
  await user.getByRole("button", { name: "Daftar akun" }).click();
  await expect(user.getByRole("heading", { name: "Akun menunggu persetujuan" })).toBeVisible();
  await user.goto("/app/journals");
  await expect(user).toHaveURL(/account-status/);

  await admin.goto(`/admin/users?status=pending&q=${encodeURIComponent(applicant.email)}`);
  const row = admin.getByRole("row", { name: new RegExp(applicant.name) });
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: "Setujui" }).click();
  await admin.getByRole("alertdialog").getByRole("button", { name: "Setujui" }).click();
  await expect(admin.getByText("Akun disetujui dan aktif.")).toBeVisible();

  await user.goto("/app");
  await expect(user).toHaveURL(/\/app$/);

  // Admin sees no password anywhere; only a reset link can be sent.
  await admin.goto(`/admin/users?q=${encodeURIComponent(applicant.email)}`);
  await expect(admin.getByRole("button", { name: `Kirim tautan atur ulang kata sandi ke ${applicant.name}` })).toBeVisible();
  await expect(admin.locator("body")).not.toContainText(applicant.password);

  // Audit log recorded the status change.
  await admin.goto("/admin/audit?tabel=profiles");
  await expect(admin.getByText(/Mengubah profil pengguna — Praja Pendaftar Uji/).first()).toBeVisible();

  await adminCtx.close();
  await userCtx.close();
});
