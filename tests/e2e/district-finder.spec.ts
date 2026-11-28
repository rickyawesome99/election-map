import { expect, test, type Page } from "@playwright/test";

// These tests reach the real Census geocoder through /api/districts (a server-side fetch the
// browser can't stub). It throttles and times out requests from GitHub's runners, so CI skips
// them (playwright.config.ts grepInvert) and they run locally, where they check the live service.
const LIVE = { tag: "@live-census" };

// /district-finder: the address search must survive either geocoder failing. A street address is
// answered by the Census (through /api/districts) with Nominatim as its fallback, a place name the
// other way round. The suggestion list is fed by the Census (through /api/address-suggest) for a
// street address and by Photon for everything else; both are stubbed here.

const ADDRESS = "350 Fifth Ave, New York, NY";

// The map canvas only exists once the page has hydrated — typing before that is lost.
async function openFinder(page: Page) {
  await page.goto("/district-finder");
  await expect(page.locator("canvas.maplibregl-canvas")).toBeVisible({ timeout: 20_000 });
}

// The result section's U.S. House seat, named with its district.
const houseSeat = (page: Page, district: string) => page.locator("#finder-result").getByText(district, { exact: true });

async function search(page: Page, address: string) {
  await openFinder(page);
  await page.getByPlaceholder("Enter any US address").fill(address);
  await page.getByPlaceholder("Enter any US address").press("Enter");
}

test("a street address is answered by the Census geocoder with Nominatim down", LIVE, async ({ page }) => {
  await page.route("https://nominatim.openstreetmap.org/**", (route) => route.abort());
  await page.route("https://photon.komoot.io/**", (route) => route.fulfill({ json: { features: [] } }));
  await search(page, ADDRESS);
  await expect(page.getByRole("heading", { name: "350 5th Ave, New York, NY 10118" })).toBeVisible({ timeout: 25_000 });
  await expect(houseSeat(page, "NY-12")).toBeVisible();
});

test("a street address falls back to Nominatim when the Census lookup fails", LIVE, async ({ page }) => {
  let nominatimCalls = 0;
  await page.route("**/api/districts?address=*", (route) => route.fulfill({ status: 502, json: { error: "Census geocoder error" } }));
  await page.route("https://nominatim.openstreetmap.org/search**", (route) => {
    nominatimCalls++;
    return route.fulfill({ json: [{ lat: "40.7484", lon: "-73.9857", display_name: "Empire State Building, 350, 5th Avenue, Manhattan, New York, United States" }] });
  });
  await page.route("https://photon.komoot.io/**", (route) => route.fulfill({ json: { features: [] } }));
  await search(page, ADDRESS);
  await expect(houseSeat(page, "NY-12")).toBeVisible({ timeout: 25_000 });
  expect(nominatimCalls).toBe(1);
});

test("a place name falls back to the Census geocoder when Nominatim finds nothing", LIVE, async ({ page }) => {
  await page.route("https://nominatim.openstreetmap.org/**", (route) => route.fulfill({ json: [] }));
  await page.route("https://photon.komoot.io/**", (route) => route.fulfill({ json: { features: [] } }));
  await search(page, "Empire State Building, 350 Fifth Ave, New York, NY");
  await expect(houseSeat(page, "NY-12")).toBeVisible({ timeout: 25_000 });
});

const PHOTON_FEATURES = [
  { properties: { countrycode: "US", type: "house", name: "Empire State Building", housenumber: "350", street: "5th Avenue", city: "New York", state: "New York", postcode: "10118" }, geometry: { coordinates: [-73.9857, 40.7484] } },
  { properties: { countrycode: "CA", type: "house", name: "350 5th Avenue", housenumber: "350", street: "5th Avenue", city: "Calgary", state: "Alberta" }, geometry: { coordinates: [-114.07, 51.05] } },
  { properties: { countrycode: "US", type: "city", name: "Springfield", county: "Sangamon", state: "Illinois" }, geometry: { coordinates: [-89.64, 39.8] } },
];

test("place suggestions come from Photon, US results only, and never from Nominatim", async ({ page }) => {
  let nominatimCalls = 0;
  await page.route("https://nominatim.openstreetmap.org/**", (route) => { nominatimCalls++; return route.abort(); });
  await page.route("https://photon.komoot.io/**", (route) => route.fulfill({ json: { features: PHOTON_FEATURES } }));
  await openFinder(page);
  await page.getByPlaceholder("Enter any US address").pressSequentially("spring", { delay: 30 });
  const items = page.locator("#finder-suggestions li");
  await expect(items).toHaveText([/^350 5th Avenue, New York, NY 10118/, /^Springfield, IL/]);
  expect(nominatimCalls).toBe(0);
});

