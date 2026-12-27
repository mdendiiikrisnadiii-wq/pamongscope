import { type Page, expect, test } from "@playwright/test";

import { E2E_ADMIN, E2E_USER } from "./accounts";
import { signIn } from "./helpers";

const USER_ROUTES = ["/app", "/app/matcher", "/app/journals", "/app/journals?tampilan=tabel", "/app/accreditation", "/app/compare", "/app/saved", "/app/analyses", "/app/profile"];
const ADMIN_ROUTES = [
  "/admin", "/admin/documents", "/admin/documents/upload", "/admin/processing", "/admin/review", "/admin/journals", "/admin/journals/new",
  "/admin/journals/duplicates", "/admin/accreditations", "/admin/metadata", "/admin/categories", "/admin/verification", "/admin/users",
  "/admin/audit", "/admin/settings", "/admin/ai",
];

async function checkPage(page: Page, route: string) {
  const res = await page.goto(route);
  expect(res?.status(), route).toBeLessThan(400);
  await expect(page.getByRole("heading", { level: 1 }).first(), route).toBeVisible();
  await expect(page.getByText("Halaman ini gagal dimuat"), route).toHaveCount(0);
  await expect(page.locator("main"), route).toHaveCount(1);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, `${route} horizontal overflow`).toBeLessThanOrEqual(1);
}

test.describe("every page renders without errors or horizontal scroll", () => {
  for (const width of [375, 1280]) {
    test(`user pages at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await signIn(page, E2E_USER.email, E2E_USER.password);
      for (const r of USER_ROUTES) await checkPage(page, r);
    });

    test(`admin pages at ${width}px`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width, height: 900 });
      await signIn(page, E2E_ADMIN.email, E2E_ADMIN.password);
      for (const r of ADMIN_ROUTES) await checkPage(page, r);
    });
  }

  test("public pages and 404", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    for (const r of ["/", "/login", "/register", "/forgot-password"]) await checkPage(page, r);
    const res = await page.goto("/halaman-yang-tidak-ada");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Halaman tidak ditemukan" })).toBeVisible();
  });

  test("password forms post, so a submit before hydration never puts credentials in the URL", async ({ page }) => {
    for (const r of ["/login", "/register", "/forgot-password"]) {
      await page.goto(r);
      await expect(page.locator("main form").first(), r).toHaveAttribute("method", "post");
    }
  });

  test("a signed-in user can get back to the landing page from the app menu", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await signIn(page, E2E_USER.email, E2E_USER.password);
    await page.goto("/app/journals");
    await page.getByRole("complementary", { name: "Sidebar" }).getByRole("link", { name: "Halaman depan" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { name: "Kontributor PAMONGSCOPE" })).toBeVisible();

    // On a phone the same link sits in the menu drawer.
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto("/app");
    await page.getByRole("button", { name: "Buka menu navigasi" }).click();
    await page.getByRole("dialog").getByRole("link", { name: "Halaman depan" }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("a regular user is kept out of every admin page", async ({ page }) => {
    await signIn(page, E2E_USER.email, E2E_USER.password);
    for (const r of ["/admin/users", "/admin/settings", "/admin/ai", "/admin/audit"]) {
      await page.goto(r);
      await expect(page, r).toHaveURL(/\/app\?akses=ditolak/);
    }
  });
});
