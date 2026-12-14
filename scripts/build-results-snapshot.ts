// The 2026 results snapshot behind the post-election analysis (/overview): every Senate, governor and House race's
// current count, by seat and by county, read fresh from civicAPI and run through the same steps as
// the Results page (normalizeRace → night fit → needle), so the figures are the ones /enight shows.
//
//   npm run results-snapshot
//
// Writes data-entry/results_2026_seats.csv and data-entry/results_2026_counties.csv (R-positive
// margins in points of all votes). dem_/rep_ votes are the race's two slots, as on the Results page:
// a multi-field race's are party blocs (AK and ME first choices, the Louisiana jungle), and in a
// same-party contest both are one party's. Sum party_d_votes / party_r_votes for a popular vote;
// `candidates` has everyone. feed_pct_reporting is the percent the needle reads, which is held at the
// feed's old figure until votes arrive (lib/resultsFeed.ts heldPct), so a held row isn't what the feed sent. In the
// county file blank votes mean the feed sent no row for that county, 0 means it sent a zero, and
// blank forecast columns mark a row the feed sent that the county projection lacks.
//
// The feed can go backward: on Nov 5 it re-served Indiana's races at older counts (IN-03 199,872 at
// R+9.8, matching AP, to 152,963 at D+18.0, with the race called R). A race more than HOLD_DROP below
// the saved file keeps the newest archived payload at the saved total (source = held) and is named in
// the log. Review those: a real correction is taken with --accept IN-03,FL-08 (race labels). The all-time
// high is no guide, since the feed's New York races once ran at exactly three times the real count.
//
// The feed stopped on 2026-11-28, before most states certified. data-entry/results_2026_certified.json
// (scripts/build-results-certified.py) holds the certified counts, a state office's own file where we
// read one and AP's elsewhere, and is laid over each payload before it is read: source = official or
// ap on a row it changed. --no-certified leaves the feed as it is.
//
// A race that keeps failing falls back to the local intake's copy (data-entry/results-live/), and
// is named in the log; with no copy either, nothing is written.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { resultsPriors } from "@/lib/final2026"; // the election-day priors, frozen
import { CIVIC_BASE, normalizeRace, partyOf, type RawCandidate } from "@/lib/resultsFeed";
import { nightObservations, partyVotes, projectRace } from "@/lib/resultsNeedle";
import { fitNight } from "@/lib/resultsNight";
import { parseCsv } from "@/lib/turnout";
import { RESULTS_OFFICES, type LiveRace, type RacePrior, type ResultsOffice } from "@/lib/resultsTypes";

const CONCURRENCY = 8;
const ROUNDS = 4;
const AUDIT_GAP = 0.005;
const HOLD_DROP = 0.005;

const UA = { "User-Agent": "election-map-snapshot/1.0 (+https://github.com/rickyawesome99/election-map)", Accept: "application/json" };
const SEATS_FILE = join(process.cwd(), "data-entry", "results_2026_seats.csv");
const COUNTIES_FILE = join(process.cwd(), "data-entry", "results_2026_counties.csv");

const SEAT_COLUMNS = [
  "office", "race_id", "label", "state", "state_name", "special", "civic_id", "contest",
  "dem_name", "dem_party", "dem_incumbent", "rep_name", "rep_party", "rep_incumbent", "seat_party", "seat_holder",
  "dem_votes", "rep_votes", "other_votes", "total_votes", "party_d_votes", "party_r_votes", "margin", "feed_pct_reporting", "counted_share",
  "called", "called_at", "winner_party", "winner_name", "flip",
  "forecast_margin", "forecast_rating", "projected_margin", "projected_sigma", "projected_total", "projection_tier",
  "county_votes", "candidates", "last_updated", "fetched_at", "source", "runoff", "first_round", "tpl_margin",
] as const;
const COUNTY_COLUMNS = [
  "office", "race_id", "label", "state", "fips", "county", "region_type", "feed_pct_reporting",
  "dem_votes", "rep_votes", "other_votes", "total_votes", "party_d_votes", "party_r_votes", "margin",
  "expected_votes", "forecast_margin", "projected_margin", "projected_total", "done",
] as const;

const cell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csv = (columns: readonly string[], rows: Record<string, unknown>[]) =>
  [columns.join(","), ...rows.map((r) => columns.map((c) => cell(r[c])).join(","))].join("\n") + "\n";
