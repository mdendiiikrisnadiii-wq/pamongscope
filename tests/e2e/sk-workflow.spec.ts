import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, test } from "@playwright/test";

import { buildSkPdf, sampleRows } from "../fixtures/sk-fixture";
import { E2E_ADMIN, E2E_USER } from "./accounts";
import { signIn } from "./helpers";

test.describe("SK workflow (mock AI)", () => {
  test("admin uploads, processes, reviews and applies an SK", async ({ page }) => {
    const stamp = Date.now();
    const decree = `${stamp}/UJI/2026`;
    const rows = sampleRows(6, stamp % 1000);
    rows[5] = { ...rows[5], rank: null }; // one row the reviewer must fix
    const dir = mkdtempSync(join(tmpdir(), "sk-"));
    const file = join(dir, `sk-uji-${stamp}.pdf`);
    writeFileSync(file, await buildSkPdf({ decreeNumber: decree, rows, rowsPerPage: 3 }));

    await signIn(page, E2E_ADMIN.email, E2E_ADMIN.password);
    await expect(page).toHaveURL(/\/admin/);

    // Upload
    await page.goto("/admin/documents/upload");
    await page.locator('input[type="file"]').setInputFiles(file);
    await page.getByLabel("Judul dokumen").fill(`SK Uji Otomatis ${stamp}`);
    await page.getByRole("button", { name: "Unggah dokumen" }).click();
    await expect(page.getByText("Dokumen tersimpan")).toBeVisible();

    // Process with the mock provider
    await page.getByRole("button", { name: "Mulai pemrosesan" }).click();
    await expect(page.getByText(/Ekstraksi selesai/).first()).toBeVisible({ timeout: 60_000 });

    // Suggested metadata → fill and save (required before applying)
    await page.reload();
    await page.getByRole("button", { name: /Isi kolom kosong dari saran/ }).click();
    await expect(page.getByLabel("Nomor SK")).toHaveValue(decree);
    await page.getByLabel("Tanggal SK").fill("2026-01-15");
    await page.getByRole("button", { name: "Simpan metadata" }).click();
    await expect(page.getByText("Metadata dokumen disimpan.")).toBeVisible();

    // Review
    await page.getByRole("link", { name: "Periksa hasil ekstraksi" }).click();
    await expect(page.getByText("6 baris terdeteksi").or(page.getByText(/^6$/)).first()).toBeVisible();
    await page.getByRole("button", { name: /Setujui semua yang valid \(5\)/ }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Setujui" }).click();
    await expect(page.getByText(/5 baris valid disetujui/)).toBeVisible();

    // Fix the row with an unclear rank and approve it
    // Open the row by name: right after bulk approval the list may still show
    // approved rows until the refresh lands, so "first row" is not reliable.
    await page.getByRole("tab", { name: /Menunggu/ }).click();
    await page.getByRole("button", { name: `Periksa ${rows[5].name}`, exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Peringkat").selectOption("4");
    await dialog.getByRole("button", { name: "Simpan & setujui" }).click();
    await expect(page.getByText("Perubahan disimpan dan baris disetujui.")).toBeVisible();
    await page.keyboard.press("Escape");

    // Apply
    await page.getByRole("button", { name: /Terapkan 6 baris ke database/ }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Terapkan" }).click();
    const report = page.getByRole("dialog", { name: "Laporan penerapan" });
    await expect(report).toBeVisible();
    await expect(report.getByText("Jurnal baru ditambahkan")).toBeVisible();
  });

  test("regular user cannot open admin pages", async ({ page }) => {
    await signIn(page, E2E_USER.email, E2E_USER.password);
    await page.goto("/admin/documents");
    await expect(page).toHaveURL(/\/app\?akses=ditolak/);
    await expect(page.getByText("Akses ditolak")).toBeVisible();
  });
});
