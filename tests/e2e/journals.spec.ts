import { expect, test } from "@playwright/test";

import { E2E_ADMIN, E2E_USER } from "./accounts";
import { signIn } from "./helpers";

test.describe("Journal database", () => {
  test("admin adds a journal manually, edits metadata and scope", async ({ page }) => {
    const stamp = Date.now();
    const name = `Jurnal Manual Uji ${stamp}`;
    await signIn(page, E2E_ADMIN.email, E2E_ADMIN.password);
    await page.goto("/admin/journals/new");
    await page.getByLabel("Nama jurnal").fill(name);
    // invalid ISSN is rejected client-side
    await page.getByLabel("p-ISSN (cetak)").fill("1234-5678");
    await page.getByRole("button", { name: "Tambah jurnal" }).click();
    await expect(page.getByText(/ISSN tidak valid/)).toBeVisible();
    // generate a valid ISSN from the stamp
    const base = String(stamp).slice(-7);
    let sum = 0;
    for (let i = 0; i < 7; i++) sum += Number(base[i]) * (8 - i);
    const check = (11 - (sum % 11)) % 11;
    const issn = `${base.slice(0, 4)}-${base.slice(4)}${check === 10 ? "X" : check}`;
    await page.getByLabel("p-ISSN (cetak)").fill(issn);
    await page.getByLabel("Focus & Scope", { exact: true }).fill(
      "Jurnal ini memuat kajian tata kelola pemerintahan daerah, kebijakan publik, dan administrasi pemerintahan.",
    );
    await page.getByLabel("Website resmi").fill("https://jurnal.example.ac.id");
    await page.getByRole("checkbox", { name: "Ilmu Pemerintahan" }).check();
    await page.getByRole("button", { name: "Tambah jurnal" }).click();
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    await expect(page.getByText("Belum ada riwayat akreditasi")).toBeVisible();

    // Edit and verify metadata
    await page.getByLabel("Penerbit").fill("Penerbit Uji");
    await page.getByRole("checkbox", { name: /Metadata \(tautan/ }).check();
    await page.getByRole("button", { name: "Simpan perubahan" }).click();
    await expect(page.getByText("Data jurnal diperbarui.")).toBeVisible();

    // Source
    await page.getByRole("button", { name: "Tambah sumber" }).click();
    await page.getByRole("dialog").getByLabel("URL").fill("https://portal.issn.org/resource/ISSN/" + issn);
    await page.getByRole("button", { name: "Simpan sumber" }).click();
    await expect(page.getByText("Sumber informasi ditambahkan.")).toBeVisible();

    // Appears in admin list under search
    await page.goto(`/admin/journals?q=${encodeURIComponent(issn)}`);
    await expect(page.getByRole("link", { name })).toBeVisible();
  });

  test("user explores, opens detail, saves and compares", async ({ page }) => {
    await signIn(page, E2E_USER.email, E2E_USER.password);
    await page.goto("/app/journals?q=Manual+Uji");
    const first = page.getByRole("article").first();
    await expect(first).toBeVisible();
    await first.getByRole("link").first().click();
    await expect(page.getByRole("heading", { name: "Focus & Scope" })).toBeVisible();
    await expect(page.getByText("Belum ada riwayat akreditasi terverifikasi.")).toBeVisible();
    for (const name of [/^Simpan jurnal$/, /^Bandingkan$/]) {
      const btn = page.getByRole("button", { name });
      const before = await btn.getAttribute("aria-pressed");
      await btn.click();
      await expect(btn).toHaveAttribute("aria-pressed", before === "true" ? "false" : "true");
    }
    // user cannot reach admin journal pages
    await page.goto("/admin/journals");
    await expect(page).toHaveURL(/akses=ditolak/);
  });
});
