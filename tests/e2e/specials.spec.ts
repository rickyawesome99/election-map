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

  test("a House special has its own page with county results", async ({ page }) => {
    await page.goto("/specials/H-PA-12-2019-05-21");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("PA-12 special election");
    await expect(page.getByText("Fred Keller").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "By county" })).toBeVisible();
    await expect(page.getByText(/PA held no U\.S\. House or legislative election in 2019/)).toBeVisible();
  });

  test("a House seat page lists its special among the race results", async ({ page }) => {
    await page.goto("/house/ga-06");
    await expect(page.getByText("Special, Jun 20 runoff")).toBeVisible();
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
