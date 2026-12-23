import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { PastResult, PresResult } from "@/data/forecastData";
import type { StateLegChamberResults, StateLegDistrictResult } from "@/lib/stateLegResultTypes";
import { FILED_NAMES, shownName, STANDARD_YEARS, standardRaces, standardTotals, raceAliasRows, carriedFigureRows, chamberYearRows, codeRows, type Row } from "./tables";
import { fromSnapshot } from "./snapshot";

// Race results in the shapes the site's pages were written against, built from data/standard/.
// scripts/standard/verify-records.ts checks every record here against the older data modules, so
// a loader can move over to this file without a page changing.
//
// Reads only ./tables (literal file paths), so a route using this ships just the CSV files it needs.
// A production build reads the finished records from data/generated/standard-cache/ (./snapshot.ts).

type Index = {
  race: Map<string, Row>;
  rows: Map<string, Row[]>;                    // race id | round -> candidate rows, in the source's order
  alias: Map<string, Map<string, string>>;     // kind -> old id -> race id
  carried: Map<string, number>;                // race id | field -> the figure on file
  chamberYears: Map<string, Row>;              // year | state | office
};
let index: Index | null = null;
function load(): Index {
  if (index) return index;
  const race = new Map<string, Row>();
  const rows = new Map<string, Row[]>();
  for (const y of STANDARD_YEARS) {
    for (const r of standardRaces(y)) race.set(r.race_id, r);
    for (const t of standardTotals(y)) {
      const k = `${t.race_id}|${t.round}`;
      let list = rows.get(k);
      if (!list) rows.set(k, (list = []));
      list.push(t);
    }
  }
  const alias = new Map<string, Map<string, string>>();
  for (const a of raceAliasRows()) {
    let m = alias.get(a.kind);
    if (!m) alias.set(a.kind, (m = new Map()));
    m.set(a.old_id, a.race_id);
  }
  const carried = new Map(carriedFigureRows().map((c) => [`${c.race_id}|${c.field}`, Number(c.on_file)]));
  const chamberYears = new Map(chamberYearRows().map((c) => [`${c.year}|${c.state}|${c.office}`, c]));
  return (index = { race, rows, alias, carried, chamberYears });
}

const deciding = (ix: Index, rc: Row): Row[] => ix.rows.get(`${rc.race_id}|${rc.deciding_round}`) ?? [];
const round2 = (x: number) => Number(x.toFixed(2));

/** The total as the older file had it, where the standard raised it to the candidates' sum (carried_figures.csv). */
const fileTotal = (ix: Index, rc: Row): number => ix.carried.get(`${rc.race_id}|total_votes`) ?? Number(rc.total_votes);

/** Shares and margin: the figure on file where it is not what the votes give, else from the votes. */
function shares(ix: Index, rid: string, dem: number, rep: number, total: number): { demPct: number; repPct: number; margin: number } {
  const dp = total ? pct(dem, total) : 0, rp = total ? pct(rep, total) : 0;
  return {
    demPct: ix.carried.get(`${rid}|dem_pct`) ?? dp,
    repPct: ix.carried.get(`${rid}|rep_pct`) ?? rp,
    margin: ix.carried.get(`${rid}|margin`) ?? round2(rp - dp),
  };
}
/** Two-decimal percentage, as the build computes it. */
const pct = (votes: number, total: number): number => Number(((100 * votes) / total).toFixed(2));

type Party = "D" | "R" | "I";

function twoSlot(ix: Index, rc: Row): { rec: PastResult; dem: number; rep: number; d?: Row; r?: Row } {
  const rows = deciding(ix, rc);
  const slot = (s: string) => rows.find((t) => t.slot === s);
  const d = slot("D"), r = slot("R");
  const dem = d ? Number(d.votes) : 0, rep = r ? Number(r.votes) : 0, total = fileTotal(ix, rc);
  const sh = shares(ix, rc.race_id, dem, rep, total);
  const rec: PastResult = { year: Number(rc.year), demPct: sh.demPct, repPct: sh.repPct };
  if (d?.name_as_filed) rec.demCandidate = shownName(d);
  if (r?.name_as_filed) rec.repCandidate = shownName(r);
  if (d && d.party !== "D") rec.demParty = d.party as Party;
  if (r && r.party !== "R") rec.repParty = r.party as Party;
  rec.demVotes = dem; rec.repVotes = rep; rec.totalVotes = total; rec.margin = sh.margin;
  if (d?.incumbent) rec.demIncumbent = true;
  if (r?.incumbent) rec.repIncumbent = true;
  if (d?.incumbent === "appointed") rec.demAppointed = true;
  if (r?.incumbent === "appointed") rec.repAppointed = true;
  return { rec, dem, rep, d, r };
}

