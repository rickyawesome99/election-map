import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseCsv } from "@/lib/turnout";
import type { CountyMapEntry } from "@/components/PastElectionCountyMap";

// ── 2026 results for the race pages ───────────────────────────────────────────
// The saved post-election results (data-entry/results_2026_seats.csv + results_2026_counties.csv,
// written by the hand-run `npm run results-snapshot`, see lib/resultsSnapshot.ts), shaped for a
// race page's results section (headed 2026 Election). Nothing here touches the live feed: a page shows what the
// files hold. The forecast these replaced is archived in data/forecast-final-2026/.
//
// The CSVs' dem_/rep_ columns are SLOTS and, where a party runs several candidates (Alaska's top
// four, Louisiana's open primary), the slot carries the party's whole bloc. A candidate row here
// takes the candidate's own count from the `candidates` column instead, so the shares on the page
// are each person's, and the other candidates fill "Others" or, at MIN_OWN_ROW_PCT, their own row.

/** A candidate outside the race's two slots gets their own row from this share of the vote. */
export const MIN_OWN_ROW_PCT = 5;

export type ResultParty = "D" | "R" | "I";

export type ResultCandidate = {
  name: string;
  party: ResultParty;
  /** The feed's party label for a candidate of neither major party ("Libertarian", "Forward"). */
  partyLabel?: string;
  votes: number;
  pct: number;
  winner: boolean;
  /** Which of the race's two slots the candidate holds; null for a candidate outside them. */
  slot: "dem" | "rep" | null;
  /** The final forecast's projected share for this person (data/forecast-final-2026/), when they were a projected nominee. */
  projectedPct: number | null;
  /** The seat's sitting member, as the results file flags the slot (dem_/rep_incumbent); false outside the slots. */
  incumbent?: boolean;
};

export type RaceResult2026 = {
  office: "senate" | "governor" | "house";
  raceId: string;
  stateAbbr: string;
  special: boolean;
  contest: string;
  total: number;
  /** Rows with their own line, most votes first: the slot candidates and any outside one at MIN_OWN_ROW_PCT. */
  candidates: ResultCandidate[];
  others: { votes: number; pct: number };
  called: boolean;
  winnerParty: ResultParty | null;
  /** The party holding the seat going in (the file's seat_party), and whether the winner took it from them. */
  seatParty: ResultParty | null;
  flip: boolean;
  /** The share of the expected vote counted, 0–1 (the Results page's estimate when the files were saved). */
  countedShare: number;
  /** Ranked-choice ballot (Alaska). */
  rcv: boolean;
  /** Set where a party ran several candidates and the race was won on first choices (Alaska): every Republican
   *  less every Democrat, R-positive points of all votes. The result shown is the leader over the runner-up;
   *  this is what TPL and the forecast's grade read. */
  partyMargin: number | null;
  /** The two slots' votes, R-positive points of all votes: each party's bloc where it ran several candidates. */
  slotMargin: number | null;
  /** A slot party ran several candidates, so the county figures are that party's bloc, not one person's. */
  bloc: { dem: boolean; rep: boolean };
  /** Slot candidates as the county map labels them. */
  demName: string;
  repName: string;
  demParty: ResultParty;
  repParty: ResultParty;
  counties: CountyMapEntry[];
  /** When the snapshot was fetched (ms). */
  asOf: number;
  /** Whose count the row is: a state office's own file, AP's (the certified count where the feed stopped short), or the feed's. */
  source: "official" | "ap" | "feed" | "runoff";
  /** Set when the votes above are a runoff's (Louisiana's Dec 12 House runoffs): its date and the earlier round's leading candidates, most votes first. */
  runoff?: { date: string; firstRound: { name: string; votes: number }[] };
};

const num = (v: string) => Number(v) || 0;
/** The official 2026 files report Chugach and Copper River; the site's map still draws them as Valdez-Cordova. */
const AK_FIPS_MERGE: Record<string, string> = { "02063": "02261", "02066": "02261" };
const PLACEHOLDER = /^(Democratic|Republican) Candidate$/;
const SUFFIX = new Set(["jr", "sr", "ii", "iii", "iv"]);
const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
/** The surname's parts: "Bernadette Greene-Placentia" → greene, placentia; nicknames and suffixes dropped. */
function surnames(name: string): string[] {
  const words = fold(name).replace(/"[^"]*"/g, " ").split(/\s+/).map((w) => w.replace(/[.,]/g, "")).filter((w) => w && !SUFFIX.has(w));
  return words.length ? words[words.length - 1].split("-") : [];
}
const sameSurname = (a: string, b: string) => { const sa = surnames(a), sb = surnames(b); return sa.some((x) => sb.includes(x)); };

