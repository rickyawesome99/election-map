/**
 * Builds the per-chamber JSON slices the Legislative District Atlas pages read:
 * public/state-leg-atlas/{house,senate}/{ST}.json - one file per chamber holding every district's
 * roster, demographics, presidential results on every map era, legislative results 2016-2025 and
 * redistricting history. Assembled server-side from the big data modules so no client component
 * ever imports them (the perf rule from the 2026-09 audit).
 *
 * Usage: npx tsx --conditions=react-server scripts/buildStateLegAtlasSlices.ts [OH ...]
 * (the react-server condition because the projection module is server-only)
 * Rerun after any of its inputs change: stateLegDistricts, stateLegDemographics, stateLegPres2024,
 * stateLegPresByEra, stateLegResults, stateLegRedistricting, stateLegHistoricalMaps, stateLegCalendar,
 * stateLegCandidates2026, stateLegOutgoing2026, stateLegFinance, the turnout inputs behind lib/stateLegPopularVote.ts,
 * and the 2026 results files (data-entry/results-2026/, read by lib/stateLegResults2026.ts), and the precinct
 * results (public/precincts/results/) + data-entry/precincts/district-shares/ (lib/stateLegTplPage.ts).
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "fs";
import { join } from "path";
import { stateLegDistricts, UNICAMERAL_STATES, type Chamber } from "../data/stateLegDistricts";
import { stateLegDemographics } from "../data/stateLegDemographics";
import { stateLegPres2024 } from "@/lib/stateLegPres2024";
import { stateLegPresByEra } from "@/lib/stateLegPresByEra";
import { stateLegResults } from "@/lib/stateLegResults";
import { stateLegRedistricting } from "../data/stateLegRedistricting";
import { stateLegHistoricalMaps } from "../data/stateLegHistoricalMaps";
import { stateLegCalendar } from "../data/stateLegCalendar";
import { stateLegCandidates2026, stateLegCandidates2026Fetched } from "../data/stateLegCandidates2026";
import { stateLegOutgoing2026 } from "../data/stateLegOutgoing2026";
// The 2026 projection as published (frozen), so rebuilding the slices never moves it.
import { projectChamber, projectDistrict, projectChamberPopularVote } from "../lib/final2026";
import { chamberResults2026, districtResults2026, unmatchedRaces2026 } from "../lib/stateLegResults2026";
import { stateLegTplPages } from "../lib/stateLegTplPage";
import type { StateLegTplPageData } from "../components/tpl/types";
import { stateLegMoneyHistory } from "../lib/stateLegMoney";
import { getNationalEnvironment } from "../lib/tplCompute";
import { compareDistrictKeys, type AtlasChamber, type AtlasDistrict, type AtlasEra, type AtlasPresVote, type AtlasResult, type AtlasSpecial } from "../lib/stateLegAtlas";
import { standardSpecials } from "../lib/standard/specials";
import { indexByNormalizedKey, lookupByDistrictCode, normalizeDistrictKey } from "../lib/stateLegDistrictKey";

const OUT_ROOT = join(process.cwd(), "public", "state-leg-atlas");
// One file per district for the TPL section, fetched when the district view opens (lib/stateLegTplPage.ts).
const TPL_ROOT = join(process.cwd(), "public", "state-leg-tpl");
/** "CO_house" -> district key -> [District TPL, 2024 President margin], both R-positive, one decimal. */
const tplIndex: Record<string, Record<string, [number, number | null]>> = {};
function tplIndexEntry(districts: AtlasDistrict[]): Record<string, [number, number | null]> {
  const r1 = (v: number) => Math.round(v * 10) / 10;
  const p = (d: AtlasDistrict) => d.presCurrent["2024"]?.margin;
  return Object.fromEntries(districts.filter((d) => d.tpl != null).map((d) => [d.key, [r1(d.tpl!), p(d) != null ? r1(p(d)!) : null]]));
}
let tplFiles = 0, tplBytes = 0;
const PRES_YEARS = ["2016", "2020", "2024"] as const;

