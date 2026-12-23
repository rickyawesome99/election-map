import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { statewideRaceRows } from "@/lib/standard/statewide";
import { TPL_GLOBAL_CONSTANTS as G, FORECAST_CONSTANTS as F, TPL_FIRST_YEAR } from "@/data/tplModelData";

// ── The "Statewide offices" row of State TPL ─────────────────────────────────
// A state's tracked down-ballot statewide races (attorney general, secretary of state, treasurer,
// commissions…) enter State TPL as ONE row per state and year, like the State Legislature row:
// every Democrat-versus-Republican race of that year, incumbency removed, the races averaged, and
// the row counting for more the more races stand behind it (n / (n + STATEWIDE_ROW_K)). A state
// with no such race that year has no row. Adopted 2026-12-19 (user decision) on two tests
// (scripts/statewideTplTest.ts): the lean predicts the next year about as well with the row as
// without it, and within a year the blend of the other offices lands closer to an office held out
// when the row is in it (about 4% closer over all years, 7–8% in midterm and odd years).
//
// The row belongs to State TPL and (since 2026-12-20, lib/countyLegRows.ts) County TPL, where each race enters at
// the county's own margin with this row's incumbency strip. It is not in the environment fit (getTplFit), WAR, or
// the district and legislative-district models.
//
// What is left out: a race without both a Democrat and a Republican (an independent or a second
// candidate of one party in a slot is no party margin), and special elections.
//
// INCUMBENCY. Down-ballot incumbents carry an advantage the model has no fitted figure for, and
// it has fallen from about 8 points in 2012–16 to 2 in 2026, so one figure for every year
// would over-strip the recent rows. It is estimated per election cycle (an even year and the odd
// year after it) from the races themselves: among races of the same state and year, how much
// better the incumbent's party did than in the open seats beside it (the median such gap). A cycle's figure is shrunk
// toward the figure of every cycle up to it, n / (n + STATEWIDE_INC_SHRINK_N) on its incumbent
// races, and uses nothing later than the cycle, so a year's row does not move when later years
// are added. An appointed incumbent carries APPOINTED_INCUMBENCY_SHARE of it, as for Senate and
// governor (measured here: 0.4 points over 42 races, i.e. nothing).
// Who held each office going in: data-entry/statewide/statewide_incumbents.csv
// (scripts/statewide/build_incumbents.py).

export type StatewideTplRace = {
  raceId: string;
  /** "Attorney General", "Public Service Commission Place 1". */
  label: string;
  href: string;
  demCandidate: string;
  repCandidate: string;
  /** R% − D% of the full total vote. */
  margin: number;
  /** "R" / "D" when the officeholder ran, else "Open". */
  incumbent: "R" | "D" | "Open";
  appointed: boolean;
  /** Additive incumbency strip (R incumbent → negative). */
  incumbencyPts: number;
};

export type StatewideTplRow = {
  abbr: string;
  year: number;
  races: StatewideTplRace[];
  /** Mean raw margin of the races. */
  margin: number;
  /** Mean incumbency strip of the races. */
  incumbencyPts: number;
  /** n / (n + STATEWIDE_ROW_K): the share of its office weight the row carries. */
  rowWeight: number;
};

function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let cur: string[] = [], f = "", q = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i += 1; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ",") { cur.push(f); f = ""; }
    else if (c === "\n") { cur.push(f); rows.push(cur); cur = []; f = ""; }
    else if (c !== "\r") f += c;
  }
  if (f || cur.length) { cur.push(f); rows.push(cur); }
  const h = rows[0] ?? [];
  return rows.slice(1).filter((r) => r.length > 1).map((r) => Object.fromEntries(h.map((k, i) => [k, r[i]])));
}

type Loaded = { abbr: string; year: number; race: Omit<StatewideTplRace, "incumbencyPts">; sign: number };

const cycleOf = (year: number) => year - (year % 2);

let cache: { rows: Map<string, StatewideTplRow>; incumbency: Record<number, number> } | null = null;

