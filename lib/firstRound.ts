import "server-only";
import { countyColumns, countyFirstRoundCandidateRows, countyFirstRoundRows } from "@/lib/standard/countyTables";
import { districtCarriedRows, districtColumns } from "@/lib/standard/districtTables";
import { countyRows, type Row } from "@/lib/standard/tables";

// The round before a runoff, for the past-election pages' "First round" view: Georgia's and
// Mississippi's November general, Louisiana's all-party primary. The site counts those races on
// their runoff everywhere else. Ranked-choice races (Alaska, Maine's 2nd District) are here too: their first
// choices, every candidate; the site shows the final round, and TPL reads the first-choice party vote. The figures are built by
// scripts/build-first-round-results.py (data/firstRoundResults.json, which the standard build reads); keys are lib/pastElections.ts DECIDED_ON's
// ("senate-GA-2020-special", "house-LA-05-2026").

/** D, R, L(ibertarian), G(reen), I(ndependent), N (no party), W (write-ins), O (other). */
export type FirstRoundParty = "D" | "R" | "L" | "G" | "I" | "N" | "W" | "O";

export interface FirstRound {
  office: "senate" | "governor" | "house";
  state: string;
  year: number;
  /** ISO date of the round. */
  date: string;
  /** "General election", "Special general election", "All-party primary". */
  label: string;
  /** Set when a runoff followed. */
  runoffDate?: string;
  /** Ranked-choice races: "rcv" went to a tabulation (the page's other view is the final round), "majority"
   *  was won on first choices (the other view is the leader against the runner-up). Absent for a runoff. */
  mode?: "rcv" | "majority";
  source: string;
  /** Most votes first; every row's `votes` array below follows this order. */
  candidates: { name: string; party: FirstRoundParty; votes: number }[];
  total: number;
  counties: { fips: string; name: string; votes: number[]; total: number }[];
  /** Statewide races: by congressional district. `est` = share of the district's votes from divided counties. */
  districts?: { district: number; votes: number[]; total: number; est: number }[];
  districtNote?: string;
}

// Read from data/standard/: the list of first counts and their candidates (county/first_rounds.csv,
// county/first_round_candidates.csv), the county rows (county/{year}.parquet) and the district rows
// (district/{year}.parquet, source first_rounds). `npm run standard:verify-ts` compares the result with
// data/firstRoundResults.json.
let cache: Record<string, FirstRound> | null = null;

function build(): Record<string, FirstRound> {
  const out: Record<string, FirstRound> = {};
  const candidates = new Map<string, Row[]>();
  for (const c of countyFirstRoundCandidateRows()) (candidates.get(c.old_key) ?? candidates.set(c.old_key, []).get(c.old_key)!).push(c);
  const countyName = new Map(countyRows().map((c) => [c.county_id, c.name]));
  const carried = new Map(districtCarriedRows("first_rounds").map((r) => [`${r.race_id}|${r.round}|${r.place_id}|${r.field}`, r.on_file]));
  for (const f of countyFirstRoundRows()) {
    const list = [...(candidates.get(f.old_key) ?? [])].sort((x, y) => Number(x.position) - Number(y.position));
    const at = new Map(list.map((c, i) => [c.candidate, i]));
    const [year, state, office] = f.race_id.split("-");
    // every place's votes in the candidates' order, and its total (the candidates and the votes for anyone else)
    const gather = (c: { rows: number; race_id: string[]; round: string[]; place_id: string[]; candidate: string[]; votes: ArrayLike<number>; source?: string[] } | null, source?: string) => {
      const places = new Map<string, { votes: number[]; total: number }>();
      if (!c) return places;
      for (let i = 0; i < c.rows; i++) {
        if (c.race_id[i] !== f.race_id || c.round[i] !== f.round || (source && c.source![i] !== source)) continue;
        const p = places.get(c.place_id[i]) ?? places.set(c.place_id[i], { votes: list.map(() => 0), total: 0 }).get(c.place_id[i])!;
        // the county rows' "Write-in" is the list's "Write-ins" (Alaska 2026, built from the state's precinct table, build 192)
        const k = at.get(c.candidate[i]) ?? (c.candidate[i] === "Write-in" ? at.get("Write-ins") : undefined);
        if (k !== undefined) p.votes[k] += c.votes[i];
        p.total += c.votes[i];
      }
      return places;
    };
    const fr: FirstRound = {
      office: office as FirstRound["office"], state, year: Number(year), date: f.date, label: f.label,
      ...(f.runoff_date ? { runoffDate: f.runoff_date } : {}), ...(f.mode ? { mode: f.mode as FirstRound["mode"] } : {}), source: f.source,
      candidates: list.map((c) => ({ name: c.name, party: c.party as FirstRoundParty, votes: Number(c.votes) })),
      total: list.reduce((s, c) => s + Number(c.votes), 0),
      counties: [...gather(countyColumns(Number(year)))].map(([fips, v]) => ({ fips, name: countyName.get(fips) ?? "", ...v }))
        .sort((x, y) => (x.name < y.name ? -1 : x.name > y.name ? 1 : x.fips < y.fips ? -1 : 1)),
    };
    const districts = [...gather(districtColumns(Number(year)), "first_rounds")];
    if (districts.length) {
      fr.districts = districts.map(([place, v]) => ({ district: Number(place.split("-")[2]), ...v, est: Number(carried.get(`${f.race_id}|${f.round}|${place}|est`) ?? 0) })).sort((x, y) => x.district - y.district);
      const note = carried.get(`${f.race_id}|${f.round}||districtNote`);
      if (note !== undefined) fr.districtNote = note;
    }
    out[f.old_key] = fr;
  }
  return out;
}

/** Every first count on file, by its key. */
export const firstRounds = (): Record<string, FirstRound> => (cache ??= build());

export function firstRoundFor(key: string): FirstRound | null {
  return firstRounds()[key] ?? null;
}