// A special's seat as the master list spells it, resolved to a district on today's roster (the district page
// it is listed on). By name first, as the regular results are: "HI9" is HI09, "Suffolk 9" is 9th Suffolk,
// and a seat position or subdistrict ("30b" in Washington, "9A" in North Dakota) is its district. A district
// whose name is gone from today's map goes to its successor (SPECIAL_SEAT_SUCCESSOR).
const ORDINAL_SUFFIX = (n: number) => (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th");
// Successors chosen 2026-12-18. Massachusetts Senate: the current district covering most of the old one's area
// (old TIGER map public/state-leg-districts-historical/senate/MA-2020.json against today's), each also the
// district the special's winner holds now. New Hampshire's Belknap 9 was a floterial with no polygon of its own:
// it sat over Laconia, whose members (the special's winner among them) moved to Belknap 5 in 2022.
/** Every legislative special's district page (id -> chamber + roster key), for the /specials pages: data/generated/special-districts.json. */
const specialDistricts: Record<string, { chamber: string; key: string }> = {};
const SPECIAL_SEAT_SUCCESSOR: Record<string, string> = {
  "MA_senate:secondhampdenhampshire": "hampdenhampshire", // 61% of its area
  "MA_senate:firstsuffolkmiddlesex": "thirdsuffolk", // 93%
  "MA_senate:plymouthnorfolk": "firstplymouthnorfolk", // 100%
  "MA_senate:plymouthbristol2": "secondplymouthnorfolk", // 67%
  "NH_house:be9": "be5",
};
function specialDistrictKey(abbr: string, chamber: string, seat: string, roster: Set<string>): string {
  const k = normalizeDistrictKey(seat);
  const depad = (s: string) => s.replace(/(^|[a-z])0+(\d)/g, "$1$2");
  const byDepad = new Map([...roster].map((r) => [depad(r), r]));
  const ordinal = seat.match(/^(.*?)\s+(\d+)$/);
  const tries = [
    k,
    byDepad.get(depad(k)),
    /^\d+[ab]$/.test(k) ? k.slice(0, -1) : undefined,
    ordinal ? normalizeDistrictKey(`${ordinal[2]}${ORDINAL_SUFFIX(Number(ordinal[2]))} ${ordinal[1]}`) : undefined,
    SPECIAL_SEAT_SUCCESSOR[`${abbr}_${chamber}:${k}`],
  ];
  return tries.find((x): x is string => !!x && roster.has(x)) ?? k;
}

function presVote(v: { demPct: number; repPct: number; margin: number; totalVotes?: number | null; estimated?: boolean } | undefined): AtlasPresVote | undefined {
  if (!v) return undefined;
  const out: AtlasPresVote = { demPct: v.demPct, repPct: v.repPct, margin: v.margin, totalVotes: v.totalVotes ?? null };
  if (v.estimated) out.estimated = true;
  return out;
}

function buildChamber(abbr: string, chamber: Chamber): AtlasChamber | null {
  const roster = stateLegDistricts[abbr]?.[chamber];
  if (!roster || roster.length === 0) return null;
  const calendar = stateLegCalendar[abbr]?.[chamber];
  const yearToVintage = stateLegHistoricalMaps[abbr]?.[chamber] ?? {};
  const presByEra = stateLegPresByEra[abbr]?.[chamber] ?? {};
  const pres2024 = stateLegPres2024[abbr]?.[chamber] ?? {};
  const demographics = stateLegDemographics[abbr]?.[chamber] ?? {};
  const redistricting = stateLegRedistricting[abbr]?.[chamber] ?? {};
  const resultsByYear = stateLegResults[abbr] ?? {};
  type SpecialRow = { id: string; office: string; state: string; seat: string; date: string; round: string; total_votes?: number; candidates?: unknown[] };
  const chamberSpecials = new Map<string, SpecialRow[]>();
  const rosterKeys = new Set(roster.map((d) => normalizeDistrictKey(d.number)));
  for (const sp of standardSpecials() as SpecialRow[]) {
    if (sp.state !== abbr || sp.office !== `state-${chamber}`) continue;
    const k = specialDistrictKey(abbr, chamber, sp.seat, rosterKeys);
    chamberSpecials.set(k, [...(chamberSpecials.get(k) ?? []), sp]);
  }
  const candidates2026 = stateLegCandidates2026[abbr]?.[chamber];
  const outgoing2026 = stateLegOutgoing2026[abbr]?.[chamber];
  const chamberProjection = projectChamber(abbr, chamber);
  const results2026 = districtResults2026(abbr, chamber);
  const chamberResults = chamberResults2026(abbr, chamber);
  // (written below, once the map eras are known: an old-map legislature row names its map)
  let tplPages: Map<string, StateLegTplPageData> = new Map();
  const writeTpl = (eraOf: (year: number) => string | null) => {
    tplPages = stateLegTplPages(abbr, chamber, roster, eraOf);
    const dir = join(TPL_ROOT, chamber, abbr);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    for (const [k, page] of tplPages) {
      const text = JSON.stringify(page);
      writeFileSync(join(dir, `${k}.json`), text);
      tplFiles += 1; tplBytes += text.length;
    }
  };
  // A chamber with nothing on the 2026 ballot has no chamber projection, but every district still
  // gets its lean ledger (contest "not-up") for the district page's lean trend.
  const popularVote = projectChamberPopularVote(abbr, chamber);
  const votesByKey = new Map((popularVote?.districts ?? []).filter((d) => d.counted).map((d) => [d.key, { total: Math.round(d.votes), dem: Math.round(d.dem), rep: Math.round(d.rep), oth: Math.round(d.oth) }]));
  const projectionByKey = new Map((chamberProjection?.districts ?? (UNICAMERAL_STATES.has(abbr) && chamber === "house" ? [] : roster.map((d) => projectDistrict(abbr, chamber, d)))).map((d) => [d.key, d]));

  // Era list: superseded vintages oldest first, then the current map.
  const vintageYears = new Map<string, number[]>();
  for (const [year, vintage] of Object.entries(yearToVintage)) {
    const k = String(vintage);
    vintageYears.set(k, [...(vintageYears.get(k) ?? []), Number(year)].sort());
  }
  const eraKeys = [...vintageYears.keys()].sort((a, b) => Number(a) - Number(b)).concat("current");
  const calendarEras = calendar?.eras ?? [];
  const eras: AtlasEra[] = eraKeys.map((key, i) => {
    const years = key === "current"
      ? (calendar?.electionYears ?? []).filter((y) => !(String(y) in yearToVintage))
      : vintageYears.get(key) ?? [];
    // The calendar's eras are in the same chronological order; match by position from the end.
    const cal = calendarEras[calendarEras.length - (eraKeys.length - i)];
    // An old map is named for the first election held on it (lib/stateLegMapLabel.ts), e.g. "2012".
    const label = key === "current" ? "current" : cal?.firstYear != null ? String(cal.firstYear) : years.length === 1 ? String(years[0]) : years.length ? `${years[0]}–${years[years.length - 1]}` : key;
    return { key, label, years, source: cal?.source, enactedDate: cal?.enactedDate, note: cal?.note, verified: cal?.verified ?? false };
  });
  writeTpl((year) => {
    const v = yearToVintage[String(year)];
    if (v == null) return null;
    const label = eras.find((e) => e.key === String(v))?.label;
    return label ? `${label} map` : "an older map";
  });

  const districts: AtlasDistrict[] = [...roster]
    .sort((a, b) => compareDistrictKeys(a.number, b.number))
    .map((d) => {
      const key = d.number;
      const current = presByEra["current"]?.[key];
      const presCurrent: AtlasDistrict["presCurrent"] = {};
      if (current?.["2016"]) presCurrent["2016"] = presVote(current["2016"]);
      if (current?.["2020"]) presCurrent["2020"] = presVote(current["2020"]);
      const exact2024 = pres2024[key];
      if (exact2024) presCurrent["2024"] = presVote(exact2024);
      else if (current?.["2024"]) presCurrent["2024"] = presVote(current["2024"]);

      const byEra = eraKeys
        .map((era) => {
          const rec = presByEra[era]?.[key];
          if (!rec) return null;
          const pres: AtlasDistrict["presByEra"][number]["pres"] = {};
          for (const y of PRES_YEARS) if (rec[y]) pres[y] = presVote(rec[y]);
          if (era === "current" && exact2024) pres["2024"] = presVote(exact2024);
          return { era, years: eras.find((e) => e.key === era)?.years ?? [], pres, pop2020: rec.pop2020 };
        })
        .filter((x): x is NonNullable<typeof x> => x != null);

      const results: AtlasResult[] = [];
      for (const [year, chambers] of Object.entries(resultsByYear)) {
        const block = chambers[chamber];
        if (!block) continue;
        const index = indexByNormalizedKey(block.districts);
        const row = lookupByDistrictCode(index, abbr, chamber, key);
        if (!row) continue;
        results.push({ ...row, year: Number(year), era: year in yearToVintage ? String(yearToVintage[year]) : "current" });
      }
      results.sort((a, b) => b.year - a.year);

      // Special elections for the seat (data/specialElections.json), on the lines of the last regular election before them.
      const regularYears = Object.keys(resultsByYear).filter((y) => resultsByYear[y][chamber]).map(Number).sort((x, y) => x - y);
      const specials: AtlasSpecial[] = (chamberSpecials.get(normalizeDistrictKey(key)) ?? []).map((sp) => {
        const y = Number(sp.date.slice(0, 4));
        const before = regularYears.filter((r) => r < y).pop() ?? regularYears[0];
        const cands = (sp.candidates ?? []) as NonNullable<AtlasResult["candidates"]>;
        const sum = (p: string) => cands.filter((c) => c.party === p).reduce((t, c) => t + (c.votes ?? 0), 0);
        const total = sp.total_votes ?? 0;
        const noCount = !total;
        specialDistricts[sp.id] = { chamber, key };
        return {
          demVotes: noCount ? null : sum("D"), repVotes: noCount ? null : sum("R"), othVotes: noCount ? null : Math.max(0, total - sum("D") - sum("R")),
          totalVotes: noCount ? null : total,
          ...(noCount ? { noCount: true } : {}),
          ...(cands.length === 1 ? { uncontested: true } : {}),
          ...(cands.length ? { candidates: cands } : {}),
          year: y,
          era: before != null && String(before) in yearToVintage ? String(yearToVintage[String(before)]) : "current",
          special: { id: sp.id, date: sp.date, round: sp.round },
        };
      }).sort((a, b) => b.special.date.localeCompare(a.special.date));

      const history = eraKeys
        .map((era) => redistricting[era]?.[key])
        .filter((x): x is NonNullable<typeof x> => x != null);

      const out: AtlasDistrict = {
        key,
        label: d.label,
        incumbents: d.incumbents ?? [],
        lastElection: d.lastElection ?? null,
        nextElection: d.nextElection ?? null,
        presCurrent,
        presByEra: byEra,
        results,
        ...(specials.length ? { specials } : {}),
        redistricting: history,
      };
      if (d.geoid) out.geoid = d.geoid;
      if (d.seats != null) out.seats = d.seats;
      if (d.overlay) { out.overlay = true; out.components = d.components ?? []; }
      if (demographics[key]) out.demographics = demographics[key];
      if (candidates2026?.[key]) out.candidates2026 = candidates2026[key];
      if (outgoing2026?.[key]) out.outgoing2026 = outgoing2026[key];
      if (results2026.has(key)) out.result2026 = results2026.get(key)!;
      const tplPage = tplPages.get(normalizeDistrictKey(key));
      if (tplPage) out.tpl = tplPage.tpl;
      const money = stateLegMoneyHistory(abbr, chamber, key);
      if (money.length) out.money = money.map((m) => ({
        year: m.year, source: m.source, dataThrough: m.dataThrough,
        candidates: m.candidates.map((c) => ({ name: c.name, party: c.party, contributions: c.contributions, matched: c.matched })),
        unmatched: m.unmatched.map((c) => ({ name: c.name, party: c.party, contributions: c.contributions, matched: false })),
        demTotal: m.demTotal, repTotal: m.repTotal, gapPct: m.gapPct == null ? null : +m.gapPct.toFixed(1),
      }));
      const pr = projectionByKey.get(key);
      if (pr) {
        out.projection = {
          lean: pr.lean, beta: pr.beta, envPts: pr.envPts, incSign: pr.incSign, incPts: pr.incPts, margin: pr.margin, sigma: pr.sigma, pD: pr.pD,
          money: pr.money ? { gapPct: +pr.money.gapPct.toFixed(1), structuralGapPct: +pr.money.structuralGapPct.toFixed(1), scale: pr.money.scale, pts: +pr.money.pts.toFixed(2) } : null,
          rating: pr.rating, contest: pr.contest, seats: pr.seats, guaranteed: pr.guaranteed, contestedSeats: pr.contestedSeats,
          ...(pr.pI != null ? { pI: pr.pI } : {}),
          ...(votesByKey.has(key) ? { votes: votesByKey.get(key)! } : {}),
          ...(pr.indep ? { indep: { ...pr.indep, personal: +pr.indep.personal.toFixed(2), advantage: +pr.indep.advantage.toFixed(2), record: pr.indep.record.map((r) => ({ ...r, share: +r.share.toFixed(1), advantage: +r.advantage.toFixed(2), expected: +r.expected.toFixed(2), residual: +r.residual.toFixed(2) })) } } : {}),
          rows: pr.rows.map((r) => ({ ...r, raw: +r.raw.toFixed(2), presDelta: +r.presDelta.toFixed(2), incSign: +r.incSign.toFixed(2), incPts: +r.incPts.toFixed(2), envPts: +r.envPts.toFixed(2), moneyPts: +r.moneyPts.toFixed(2), gapPts: +r.gapPts.toFixed(2), NM: +r.NM.toFixed(2), huber: +r.huber.toFixed(3), weight: +r.weight.toFixed(4), coverage: +r.coverage.toFixed(3) })),
        };
      }
      return out;
    });

  return {
    abbr,
    chamber,
    built: new Date().toISOString().slice(0, 10),
    ...(candidates2026 ? { candidates2026Fetched: stateLegCandidates2026Fetched } : {}),
    ...(chamberProjection ? { projection: {
      year: chamberProjection.year, totalSeats: chamberProjection.totalSeats, seatsUp: chamberProjection.seatsUp, holdover: chamberProjection.holdover, decided: chamberProjection.decided,
      expectedDem: +chamberProjection.expectedDem.toFixed(1), expectedRep: +chamberProjection.expectedRep.toFixed(1), expectedOth: +chamberProjection.expectedOth.toFixed(1), lo80: chamberProjection.lo80, hi80: chamberProjection.hi80,
      majority: chamberProjection.majority, supermajority: chamberProjection.supermajority, pDemControl: chamberProjection.pDemControl, pRepControl: chamberProjection.pRepControl,
      pDemSuper: chamberProjection.pDemSuper, pRepSuper: chamberProjection.pRepSuper, unprojected: chamberProjection.unprojected,
      eHat: +getNationalEnvironment().eHat.toFixed(2), sigmaE: +getNationalEnvironment().sigmaE.toFixed(2),
    } } : {}),
    ...(chamberResults ? { results2026: { ...chamberResults, raw: { ...chamberResults.raw, margin: chamberResults.raw.margin == null ? null : +chamberResults.raw.margin.toFixed(2) }, adjusted: chamberResults.adjusted == null ? null : +chamberResults.adjusted.toFixed(2) } } : {}),
    eras,
    electionYears: calendar?.electionYears ?? [],
    districts,
  };
}

const only = process.argv.slice(2).map((s) => s.toUpperCase());
const abbrs = (only.length ? only : Object.keys(stateLegDistricts)).sort();
let files = 0, bytes = 0;
for (const abbr of abbrs) {
  const chambers: Chamber[] = UNICAMERAL_STATES.has(abbr) ? ["senate"] : ["house", "senate"];
  for (const chamber of chambers) {
    const slice = buildChamber(abbr, chamber);
    if (!slice) continue;
    tplIndex[`${abbr}_${chamber}`] = tplIndexEntry(slice.districts);
    const dir = join(OUT_ROOT, chamber);
    mkdirSync(dir, { recursive: true });
    const text = JSON.stringify(slice);
    writeFileSync(join(dir, `${abbr}.json`), text);
    files += 1;
    bytes += text.length;
  }
}
if (unmatchedRaces2026().length) console.warn(`2026 results: ${unmatchedRaces2026().length} races matched no district: ${unmatchedRaces2026().join(", ")}`);
// A run for named states rewrites those states' files only: the two indexes below cover every state,
// and writing them from a partial run would leave them holding the named states alone.
if (!only.length) writeFileSync(join(process.cwd(), "data", "generated", "special-districts.json"), JSON.stringify(specialDistricts));
// The state page's legislature map (TPL chip) reads every chamber's District TPL from this small
// index, imported statically, so its function never ships public/state-leg-atlas/.
if (!only.length) writeFileSync(join(process.cwd(), "data", "generated", "state-leg-district-tpl.json"), JSON.stringify(tplIndex));
console.log(`wrote ${Object.keys(specialDistricts).length} special-election district links to data/generated/special-districts.json`);
console.log(`wrote ${files} chamber slices to public/state-leg-atlas/ (${(bytes / 1e6).toFixed(1)} MB total, ${(bytes / files / 1e3).toFixed(0)} KB average)`);
// The methodology tabs' worked example (Pennsylvania House 151), imported statically by them so their pages need
// no file read (a read of public/ at render would have Vercel ship that folder with the function).
{
  const ex = join(TPL_ROOT, "house", "PA", "151.json");
  if (existsSync(ex)) {
    const d = JSON.parse(readFileSync(ex, "utf8")) as StateLegTplPageData;
    writeFileSync(join(process.cwd(), "data", "stateLegTplExample.json"), JSON.stringify({
      label: "Pennsylvania State House District 151", href: "/states/pa/legislature/house/151",
      tpl: d.tpl, stateTpl: d.stateTpl, anchor: d.anchor,
      years: d.yearAggregations.filter((y) => y.finalWeight > 0).map((y) => ({ year: y.year, racesPresent: y.racesPresent, WRS: y.WRS, env: y.env ?? 0, finalWeight: y.finalWeight })),
    }) + "\n");
  }
}
console.log(`wrote ${tplFiles} district TPL files to public/state-leg-tpl/ (${(tplBytes / 1e6).toFixed(1)} MB total, ${(tplBytes / Math.max(1, tplFiles) / 1e3).toFixed(1)} KB average)`);