type FederalLists = { senate: Map<string, PastResult[]>; governor: Map<string, PastResult[]>; house: Map<string, PastResult[]> };
let federal: FederalLists | null = null;
function federalLists(): FederalLists {
  if (federal) return federal;
  const plain = fromSnapshot(
    "federal-past-results",
    () => readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "federal-past-results.json"), "utf8"),
    () => {
      const f = buildFederalLists();
      return { senate: Object.fromEntries(f.senate), governor: Object.fromEntries(f.governor), house: Object.fromEntries(f.house) };
    },
  );
  return (federal = { senate: new Map(Object.entries(plain.senate)), governor: new Map(Object.entries(plain.governor)), house: new Map(Object.entries(plain.house)) });
}
function buildFederalLists(): FederalLists {
  const ix = load();
  const out: FederalLists = { senate: new Map(), governor: new Map(), house: new Map() };
  // The races a past-results list holds are the ones the older files held: those with a "past results key".
  for (const [old, rid] of ix.alias.get("past results key") ?? []) {
    const rc = ix.race.get(rid)!;
    if (rc.office === "president" || Number(rc.year) > 2025 || !old) continue;
    const { rec } = twoSlot(ix, rc);
    let key: string;
    if (rc.office === "senate") {
      key = `${rc.state}|${rc.post.replace("Class ", "")}`;
      rec.seatClass = Number(rc.post.replace("Class ", ""));
      if (rc.type === "special") rec.electionType = "Special";
    } else if (rc.office === "governor") {
      key = rc.state;
      rec.electionType = rc.type[0].toUpperCase() + rc.type.slice(1);
    } else key = `${rc.state}|${rc.district}`;
    const lists = out[rc.office as keyof FederalLists];
    let list = lists.get(key);
    if (!list) lists.set(key, (list = []));
    list.push(rec);
  }
  for (const lists of Object.values(out)) for (const list of lists.values()) list.sort((a, b) => b.year - a.year);
  return out;
}

/** A Senate seat's past results, newest first. `seat` (1 or 2) is the site's own label for the seat and is copied onto each row. */
export function senatePastResults(state: string, seatClass: number, seat?: number): PastResult[] {
  const list = federalLists().senate.get(`${state}|${seatClass}`) ?? [];
  return seat == null ? list : list.map((r) => ({ ...r, seat }));
}
export const governorPastResults = (state: string): PastResult[] => federalLists().governor.get(state) ?? [];
/** A House district's past results by its number, whatever map it was on. */
export const housePastResultsFor = (state: string, district: number): PastResult[] => federalLists().house.get(`${state}|${district}`) ?? [];

let pres: Record<string, PresResult[]> | null = null;
/** Presidential results by state ("ME-01" for a district's elector), newest first. */
export function presidentialPastResults(): Record<string, PresResult[]> {
  return (pres ??= fromSnapshot(
    "presidential-past-results",
    () => readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "presidential-past-results.json"), "utf8"),
    buildPresidentialPastResults,
  ));
}
function buildPresidentialPastResults(): Record<string, PresResult[]> {
  const ix = load();
  const out: Record<string, PresResult[]> = {};
  for (const [old, rid] of ix.alias.get("past results key") ?? []) {
    const rc = ix.race.get(rid)!;
    if (rc.office !== "president" || Number(rc.year) > 2025) continue;
    const stateAbbr = old.slice("president-".length, old.lastIndexOf("-"));
    const { rec, dem, rep } = twoSlot(ix, rc);
    const row: PresResult = {
      stateAbbr, electoralVotes: Number(rc.seats), year: rec.year, demPct: rec.demPct, repPct: rec.repPct, margin: rec.margin!,
      demVotes: dem, repVotes: rep, voteMargin: rep - dem, totalVotes: rec.totalVotes,
    };
    if (rec.demCandidate) row.demCandidate = rec.demCandidate;
    if (rec.repCandidate) row.repCandidate = rec.repCandidate;
    if (rec.demIncumbent) row.demIncumbent = true;
    if (rec.repIncumbent) row.repIncumbent = true;
    (out[stateAbbr] ??= []).push(row);
  }
  for (const list of Object.values(out)) list.sort((a, b) => b.year - a.year);
  return Object.fromEntries(Object.keys(out).sort().map((k) => [k, out[k]]));
}

// ── State legislatures ───────────────────────────────────────────────────────

type Chamber = "house" | "senate";
const OFFICE: Record<Chamber, string> = { house: "state_house", senate: "state_senate" };
type LegResults = Record<string, Record<string, Partial<Record<Chamber, StateLegChamberResults>>>>;
let leg: LegResults | null = null;

