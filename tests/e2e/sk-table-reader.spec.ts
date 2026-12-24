import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, test } from "@playwright/test";

import { type AnnexRow, buildAnnexTablePdf, testIssn } from "../fixtures/sk-fixture";
import { E2E_ADMIN } from "./accounts";
import { signIn } from "./helpers";

// A decree in the ministry's five-column annex layout is read from the PDF text
// layer without AI. The fixture is synthetic (labelled DATA UJI).
test("SK annex table is read without AI and keeps the decree's own number", async ({ page }) => {
  const stamp = Date.now();
  const decree = `${stamp % 100000}/UJI/2026`;
  const seed = 500_000 + (stamp % 90_000) * 5;
  // Names wrap inside their column, as in the real annexes (about 110pt wide).
  const tag = String(stamp % 100000);
  const row = (no: number, name: string, issn: string, statement: string[]): AnnexRow => ({
    no,
    name: [name, `Seri ${tag}`],
    issn,
    publisher: ["Lembaga Uji"],
    statement,
  });
  const pdf = await buildAnnexTablePdf({
    decreeNumber: decree,
    coverLetterNumber: `${stamp % 100000}/SURAT/2026`,
    rowsOnFirstTablePage: 3,
    sections: [
      {
        rank: 2,
        rows: [
          row(1, "Jurnal Uji Tabel A", testIssn(seed), ["Akreditasi Baru Peringkat 2 mulai", "Volume 3 Nomor 1 Tahun 2024", "sampai Volume 7 Nomor 2 Tahun 2028"]),
          row(2, "Jurnal Uji Tabel B", testIssn(seed + 1), ["Reakreditasi Naik Peringkat dari", "Peringkat 3 ke Peringkat 2 mulai", "Volume 9 Nomor 1 Tahun 2025", "sampai Volume 13 Nomor 2 Tahun 2029"]),
        ],
      },
      {
        rank: 4,
        rows: [
          row(1, "Jurnal Uji Tabel C", testIssn(seed + 2), ["Akreditasi Turun Peringkat dari", "Peringkat 3 ke Peringkat 4 mulai", "Volume 15 Nomor 2 Tahun 2025", "sampai Volume 20 Nomor 1 Tahun 2030"]),
          // Printed with a missing digit: kept as printed and blocked until verified.
          row(2, "Jurnal Uji Tabel D", "2354911", ["Akreditasi Baru Peringkat 4 mulai", "Volume 1 Nomor 1 Tahun 2024", "sampai Volume 5 Nomor 2 Tahun 2028"]),
        ],
      },
    ],
  });
  const dir = mkdtempSync(join(tmpdir(), "sk-annex-"));
  const file = join(dir, `sk-annex-${stamp}.pdf`);
  writeFileSync(file, pdf);

  await signIn(page, E2E_ADMIN.email, E2E_ADMIN.password);
  await page.goto("/admin/documents/upload");
  await page.locator('input[type="file"]').setInputFiles(file);
  await page.getByLabel("Judul dokumen").fill(`SK Uji Tabel ${stamp}`);
  await page.getByRole("button", { name: "Unggah dokumen" }).click();
  await expect(page.getByText("Dokumen tersimpan")).toBeVisible();

  await page.getByRole("button", { name: "Mulai pemrosesan" }).click();
  await expect(page.getByText(/Tabel lampiran dibaca langsung dari teks PDF: 4 baris/).first()).toBeVisible({ timeout: 60_000 });

  await page.reload();
  await expect(page.getByText("Tabel teks PDF (tanpa AI)")).toBeVisible();
  await page.getByRole("button", { name: /Isi kolom kosong dari saran/ }).click();
  // The cover letter's number must not be taken for the decree's.
  await expect(page.getByLabel("Nomor SK")).toHaveValue(decree);
  await expect(page.getByLabel("Tanggal SK")).toHaveValue("2026-03-02");
  await page.getByRole("button", { name: "Simpan metadata" }).click();
  await expect(page.getByText("Metadata dokumen disimpan.")).toBeVisible();

  await page.getByRole("link", { name: "Periksa hasil ekstraksi" }).click();
  await expect(page.getByText("Salinan teks").first()).toBeVisible();
  await expect(page.getByText("dari Peringkat 3").first()).toBeVisible();
  await expect(page.getByText("ISSN tidak lengkap/tidak valid")).toBeVisible();
  await page.getByRole("button", { name: /Setujui semua yang valid \(3\)/ }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Setujui" }).click();
  await expect(page.getByText(/3 baris valid disetujui/)).toBeVisible();

  await page.getByRole("button", { name: /Terapkan 3 baris ke database/ }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Terapkan" }).click();
  const report = page.getByRole("dialog", { name: "Laporan penerapan" });
  await expect(report).toBeVisible({ timeout: 60_000 });
  await expect(report.getByText("Diterapkan pada proses ini")).toBeVisible();
});