function labelParty(label: string): { party: ResultParty; partyLabel?: string } {
  if (/^Democrat/i.test(label)) return { party: "D" };
  if (/^Republican/i.test(label)) return { party: "R" };
  if (/write-?in/i.test(label)) return { party: "I", partyLabel: "Write-in" };
  const clean = label.replace(/\/Unenrolled$/, "").replace(/^Other Party$/, "Other").replace(/ Party$/, "");
  return { party: "I", partyLabel: clean };
}

/** "Name (Party Label) 1234; …" → candidates with their own votes. */
function parseCandidates(cell: string) {
  return cell.split("; ").flatMap((part) => {
    const m = /^(.*) \(([^)]*)\) (\d+)$/.exec(part.trim());
    return m ? [{ name: m[1], ...labelParty(m[2]), votes: Number(m[3]) }] : [];
  });
}

type ArchivedRace = { office: string; id: string; dem: { name: string } | null; rep: { name: string } | null; projected: { shares: { dem: number; rep: number } } | null };

/** The archived final projection's share per nominee, by office|id. */
function projectedShares(): Map<string, { name: string; pct: number }[]> {
  const races = JSON.parse(readFileSync(join(process.cwd(), "data", "forecast-final-2026", "races.json"), "utf8")) as Record<string, ArchivedRace>;
  const out = new Map<string, { name: string; pct: number }[]>();
  for (const r of Object.values(races)) {
    if (!r.projected) continue;
    out.set(`${r.office}|${r.id}`, (["dem", "rep"] as const).flatMap((s) => (r[s] ? [{ name: r[s]!.name, pct: r.projected!.shares[s] }] : [])));
  }
  return out;
}

let cache: Map<string, RaceResult2026> | null = null;