/** Legislative results as state -> year -> chamber -> districts, the shape of the older results module. */
export function legislativeResults(): LegResults {
  return (leg ??= fromSnapshot(
    "legislative-results",
    () => readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "legislative-results.json"), "utf8"),
    buildLegislativeResults,
  ));
}
function buildLegislativeResults(): LegResults {
  const ix = load();
  // district key -> its races (one, or one per numbered seat)
  const byDistrict = new Map<string, string[]>();
  for (const [old, rid] of ix.alias.get("legislative results key") ?? []) {
    const rc = ix.race.get(rid)!;
    const base = rc.post ? old.slice(0, old.lastIndexOf("-")) : old;
    let list = byDistrict.get(base);
    if (!list) byDistrict.set(base, (list = []));
    list.push(rid);
  }
  const out: LegResults = {};
  const districtsOf = new Map<string, [string, string[]][]>();
  for (const [base, rids] of byDistrict) {
    // stateleg-{ST}-{chamber}-{key}-{year}
    const m = /^stateleg-([A-Z]{2})-(house|senate)-(.*)-(\d{4})$/.exec(base)!;
    const k = `${m[1]}|${m[4]}|${m[2]}`;
    let list = districtsOf.get(k);
    if (!list) districtsOf.set(k, (list = []));
    list.push([m[3], rids.sort()]);
  }
  // States A to Z, then the chambers and districts in the order the source lists them (chamber_years.csv).
  const ordered = [...districtsOf].sort(([a], [b]) => {
    const [sa, ya, ca] = a.split("|"), [sb, yb, cb] = b.split("|");
    const pos = (st: string, y: string, c: string) => Number(ix.chamberYears.get(`${y}|${st}|${OFFICE[c as Chamber]}`)?.position ?? 9);
    return sa < sb ? -1 : sa > sb ? 1 : ya !== yb ? Number(ya) - Number(yb) : pos(sa, ya, ca) - pos(sb, yb, cb);
  });
  for (const [k, list] of ordered) {
    const [abbr, year, chamber] = k.split("|") as [string, string, Chamber];
    const cy = ix.chamberYears.get(`${year}|${abbr}|${OFFICE[chamber]}`);
    const districts: Record<string, StateLegDistrictResult> = {};
    const place = new Map((cy?.districts ?? "").split("|").map((d, i) => [d, i]));
    list.sort(([a], [b]) => (place.get(a) ?? 1e9) - (place.get(b) ?? 1e9));
    for (const [key, rids] of list) {
      const rcs = rids.map((id) => ix.race.get(id)!);
      const rows = rcs.flatMap((rc) => deciding(ix, rc).map((t) => ({ t, rc })));
      const noCount = rcs.every((rc) => rc.status === "no_count");
      const rec = {} as StateLegDistrictResult & Record<string, unknown>;
      if (noCount) Object.assign(rec, { demVotes: null, repVotes: null, othVotes: null, totalVotes: null });
      else {
        const sum = (s: string) => rows.reduce((a, { t }) => a + (t.slot === s ? Number(t.votes || 0) : 0), 0);
        // A party sum on file that the candidate rows do not add up to is carried, and is the one shown.
        const d = ix.carried.get(`${rids[0]}|dem_votes`) ?? sum("D"), r = ix.carried.get(`${rids[0]}|rep_votes`) ?? sum("R");
        const total = rcs.reduce((a, rc) => a + fileTotal(ix, rc), 0);
        Object.assign(rec, { demVotes: d, repVotes: r, othVotes: total - d - r, totalVotes: total });
      }
      const cands = rows.filter(({ t }) => t.name_as_filed).map(({ t, rc }) => {
        const c: Record<string, unknown> = { name: shownName(t), party: t.party, votes: t.votes === "" ? null : Number(t.votes) };
        if (!FILED_NAMES && t.candidate_id) c.id = t.candidate_id;
        if (t.incumbent) c.incumbent = true;
        if (t.winner) c.winner = true;
        if (rc.post) c.post = rc.post;
        return c;
      });
      if (rids.length > 1) {
        // Seats listed together, highest vote first (stable, as the older file had them).
        const v = (c: Record<string, unknown>) => (c.votes == null ? -1 : (c.votes as number));
        cands.sort((a, b) => v(b) - v(a));
      }
      if (cands.length) rec.candidates = cands as never;
      if (noCount) Object.assign(rec, { uncontested: true, noCount: true });
      else if (rcs.every((rc) => rc.status === "uncontested")) rec.uncontested = true;
      districts[key] = rec;
    }
    const res: StateLegChamberResults = { source: cy?.source_as_written ?? "", districts };
    if (cy?.note) res.note = cy.note;
    ((out[abbr] ??= {})[year] ??= {})[chamber] = res;
  }
  return out;
}

