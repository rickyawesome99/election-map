import { expect, test } from "@playwright/test";

// People get candidate pages from a static shell drawn in the browser (no server wait); link-preview
// bots and search engines get the server-built page, whose title and Open Graph tags name the
// candidate (next.config.ts rewrites, components/candidates/CandidateShell.tsx).

const IMESSAGE = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0";

test("a preview bot gets the server page with the candidate's name in its tags", async ({ request }) => {
  for (const ua of [IMESSAGE, "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)", "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"]) {
    const html = await (await request.get("/candidates/jena-griswold-co", { headers: { "user-agent": ua } })).text();
    expect(html).toContain("<title>Jena Griswold — Candidate Profile — CT Strategies</title>");
    expect(html).toContain('property="og:title" content="Jena Griswold — Candidate Profile — CT Strategies"');
  }
});

test("a person gets the shell, which draws the profile and names the tab", async ({ page }) => {
  await page.goto("/candidates/jena-griswold-co");
  await expect(page.getByRole("heading", { name: "Jena Griswold" })).toBeVisible();
  await expect(page).toHaveTitle("Jena Griswold — Candidate Profile — CT Strategies");
  // Candidate to candidate stays in the shell and redraws.
  await page.getByRole("link", { name: "Wayne Williams" }).first().click();
  await expect(page).toHaveURL(/\/candidates\/wayne-williams-co$/);
  await expect(page.getByRole("heading", { name: "Wayne Williams" })).toBeVisible();
  await expect(page).toHaveTitle("Wayne Williams — Candidate Profile — CT Strategies");
});

test("the candidate's photo loads (photos share the /candidates/ folder with the pages)", async ({ page, request }) => {
  const res = await request.get("/candidates/suzan-delbene.jpg");
  expect(res.headers()["content-type"]).toContain("image/jpeg");
  await page.goto("/candidates/suzan-delbene");
  const img = page.getByRole("img", { name: "Suzan DelBene" });
  await expect(img).toBeVisible();
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth)).toBeGreaterThan(0);
});

test("an unknown candidate address says so", async ({ page }) => {
  await page.goto("/candidates/nobody-by-this-name-xx");
  await expect(page.getByRole("heading", { name: "Candidate not found" })).toBeVisible();
});
