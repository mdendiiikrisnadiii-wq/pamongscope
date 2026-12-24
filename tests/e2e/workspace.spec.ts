import { expect, test } from "@playwright/test";

import { E2E_USER } from "./accounts";
import { signIn } from "./helpers";

test.describe.configure({ mode: "serial" });

test("comparison, saved journals and notes", async ({ page }) => {
  await signIn(page, E2E_USER.email, E2E_USER.password);
  await page.goto("/app/compare");
  await expect(page.getByRole("heading", { level: 1, name: "Bandingkan jurnal" })).toBeVisible();
  const clear = page.getByRole("button", { name: "Kosongkan" });
  if (await clear.isVisible()) {
    await clear.click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Kosongkan" }).click();
  }
  await expect(page.getByText("Belum ada jurnal untuk dibandingkan")).toBeVisible();

  await page.goto("/app/journals?urut=nama");
  const cards = page.getByRole("article");
  await expect(cards.nth(1)).toBeVisible();
  const names: string[] = [];
  for (const i of [0, 1]) {
    const card = cards.nth(i);
    names.push((await card.getByRole("heading").first().innerText()).trim());
    const compare = card.getByRole("button", { name: "Bandingkan", exact: true });
    if ((await compare.getAttribute("aria-pressed")) !== "true") await compare.click();
    await expect(compare).toHaveAttribute("aria-pressed", "true");
  }
  const save = cards.nth(0).getByRole("button", { name: "Simpan jurnal", exact: true });
  if ((await save.getAttribute("aria-pressed")) !== "true") await save.click();
  await expect(save).toHaveAttribute("aria-pressed", "true");

  await page.goto("/app/compare");
  const table = page.getByRole("table", { name: "Perbandingan jurnal" });
  await expect(table).toBeVisible();
  for (const n of names) await expect(table.getByRole("link", { name: n })).toBeVisible();
  await expect(page.getByText(/Peringkat SINTA tertinggi belum tentu pilihan terbaik/)).toBeVisible();
  await table.getByRole("button", { name: `Hapus ${names[1]} dari perbandingan` }).click();
  await expect(table.getByRole("link", { name: names[1] })).toHaveCount(0);

  await page.goto("/app/saved");
  await expect(page.getByRole("heading", { name: names[0] })).toBeVisible();
  // Unique per run: the save button only appears when the note differs from the stored one.
  const noteText = `Rencana submit artikel tata kelola, Maret (${Date.now()}).`;
  const note = page.getByLabel("Catatan").first();
  await note.fill(noteText);
  await page.getByRole("button", { name: "Simpan catatan" }).click();
  await expect(page.getByText("Catatan disimpan.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Catatan").first()).toHaveValue(noteText);
});

test("profile update and password change require the current password", async ({ page }) => {
  await signIn(page, E2E_USER.email, E2E_USER.password);
  await page.goto("/app/profile");
  // Unique per run: "Simpan profil" stays disabled when nothing changed.
  await page.getByLabel("Fakultas / program studi / unit").fill(`Fakultas Politik Pemerintahan ${Date.now()}`);
  await page.getByRole("button", { name: "Simpan profil" }).click();
  await expect(page.getByText("Profil diperbarui.")).toBeVisible();

  await page.locator("#pw-current").fill("salah-sekali-123");
  await page.locator("#pw-new").fill("BaruSekali2027");
  await page.locator("#pw-confirm").fill("BaruSekali2027");
  await page.getByRole("button", { name: "Ganti kata sandi" }).click();
  await expect(page.getByText("Kata sandi saat ini salah.").first()).toBeVisible();

  await page.locator("#pw-current").fill(E2E_USER.password);
  await page.getByRole("button", { name: "Ganti kata sandi" }).click();
  await expect(page.getByText("Kata sandi diperbarui.")).toBeVisible();

  // Restore the shared test password.
  await page.locator("#pw-current").fill("BaruSekali2027");
  await page.locator("#pw-new").fill(E2E_USER.password);
  await page.locator("#pw-confirm").fill(E2E_USER.password);
  await page.getByRole("button", { name: "Ganti kata sandi" }).click();
  await expect(page.getByText("Kata sandi diperbarui.")).toBeVisible();
});