function load() {
  if (cache) return cache;
  // Literal paths: Vercel's file tracing follows join(process.cwd(), ...) only when it is spelled out.
  const races = statewideRaceRows(); // from data/standard/, in the columns of statewide_races.csv
  const marks = new Map(parseCsv(readFileSync(join(process.cwd(), "data-entry", "statewide", "statewide_incumbents.csv"), "utf8")).map((r) => [r.race_id, r]));
  const loaded: Loaded[] = [];
  for (const r of races) {
    const d = Number(r.dem_pct), p = Number(r.rep_pct), year = Number(r.year);
    if (r.dem_party !== "D" || r.rep_party !== "R" || !(d > 0) || !(p > 0) || r.special === "1" || year < TPL_FIRST_YEAR) continue;
    const m = marks.get(r.race_id);
    const sign = m?.incumbent_slot === "rep" ? 1 : m?.incumbent_slot === "dem" ? -1 : 0;
    loaded.push({
      abbr: r.state, year, sign,
      race: {
        raceId: r.race_id, label: r.seat ? `${r.office} ${r.seat}` : r.office, href: `/statewide/${r.seat_id}/${year}`,
        demCandidate: r.dem_candidate, repCandidate: r.rep_candidate, margin: p - d,
        incumbent: sign > 0 ? "R" : sign < 0 ? "D" : "Open", appointed: sign !== 0 && m?.how === "appointed",
      },
    });
  }
  const byStateYear = new Map<string, Loaded[]>();
  for (const l of loaded) { const k = `${l.abbr}:${l.year}`; if (!byStateYear.has(k)) byStateYear.set(k, []); byStateYear.get(k)!.push(l); }

  // Each elected incumbent against the open seats of the same state and year: how much better the
  // incumbent's party did than the average open seat beside it. A cycle's figure is the MEDIAN of
  // those gaps. (Until later on 2026-12-19 it was a least-squares fit, which counted a state with
  // incumbents of both parties twice over and let a few very large personal votes pull the mean:
  // 2014 came out at 11.5 against a median of 8.8.) Appointed incumbents are left out; a state-year
  // with no open seat has nothing to compare with and adds no gap.
  const median = (xs: number[]) => { const v = [...xs].sort((x, y) => x - y), m = Math.floor(v.length / 2); return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
  const gapsByCycle = new Map<number, number[]>();
  for (const group of byStateYear.values()) {
    const open = group.filter((l) => l.sign === 0).map((l) => l.race.margin);
    if (!open.length) continue;
    const openMean = open.reduce((a, v) => a + v, 0) / open.length;
    const c = cycleOf(group[0].year);
    for (const l of group) if (l.sign !== 0 && !l.race.appointed) { if (!gapsByCycle.has(c)) gapsByCycle.set(c, []); gapsByCycle.get(c)!.push(l.sign * (l.race.margin - openMean)); }
  }
  const incumbency: Record<number, number> = {};
  for (const c of new Set(loaded.map((l) => cycleOf(l.year)))) {
    const own = gapsByCycle.get(c) ?? [];
    const upTo = [...gapsByCycle].filter(([x]) => x <= c).flatMap(([, g]) => g);
    incumbency[c] = upTo.length ? ((own.length ? own.length * median(own) : 0) + G.STATEWIDE_INC_SHRINK_N * median(upTo)) / (own.length + G.STATEWIDE_INC_SHRINK_N) : 0;
  }

  const rows = new Map<string, StatewideTplRow>();
  for (const [key, group] of byStateYear) {
    const { abbr, year } = group[0];
    const inc = incumbency[cycleOf(year)] ?? 0;
    const out: StatewideTplRace[] = group.map((l) => ({ ...l.race, incumbencyPts: -l.sign * (l.race.appointed ? F.APPOINTED_INCUMBENCY_SHARE : 1) * inc || 0 }));
    const n = out.length;
    rows.set(key, {
      abbr, year, races: out.sort((a, b) => a.label.localeCompare(b.label, "en", { numeric: true })),
      margin: out.reduce((a, r) => a + r.margin, 0) / n,
      incumbencyPts: out.reduce((a, r) => a + r.incumbencyPts, 0) / n,
      rowWeight: n / (n + G.STATEWIDE_ROW_K),
    });
  }
  cache = { rows, incumbency };
  return cache;
}

/** A state's Statewide offices rows, oldest first. */
export function statewideTplRows(stateAbbr: string): StatewideTplRow[] {
  return [...load().rows.values()].filter((r) => r.abbr === stateAbbr).sort((a, b) => a.year - b.year);
}

/** The down-ballot incumbency advantage used for a year's rows (pts, by the cycle the year falls in). */
export function statewideIncumbency(year: number): number {
  return load().incumbency[cycleOf(year)] ?? 0;
}

/** Every cycle's figure, for the methodology page. */
export function statewideIncumbencyByCycle(): { cycle: number; pts: number }[] {
  return Object.entries(load().incumbency).map(([c, pts]) => ({ cycle: Number(c), pts })).sort((a, b) => a.cycle - b.cycle);
}
