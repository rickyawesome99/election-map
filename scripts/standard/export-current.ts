// Dumps today's people and districts, as the site holds them now, to .standard-work/current/
// for the standard build (scripts/standard/build.py) to read. Nothing here decides anything:
// it writes out the identities and district lists the existing indexes already produce.
//
//   npx tsx --conditions=react-server scripts/standard/export-current.ts
//
// Needed only until the levels are switched over (phases 2 to 5); after that the standard
// tables are built from the raw sources and this file goes.

import fs from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { getAllCandidateSlugs, getCandidatePage } from "@/lib/candidateIndex";
import { getAllStateLegCandidatePages, getStateLegIdentityAudit } from "@/lib/stateLegCandidateIndex";
import { resolveCandidate } from "@/lib/candidatePageBuild";
import { statewideMatches } from "@/lib/statewideCandidatePages";
import { SAME_PERSON, SAME_PERSON_IN_STATE } from "@/lib/candidateSlug";
import { STATE_LEG_DISPLAY_NAME, STATE_LEG_IDENTITY_MERGE, STATE_LEG_IDENTITY_SPLIT } from "@/data/stateLegCandidateIdentityOverrides";
import { houseDistrictInfo, housePastResults, houseData } from "@/lib/raceData";
import { stateLegDistricts } from "@/data/stateLegDistricts";
import { stateLegResults } from "@/lib/stateLegResults";
import { stateLegHistoricalMaps } from "@/data/stateLegHistoricalMaps";
import { stateLegCalendar } from "@/data/stateLegCalendar";
import { stateLegOldMapYear } from "@/lib/stateLegMapLabel";
import { statesData } from "@/data/statesData";

const OUT = path.join(process.cwd(), ".standard-work", "current");
fs.mkdirSync(OUT, { recursive: true });
const write = (name: string, data: unknown) => {
  fs.writeFileSync(path.join(OUT, name), JSON.stringify(data));
  console.log(name, (fs.statSync(path.join(OUT, name)).size / 1048576).toFixed(1), "MB");
};

// ── People ───────────────────────────────────────────────────────────────────
const federal = getAllCandidateSlugs().map((slug) => {
  const p = getCandidatePage(slug)!;
  const { leg } = resolveCandidate(slug);
  return {
    slug, name: p.name, state: p.state, party: p.party, position: p.currentPosition ?? null,
    legSlug: leg?.slug ?? null,
    races: p.history.map((h) => ({ year: h.year, office: h.raceType, raceId: h.raceId, raceName: h.raceName, party: h.party, current: h.isCurrent, incumbent: h.incumbent })),
  };
});
const leg = getAllStateLegCandidatePages().map((p) => ({
  slug: p.slug, name: p.name, abbr: p.abbr, party: p.party, position: p.position ?? null, spellings: p.spellings,
  races: p.races.map((r) => ({ year: r.year, chamber: r.chamber, district: r.district, era: r.era, eraLabel: r.eraLabel, party: r.party, partyLabel: r.partyLabel ?? null, post: r.post ?? null, votes: r.votes, winner: r.winner, incumbent: r.incumbent, current: r.isCurrent, special: !!r.special })),
}));
const statewide = statewideMatches().map(({ person: p, federal: f, leg: l }) => ({
  key: p.key, name: p.name, spellings: p.spellings, abbr: p.abbr, ownSlug: p.ownSlug, party: p.party, position: p.position ?? null,
  federalSlug: f?.slug ?? null, legSlug: l?.slug ?? null,
  races: p.races.map((r) => ({ year: r.year, office: r.office, seat: r.seat, seatId: r.seatId, raceId: r.raceId, party: r.party, special: r.special, won: r.won })),
}));
const aliases = JSON.parse(gunzipSync(fs.readFileSync(path.join(process.cwd(), "data", "generated", "candidate-pages", "aliases.json.gz"))).toString("utf8"));
write("people.json", {
  federal, leg, statewide, aliases,
  rulings: {
    samePerson: SAME_PERSON, samePersonInState: SAME_PERSON_IN_STATE,
    legMerge: STATE_LEG_IDENTITY_MERGE, legSplit: STATE_LEG_IDENTITY_SPLIT, legDisplayName: STATE_LEG_DISPLAY_NAME,
  },
  legIdentityAudit: getStateLegIdentityAudit().filter((d) => d.outcome === "review" || d.outcome === "blocked"),
});

// ── Districts ────────────────────────────────────────────────────────────────
// Congressional: the years each district's lines changed (2026 numbering) and the district
// numbers each past election used.
const house = {
  boundaryYears: Object.fromEntries(Object.entries(houseDistrictInfo).map(([id, h]) => [id, h.map((e) => e.year).sort()])),
  resultYears: Object.fromEntries(Object.entries(housePastResults).map(([id, rs]) => [id, rs.map((r) => r.year)])),
  current: houseData.map((r) => ({ id: r.id, name: r.name, state: r.state, years: (r.pastResults ?? []).map((p) => p.year) })),
};
// State legislative: today's districts, each chamber's map eras, and the districts each past
// election reported, with the map (first year used) it was held on.
const legCurrent: unknown[] = [];
for (const [abbr, chambers] of Object.entries(stateLegDistricts)) for (const [chamber, list] of Object.entries(chambers)) for (const d of list ?? [])
  legCurrent.push({ abbr, chamber, number: d.number, id: d.id, seats: d.seats ?? null, incumbents: d.incumbents?.length ?? null, overlay: !!d.overlay, components: d.components ?? null });
const legEras: unknown[] = [];
for (const [abbr, chambers] of Object.entries(stateLegCalendar)) for (const [chamber, cal] of Object.entries(chambers))
  for (const e of cal?.eras ?? []) legEras.push({ abbr, chamber, firstYear: e.firstYear, lastYear: e.lastYear, totalSeats: e.totalSeats, electionYears: e.electionYears, verified: e.verified });
const legPast: unknown[] = [];
for (const [abbr, years] of Object.entries(stateLegResults)) for (const [year, chambers] of Object.entries(years)) for (const [chamber, res] of Object.entries(chambers)) {
  const vintage = stateLegHistoricalMaps[abbr]?.[chamber as "house" | "senate"]?.[year] ?? null;
  const mapYear = vintage == null ? null : stateLegOldMapYear(abbr, chamber as "house" | "senate", vintage);
  legPast.push({
    abbr, year: Number(year), chamber, vintage, mapYear, source: res!.source,
    districts: Object.fromEntries(Object.entries(res!.districts).map(([k, d]) => [k, {
      winners: (d.candidates ?? []).filter((c) => c.winner).length,
      posts: [...new Set((d.candidates ?? []).map((c) => c.post).filter(Boolean))],
      candidates: (d.candidates ?? []).length,
    }])),
  });
}
write("districts.json", { house, legCurrent, legEras, legPast, states: statesData.map((s) => ({ abbr: s.abbr, name: s.name, id: s.id })) });

// Race-level results are not exported any more: the files they came from were removed once the
// site read data/standard/. The build reads the frozen copies in data-entry/site_files_2026-12/.
