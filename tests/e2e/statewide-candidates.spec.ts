import { expect, test } from "@playwright/test";

// Every candidate in a tracked down-ballot statewide race (attorney general, secretary of state…)
// has a candidate page: the federal or legislative page of the same person in the same state, or
// else one of their own at /candidates/[name]-[st] (lib/statewideCandidateIndex.ts).

test("a statewide race links both candidates to their pages", async ({ page }) => {
  await page.goto("/statewide/co-secretary-of-state/2018");
  await page.getByRole("link", { name: "Wayne Williams" }).first().click();
  await expect(page).toHaveURL(/\/candidates\/wayne-williams-co$/);
  await expect(page.getByRole("heading", { name: "Wayne Williams" })).toBeVisible();
  await expect(page.getByText("1W–1L")).toBeVisible();
  // His 2014 race (filed as "Wayne W. Williams") is on the same page; the opponent links to his federal page.
  await page.getByRole("link", { name: "Joe Neguse" }).click();
  await expect(page).toHaveURL(/\/candidates\/joe-neguse$/);
  await expect(page.getByRole("link", { name: /Colorado Secretary of State/ })).toBeVisible();
});

test("a statewide officeholder's page names the office, and another spelling redirects", async ({ page }) => {
  await page.goto("/candidates/jena-griswold-co");
  await expect(page.getByRole("link", { name: "Attorney General", exact: true })).toBeVisible();
  await expect(page.getByText("3W–0L")).toBeVisible();

  await page.goto("/candidates/timothy-lamb-nd");
  await expect(page).toHaveURL(/\/candidates\/tim-lamb-nd$/);
});
