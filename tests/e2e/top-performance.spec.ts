import { expect, test } from "@playwright/test";

// /analysis/top-performance: one state at a time, its widest statewide margin for each party since
// 2012 (president, Senate, governor, tracked statewide offices), with arrows through the 50 states.

test("top statewide performance steps through the states and links each race", async ({ page }) => {
  await page.goto("/analysis/top-performance");
  await expect(page.getByRole("heading", { name: "Top Statewide Performance", level: 1 })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("heading", { name: "Alabama", level: 2 })).toBeVisible();

  // Alabama: Doug Jones's 2017 special is the Democrats' best, and it links to its results page
  const dem = page.getByRole("region", { name: "Top Democratic performance in Alabama" });
  await expect(dem.getByRole("link", { name: "U.S. Senate" })).toHaveAttribute("href", "/senate/al/2017");
  await expect(dem.getByText("Doug Jones")).toBeVisible();
  await expect(dem.getByLabel(/^D\+\d+\.\d$/)).toBeVisible();
  const rep = page.getByRole("region", { name: "Top Republican performance in Alabama" });
  await expect(rep.getByLabel(/^R\+\d+\.\d$/)).toBeVisible();
  await expect(rep.locator("svg path").first()).toBeVisible(); // the county map drew

  // the arrows wrap around and keep the state in the URL
  await page.getByRole("button", { name: "Next state: Alaska" }).click();
  await expect(page.getByRole("heading", { name: "Alaska", level: 2 })).toBeVisible();
  await expect(page).toHaveURL(/\?state=ak$/);
  await page.getByRole("button", { name: "Previous state: Alabama" }).click();
  await page.getByRole("button", { name: "Previous state: Wyoming" }).click();
  await expect(page.getByRole("heading", { name: "Wyoming", level: 2 })).toBeVisible();

  // the maps switch to bubbles: a circle per county, kept when the state changes
  await page.getByRole("tab", { name: "Bubbles" }).or(page.getByRole("button", { name: "Bubbles" })).click();
  await expect(page.getByRole("region", { name: "Top Republican performance in Wyoming" }).locator("svg circle").first()).toBeVisible({ timeout: 20_000 }); // the bubble layer loads county centres on first use

  // the picker jumps, and a linked state opens directly
  await page.getByLabel("State", { exact: true }).selectOption("OH");
  await expect(page.getByRole("heading", { name: "Ohio", level: 2 })).toBeVisible();
  await page.goto("/analysis/top-performance?state=tx");
  await expect(page.getByRole("heading", { name: "Texas", level: 2 })).toBeVisible();
});
