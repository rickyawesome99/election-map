import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { statesData } from "@/data/statesData";
import { stateLegDistricts, UNICAMERAL_STATES, type Chamber } from "@/data/stateLegDistricts";
import { NOT_A_PERSON } from "@/lib/candidateSlug";
import { pastElectionHref } from "@/lib/pastElections";
import { chamberPath, districtPath } from "@/lib/stateLegAtlas";
import { retiredDistrictName } from "@/lib/stateLegCandidateIndex";
import { chamberName } from "@/lib/stateLegChamberSummary";
import { normalizeDistrictKey } from "@/lib/stateLegDistrictKey";
import { candidateIdFor } from "@/lib/standard/names";
import { parseCsv, specialDetailRows, standardRaces, standardTotals, STANDARD_YEARS, type Row } from "@/lib/standard/tables";
import type { StandardRaceRow, StandardRecord } from "@/lib/candidatePagePayload";

// Every person's races as the standard holds them (data/standard/races, totals), for scripts/buildCandidatePages.ts.
// The candidate pages are built from three older indexes (federal, state legislative, down-ballot statewide), each
// with its own reach: none holds special elections for the legislature, minor-party candidates for Congress,
// or a first round someone did not survive. This record fills those in on a person's page, and is the whole
// page of a person none of the three knows. Build-time only.

const stateOf = new Map(statesData.map((s) => [s.abbr, s]));
const ROUND_ORDER = ["primary", "rcv_first", "general", "rcv_final", "runoff"];
const ROUND_LABEL: Record<string, string> = { primary: "Primary", runoff: "Runoff", rcv_first: "First choices", rcv_final: "Final round" };
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
const officeTitle = (office: string) => office.split("_").map((w) => (w === "of" || w === "the" ? w : w[0].toUpperCase() + w.slice(1))).join(" ");

type Line = { id: string; name: string; party: string; label: string; votes: number | null; winner: boolean; incumbent: boolean };
type Loaded = {
  races: Map<string, Row>;
  rounds: Map<string, Line[]>; // `${race_id}|${round}`
  ofPerson: Map<string, Map<string, Set<string>>>; // id → race_id → rounds
  special: Map<string, Row>; // race_id → the special-election list's entry
  /** Specials whose candidates the list holds and the race's own file does not: id → entries. */
  listed: Map<string, { detail: Row; lines: Line[] }[]>;
};

let loaded: Loaded | null = null;
function load(): Loaded {
  if (loaded) return loaded;
  const races = new Map<string, Row>(), rounds = new Map<string, Line[]>(), ofPerson = new Map<string, Map<string, Set<string>>>();
  for (const y of STANDARD_YEARS) {
    for (const r of standardRaces(y)) races.set(r.race_id, r);
    for (const t of standardTotals(y)) {
      const key = `${t.race_id}|${t.round}`;
      const line: Line = { id: t.candidate_id, name: t.candidate || t.name_as_filed, party: t.party, label: t.party_label, votes: t.votes === "" ? null : Number(t.votes), winner: t.winner === "1", incumbent: t.incumbent === "1" };
      (rounds.get(key) ?? rounds.set(key, []).get(key)!).push(line);
      if (!t.candidate_id) continue;
      const mine = ofPerson.get(t.candidate_id) ?? ofPerson.set(t.candidate_id, new Map()).get(t.candidate_id)!;
      (mine.get(t.race_id) ?? mine.set(t.race_id, new Set()).get(t.race_id)!).add(t.round);
    }
  }
  const special = new Map<string, Row>(), detailOf = new Map<string, Row>();
  for (const d of specialDetailRows()) { detailOf.set(d.special_id, d); if (!special.has(d.race_id)) special.set(d.race_id, d); }
  // A special held with a regular election, whose race another file owns: the list's own candidate lines.
  const [head, ...body] = parseCsv(readFileSync(join(process.cwd(), "data", "standard", "races", "special_list_candidates.csv"), "utf8"));
  const bySpecial = new Map<string, Row[]>();
  for (const r of body) { const row = Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])); (bySpecial.get(row.special_id) ?? bySpecial.set(row.special_id, []).get(row.special_id)!).push(row); }
  const listed: Loaded["listed"] = new Map();
  for (const [sid, rows] of bySpecial) {
    const detail = detailOf.get(sid);
    if (!detail) continue;
    const st = rows[0].race_id.split("-")[1];
    const lines: Line[] = rows.map((r) => ({ id: NOT_A_PERSON.test(r.name.trim()) ? "" : candidateIdFor(r.name, st) ?? "", name: r.name, party: r.party, label: r.label, votes: r.votes === "" ? null : Number(r.votes), winner: r.winner === "1", incumbent: r.incumbent === "1" }));
    for (const l of lines) {
      // Where the race's own file names the person, that race is the row.
      if (!l.id || ofPerson.get(l.id)?.has(rows[0].race_id)) continue;
      (listed.get(l.id) ?? listed.set(l.id, []).get(l.id)!).push({ detail, lines });
    }
  }
  return (loaded = { races, rounds, ofPerson, special, listed });
}

