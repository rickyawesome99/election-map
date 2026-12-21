import { expect, test } from "@playwright/test";

// One page per past Senate/Governor election, nested under the seat (/senate/pa2/2022).
// The page is built from the forecast data's pastResults + the county files + the WAR table,
// so these checks read real figures from the rendered page.

test("Pennsylvania 2022 Senate election page shows the result, map and post-analysis", async ({ page }) => {
  await page.goto("/senate/pa2/2022");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Fetterman");
  await expect(page.getByText("2,751,012")).toBeVisible();
  await expect(page.getByText("2,487,260")).toBeVisible();
  // The model and polls sections under the top block.
  await expect(page.getByRole("heading", { level: 2, name: "TPL", exact: true })).toBeVisible();
  await expect(page.getByText("How the expectation is built")).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Polls", exact: true })).toBeVisible();
  await expect(page.getByText("Polls missed by")).toBeVisible();
  // 67 counties drawn.
  await expect(page.locator("path.rsm-geography")).toHaveCount(67, { timeout: 20_000 });
  // The seat's other elections are one click away.
  await expect(page.locator('nav[aria-label="Other elections for this seat"] a', { hasText: "2016" })).toHaveAttribute("href", "/senate/pa2/2016");
});

test("Georgia 2022 Senate runoff is labelled and scores no polling error", async ({ page }) => {
  await page.goto("/senate/ga2/2022");
  await expect(page.getByText(/Runoff, December 6, 2022/)).toBeVisible();
  await expect(page.getByText("No error is scored against a runoff.")).toBeVisible();
});

test("Georgia 2020 special election page labels the special and the runoff date", async ({ page }) => {
  await page.goto("/senate/ga2/2020");
  await expect(page.getByText(/Special election · Runoff, January 5, 2021/)).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Warnock");
});

test("Governor election page renders and unknown years 404", async ({ page }) => {
  await page.goto("/governor/pa/2022");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Shapiro");
  const missing = await page.goto("/governor/pa/2021");
  expect(missing?.status()).toBe(404);
});

test("presidential state pages render with electoral votes, and Maine lists its district votes", async ({ page }) => {
  await page.goto("/president/pa/2020");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Biden");
  await expect(page.getByText(/20 electoral votes/).first()).toBeVisible();
  await expect(page.locator("path.rsm-geography")).toHaveCount(67, { timeout: 20_000 });
  await expect(page.getByText("Polls missed by")).toBeVisible();
  await page.goto("/president/me/2020");
  await expect(page.getByText(/ME-02: R\+/)).toBeVisible();
  // Presidential pages reach back to 2012 (Project 2012); 2008 is before the first year on file.
  await page.goto("/president/pa/2012");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Obama");
  const missing = await page.goto("/president/pa/2008");
  expect(missing?.status()).toBe(404);
});

test("House election pages draw the district's counties with shared counties hatched", async ({ page }) => {
  await page.goto("/house/pa-07/2022");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Wild");
  // The swing line says the prior result ran on the old lines (PA redrew for 2022).
  await expect(page.getByText(/in 2020, old lines/)).toBeVisible();
  // The map is plain SVG: the district's pieces are painted, other districts' shares hatched.
  await expect(page.locator("svg pattern")).toHaveCount(1, { timeout: 20_000 });
  await expect(page.locator("svg path[fill^='url(#hatch']").first()).toBeVisible();
  const missing = await page.goto("/house/pa-07/2021");
  expect(missing?.status()).toBe(404);
});

test("seat page ledger rows link to the election pages", async ({ page }) => {
  await page.goto("/senate/pa2");
  const details = page.getByRole("link", { name: "2022 election details" });
  await expect(details).toHaveAttribute("href", "/senate/pa2/2022");
});

test("the Senate seat cards switch between a state's two seats", async ({ page }) => {
  await page.goto("/senate/sd");
  const seats = page.getByRole("navigation", { name: "South Dakota Senate seats" });
  await expect(seats.getByRole("link", { name: /Seat 1/ })).toHaveAttribute("aria-current", "page");
  await page.evaluate(() => window.scrollTo(0, 120));
  await seats.getByRole("link", { name: /Seat 2/ }).click();
  await expect(page).toHaveURL(/\/senate\/sd2$/);
  await expect(seats.getByRole("link", { name: /Seat 2/ })).toHaveAttribute("aria-current", "page");
  expect(await page.evaluate(() => window.scrollY)).toBe(120);
  await expect(page.getByLabel("Choose a state's Senate seats").first()).toHaveValue("SD");
  await page.goBack();
  await expect(page).toHaveURL(/\/senate\/sd$/);
  await expect(seats.getByRole("link", { name: /Seat 1/ })).toHaveAttribute("aria-current", "page");
});
