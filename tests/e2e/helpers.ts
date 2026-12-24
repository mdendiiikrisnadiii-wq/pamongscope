import { type Page, expect } from "@playwright/test";

export async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: /^Masuk/ }).click();
  await expect(page).not.toHaveURL(/\/login/);
}
