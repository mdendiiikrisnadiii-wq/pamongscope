import { expect, test } from "@playwright/test";

import { E2E_USER } from "./accounts";
import { signIn } from "./helpers";

const ABSTRACT = `Penelitian ini menganalisis tata kelola pemerintahan daerah dalam implementasi kebijakan publik pelayanan administrasi kependudukan.
Tujuan penelitian adalah mengidentifikasi faktor yang memengaruhi kualitas pelayanan publik di tingkat kabupaten setelah penerapan sistem pemerintahan berbasis elektronik.
Metode yang digunakan adalah pendekatan kualitatif dengan wawancara mendalam terhadap aparatur sipil negara dan masyarakat pengguna layanan, observasi, serta studi dokumentasi.
Analisis data dilakukan dengan model interaktif reduksi data, penyajian data, dan penarikan kesimpulan. Hasil penelitian menunjukkan bahwa komitmen pimpinan, kapasitas sumber daya manusia aparatur,
ketersediaan infrastruktur teknologi, dan koordinasi antarperangkat daerah merupakan faktor utama keberhasilan tata kelola pelayanan. Penelitian ini berkontribusi pada pengembangan model tata kelola
pemerintahan daerah yang adaptif terhadap transformasi digital serta memberikan rekomendasi kebijakan bagi pemerintah kabupaten dalam meningkatkan kualitas administrasi pemerintahan dan pelayanan publik.`;

test.describe("AI Journal Matcher (mock AI)", () => {
  test("rejects input without abstract", async ({ page }) => {
    await signIn(page, E2E_USER.email, E2E_USER.password);
    await page.goto("/app/matcher");
    await page.getByLabel("Judul penelitian").fill("Tata kelola pemerintahan daerah");
    await page.getByRole("button", { name: /Analisis & cari jurnal/ }).click();
    await expect(page.getByText(/Isi abstrak atau unggah naskah/)).toBeVisible();
  });

  test("analyses an article and recommends only internal journals", async ({ page }) => {
    await signIn(page, E2E_USER.email, E2E_USER.password);
    await page.goto("/app/matcher");
    await page.getByLabel("Judul penelitian").fill("Tata Kelola Pemerintahan Daerah dalam Pelayanan Administrasi Kependudukan Berbasis Elektronik");
    await page.getByLabel("Abstrak").fill(ABSTRACT);
    await page.getByLabel("Kata kunci").fill("tata kelola, pemerintahan daerah, pelayanan publik, kebijakan publik");
    await page.getByRole("button", { name: /Analisis & cari jurnal/ }).click();
    await expect(page).toHaveURL(/\/app\/matcher\/[0-9a-f-]{36}/);
    await expect(page.getByRole("heading", { name: "Rekomendasi jurnal" })).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText("Hasil DEMO")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Analisis artikel" })).toBeVisible();
    const cards = page.getByRole("article");
    await expect(cards.first()).toBeVisible();
    await expect(cards.first().getByText("Skor kesesuaian, bukan peluang diterima")).toBeVisible();
    await expect(page.getByText(/peluang diterima \d+%/)).toHaveCount(0);
    // History lists it
    await page.goto("/app/analyses");
    await expect(page.getByRole("link", { name: /Tata Kelola Pemerintahan Daerah dalam Pelayanan/ }).first()).toBeVisible();
  });
});
