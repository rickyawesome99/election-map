import { expect, test } from "@playwright/test";

// The post-election analysis on /overview (formerly /analysis/post-election): a small box per state, opening the state's profile on a hash, from the
// official 2026 seat rows (lib/results2026Seats.ts). The figures move when the official results do, so
// these check the page's shape and that it never reads the live feed.

test("every state has a box and nothing reads the feed", async ({ page }) => {
  const feed: string[] = [];
  page.on("request", (r) => { if (r.url().includes("civicapi.org") || r.url().includes("/api/enight/")) feed.push(r.url()); });
  await page.goto("/overview");
  await expect(page.getByRole("heading", { level: 2, name: "2026 at a glance" })).toBeVisible();
  const boxes = page.getByRole("navigation", { name: "States" }).getByRole("link");
  await expect(boxes).toHaveCount(50);
  await expect(page.locator("button.rc-card")).toHaveCount(0);
  // All on one view, on any screen.
  await expect(boxes.last()).toBeInViewport();
  await expect(boxes.first()).toHaveText("AK");
  // Coloured by the state's House popular vote, which the box's label states.
  await expect(boxes.first()).toHaveAttribute("aria-label", /^AK · Alaska · House popular vote [DR]\+\d/);
  await expect(boxes.first()).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  expect(feed).toEqual([]);
});

test("the sort buttons reorder the boxes by margin and by closeness", async ({ page }) => {
  await page.goto("/overview");
  const boxes = page.getByRole("navigation", { name: "States" }).getByRole("link");
  await expect(boxes.first()).toHaveText("AK");
  // R-positive margins read back off the boxes' labels.
  const margins = async () => (await boxes.evaluateAll((els) => els.map((e) => e.getAttribute("aria-label") ?? "")))
    .map((t) => { const m = t.match(/([DR])\+([\d.]+)$/); return m ? (m[1] === "R" ? 1 : -1) * Number(m[2]) : null; })
    .filter((m): m is number => m != null);
  const ascending = (v: number[]) => v.every((x, i) => i === 0 || v[i - 1] <= x);
  const sorts = page.getByRole("group", { name: "Sort the states" });
  await sorts.getByRole("button", { name: "Margin" }).click();
  await expect(sorts.getByRole("button", { name: "Margin" })).toHaveAttribute("aria-pressed", "true");
  const byMargin = await margins();
  expect(byMargin.length).toBeGreaterThan(40);
  expect(ascending(byMargin)).toBe(true);
  expect(byMargin[0]).toBeLessThan(0);
  await sorts.getByRole("button", { name: "Competitive" }).click();
  expect(ascending((await margins()).map(Math.abs))).toBe(true);
  await boxes.first().click();
  await expect(page.locator("button.rc-card").first()).toBeVisible();
  await expect(sorts.getByRole("button", { name: "Competitive" })).toHaveAttribute("aria-pressed", "true");
  await sorts.getByRole("button", { name: "A–Z" }).click();
  await expect(boxes.first()).toHaveText("AK");
});

test("hovering a box shows the state's House popular vote margin, on desktop only", async ({ page, isMobile }) => {
  await page.goto("/overview");
  const box = page.getByRole("navigation", { name: "States" }).getByRole("link", { name: /^HI · / });
  await expect(box).not.toHaveAttribute("title");
  const tip = page.locator(".pointer-events-none", { hasText: "House popular vote" });
  await expect(tip).toHaveCount(0);
  await box.hover();
  if (isMobile) {
    await expect(tip).toBeHidden();
    return;
  }
  await expect(tip).toBeVisible();
  await expect(tip).toContainText("Hawaii");
  await expect(tip).toContainText(/D\+\d+\.\d/);
  await page.mouse.move(0, 0);
  await expect(tip).toHaveCount(0);
});

