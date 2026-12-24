import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { shownName, carriedFigureRows, results2026FileRows, results2026OwnRounds, sourceDetailRows, standardRaces, standardTotals, type Row } from "./tables";
import { fromSnapshot } from "./snapshot";

// The 2026 official results as rows of data-entry/results-2026/races.csv and candidates.csv,
// built from data/standard/: races and totals for seats, votes, parties, winners; races/
// results_2026_file.csv for the columns that describe that file's own pipeline (its ids, labels,
// feed state, checks); races/source_details.csv for the source line, link, time read and flags.
// Columns not rebuilt: races.csv's shares, margins and its one-line "candidates" summary, and
// candidates.csv's share and rank (no page reads them from these files).

type Built = { races: Row[]; candidates: Row[] };
let cache: Built | null = null;

function build(): Built {
  return (cache ??= fromSnapshot("results-2026-rows", () => readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "results-2026-rows.json"), "utf8"), buildRows));
}
function buildRows(): Built {
  const race = new Map(standardRaces(2026).map((r) => [r.race_id, r]));
  const rows = new Map<string, Row[]>();
  const ownRound = results2026OwnRounds();
  for (const t of standardTotals(2026)) {
    if (t.round !== ownRound.get(t.race_id)) continue;
    let list = rows.get(t.race_id);
    if (!list) rows.set(t.race_id, (list = []));
    list.push(t);
  }
  const fileTotal = new Map<string, string>();
  for (const c of carriedFigureRows()) if (c.field === "total_votes" && c.race_id.startsWith("2026-")) fileTotal.set(c.race_id, c.on_file);
  const source = new Map<string, Row>();
  for (const s of sourceDetailRows()) if (s.race_id.startsWith("2026-")) source.set(s.race_id, s);

  const races: Row[] = [], candidates: Row[] = [];
  for (const f of results2026FileRows()) {
    const rid = f.standard_race_id;
    const rc = race.get(rid), src = source.get(rid);
    if (!rc || !src) throw new Error(`2026 race ${f.office} ${f.race_id} is not in data/standard`);
    const field = rows.get(rid) ?? [];
    // A seat won without a general election has the winner's name and no candidate lines.
    const roster = f.contest === "not_on_ballot";
    // The race's total is its deciding round's; where a later round was added from another list, this file's is the sum of its own lines.
    const own = rc.deciding_round === ownRound.get(rid) ? Number(rc.total_votes || 0) : field.reduce((n, t) => n + Number(t.votes || 0), 0);
    const total = roster ? 0 : Number(fileTotal.get(rid) ?? own);
    const sum = (party: string) => field.reduce((n, t) => n + (t.party === party && t.name_as_filed ? Number(t.votes || 0) : 0), 0); // the file's sums are by party, not by slot
    const dem = sum("D"), rep = sum("R");
    races.push({
      office: f.office, state: f.state, seat: f.seat, special: f.special, race_id: f.race_id, label: f.label, vote_for: rc.seats, contest: f.contest,
      candidates_n: f.candidates_n, dem_candidate: f.dem_candidate, rep_candidate: f.rep_candidate,
      dem_votes: roster ? "" : String(dem), rep_votes: roster ? "" : String(rep), oth_votes: roster ? "" : String(total - dem - rep), total_votes: String(total),
      leader: f.leader, leader_party: f.leader_party, called_winner: f.called_winner, called_party: f.called_party,
      source_kind: src.status_in_file, source: src.source_as_written, source_url: src.url, fetched_at: src.retrieved,
      pct_reporting_feed: f.pct_reporting_feed, county_rows: f.county_rows, precinct_rows: f.precinct_rows, precinct_vote_share: f.precinct_vote_share,
      check_civicapi_total: f.check_civicapi_total, check_civicapi_diff_pct: f.check_civicapi_diff_pct, check_ap_total: f.check_ap_total, check_ap_diff_pct: f.check_ap_diff_pct,
      flags: src.flags,
    });
    if (roster) continue;
    // Winners the build marked itself from the count (see the race's note) are not the file's.
    const noneNamed = rc.note.includes("the file names no winner");
    const added = new Set(rc.note.includes("not named by the file: ") ? rc.note.split("not named by the file: ")[1].split(" | ") : []);
    for (const t of field) {
      if (!t.name_as_filed) continue; // the remainder line the standard adds so a race's rows reach its total
      const votes = Number(t.votes || 0);
      candidates.push({
        office: f.office, state: f.state, seat: f.seat, special: f.special, race_id: f.race_id, candidate: shownName(t), candidate_id: t.candidate_id,
        party: t.party_label || (t.party === "D" || t.party === "R" ? t.party : ""),
        party_simple: "DRLGIW".includes(t.party) ? t.party : "O",
        votes: String(votes),
        called_winner: t.winner && !noneNamed && !added.has(t.name_as_filed) ? "1" : "0", standard_winner: t.winner ? "1" : "0", incumbent: t.incumbent ? "1" : "", source: src.source_as_written,
      });
    }
  }
  return { races, candidates };
}

export const results2026RaceRows = (): Row[] => build().races;
export const results2026CandidateRows = (): Row[] => build().candidates;
