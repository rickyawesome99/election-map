import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { SpecialCandidate, SpecialElection, SpecialOffice } from "@/lib/specialElections";
import { specialCountyFileRows } from "./countyFiles";
import { shownCandidate } from "./names";
import { FILED_NAMES, shownName, parseCsv, raceAliasRows, specialDetailRows, standardRaces, standardTotals, STANDARD_YEARS, type Row } from "./tables";
import { fromSnapshot } from "./snapshot";

// The special-election list in the shape lib/specialElections.ts hands out, built from
// data/standard/: races/special_details.csv for what the list says about each special, totals for
// the candidates of a special that is its own race, and two side tables for what the list holds
// about a race another file owns (its own candidate lines); county rows come from data/standard/county/.
// Paths are string literals (see ./tables.ts).

function rows(text: string): Row[] {
  const [head, ...body] = parseCsv(text);
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
}

/** A name as the special-election list wrote it, under the person's standard name. */
const listedName = (name: string, state: string): string => (FILED_NAMES ? name : shownCandidate(name, state));
const NAME_FIELDS = new Set(["dem_candidate", "rep_candidate", "winner", "vacated_by"]);

let cache: SpecialElection[] | null = null;
export function standardSpecials(): SpecialElection[] {
  return (cache ??= fromSnapshot("specials", () => readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "specials.json"), "utf8"), buildStandardSpecials));
}
function buildStandardSpecials(): SpecialElection[] {
  const listCands = new Map<string, Row[]>();
  for (const c of rows(readFileSync(join(process.cwd(), "data", "standard", "races", "special_list_candidates.csv"), "utf8"))) (listCands.get(c.special_id) ?? listCands.set(c.special_id, []).get(c.special_id)!).push(c);
  const listCounties = new Map<string, [string, number, number, number][]>();
  for (const c of specialCountyFileRows())
    (listCounties.get(c.special_id) ?? listCounties.set(c.special_id, []).get(c.special_id)!).push([c.county, Number(c.dem_votes), Number(c.rep_votes), Number(c.total_votes)]);
  const aliasCount = new Map<string, number>();
  for (const a of raceAliasRows()) aliasCount.set(a.race_id, (aliasCount.get(a.race_id) ?? 0) + 1);
  const race = new Map<string, Row>(), totals = new Map<string, Row[]>();
  for (const y of STANDARD_YEARS) {
    for (const r of standardRaces(y)) if (r.type === "special") race.set(r.race_id, r);
    for (const t of standardTotals(y)) if (t.race_id.includes("-special")) (totals.get(`${t.race_id}|${t.round}`) ?? totals.set(`${t.race_id}|${t.round}`, []).get(`${t.race_id}|${t.round}`)!).push(t);
  }
  const out: [number, SpecialElection][] = [];
  for (const d of specialDetailRows()) {
    const e: SpecialElection = {
      id: d.special_id, office: d.office_in_list as SpecialOffice, state: d.special_id.split("-")[1].slice(0, 2), seat: d.seat_in_list, seat_label: d.seat_label,
      date: d.date_in_list, round: d.round_in_list, dem_votes: Number(d.dem_votes), rep_votes: Number(d.rep_votes), total_votes: Number(d.total_votes),
      concurrent_regular: Number(d.concurrent_regular), tracked_before: Number(d.tracked_before), tpl: Number(d.tpl), tpl_used: Number(d.tpl_used), tpl_reason: d.tpl_reason, source: d.source_in_list,
    };
    const rc = race.get(d.race_id);
    if (rc) e.state = rc.state;
    for (const k of ["first_round_date", "dem_candidate", "rep_candidate", "winner", "winner_party", "vacated_by", "reason", "source_url", "note", "first_round"] as const) if (d[k] !== "") e[k] = NAME_FIELDS.has(k) ? listedName(d[k], e.state) : d[k];
    if (d.margin !== "") e.margin = Number(d.margin);
    if (d.names_candidates) {
      // A special that is its own race has its candidates in the totals; one another file holds keeps the list's lines.
      // A runoff the list added as a round to a race another file began is read from that round.
      // `list_figures`: the race holds a later count than the list, so the race's lines are shown (the list's own are kept on file).
      const own = rc && (d.list_figures ? totals.has(`${d.race_id}|${rc.deciding_round}`) : !listCands.has(d.special_id) && (aliasCount.get(d.race_id) === 1 || totals.has(`${d.race_id}|${d.round_in_list}`)));
      const round = rc && (d.list_figures || aliasCount.get(d.race_id) === 1) ? rc.deciding_round : d.round_in_list;
      const src = own
        ? (totals.get(`${d.race_id}|${round}`) ?? []).filter((t) => t.name_as_filed).map((t) => ({ name: shownName(t), party: t.party, label: t.party_label, votes: t.votes, winner: t.winner, incumbent: t.incumbent }))
        : listCands.get(d.special_id) ?? [];
      e.candidates = src.map((t) => {
        const c: SpecialCandidate = { name: listedName(t.name, e.state), party: t.party as "D" | "R" | "O" };
        if (t.label) c.label = t.label;
        if (t.votes !== "") c.votes = Number(t.votes);
        if (t.winner) c.winner = true;
        if (t.incumbent) c.incumbent = true;
        return c;
      });
    }
    const counties = listCounties.get(d.special_id);
    if (counties) e.counties = counties;
    out.push([Number(d.position), e]);
  }
  return out.sort((a, b) => a[0] - b[0]).map(([, e]) => e);
}
