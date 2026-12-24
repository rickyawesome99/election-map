import "server-only";
import { resultsPriors } from "@/lib/final2026";
import { countyColumns } from "@/lib/standard/countyTables";
import { countyRows as standardCounties, results2026CountyRounds, results2026FileRows, results2026OwnRounds, shownName, sourceDetailRows, standardRaces, standardTotals, type Row } from "@/lib/standard/tables";

// The 2026 results for Senate, governor and U.S. House seats, one row per seat, built from the
// official results in data/standard/ (races and totals of 2026; docs/data-standard.md). Every
// regular page takes its 2026 seat figures from here.
//
// Each row keeps the column names of the file these pages used to read (the saved feed,
// data-entry/results_2026_seats.csv, now read by nothing on the site), so the readers are unchanged:
//
//   votes, candidates, winner   data/standard/totals/2026.csv, the race's official count
//   sides (dem_ / rep_)         the `slot` column of those rows: by party, or by a row of
//                               data/edits/slots.csv where party alone does not say
//   seat going in, forecast     the frozen 2026 forecast (lib/final2026.ts resultsPriors)
//   earlier round of a runoff   the race's round before the runoff, in the standard
//
// dem_votes / rep_votes are the two slots' votes: a party's whole bloc where it ran several
// candidates (Louisiana's open primary). In Alaska, where a race won on first choices had two
// candidates of one party, they are the leader of each slot, and tpl_margin holds the party margin.
// party_d_votes / party_r_votes add every candidate of the party's side. Columns that existed only
// on election night (percent reporting, call time, the night model's projection) are blank or, for a
// finished count, the count itself (counted_share 1, projected_margin the margin).

const r3 = (v: number) => String(Number(v.toFixed(3)));
const PARTY_WORD: Record<string, string> = { D: "Democratic", R: "Republican", L: "Libertarian", G: "Green", I: "Independent", W: "Write-in" };
const tag = (p: string) => (p === "D" || p === "R" ? p : "I");
const surname = (n: string) => n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/"[^"]*"/g, " ").replace(/[.,]/g, "").split(/\s+/).filter((w) => w && !["jr", "sr", "ii", "iii", "iv"].includes(w)).pop() ?? "";
const sameSurname = (a: string, b: string) => { const x = surname(a).split("-"), y = surname(b).split("-"); return x.some((w) => w && y.includes(w)); };


/** Per seat, what the county rows need: the standard's race id and, in Alaska's split races, the two leaders. */
const seatKeys = new Map<string, { rid: string; split: boolean; demId: string; repId: string }>();