const side = (party: string): "D" | "R" | "I" => (party === "D" || party === "R" ? party : "I");
const tag = (l: Line) => (l.party === "D" || l.party === "R" ? l.party : l.label || (l.party === "O" || !l.party ? "I" : l.party));

/** Title and link of a race. */
function place(race: Row, special: Row | undefined): { kind: string; title: string; href: string } {
  const st = race.state, state = stateOf.get(st), stateName = state?.name ?? st, year = Number(race.year), lower = st.toLowerCase();
  const fallback = `/years/${year}`;
  const specialHref = special ? `/specials/${encodeURIComponent(special.special_id)}` : undefined;
  if (race.office === "house") {
    const seat = `${lower}-${String(Number(race.district) || 1).padStart(2, "0")}`;
    const href = specialHref ?? pastElectionHref("house", seat, year) ?? pastElectionHref("house", `${lower}-al`, year) ?? (year === 2026 ? `/house/${seat}` : fallback);
    return { kind: "house", title: `${seat.toUpperCase()} · U.S. House`, href };
  }
  if (race.office === "senate" || race.office === "governor") {
    const href = specialHref ?? pastElectionHref(race.office, lower, year) ?? (race.office === "senate" ? pastElectionHref("senate", `${lower}2`, year) : undefined) ?? (year === 2026 ? `/${race.office}/${lower}` : fallback);
    return { kind: race.office, title: `${stateName} · ${race.office === "senate" ? "U.S. Senate" : "Governor"}`, href };
  }
  if (race.office === "state_house" || race.office === "state_senate") {
    const chamber: Chamber = race.office === "state_house" ? "house" : "senate";
    const key = race.district.replace(/_/g, " ");
    const roster = stateLegDistricts[st]?.[chamber]?.find((d) => normalizeDistrictKey(d.number) === normalizeDistrictKey(key));
    const name = /^\d+[A-Za-z]?$/.test(key) ? `District ${key}` : roster ? roster.number : retiredDistrictName(key, st);
    const href = specialHref ?? (state ? (roster ? districtPath(state.id, chamber, roster.number) : chamberPath(state.id, chamber)) : fallback);
    return { kind: race.office, title: `${chamberName(stateName, chamber, UNICAMERAL_STATES.has(st))} · ${name}${race.post ? ` · ${/^\d+$/.test(race.post) ? `Position ${race.post}` : race.post}` : ""}`, href };
  }
  const seat = [race.district && (/^\d+$/.test(race.district) ? `${ordinal(Number(race.district))} District` : race.district), race.post && (/^\d+$/.test(race.post) ? `Place ${race.post}` : race.post)].filter(Boolean).join(" · ");
  return { kind: "statewide", title: `${stateName} ${officeTitle(race.office)}${seat ? ` · ${seat}` : ""}`, href: specialHref ?? fallback };
}

function row(id: string, raceId: string, year: number, date: string, where: { kind: string; title: string; href: string }, special: boolean, lines: Line[], total: number, seats: number, extra: Partial<StandardRaceRow>): StandardRaceRow {
  const real = lines.filter((l) => l.name && l.name !== "Other candidates").sort((a, b) => (b.votes ?? -1) - (a.votes ?? -1));
  const me = real.find((l) => l.id === id)!;
  const counted = total > 0;
  // The page prints the leaders and this person; a 20-candidate first round is not listed in full.
  const shown = real.filter((l, i) => i < 8 || l === me);
  const [first, second] = real;
  let barShare: number | null = null, barParties: [string, string] | undefined, margin: number | null = null, marginLabel: string | undefined;
  if (counted && seats <= 1 && first?.votes != null) {
    const a = side(first.party), b = second ? side(second.party) : a === "R" ? "D" : "R";
    const lead = ((first.votes - (second?.votes ?? 0)) / total) * 100;
    // The bar: a Democrat on the left, a Republican on the right, otherwise the leader on the left.
    const leaderLeft = a === "D" || (a !== "R" && b !== "D") || (a === "R" && b === "R");
    const two = first.votes + (second?.votes ?? 0);
    barShare = two > 0 ? ((leaderLeft ? first.votes : second?.votes ?? 0) / two) * 100 : null;
    if (!((a === "D" && b === "R") || (a === "R" && b === "D"))) barParties = leaderLeft ? [a, b] : [b, a];
    margin = a === "R" ? lead : a === "D" ? -lead : null;
    if (a === "I") marginLabel = `${/^[A-Z]$/.test(tag(first)) ? tag(first) : "I"}+${lead.toFixed(1)}`;
  }
  const anyWinner = real.some((l) => l.winner);
  return {
    raceId, year, date, ...where, special, ...extra, ...(seats > 1 ? { seats } : {}),
    won: extra.eliminated ? false : anyWinner ? me.winner : null,
    unopposed: real.length === 1, noCount: !counted,
    contestants: shown.map((l) => ({ ...(l.id ? { id: l.id } : {}), name: l.name, party: side(l.party), partyTag: tag(l), votes: counted ? l.votes : null, pct: counted && l.votes != null ? (l.votes / total) * 100 : null, won: l.winner, incumbent: l.incumbent, self: l === me })),
    barShare, ...(barParties ? { barParties } : {}), margin, ...(marginLabel ? { marginLabel } : {}),
  };
}

