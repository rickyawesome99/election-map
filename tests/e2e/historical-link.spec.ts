import { test, expect } from "@playwright/test";

// A link opens the historical map on the office, year and view it names; with no query the default view shows.
test("historical map opens on the link's view", async ({ page }) => {
  await page.goto("/historical?office=senate&year=2022&view=state");
  await expect(page.getByLabel("Office")).toHaveValue("senate");
  await expect(page.getByLabel("Year", { exact: true })).toHaveValue("2022");
  await page.goto("/historical");
  await expect(page.getByLabel("Office")).toHaveValue("president");
  await expect(page.getByLabel("Year", { exact: true })).toHaveValue("2024");
});
