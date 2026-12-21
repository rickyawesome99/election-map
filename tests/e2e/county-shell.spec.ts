import { expect, test } from "@playwright/test";

// People get county pages from a static shell drawn in the browser (no server wait); link-preview
// bots and search engines get the server-built page, whose title names the county
// (next.config.ts rewrites, components/county/CountyShell.tsx).

const IMESSAGE = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0";
const TITLE = "Franklin County, Ohio — Past Election Results — CT Strategies";

test("a preview bot gets the server page with the county's name in its tags", async ({ request }) => {
  for (const ua of [IMESSAGE, "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"]) {
    const html = await (await request.get("/states/oh/counties/39049", { headers: { "user-agent": ua } })).text();
    expect(html).toContain(`<title>${TITLE}</title>`);
    expect(html).toContain(`property="og:title" content="${TITLE}"`);
  }
});

test("a person gets the shell, which draws the county and names the tab", async ({ page }) => {
  await page.goto("/states/oh/counties/39049");
  await expect(page.getByRole("heading", { level: 1, name: "Franklin" })).toBeVisible();
  await expect(page).toHaveTitle(TITLE);
  await expect(page.getByText("Past Race Results").first()).toBeVisible();
  // County to county (a click on the state map beside the name) stays in the shell and redraws.
  await page.locator("path.rsm-geography").first().click();
  await expect(page).not.toHaveURL(/39049$/);
  await expect(page).toHaveURL(/\/states\/oh\/counties\/39\d{3}$/);
  await expect(page).not.toHaveTitle(TITLE);
  await expect(page).toHaveTitle(/^.+ County, Ohio — Past Election Results — CT Strategies$/);
  const name = (await page.title()).replace(/ County, Ohio.*/, "");
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
});

test("the State Offices tab lists the county's down-ballot statewide races", async ({ page }) => {
  await page.goto("/states/oh/counties/39049");
  await page.getByRole("tab", { name: "State Offices" }).click();
  await expect(page.getByText("Atty. General").first()).toBeVisible();
  await expect(page.locator('a[href="/statewide/oh-attorney-general/2022"]')).toBeVisible();
});

test("a county under the wrong state goes to its own address", async ({ page }) => {
  await page.goto("/states/pa/counties/39049");
  await expect(page).toHaveURL(/\/states\/oh\/counties\/39049$/);
  await expect(page).toHaveTitle(TITLE);
});

test("an unknown county address says so", async ({ page }) => {
  await page.goto("/states/oh/counties/99999");
  await expect(page.getByRole("heading", { name: "County not found" })).toBeVisible();
});
