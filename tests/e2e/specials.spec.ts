import { expect, test } from "@playwright/test";

// Special elections (lib/specialElections.ts): the list, a per-election page, and the three places a
// special is shown beside regular results.
test.describe("special elections", () => {
  test("the list shows every office and filters to the TPL ones", async ({ page }) => {
    await page.goto("/specials");
    await expect(page.getByRole("heading", { level: 1, name: "Special Elections" })).toBeVisible();
    await page.getByLabel("Office").selectOption("house");
    await expect(page.getByText(/^82 of /)).toBeVisible();
    await page.getByLabel("Office").selectOption("senate");
    await page.getByLabel("TPL").selectOption("no");
    await expect(page.getByRole("link", { name: "AL Senate (class 2)" })).toBeVisible();
  });

  test("each row opens the race's own page; the date opens the summary", async ({ page }) => {
    await page.goto("/specials");
    await page.getByRole("combobox", { name: "State", exact: true }).selectOption("PA");
    await page.getByRole("combobox", { name: "Office", exact: true }).selectOption("state-house");
    await page.getByRole("combobox", { name: "Year", exact: true }).selectOption("2013");
    const row = page.getByRole("row").filter({ hasText: "May 21, 2013" }).filter({ has: page.locator('a[href*="/legislature/house/42"]') });
    await expect(row.locator('a[href="/specials/SLH-PA-42-2013-05-21"]')).toBeVisible();
    await row.locator('a[href*="/legislature/house/42#electoral-history"]').click();
    await expect(page).toHaveURL(/\/states\/pa\/legislature\/house\/42#electoral-history$/);
    await expect(page.getByRole("link", { name: /Special, May 21/ })).toBeVisible();
  });

  test("a House special has its own page with county results", async ({ page }) => {
    await page.goto("/specials/H-PA-12-2019-05-21");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("PA-12 special election");
    await expect(page.getByText("Fred Keller").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "By county" })).toBeVisible();
    await expect(page.getByText(/PA held no U\.S\. House or legislative election in 2019/)).toBeVisible();
  });

  test("a House seat page lists its special among the race results, linked to its full page", async ({ page }) => {
    await page.goto("/house/ga-06");
    await expect(page.getByText("Special, Jun 20 runoff")).toBeVisible();
    await expect(page.locator('a[href="/house/ga-06/2017-special"]').first()).toBeAttached();
  });

  test("a House special has a full past-election page beside the seat's regular ones", async ({ page }) => {
    await page.goto("/house/ga-06/2017-special");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Handel");
    await expect(page.getByText("Runoff, June 20, 2017").first()).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Other elections for this seat" }).getByRole("link", { name: "2016" })).toBeVisible();
  });

  test("a same-year Senate special gets its own page next to the regular race", async ({ page }) => {
    await page.goto("/senate/ca/2024");
    await page.getByRole("navigation", { name: "Other elections for this seat" }).locator('a[href="/senate/ca/2024-special"]').click();
    await expect(page).toHaveURL(/\/senate\/ca\/2024-special$/);
    await expect(page.getByText(/Special election/).first()).toBeVisible();
  });

  test("a special in a district renamed since lands on its successor's Electoral History", async ({ page }) => {
    await page.goto("/states/nh/legislature/house/be5");
    await expect(page.getByRole("link", { name: /Special, Nov 7/ })).toBeVisible();
  });

  test("a legislative district lists its special in Electoral History", async ({ page }) => {
    await page.goto("/states/pa/legislature/house/42");
    await expect(page.getByRole("link", { name: /Special, May 21/ })).toBeVisible();
  });

  test("Alabama's 2017 Senate special has a past-election page", async ({ page }) => {
    await page.goto("/senate/al/2017");
    await expect(page.getByText("Doug Jones").first()).toBeVisible();
  });
});