test("with a house number typed, Census addresses lead and the same address from Photon is not repeated", async ({ page }) => {
  await page.route("**/api/address-suggest?*", (route) =>
    route.fulfill({ json: { suggestions: [{ address: "350 5th Ave, New York, NY 10118", lat: 40.74785, lng: -73.98508, state: "NY", zip: "10118" }] } }),
  );
  await page.route("https://photon.komoot.io/**", (route) =>
    route.fulfill({
      json: {
        features: [
          ...PHOTON_FEATURES,
          { properties: { countrycode: "US", type: "street", name: "Fifth Avenue", city: "Gloversville", state: "New York", postcode: "12078" }, geometry: { coordinates: [-74.3378, 43.0577] } },
        ],
      },
    }),
  );
  await openFinder(page);
  await page.getByPlaceholder("Enter any US address").pressSequentially("350 fifth ave new york", { delay: 20 });
  const items = page.locator("#finder-suggestions li");
  // The Census match, then the reader's number on another Fifth Avenue; the Springfield city is not an address.
  await expect(items).toHaveText([/^350 5th Ave, New York, NY 10118/, /^350 Fifth Avenue, Gloversville, NY 12078/]);
});

test("picking a suggestion looks it up at once and closes the list", LIVE, async ({ page }) => {
  await page.route("**/api/address-suggest?*", (route) =>
    route.fulfill({ json: { suggestions: [{ address: "350 5th Ave, New York, NY 10118", lat: 40.74785, lng: -73.98508, state: "NY", zip: "10118" }] } }),
  );
  await page.route("https://photon.komoot.io/**", (route) => route.fulfill({ json: { features: [] } }));
  await openFinder(page);
  await page.getByPlaceholder("Enter any US address").pressSequentially("350 fifth ave new york", { delay: 20 });
  await page.locator("#finder-suggestions li").first().click();
  await expect(page.getByRole("heading", { name: "350 5th Ave, New York, NY 10118" })).toBeVisible({ timeout: 25_000 });
  await expect(houseSeat(page, "NY-12")).toBeVisible();
  await expect(page.locator("#finder-suggestions")).toHaveCount(0);
  // The precinct is found from the precinct tiles and named in its own section.
  await expect(page.locator("#finder-result").getByText("AD 75 ED 15")).toBeVisible({ timeout: 25_000 });
});

// Linn, Osage County: MO-03 on the 2022 lines Missouri votes on, but MO-05 in the Census's current
// layer, which drew the 2025 redraw the courts threw out.
test("Missouri is looked up on the 2022 lines, not the blocked 2025 redraw", LIVE, async ({ request }) => {
  const res = await request.get("/api/districts?lat=38.46&lng=-91.86");
  expect(res.ok()).toBe(true);
  expect((await res.json()).lookup.usHouse.label).toBe("US House · MO-03");
});

// One address per redrawn state whose district number changed on the 2026 lines: the finder has to
// name the district on the ballot (and link its race), not the one the address sits in today.
for (const [address, was, label, href] of [
  ["301 W 2nd St, Austin, TX", "TX-37", "US House · TX-10", "/house/tx-10"],
  ["425 N El Dorado St, Stockton, CA", "CA-09", "US House · CA-13", "/house/ca-13"],
  ["100 N Andrews Ave, Fort Lauderdale, FL", "FL-23", "US House · FL-20", "/house/fl-20"],
]) {
  test(`${address} (${was} until 2026) resolves to its 2026 district`, LIVE, async ({ request }) => {
    const res = await request.get(`/api/districts?${new URLSearchParams({ address })}`);
    expect(res.ok()).toBe(true);
    const { usHouse } = (await res.json()).lookup;
    expect(usHouse.label).toBe(label);
    expect(usHouse.href).toBe(href);
  });
}

test("a redrawn-state search links to the race page for the 2026 district", LIVE, async ({ page }) => {
  await page.route("https://photon.komoot.io/**", (route) => route.fulfill({ json: { features: [] } }));
  await search(page, "301 W 2nd St, Austin, TX");
  await expect(houseSeat(page, "TX-10")).toBeVisible({ timeout: 25_000 });
  await page.locator("#finder-result").getByRole("link", { name: "U.S. House" }).click();
  await expect(page).toHaveURL(/\/house\/tx-10$/);
});