function load(): Map<string, RaceResult2026> {
  if (cache) return cache;
  const countyRows = parseCsv(readFileSync(join(process.cwd(), "data-entry", "results_2026_counties.csv"), "utf8"));
  const countiesByRace = new Map<string, CountyMapEntry[]>();
  for (const c of countyRows) {
    const total = num(c.total_votes);
    if (!c.fips || total <= 0) continue;
    const dem = num(c.dem_votes), rep = num(c.rep_votes), pctIn = num(c.feed_pct_reporting);
    const key = `${c.office}|${c.race_id}`;
    if (!countiesByRace.has(key)) countiesByRace.set(key, []);
    countiesByRace.get(key)!.push({
      fips: c.fips,
      name: c.county,
      result: {
        demVotes: dem, repVotes: rep, totalVotes: total,
        demPct: (dem / total) * 100, repPct: (rep / total) * 100, margin: ((rep - dem) / total) * 100,
        ...(c.done !== "1" && pctIn > 0 && pctIn < 100 ? { reporting: `${Math.round(pctIn)}% in` } : {}),
      },
    });
  }

  // Every candidate's count by county (data-entry/results-2026/counties.csv), for a county where
  // someone outside the race's two slots finished first or second.
  const fieldByCounty = new Map<string, { name: string; tag: string; votes: number }[]>();
  for (const c of parseCsv(readFileSync(join(process.cwd(), "data-entry", "results-2026", "counties.csv"), "utf8"))) {
    if (c.office !== "senate" && c.office !== "governor" && c.office !== "house") continue;
    const votes = num(c.votes);
    if (!c.county_fips || votes <= 0 || c.party_simple === "W") continue;
    const key = `${c.office}|${c.race_id}|${c.county_fips}`;
    if (!fieldByCounty.has(key)) fieldByCounty.set(key, []);
    fieldByCounty.get(key)!.push({ name: c.candidate, tag: /^[A-Z]$/.test(c.party_simple) && c.party_simple !== "O" ? c.party_simple : "I", votes });
  }

  const projections = projectedShares();
  const out = new Map<string, RaceResult2026>();
  for (const r of parseCsv(readFileSync(join(process.cwd(), "data-entry", "results_2026_seats.csv"), "utf8"))) {
    const office = r.office as RaceResult2026["office"];
    const total = num(r.total_votes);
    const pool = parseCandidates(r.candidates);
    const projected = projections.get(`${office}|${r.race_id}`) ?? [];
    // By name, not slot: Louisiana's finalists and some late swaps aren't the nominees the model projected.
    const projectedPct = (name: string) => projected.find((p) => sameSurname(p.name, name))?.pct ?? null;
    const called = r.called === "1";
    const taken = new Set<number>();
    const slotRows: ResultCandidate[] = [];
    for (const slot of ["dem", "rep"] as const) {
      const name = r[`${slot}_name`], party = (r[`${slot}_party`] || (slot === "dem" ? "D" : "R")) as ResultParty;
      if (!name || PLACEHOLDER.test(name)) continue;
      let hits = pool.map((c, i) => ({ c, i })).filter(({ c, i }) => !taken.has(i) && sameSurname(c.name, name));
      if (hits.length > 1) hits = hits.filter(({ c }) => c.party === party).length ? hits.filter(({ c }) => c.party === party) : hits;
      const hit = hits.length === 1 ? hits[0] : null;
      if (hit) taken.add(hit.i);
      // No match (or no count printed): the slot's own column, which is the candidate's when the party ran one.
      const votes = hit ? hit.c.votes : num(r[`${slot}_votes`]);
      slotRows.push({ name, party, votes, pct: total > 0 ? (votes / total) * 100 : 0, winner: false, slot, projectedPct: projectedPct(name), incumbent: r[`${slot}_incumbent`] === "1" });
    }
    const outside = pool.filter((_, i) => !taken.has(i));
    const ownRows: ResultCandidate[] = outside
      .filter((c) => total > 0 && (c.votes / total) * 100 >= MIN_OWN_ROW_PCT)
      .map((c) => ({ name: c.name, party: c.party, ...(c.partyLabel ? { partyLabel: c.partyLabel } : {}), votes: c.votes, pct: (c.votes / total) * 100, winner: false, slot: null, projectedPct: projectedPct(c.name) }));
    const candidates = [...slotRows, ...ownRows].sort((a, b) => b.votes - a.votes);
    if (called && r.winner_name) {
      const w = candidates.find((c) => sameSurname(c.name, r.winner_name) && (c.party === r.winner_party || !r.winner_party));
      if (w) w.winner = true;
    }
    // An unopposed race with no count printed (Florida): the one candidate is the winner.
    if (called && candidates.length === 1) candidates[0].winner = true;
    const othVotes = Math.max(0, total - candidates.reduce((a, c) => a + c.votes, 0));
    const slotOwn = (slot: "dem" | "rep") => slotRows.find((c) => c.slot === slot)?.votes ?? 0;
    const bloc = { dem: num(r.dem_votes) > slotOwn("dem"), rep: num(r.rep_votes) > slotOwn("rep") };
    const dParty = (r.dem_party || "D") as ResultParty, rParty = (r.rep_party || "R") as ResultParty;
    // No like-for-like projection: a same-party final (the model never projected one), or a party that ran
    // several candidates (Alaska, Louisiana), where the projected share was the party's, not one person's.
    const blocParties = new Set([...(bloc.dem ? [dParty] : []), ...(bloc.rep ? [rParty] : [])]);
    for (const c of candidates) if (r.contest.startsWith("same-party") || blocParties.has(c.party)) c.projectedPct = null;
    // A county's third candidate: the best-placed one outside the two slots, kept where they beat at
    // least one slot. Their count must fit inside the county's saved "other" votes, so a county the
    // certified layer changed since the per-candidate file was written is left as it was.
    const raceCounties = countiesByRace.get(`${office}|${r.race_id}`) ?? [];
    // Alaska, a party's vote split and the race won on first choices: the seat row is the leader against the
    // runner-up (tpl_margin keeps the party vote), so each borough reads the same two candidates, not the blocs.
    const partyMargin = r.tpl_margin ? Number(r.tpl_margin) : null;
    if (partyMargin != null) {
      const merged = new Map<string, { dem: number; rep: number }>();
      for (const [k, field] of fieldByCounty) {
        const [o, id, fips] = k.split("|");
        if (o !== office || id !== r.race_id) continue;
        const site = AK_FIPS_MERGE[fips] ?? fips, m = merged.get(site) ?? { dem: 0, rep: 0 };
        for (const x of field) { if (sameSurname(x.name, r.dem_name) && x.tag === dParty) m.dem += x.votes; else if (sameSurname(x.name, r.rep_name) && x.tag === rParty) m.rep += x.votes; }
        merged.set(site, m);
      }
      for (const c of raceCounties) {
        const own = merged.get(c.fips), res = c.result;
        if (!own || own.dem + own.rep > res.totalVotes) continue;
        Object.assign(res, { demVotes: own.dem, repVotes: own.rep, demPct: (own.dem / res.totalVotes) * 100, repPct: (own.rep / res.totalVotes) * 100, margin: ((own.rep - own.dem) / res.totalVotes) * 100 });
      }
    }
    if (!r.contest.startsWith("same-party")) for (const c of raceCounties) {
      const res = c.result;
      const outsiders = (fieldByCounty.get(`${office}|${r.race_id}|${c.fips}`) ?? [])
        .filter((x) => !sameSurname(x.name, r.dem_name) && !sameSurname(x.name, r.rep_name) && !(bloc.dem && x.tag === dParty) && !(bloc.rep && x.tag === rParty))
        .sort((a, b) => b.votes - a.votes);
      const top = outsiders[0];
      if (!top || top.votes <= Math.min(res.demVotes, res.repVotes) || top.votes > res.totalVotes - res.demVotes - res.repVotes) continue;
      res.third = { name: top.name, tag: top.tag, votes: top.votes, pct: (top.votes / res.totalVotes) * 100 };
    }
    out.set(`${office}|${r.race_id}`, {
      office, raceId: r.race_id, stateAbbr: r.state, special: r.special === "1", contest: r.contest, total,
      rcv: r.state === "AK",
      partyMargin,
      slotMargin: total > 0 ? ((num(r.rep_votes) - num(r.dem_votes)) / total) * 100 : null,
      candidates,
      others: { votes: othVotes, pct: total > 0 ? (othVotes / total) * 100 : 0 },
      called,
      winnerParty: (r.winner_party || null) as ResultParty | null,
      seatParty: (r.seat_party || null) as ResultParty | null,
      flip: r.flip === "1",
      countedShare: num(r.counted_share),
      bloc,
      demName: bloc.dem ? `${dParty === "R" ? "Republican" : "Democratic"} candidates` : r.dem_name,
      repName: bloc.rep ? `${rParty === "D" ? "Democratic" : "Republican"} candidates` : r.rep_name,
      demParty: dParty, repParty: rParty,
      counties: countiesByRace.get(`${office}|${r.race_id}`) ?? [],
      asOf: Date.parse(r.fetched_at) || 0,
      source: r.source === "official" || r.source === "ap" || r.source === "runoff" ? r.source : "feed",
      runoff: r.runoff ? { date: r.runoff, firstRound: (r.first_round ?? "").split(";").map((c) => /^(.*) \([^()]*\) (\d+)$/.exec(c.trim())).filter((m): m is RegExpExecArray => !!m).map((m) => ({ name: m[1], votes: Number(m[2]) })) } : undefined,
    });
  }
  cache = out;
  return out;
}