const round = (v: number | null | undefined, d = 3) => (v == null || !Number.isFinite(v) ? "" : Number(v.toFixed(d)));
const marginOf = (dem: number, rep: number, total: number) => (total > 0 ? ((rep - dem) / total) * 100 : null);

async function fetchRaw(civicId: number): Promise<unknown> {
  const res = await fetch(`${CIVIC_BASE}race/${civicId}`, { headers: UA, signal: AbortSignal.timeout(90_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** Every race's full payload: rounds of bounded fetches over whatever is still missing. */
async function fetchAll(priors: RacePrior[]): Promise<Map<number, { raw: unknown; at: number }>> {
  const got = new Map<number, { raw: unknown; at: number }>();
  let todo = priors.filter((p) => p.civicId);
  for (let round = 1; round <= ROUNDS && todo.length; round++) {
    let i = 0, last = "";
    const worker = async () => {
      while (i < todo.length) {
        const p = todo[i++];
        try { got.set(p.civicId!, { raw: await fetchRaw(p.civicId!), at: Date.now() }); }
        catch (e) { last = `${p.office} ${p.id}: ${(e as Error).message}`; }
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    todo = todo.filter((p) => !got.has(p.civicId!));
    console.log(`  round ${round}: ${got.size} fetched, ${todo.length} left${last ? ` (last error: ${last})` : ""}`);
    if (todo.length && round < ROUNDS) await new Promise((r) => setTimeout(r, 5000 * round));
  }
  // The local intake's copy, for a race the feed will not serve.
  const missing: string[] = [];
  for (const p of todo) {
    const local = join(process.cwd(), "data-entry", "results-live", `${p.civicId}.json`);
    if (!existsSync(local)) { missing.push(`${p.office} ${p.id}`); continue; }
    got.set(p.civicId!, { raw: JSON.parse(readFileSync(local, "utf8")), at: Date.now() });
    console.warn(`  ${p.office} ${p.id}: feed failed, using the local intake's copy`);
  }
  if (missing.length) throw new Error(`no data for ${missing.length} races (${missing.slice(0, 8).join(", ")}…); nothing written`);
  return got;
}

type Payload = { raw: unknown; at: number };

/** Races that fell more than HOLD_DROP below the saved file, each with the newest archived payload at
 *  its saved total. A race the archive has no such payload for stays on the feed, with a warning. */
function holdBackDrops(all: RacePrior[], raw: Map<number, Payload>): Map<number, Payload> {
  const held = new Map<number, Payload>();
  if (!existsSync(SEATS_FILE)) return held;
  const flag = process.argv.indexOf("--accept");
  const accepted = new Set(flag > 0 ? process.argv[flag + 1].split(",") : []);
  // Only rows saved from the feed are a guide to the feed: a certified row's total is not the feed's.
  const saved = new Map(parseCsv(readFileSync(SEATS_FILE, "utf8")).filter((r) => r.source === "feed" || r.source === "held").map((r) => [Number(r.civic_id), Number(r.total_votes)]));
  const waiting = new Map<number, { prior: RacePrior; total: number }>();
  for (const prior of all) {
    const hit = prior.civicId ? raw.get(prior.civicId) : undefined, total = saved.get(prior.civicId ?? 0);
    if (!hit || !total) continue;
    const now = normalizeRace(prior, hit.raw as never, hit.at).total;
    if (total - now <= HOLD_DROP * total) continue;
    if (accepted.has(prior.label)) { console.warn(`  ${prior.label}: ${total} → ${now} accepted as a correction`); continue; }
    waiting.set(prior.civicId!, { prior, total });
  }
  if (!waiting.size) return held;
  const archive = join(process.cwd(), "data-entry", "results-archive");
  const files = existsSync(archive) ? readdirSync(archive).filter((d) => d.startsWith("2026-11-03")).flatMap((d) => readdirSync(join(archive, d)).filter((f) => f.endsWith(".json.gz")).map((f) => ({ f, path: join(archive, d, f) }))) : [];
  files.sort((a, b) => b.f.localeCompare(a.f));
  for (const { path } of files) {
    if (held.size === waiting.size) break;
    const snap = JSON.parse(gunzipSync(readFileSync(path)).toString()) as { fetchedAt: string; races: Record<string, unknown> };
    const at = Date.parse(snap.fetchedAt);
    for (const [id, { prior, total }] of waiting) {
      if (held.has(id) || !snap.races[id]) continue;
      if (normalizeRace(prior, snap.races[id] as never, at).total === total) held.set(id, { raw: snap.races[id], at });
    }
  }
  for (const [id, { prior, total }] of waiting) {
    const now = normalizeRace(prior, raw.get(id)!.raw as never, raw.get(id)!.at).total;
    if (held.has(id)) console.warn(`  HELD ${prior.office} ${prior.label}: feed fell ${total.toLocaleString("en-US")} → ${now.toLocaleString("en-US")}; kept the ${new Date(held.get(id)!.at).toISOString()} payload`);
    else console.warn(`  NOT HELD ${prior.office} ${prior.label}: feed fell ${total.toLocaleString("en-US")} → ${now.toLocaleString("en-US")}, and no archived payload has the saved total`);
  }
  return held;
}

// ---------------------------------------------------------------- certified counts over the feed

type CertCand = { name: string; party: string; votes: number; write_in: boolean };
type CertRace = { kind: "official" | "ap"; source: string; candidates: CertCand[]; counties: Record<string, { name: string; candidates: CertCand[] }> | null; total: number };
type FeedRegion = { name?: string; type?: string; fips?: string; percent_reporting?: number | null; candidates?: RawCandidate[] };
type FeedRace = { candidates?: RawCandidate[]; region_results?: Record<string, FeedRegion | null> | null; [k: string]: unknown };

const CERTIFIED_FILE = join(process.cwd(), "data-entry", "results_2026_certified.json");
const votesOf = (c: RawCandidate) => (typeof c.votes === "number" ? c.votes : Number(String(c.votes ?? 0).replace(/,/g, "")) || 0);
const isWriteIn = (c: RawCandidate) => /write-?ins?\b|scatter/i.test(c.name ?? "") || c.party === "Write-In";
/** A candidate's surname, as the feed, AP and the state files each spell the name. */
const surname = (n: string) => n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’`]/g, "'").split(/\s+and\s+|\s*\/\s*/i)[0].replace(/"[^"]*"|\([^)]*\)/g, " ").trim().toLowerCase().replace(/[.,']/g, "").replace(/\s+(jr|sr|ii|iii|iv)$/i, "").split(/\s+/).pop() ?? "";
const sameSurname = (a: string, b: string) => !!a && !!b && (a === b || a.endsWith(`-${b}`) || b.endsWith(`-${a}`));
const placeKey = (n: string) => n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+(county|parish|city|borough|census area|municipality)$/i, "").replace(/[^a-z0-9]/g, "");

/** One list of candidates with the certified counts in. A state file replaces the feed's list (the
 *  feed's spelling, winner and incumbent flags are kept where the surname and party match). AP's named
 *  candidates take AP's count, and its write-in total takes the place of the feed's write-ins when AP
 *  has one; whatever else the feed lists stays. */
function certify(feed: RawCandidate[], cert: CertCand[], kind: CertRace["kind"], spelling?: RawCandidate[]): RawCandidate[] {
  const pool = spelling ?? feed, used = new Set<RawCandidate>();
  const match = (c: CertCand, from: RawCandidate[]) => {
    if (c.write_in) return undefined;
    const named = from.filter((f) => !used.has(f) && !isWriteIn(f) && sameSurname(surname(f.name ?? ""), surname(c.name)));
    const hit = named.find((f) => partyOf(f.party) === partyOf(c.party)) ?? (named.length === 1 ? named[0] : undefined);
    if (hit) used.add(hit);
    return hit;
  };
  let out: RawCandidate[];
  if (kind === "official") {
    out = cert.map((c) => { const m = match(c, pool); return { name: m?.name ?? c.name, party: m?.party ?? c.party, votes: c.votes, winner: m?.winner, incumbent: m?.incumbent }; });
  } else {
    const apWriteIns = cert.filter((c) => c.write_in).reduce((a, c) => a + c.votes, 0);
    out = feed.filter((f) => !(apWriteIns > 0 && isWriteIn(f))).map((f) => ({ ...f }));
    for (const c of cert) {
      if (c.write_in) continue;
      const m = match(c, out);
      if (m) m.votes = c.votes;
      else { const sp = spelling ? match(c, spelling) : undefined; out.push({ name: sp?.name ?? c.name, party: sp?.party ?? c.party, votes: c.votes, winner: sp?.winner, incumbent: sp?.incumbent }); }
    }
    if (apWriteIns > 0) out.push({ name: "Write-in", party: "Nonpartisan", votes: apWriteIns });
  }
  const total = out.reduce((a, c) => a + votesOf(c), 0);
  return out.map((c) => ({ ...c, percent: total > 0 ? Math.round((votesOf(c) / total) * 1e4) / 100 : 0 }));
}

/** The payload with a race's certified counts laid over it; `changed` when any count moved. */
function applyCertified(raw: FeedRace, cert: CertRace | undefined): { raw: FeedRace; changed: boolean } {
  if (!cert) return { raw, changed: false };
  const feed = raw.candidates ?? [];
  const candidates = certify(feed, cert.candidates, cert.kind);
  let regions = raw.region_results ?? null;
  if (cert.counties) {
    // The feed's region for a certified county: by FIPS, else by name (it sends Virginia's cities without one).
    const feedRegions = Object.values(raw.region_results ?? {}).filter((r): r is FeedRegion => !!r);
    const byFips = new Map(feedRegions.filter((r) => r.fips).map((r) => [r.fips!, r]));
    const byName = new Map<string, FeedRegion[]>();
    for (const r of feedRegions) if (!r.fips) byName.set(placeKey(r.name ?? ""), [...(byName.get(placeKey(r.name ?? "")) ?? []), r]);
    regions = Object.fromEntries(Object.entries(cert.counties).map(([fips, c]) => {
      const named = byName.get(placeKey(c.name)) ?? [], city = fips.startsWith("51") && Number(fips.slice(2)) >= 500;
      const old = byFips.get(fips) ?? named.find((r) => (r.type === "City") === city) ?? (named.length === 1 ? named[0] : undefined);
      return [fips, { name: old?.name ?? c.name, type: old?.type ?? "County", fips, percent_reporting: 100, candidates: certify(old?.candidates ?? [], c.candidates, cert.kind, candidates) }];
    }));
  }
  const sig = (cs: RawCandidate[] | undefined) => (cs ?? []).map(votesOf).filter((v) => v > 0).sort((a, b) => a - b).join(",");
  const regionVotes = (rs: FeedRace["region_results"]) => Object.values(rs ?? {}).reduce((a, r) => a + (r?.candidates ?? []).reduce((x, c) => x + votesOf(c), 0), 0);
  const changed = sig(feed) !== sig(candidates) || regionVotes(raw.region_results) !== regionVotes(regions);
  return { raw: { ...raw, candidates, region_results: regions }, changed };
}

/** Louisiana's two House seats that went to the Dec 12 runoff. A race decided in a runoff is counted on the
 *  runoff everywhere (user decision 2026-12-13): the row's votes, candidates, parish rows, call and winner are the
 *  runoff's, read from data-entry/results_2026_runoffs.csv (Secretary of State, voterportal.sos.la.gov, by parish;
 *  unofficial when read 2026-12-13: LA-05 Firment 83,499, Moore 60,718; LA-06 Miguez 80,132, Banks 62,091).
 *  The November all-party round's candidate list is kept in the `first_round` column, and the past-election page
 *  shows that round in full (scripts/build-first-round-results.py). */
const RUNOFFS: Record<string, { dem: string; rep: string; winner: "D" | "R"; at: string }> = {
  "house|2205": { dem: "Pat Moore", rep: "Gabe Firment", winner: "R", at: "2026-12-12" },
  "house|2206": { dem: "Chauna Banks", rep: "Blake Miguez", winner: "R", at: "2026-12-12" },
};
const RUNOFFS_FILE = join(process.cwd(), "data-entry", "results_2026_runoffs.csv");

/** The live race rewritten as its runoff; `firstRound` is the earlier round's candidate list as the seats file prints it. */
function asRunoff(key: string, live: LiveRace): { live: LiveRace; firstRound: string } | null {
  const r = RUNOFFS[key];
  if (!r) return null;
  const [office, id] = key.split("|");
  const rows = parseCsv(readFileSync(RUNOFFS_FILE, "utf8")).filter((x) => x.office === office && x.race_id === id);
  if (!rows.length) throw new Error(`${key}: no runoff rows in ${RUNOFFS_FILE}`);
  const counties = rows.map((x) => ({ fips: x.fips, name: x.county, pct: 100, type: "Parish", dem: Number(x.dem_votes), rep: Number(x.rep_votes), oth: 0, total: Number(x.dem_votes) + Number(x.rep_votes) }));
  const dem = counties.reduce((a, c) => a + c.dem, 0), rep = counties.reduce((a, c) => a + c.rep, 0), total = dem + rep;
  const cand = (name: string, party: string, votes: number, won: boolean) => ({ name, party, votes, percent: (votes / total) * 100, winner: won, incumbent: false });
  const candidates = [cand(r.dem, "Democratic", dem, r.winner === "D"), cand(r.rep, "Republican", rep, r.winner === "R")].sort((a, b) => b.votes - a.votes);
  return {
    live: { ...live, percentReporting: 100, called: true, calledAt: r.at, winner: r.winner, dem, rep, oth: 0, total, candidates, counties },
    firstRound: live.candidates.map((c) => `${c.name} (${c.party}) ${c.votes}`).join("; "),
  };
}

/** Alaska ranked-choice races that went to a tabulation: the seat row carries the FINAL round (site rule), which
 *  the feed never sends (it stays on first choices). dem / rep are the slots' final-round votes; exhausted ballots
 *  drop out of the total. County rows stay first-choice: the Division prints no rounds by county.
 *  Source: Division of Elections RCV Detailed Report, https://www.elections.alaska.gov/enr/26GENR/results/RCV-USRep.pdf
 *  (marked "Official results" when read 2026-11-28; the unofficial 2026-11-18 run had 140,346 to 132,961). Senate and governor were
 *  won on first choices, so they need no entry. */
const RCV_FINAL_ROUND: Record<string, { dem: number; rep: number; candidates: string }> = {
  "house|0201": { dem: 133044, rep: 140412, candidates: "Nick Begich III (Republican) 140412; Bill Hill (Nonpartisan) 133044" },
};

async function main() {
  const priors = Object.fromEntries(RESULTS_OFFICES.map((o) => [o, resultsPriors(o).races])) as Record<ResultsOffice, RacePrior[]>;
  const all = RESULTS_OFFICES.flatMap((o) => priors[o]);
  const unmapped = all.filter((p) => !p.civicId);
  if (unmapped.length) console.warn(`  no civicAPI id: ${unmapped.map((p) => p.id).join(", ")}`);
  console.log(`Fetching ${all.length} races from civicAPI…`);
  const raw = await fetchAll(all);
  const held = holdBackDrops(all, raw);
  const certified: Record<string, CertRace> = process.argv.includes("--no-certified") || !existsSync(CERTIFIED_FILE) ? {} : JSON.parse(readFileSync(CERTIFIED_FILE, "utf8")).races;
  const certifiedBy = new Map<string, CertRace["kind"]>();

  const firstRounds = new Map<string, string>();
  // As the Results page: test payloads read as nothing in; the night fit is over every race at once.
  const pairs = all.map((prior) => {
    const fed = prior.civicId ? held.get(prior.civicId) ?? raw.get(prior.civicId) : undefined;
    const key = `${prior.office}|${prior.id}`;
    const laid = fed ? applyCertified(fed.raw as FeedRace, certified[key]) : null;
    if (laid?.changed) certifiedBy.set(key, certified[key].kind);
    const hit = fed && laid ? { raw: laid.raw, at: fed.at } : undefined;
    const live: LiveRace | null = hit ? normalizeRace(prior, hit.raw as never, hit.at) : null;
    // A held race keeps any call the feed has made since.
    const latest = prior.civicId && held.has(prior.civicId) ? normalizeRace(prior, raw.get(prior.civicId)!.raw as never) : null;
    if (live && latest?.called && !live.called) { live.called = true; live.calledAt = latest.calledAt; live.winner = latest.winner; }
    const ran = live && !live.testData ? asRunoff(key, live) : null;
    if (ran) firstRounds.set(key, ran.firstRound);
    return { prior, live: ran ? ran.live : live?.testData ? null : live };
  });
  const fit = fitNight(pairs.flatMap(({ prior, live }) => nightObservations(prior, live)));

  const seats: Record<string, unknown>[] = [];
  const counties: Record<string, unknown>[] = [];
  const gaps: string[] = [];
  const order = (o: ResultsOffice) => (o === "senate" ? 0 : o === "governor" ? 1 : 2);
  pairs.sort((a, b) => a.prior.state.localeCompare(b.prior.state) || order(a.prior.office) - order(b.prior.office) || a.prior.id.localeCompare(b.prior.id, "en", { numeric: true }));
  for (const { prior, live } of pairs) {
    const proj = projectRace(prior, live, undefined, fit);
    const won = proj.locked ? proj.winner : null;
    const liveCounties = live?.counties ?? [];
    const countyVotes = liveCounties.reduce((a, c) => a + c.total, 0);
    if (live && live.total > 0 && Math.abs(countyVotes - live.total) > AUDIT_GAP * live.total) {
      gaps.push(`${prior.office} ${prior.label}: race ${live.total.toLocaleString("en-US")}, counties ${countyVotes.toLocaleString("en-US")} (${liveCounties.length} rows)`);
    }
    seats.push({
      office: prior.office, race_id: prior.id, label: prior.label, state: prior.state, state_name: prior.stateName, special: prior.special ? 1 : 0, civic_id: prior.civicId, contest: prior.forecast.contest,
      dem_name: prior.dem.name, dem_party: prior.dem.party, dem_incumbent: prior.dem.incumbent ? 1 : 0, rep_name: prior.rep.name, rep_party: prior.rep.party, rep_incumbent: prior.rep.incumbent ? 1 : 0, seat_party: prior.seatParty, seat_holder: prior.seatHolder,
      dem_votes: live?.dem ?? 0, rep_votes: live?.rep ?? 0, other_votes: live?.oth ?? 0, total_votes: live?.total ?? 0, party_d_votes: live ? partyVotes(prior, live).dem : 0, party_r_votes: live ? partyVotes(prior, live).rep : 0, margin: round(marginOf(live?.dem ?? 0, live?.rep ?? 0, live?.total ?? 0)), feed_pct_reporting: live ? round(live.percentReporting, 2) : "", counted_share: round(proj.countedShare, 4),
      called: proj.locked ? 1 : 0, called_at: live?.calledAt, winner_party: won, winner_name: live?.candidates.find((c) => c.winner)?.name, flip: won && prior.seatParty && won !== prior.seatParty ? 1 : 0,
      forecast_margin: round(prior.forecast.margin), forecast_rating: prior.forecast.rating, projected_margin: round(proj.margin), projected_sigma: round(proj.sigma), projected_total: proj.projectedTotal, projection_tier: proj.tier,
      county_votes: live?.counties ? countyVotes : "", candidates: live?.candidates.map((c) => `${c.name} (${c.party}) ${c.votes}`).join("; "), last_updated: live?.lastUpdated, fetched_at: live ? new Date(live.fetchedAt).toISOString() : "", source: certifiedBy.get(`${prior.office}|${prior.id}`) ?? (prior.civicId && held.has(prior.civicId) ? "held" : "feed"),
    });
    if (live?.candidates.some((c) => c.winner) === false && proj.locked) console.warn(`  ${prior.label}: called, but no candidate carries the winner flag`);

    const runoff = RUNOFFS[`${prior.office}|${prior.id}`];
    if (runoff && live) {
      Object.assign(seats[seats.length - 1], {
        dem_name: runoff.dem, rep_name: runoff.rep, dem_incumbent: 0, rep_incumbent: 0, called: 1, called_at: runoff.at, winner_party: runoff.winner,
        winner_name: runoff.winner === "D" ? runoff.dem : runoff.rep, flip: prior.seatParty && runoff.winner !== prior.seatParty ? 1 : 0,
        // The count is complete: the needle's turnout expectation was for November, not a December runoff.
        counted_share: 1, projected_margin: round(marginOf(live.dem, live.rep, live.total)), projected_sigma: 0, projected_total: live.total,
        source: "runoff", runoff: runoff.at, first_round: firstRounds.get(`${prior.office}|${prior.id}`) ?? "",
      });
    }

    const final = RCV_FINAL_ROUND[`${prior.office}|${prior.id}`];
    if (final && live && live.total > 0) {
      const total = final.dem + final.rep;
      Object.assign(seats[seats.length - 1], {
        dem_votes: final.dem, rep_votes: final.rep, other_votes: 0, total_votes: total, party_d_votes: final.dem, party_r_votes: final.rep,
        margin: round(marginOf(final.dem, final.rep, total)), candidates: final.candidates, source: "rcv_final",
      });
    }

    // Alaska, won on first choices with a party's vote split (user rule 2026-12-14): the row shows the leader
    // against the runner-up, as any result does, and tpl_margin keeps party against party (every Republican
    // less every Democrat, the party_*_votes columns) for the model and for grading the forecast.
    // A race that went to a tabulation shows its final round (above); its party vote is not a D-vs-R read here.
    if (prior.state === "AK" && !final && live && live.total > 0) {
      const top = (label: string) => live.candidates.filter((c) => c.party.startsWith(label)).sort((a, b) => b.votes - a.votes)[0];
      const d = top("Democrat"), r = top("Republican");
      if (prior.dem.party === "D" && prior.rep.party === "R" && d && r && (d.votes < live.dem || r.votes < live.rep)) {
        const lead = [...live.candidates].sort((a, b) => b.votes - a.votes).slice(0, 2);
        if (!lead.includes(d) || !lead.includes(r)) console.warn(`  ${prior.label}: the two leaders are not one Democrat and one Republican; left as party blocs`);
        else Object.assign(seats[seats.length - 1], {
          dem_votes: d.votes, rep_votes: r.votes, other_votes: live.total - d.votes - r.votes, margin: round(marginOf(d.votes, r.votes, live.total)),
          tpl_margin: round(marginOf(live.dem, live.rep, live.total)),
        });
      }
    }

    const base = { office: prior.office, race_id: prior.id, label: prior.label, state: prior.state };
    const byFips = new Map(liveCounties.filter((c) => c.fips).map((c) => [c.fips!, c]));
    const projected = new Map(proj.counties.map((c) => [c.fips, c]));
    for (const c of prior.counties) {
      const l = byFips.get(c.fips), p = projected.get(c.fips);
      byFips.delete(c.fips);
      counties.push({
        ...base, fips: c.fips, county: c.name, region_type: l?.type, feed_pct_reporting: l?.pct,
        dem_votes: l?.dem, rep_votes: l?.rep, other_votes: l?.oth, total_votes: l?.total, party_d_votes: l ? partyVotes(prior, l).dem : "", party_r_votes: l ? partyVotes(prior, l).rep : "", margin: l ? round(marginOf(l.dem, l.rep, l.total)) : "",
        expected_votes: p?.expected ?? c.votes, forecast_margin: c.margin, projected_margin: round(p?.projectedMargin), projected_total: p?.projectedTotal, done: p?.done ? 1 : 0,
      });
    }
    // Rows the feed sent that the projection lacks: their votes are real, so they are kept.
    const known = new Set(prior.counties.map((c) => c.fips));
    for (const l of liveCounties) {
      if (l.fips && known.has(l.fips)) continue;
      counties.push({
        ...base, fips: l.fips, county: l.name, region_type: l.type, feed_pct_reporting: l.pct,
        dem_votes: l.dem, rep_votes: l.rep, other_votes: l.oth, total_votes: l.total, party_d_votes: partyVotes(prior, l).dem, party_r_votes: partyVotes(prior, l).rep, margin: round(marginOf(l.dem, l.rep, l.total)), done: "",
      });
    }
  }

  writeFileSync(SEATS_FILE, csv(SEAT_COLUMNS, seats));
  writeFileSync(COUNTIES_FILE, csv(COUNTY_COLUMNS, counties));
  const called = seats.filter((s) => s.called === 1).length, withVotes = seats.filter((s) => Number(s.total_votes) > 0).length;
  const kinds = [...certifiedBy.values()];
  console.log(`Wrote ${seats.length} seats (${withVotes} with votes, ${called} called, ${held.size} held; certified counts over the feed in ${kinds.length}: ${kinds.filter((k) => k === "official").length} state file, ${kinds.filter((k) => k === "ap").length} AP) and ${counties.length} county rows.`);
  if (gaps.length) console.log(`County rows differ from the race total by over ${AUDIT_GAP * 100}% in ${gaps.length} races:\n  ${gaps.join("\n  ")}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