let cache: Record<string, string>[] | null = null;
function load(): Record<string, string>[] {
  if (cache) return cache;
  const races = new Map(standardRaces(2026).map((r) => [r.race_id, r]));
  const field = new Map<string, Row[]>();
  const ownRound = results2026OwnRounds();
  for (const t of standardTotals(2026)) {
    if (t.round !== ownRound.get(t.race_id) || !t.name_as_filed) continue;
    let list = field.get(t.race_id);
    if (!list) field.set(t.race_id, (list = []));
    list.push(t);
  }
  const source = new Map(sourceDetailRows().map((s) => [s.race_id, s]));
  const priors = new Map((["senate", "governor", "house"] as const).flatMap((o) => resultsPriors(o).races.map((p) => [`${o}|${p.id}`, p] as const)));
  // the earlier round of a race decided in a runoff, in the order the standard lists it
  const earlier = new Map<string, Row[]>();
  for (const t of standardTotals(2026)) {
    const rc = races.get(t.race_id);
    if (rc?.deciding_round !== "runoff" || t.round === "runoff" || !t.name_as_filed) continue;
    (earlier.get(t.race_id) ?? earlier.set(t.race_id, []).get(t.race_id)!).push(t);
  }

  const rows: Record<string, string>[] = [];
  for (const f of results2026FileRows()) {
    if (f.office !== "senate" && f.office !== "governor" && f.office !== "house") continue;
    const p = priors.get(`${f.office}|${f.race_id}`);
    const race = races.get(f.standard_race_id), src = source.get(f.standard_race_id);
    if (!p || !race) throw new Error(`2026 ${f.office} ${f.race_id}: ${p ? "not in data/standard" : "not a seat of the 2026 forecast"}`);
    const total = Number(race.total_votes || 0);
    const all = (field.get(f.standard_race_id) ?? []).map((t) => ({ t, votes: Number(t.votes || 0) })).sort((a, b) => b.votes - a.votes);
    const people = all.filter((x) => x.t.party !== "W");
    const slot = (s: string) => people.filter((x) => x.t.slot === s);
    const D = slot("D"), R = slot("R");
    const sum = (xs: typeof all) => xs.reduce((n, x) => n + x.votes, 0);
    const dParty = D[0] ? tag(D[0].t.party) : "", rParty = R[0] ? tag(R[0].t.party) : "";
    const contest = D[0] && R[0] ? (dParty === "D" && rParty === "D" ? "same-party-D" : dParty === "R" && rParty === "R" ? "same-party-R" : "contested")
      : D[0] ? "uncontested-D" : R[0] ? "uncontested-R" : p.forecast.contest;
    // Alaska's ranked-choice ballot, won on first choices with a party's vote split: leader against leader.
    const split = p.rcv && (D.length > 1 || R.length > 1);
    const dem = split ? D[0]?.votes ?? 0 : sum(D), rep = split ? R[0]?.votes ?? 0 : sum(R);
    const partyD = contest === "same-party-D" ? sum(D) + sum(R) : contest === "same-party-R" ? 0 : sum(D);
    const partyR = contest === "same-party-R" ? sum(D) + sum(R) : contest === "same-party-D" ? 0 : sum(R);
    seatKeys.set(`${f.office}|${f.race_id}`, { rid: f.standard_race_id, split, demId: D[0]?.t.candidate_id ?? "", repId: R[0]?.t.candidate_id ?? "" });
    const winner = all.find((x) => x.t.winner);
    const winnerParty = winner ? tag(winner.t.party) : "";
    const runoff = race.deciding_round === "runoff" && earlier.has(f.standard_race_id) ? race.date : "";
    const kind = src?.status_in_file ?? "";
    // The sitting member: the official file's own mark, or the forecast's nominee of that slot when it is the same person.
    const sitting = (x: (typeof all)[number] | undefined, prior: { name: string; incumbent: boolean }) =>
      x && (x.t.incumbent || (prior.incumbent && sameSurname(prior.name, shownName(x.t)))) ? "1" : "0";
    const label = (t: Row) => (t.party === "D" || t.party === "R" || t.party === "W" ? PARTY_WORD[t.party] : t.party_label || PARTY_WORD[t.party] || "Other");
    const partyMargin = split && total > 0 ? r3(((sum(R) - sum(D)) / total) * 100) : "";
    rows.push({
      office: f.office, race_id: f.race_id, label: p.label, state: f.state, state_name: p.stateName, special: f.special, civic_id: p.civicId == null ? "" : String(p.civicId), contest,
      // A slot nobody filled keeps the placeholder the readers know ("Republican Candidate").
      dem_name: D[0] ? shownName(D[0].t) : R[0] ? "Democratic Candidate" : "", dem_party: dParty || (R[0] ? "D" : ""), dem_incumbent: sitting(D[0], p.dem),
      rep_name: R[0] ? shownName(R[0].t) : D[0] ? "Republican Candidate" : "", rep_party: rParty || (D[0] ? "R" : ""), rep_incumbent: sitting(R[0], p.rep),
      seat_party: p.seatParty ?? "", seat_holder: p.seatHolder ?? "",
      dem_votes: String(dem), rep_votes: String(rep), other_votes: String(Math.max(0, total - dem - rep)), total_votes: String(total),
      party_d_votes: String(partyD), party_r_votes: String(partyR),
      margin: total > 0 ? r3(((rep - dem) / total) * 100) : "", feed_pct_reporting: "", counted_share: total > 0 ? "1" : "0",
      called: winner ? "1" : "0", called_at: "", winner_party: winnerParty, winner_name: winner ? shownName(winner.t) : "",
      flip: winner && p.seatParty && winnerParty !== p.seatParty ? "1" : "0",
      forecast_margin: r3(p.forecast.margin), forecast_rating: p.forecast.rating,
      // A seat filled without a count has no result to show: these two stay the forecast's.
      projected_margin: partyMargin || (total > 0 ? r3(((rep - dem) / total) * 100) : r3(p.forecast.margin)), projected_sigma: "", projected_total: String(total > 0 ? total : Math.round(p.votes)), projection_tier: "",
      county_votes: "",
      candidates: all.map((x) => `${shownName(x.t)} (${label(x.t)}) ${x.votes}`).join("; "),
      last_updated: "", fetched_at: src?.retrieved ?? "",
      source: runoff ? "runoff" : kind === "direct" ? "official" : kind === "certified" ? "ap" : "feed",
      runoff,
      first_round: runoff ? [...earlier.get(f.standard_race_id)!].sort((x, y) => Number(y.votes) - Number(x.votes)).map((t) => `${shownName(t)} (${t.party_label || PARTY_WORD[t.party] || t.party}) ${t.votes}`).join("; ") : "",
      tpl_margin: partyMargin,
    });
  }
  const order: Record<string, number> = { senate: 0, governor: 1, house: 2 };
  rows.sort((a, b) => (a.state < b.state ? -1 : a.state > b.state ? 1 : 0) || order[a.office] - order[b.office] || (a.race_id < b.race_id ? -1 : a.race_id > b.race_id ? 1 : 0));
  return (cache = rows);
}