test("a box opens the state on the hash with no page load, and Back and a reload keep up", async ({ page }) => {
  await page.goto("/overview");
  const documents: string[] = [];
  page.on("request", (r) => { if (r.resourceType() === "document") documents.push(r.url()); });
  const states = page.getByRole("navigation", { name: "States" });
  await states.getByRole("link", { name: /^FL · / }).click();
  await expect(page).toHaveURL(/#FL$/);
  await expect(page.locator("button.rc-card")).toHaveCount(30);
  // The House popular vote sits in the Statewide section, with the governor, Senate and two chamber cards.
  const statewide = page.locator("div.py-3", { hasText: "Statewide" });
  await expect(statewide.getByText("House popular vote")).toBeVisible();
  await expect(statewide.locator("button.rc-card")).toHaveCount(2);
  await expect(statewide.locator(".rc-card")).toHaveCount(5);
  await states.getByRole("link", { name: /^AL · / }).click();
  await expect(page.locator("button.rc-card")).toHaveCount(9);
  // Clicking the picked state again unselects it and collapses the profile; Back reopens it.
  await states.getByRole("link", { name: /^AL · / }).click();
  await expect(page).toHaveURL(/\/overview$/);
  await expect(page.locator("button.rc-card")).toHaveCount(0);
  await page.goBack();
  await expect(page.locator("button.rc-card")).toHaveCount(9);
  expect(documents).toEqual([]);
  await page.goBack();
  await expect(page).toHaveURL(/#FL$/);
  await expect(page.locator("button.rc-card")).toHaveCount(30);
  await page.reload();
  await expect(page.locator("button.rc-card")).toHaveCount(30);
  // A card opens the race's own page (user, 2026-11-18; it used to open the race on /enight).
  await page.locator("button.rc-card").first().click();
  await expect(page).toHaveURL(/\/governor\/fl$/);
});

test("a state's legislature cards show its chambers, with or without a 2026 election", async ({ page }) => {
  await page.goto("/overview#OH");
  // In the Statewide row, after the federal races, House before Senate.
  const statewide = page.locator("div.py-3", { hasText: "Statewide" });
  const chambers = statewide.locator(".rc-card").filter({ hasText: /^State (House|Senate)/ });
  await expect(chambers.first()).toContainText("State House");
  await expect(chambers.last()).toContainText("State Senate");
  // A chamber a party has settled fills like a called race, with no Called badge.
  await expect(chambers.first()).toHaveAttribute("data-filled", "");
  await expect(chambers.first().locator(".rc-badge")).toHaveCount(0);
  await expect(page.getByText("State Senate", { exact: true })).toBeVisible();
  await expect(page.getByText("State House", { exact: true })).toBeVisible();
  await expect(page.getByText(/^99 up( · \d+ called)?$/)).toBeVisible();
  await expect(page.getByText(/^Net (D|R)\+\d+/).first()).toBeVisible();
  // The delegation follows the seat count: called seats by party, most first, no party with none.
  await expect(page.getByText(/^House · 15 seats · (\d+[DRI] ){1,3}(\d+ Uncalled)?/)).toBeVisible();
  await page.goto("/overview#VA");
  await expect(page.getByText("No 2026 Elections", { exact: true })).toHaveCount(2);
  await page.goto("/overview#NE");
  await expect(page.getByText("Legislature", { exact: true })).toBeVisible();
  // "· N called" drops once every seat is called and none is merely leading.
  await expect(page.getByText(/^25 up( · \d+ called)?$/)).toBeVisible();
});

test("the Statewide heading shows the House popular vote against 2024", async ({ page }) => {
  await page.goto("/overview#IN");
  await expect(page.locator("div.py-3", { hasText: "Statewide" }).locator("div.font-mono").first()).toHaveText(/^Statewide · D\+\d+\.\d vs 24 GB$/);
});

test("statewide cards show Vs. GB, House cards show Swing, with an asterisk only where the lines moved", async ({ page }) => {
  await page.goto("/overview#TX");
  const cards = page.locator("button.rc-card");
  await expect(cards.filter({ hasText: /^Senate/ }).first()).toContainText(/Vs\. GB [DR]\+\d+\.\d/);
  await expect(cards.filter({ hasText: "TX-35" })).toContainText(/Swing [DR]\+\d+\.\d\*/);
  await expect(cards.filter({ hasText: "TX-15" })).toContainText(/Swing [DR]\+\d+\.\d\*/);
  await expect(page.getByText("Fcst", { exact: false })).toHaveCount(0);
  // Michigan kept its lines, so its swings are from real 2024 results.
  await page.goto("/overview#MI");
  await expect(cards.filter({ hasText: "MI-07" })).toContainText(/Swing [DR]\+\d+\.\d/);
  await expect(cards.filter({ hasText: "*" })).toHaveCount(0);
});

test("the year switcher swaps only the analysis; the election-night box stays mounted", async ({ page }) => {
  await page.goto("/overview#OH");
  const box = page.locator('a[href="/enight"]', { hasText: "Election Night Results" });
  await box.waitFor();
  await box.evaluate((a) => { (a as HTMLElement & { __kept?: boolean }).__kept = true; });
  const documents: string[] = [];
  page.on("request", (r) => { if (r.resourceType() === "document") documents.push(r.url()); });
  await page.getByRole("button", { name: /^Previous: / }).click();
  await expect(page).toHaveURL(/\/overview\/2024#OH$/);
  await expect(page.getByRole("heading", { level: 1, name: "2024 Results" })).toBeVisible();
  await expect(page.getByText("Election Night Results")).toBeVisible();
  expect(await box.evaluate((a) => (a as HTMLElement & { __kept?: boolean }).__kept)).toBe(true);
  expect(documents).toEqual([]);
});

test("the year arrows keep the switcher where it was on screen", async ({ page }) => {
  await page.goto("/overview#OH");
  await page.getByRole("button", { name: /^Previous: / }).waitFor();
  // Let the page finish loading (this used to wait on the State TPL map, removed 2026-11-25) so late layout can't move the scroll set below.
  await page.waitForLoadState("networkidle");
  // Scrolled, with the arrows still clear of the sticky header (else the click itself scrolls them into view).
  // The home header is taller than a past year's (it carries the site's title and standfirst since 2026-11-30), so the
  // arrows are put 200px down the screen: a past year's page still has that much above its own arrows to scroll to.
  const y = await page.evaluate(() => Math.round(document.querySelector('button[aria-label^="Previous"]')!.getBoundingClientRect().top + window.scrollY - 200));
  await page.evaluate((to) => window.scrollTo(0, to), y);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(y);
  const top = () => page.evaluate(() => Math.round(document.querySelector('button[aria-label^="Previous"]')!.getBoundingClientRect().top));
  const before = await top();
  for (const year of ["2024", "2022"]) {
    await page.getByRole("button", { name: /^Previous: / }).click();
    await expect(page.getByRole("heading", { level: 1, name: `${year} Results` })).toBeVisible();
    expect(await top()).toBe(before);
  }
});