/** The map (its first election year) a chamber's results for a year were held on, or null for today's map. */
export function legislativeMapYear(abbr: string, chamber: Chamber, year: number): number | null {
  const cy = load().chamberYears.get(`${year}|${abbr}|${OFFICE[chamber]}`);
  return cy?.map ? Number(cy.map) : null;
}

// ── The four past-results files, row for row ─────────────────────────────────

export type PastFileOffice = "house" | "senate" | "governor" | "president";
const pastFiles = new Map<PastFileOffice, Row[]>();
const text = (n: number | undefined): string => (n == null ? "" : String(n));

/**
 * The rows of the older past-results file of an office (house_past_results.csv and its three siblings), under
 * that file's column names, rebuilt from the standard: the races that carry a "past results key", their two
 * slots as filed, and the figures the file printed. Left out: the file's free-text columns (the Senate file's
 * link, the House file's extra-candidate notes, the presidential file's state name). Numbers are plain: no
 * thousands commas, no trailing zeros. Order: the file's own (carried as each race's file_position).
 */
export function pastFileRows(office: PastFileOffice): Row[] {
  const done = pastFiles.get(office);
  if (done) return done;
  const all = fromSnapshot(
    "past-file-rows",
    () => readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "past-file-rows.json"), "utf8"),
    () => Object.fromEntries((["house", "senate", "governor", "president"] as const).map((o) => [o, buildPastFileRows(o)])) as Record<PastFileOffice, Row[]>,
  );
  for (const o of Object.keys(all) as PastFileOffice[]) pastFiles.set(o, all[o]);
  return pastFiles.get(office) ?? [];
}
function buildPastFileRows(office: PastFileOffice): Row[] {
  const ix = load();
  const states = new Map(codeRows().filter((c) => c.kind === "state").map((c) => [c.code, c]));
  const out: { key: number; row: Row }[] = [];
  for (const [old, rid] of ix.alias.get("past results key") ?? []) {
    const rc = ix.race.get(rid)!;
    if (rc.office !== office || rc.year === "2026" || !old) continue; // 2026 is held by the results tables
    const { rec, dem, rep, d, r } = twoSlot(ix, rc);
    const tag = (t: Row | undefined, side: string) => (t && t.name_as_filed && t.party !== side ? ` (${t.party_label || t.party})` : "");
    const row: Row = {
      state_abbr: office === "president" ? old.slice("president-".length, old.lastIndexOf("-")) : rc.state,
      year: rc.year,
      // a slot holding a candidate of another party carries the party after the name, as the file wrote it
      dem_candidate: (rec.demCandidate ?? "") + tag(d, "D"),
      rep_candidate: (rec.repCandidate ?? "") + tag(r, "R"),
      incumbent: rec.demIncumbent ? (rec.demAppointed ? "D*" : "D") : rec.repIncumbent ? (rec.repAppointed ? "R*" : "R") : "None",
      dem_pct: text(rec.demPct), rep_pct: text(rec.repPct), margin: text(rec.margin),
      dem_votes: String(dem), rep_votes: String(rep), vote_margin: String(rep - dem), total_votes: text(rec.totalVotes),
    };
    if (office === "house") {
      row.district_name = `${rc.state}-${rc.district.padStart(2, "0")}`;
      row.state_name = states.get(rc.state)?.label ?? "";
      row.district_id = String(Number((states.get(rc.state)?.note ?? "").replace("FIPS ", "")) * 100 + Number(rc.district));
    }
    if (office === "senate") { row.class = rc.post.replace("Class ", ""); row.type = rc.type === "special" ? "Special" : ""; }
    if (office === "governor") row.type = rc.type[0].toUpperCase() + rc.type.slice(1);
    if (office === "president") row.electoral_votes = rc.seats;
    out.push({ key: ix.carried.get(`${rid}|file_position`) ?? Number.MAX_SAFE_INTEGER, row });
  }
  out.sort((a, b) => a.key - b.key);
  const rows = out.map((o) => o.row);
  if (office === "senate") {
    // the file's seat label: 1 for the state's lower class, 2 for the higher
    const classes = new Map<string, string[]>();
    for (const r of rows) { const list = classes.get(r.state_abbr) ?? []; if (!list.includes(r.class)) classes.set(r.state_abbr, [...list, r.class].sort()); }
    for (const r of rows) r.seat = String(classes.get(r.state_abbr)!.indexOf(r.class) + 1);
  }
  return rows;
}