/** The id of the candidate of a race who goes by this standard name; null when nobody or more than one does. */
export function idInRace(raceId: string, name: string): string | null {
  const L = load();
  const ids = new Set<string>();
  for (const round of ROUND_ORDER) for (const l of L.rounds.get(`${raceId}|${round}`) ?? []) if (l.id && l.name === name) ids.add(l.id);
  return ids.size === 1 ? [...ids][0] : null;
}

/** Everyone on the standard's list with a race on file. */
export function standardRecordIds(): string[] {
  const L = load();
  return [...new Set([...L.ofPerson.keys(), ...L.listed.keys()])];
}

/** The person's races, newest first (the presidential ones aside: a nominee's fifty-one state rows are one race on
 *  the federal record). Of a race with several rounds the deciding one is shown, or the last this person was in. */
export function standardRecord(id: string, name: string): StandardRecord | null {
  const L = load();
  const races: StandardRaceRow[] = [];
  for (const [raceId, rounds] of L.ofPerson.get(id) ?? []) {
    const race = L.races.get(raceId);
    if (!race || race.office === "president") continue;
    const round = rounds.has(race.deciding_round) ? race.deciding_round : [...rounds].sort((a, b) => ROUND_ORDER.indexOf(b) - ROUND_ORDER.indexOf(a))[0];
    const lines = L.rounds.get(`${raceId}|${round}`) ?? [];
    const deciding = round === race.deciding_round;
    const sum = lines.reduce((s, l) => s + (l.votes ?? 0), 0);
    const total = race.status === "no_count" ? 0 : deciding && Number(race.total_votes) > 0 ? Number(race.total_votes) : sum;
    const special = race.type === "special";
    races.push(row(id, raceId, Number(race.year), race.date, place(race, special ? L.special.get(raceId) : undefined), special, lines, total, deciding ? Number(race.seats) || 1 : 1, {
      ...(race.type === "recall" ? { roundLabel: "Recall election" } : ROUND_LABEL[round] ? { roundLabel: ROUND_LABEL[round] } : {}),
      ...(deciding ? {} : { eliminated: true }),
    }));
  }
  for (const { detail, lines } of L.listed.get(id) ?? []) {
    const race = L.races.get(detail.race_id);
    if (!race) continue;
    const where = place(race, detail);
    const total = Number(detail.total_votes) || lines.reduce((s, l) => s + (l.votes ?? 0), 0);
    races.push(row(id, `${detail.race_id}#${detail.special_id}`, Number(detail.date_in_list.slice(0, 4)) || Number(race.year), detail.date_in_list || race.date, { ...where, title: detail.seat_label || where.title }, true, lines, total, 1, {}));
  }
  if (races.length === 0) return null;
  races.sort((a, b) => b.date.localeCompare(a.date) || b.year - a.year);
  const abbr = races[0].raceId.split("-")[1];
  const mine = races[0].contestants.find((c) => c.self)!;
  return { id, name, abbr, stateName: stateOf.get(abbr)?.name ?? abbr, party: mine.party, ...(mine.party === "I" && mine.partyTag !== "I" ? { partyLabel: mine.partyTag } : {}), races };
}

/** The races of `record` that a page does not already show. `shown` counts the page's own rows by year and kind
 *  (a federal history row, a legislative race, a down-ballot statewide race): that many of the person's races of
 *  the year and kind are taken as shown, regular elections before special ones. */
export function racesNotShown(record: StandardRecord, shown: Map<string, number>): StandardRaceRow[] {
  const left = new Map(shown);
  const order = [...record.races].sort((a, b) => Number(a.special) - Number(b.special) || Number(!!a.eliminated) - Number(!!b.eliminated) || a.date.localeCompare(b.date));
  const keep = new Set<StandardRaceRow>();
  for (const r of order) {
    const k = `${r.year}|${r.kind}`, n = left.get(k) ?? 0;
    if (n > 0) left.set(k, n - 1);
    else keep.add(r);
  }
  return record.races.filter((r) => keep.has(r));
}