/** The saved 2026 result for a race page; raceId is the forecast id ("GA", "TX-2", "3909"). */
export function raceResult2026(office: RaceResult2026["office"], raceId: string): RaceResult2026 | null {
  return load().get(`${office}|${raceId}`) ?? null;
}

/** The candidate who finished second where that is neither of the race's two slots (a third party, or
 *  Louisiana's second Democrat), with the leader's lead over them in points of all votes, R-positive
 *  by the leader's slot. Null where the slots finished first and second. */
export function secondOutside(res: RaceResult2026 | null | undefined): { name: string; party: ResultParty; partyLabel?: string; votes: number; pct: number; lead: number } | null {
  if (!res || res.total <= 0) return null;
  const [first, second] = res.candidates;
  if (!first || first.slot == null || !second || second.slot != null) return null;
  return { name: second.name, party: second.party, partyLabel: second.partyLabel, votes: second.votes, pct: second.pct, lead: ((first.slot === "rep" ? 1 : -1) * (first.votes - second.votes) * 100) / res.total };
}

/** One 2026 race's count in one county, for the county page's Past Race Results. */
export type CountyRace2026 = {
  office: RaceResult2026["office"];
  raceId: string;
  /** The district label for House ("OH-13"). */
  label: string;
  special: boolean;
  contest: string;
  demName: string;
  repName: string;
  demParty: ResultParty;
  repParty: ResultParty;
  /** The two slots' votes (each party's bloc where it ran several). */
  demVotes: number;
  repVotes: number;
  /** Votes by party, every candidate of the party summed (a same-party House final counts both for that party). */
  partyD: number;
  partyR: number;
  total: number;
};

let countyCache: Map<string, CountyRace2026[]> | null = null;

/** Every saved 2026 Senate, governor and House count in a county (House: one entry per district piece). */
export function countyRaces2026(fips: string): CountyRace2026[] {
  if (!countyCache) {
    const races = load();
    const seats = new Map(parseCsv(readFileSync(join(process.cwd(), "data-entry", "results_2026_seats.csv"), "utf8")).map((r) => [`${r.office}|${r.race_id}`, r]));
    countyCache = new Map();
    for (const c of parseCsv(readFileSync(join(process.cwd(), "data-entry", "results_2026_counties.csv"), "utf8"))) {
      const key = `${c.office}|${c.race_id}`;
      const race = races.get(key), seat = seats.get(key);
      if (!c.fips || !race || !seat || num(c.total_votes) <= 0) continue;
      if (!countyCache.has(c.fips)) countyCache.set(c.fips, []);
      countyCache.get(c.fips)!.push({
        office: race.office, raceId: race.raceId, label: c.label, special: seat.special === "1", contest: race.contest,
        demName: race.demName, repName: race.repName, demParty: race.demParty, repParty: race.repParty,
        demVotes: num(c.dem_votes), repVotes: num(c.rep_votes),
        partyD: num(c.party_d_votes), partyR: num(c.party_r_votes), total: num(c.total_votes),
      });
    }
  }
  return countyCache.get(fips) ?? [];
}