/** One row per seat, names on the standard's spelling. A fresh copy of each row, safe to change. */
export function results2026SeatRows(): Record<string, string>[] {
  return load().map((r) => ({ ...r }));
}

let countyCache: Record<string, string>[] | null = null;

/** One row per seat and county (a House seat: per county it reaches), the official count from
 *  data/standard/county/2026.parquet, in the columns of the old data-entry/results_2026_counties.csv:
 *  office, race_id, label, state, fips, county, dem_votes, rep_votes, other_votes, total_votes,
 *  party_d_votes, party_r_votes, margin. The slots are the seat row's. */
export function results2026CountyRows(): Record<string, string>[] {
  if (countyCache) return countyCache;
  const seats = load();
  const c = countyColumns(2026);
  const out: Record<string, string>[] = [];
  if (!c) return (countyCache = out);
  const names = new Map(standardCounties().map((x) => [x.county_id, x.name]));
  type Sum = { d: number; r: number; dLead: number; rLead: number; total: number };
  const byRace = new Map<string, Map<string, Sum>>();
  const leaders = new Map([...seatKeys.values()].map((k) => [k.rid, k]));
  const countyRound = results2026CountyRounds(c);
  for (let i = 0; i < c.rows; i++) {
    const k = leaders.get(c.race_id[i]);
    if (!k || c.round[i] !== countyRound.get(c.race_id[i])) continue;
    let places = byRace.get(c.race_id[i]);
    if (!places) byRace.set(c.race_id[i], (places = new Map()));
    let s = places.get(c.place_id[i]);
    if (!s) places.set(c.place_id[i], (s = { d: 0, r: 0, dLead: 0, rLead: 0, total: 0 }));
    const v = Number(c.votes[i]) || 0;
    s.total += v;
    if (!c.candidate_id[i]) continue;
    if (c.slot[i] === "D") { s.d += v; if (c.candidate_id[i] === k.demId) s.dLead += v; }
    if (c.slot[i] === "R") { s.r += v; if (c.candidate_id[i] === k.repId) s.rLead += v; }
  }
  for (const seat of seats) {
    const k = seatKeys.get(`${seat.office}|${seat.race_id}`)!;
    const places = byRace.get(k.rid);
    if (!places) continue;
    // largest county first, as the readers have always had them
    for (const fips of [...places.keys()].sort((a, b) => places.get(b)!.total - places.get(a)!.total || (a < b ? -1 : 1))) {
      const s = places.get(fips)!;
      const dem = k.split ? s.dLead : s.d, rep = k.split ? s.rLead : s.r;
      const partyD = seat.contest === "same-party-D" ? s.d + s.r : seat.contest === "same-party-R" ? 0 : s.d;
      const partyR = seat.contest === "same-party-R" ? s.d + s.r : seat.contest === "same-party-D" ? 0 : s.r;
      out.push({
        office: seat.office, race_id: seat.race_id, label: seat.label, state: seat.state, fips, county: names.get(fips) ?? "",
        dem_votes: String(dem), rep_votes: String(rep), other_votes: String(Math.max(0, s.total - dem - rep)), total_votes: String(s.total),
        party_d_votes: String(partyD), party_r_votes: String(partyR), margin: s.total > 0 ? r3(((rep - dem) / s.total) * 100) : "",
      });
    }
  }
  return (countyCache = out);
}
