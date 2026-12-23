import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { shownName, carriedFigureRows, raceAliasRows, sourceDetailRows, standardRaces, standardTotals, statewideFileRows, STANDARD_YEARS, type Row } from "./tables";
import { fromSnapshot } from "./snapshot";

// The tracked statewide offices as rows of data-entry/statewide/statewide_races.csv, built from
// data/standard/: races and totals for the date, candidates and votes; races/statewide_file.csv
// for what only that file holds (its ids, the office as the state names it, party labels);
// races/source_details.csv for the source line, status and note. lib/statewideRaces.ts reads
// these rows where it read the file.

let cache: Row[] | null = null;
export function statewideRaceRows(): Row[] {
  return (cache ??= fromSnapshot("statewide-race-rows", () => readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "statewide-race-rows.json"), "utf8"), buildStatewideRaceRows));
}
function buildStatewideRaceRows(): Row[] {
  const alias = new Map<string, string>();
  for (const a of raceAliasRows()) if (a.kind === "statewide race id") alias.set(a.old_id, a.race_id);
  const wanted = new Set(alias.values());
  const race = new Map<string, Row>(), rows = new Map<string, Row[]>();
  for (const y of STANDARD_YEARS) {
    for (const r of standardRaces(y)) if (wanted.has(r.race_id)) race.set(r.race_id, r);
    for (const t of standardTotals(y)) {
      if (!wanted.has(t.race_id)) continue;
      const k = `${t.race_id}|${t.round}`;
      let list = rows.get(k);
      if (!list) rows.set(k, (list = []));
      list.push(t);
    }
  }
  const carried = new Map<string, string>();
  for (const c of carriedFigureRows()) if (wanted.has(c.race_id)) carried.set(`${c.race_id}|${c.field}`, c.on_file);
  const source = new Map<string, Row>();
  for (const s of sourceDetailRows()) if (wanted.has(s.race_id)) source.set(s.race_id, s);

  const out: Row[] = [];
  for (const w of statewideFileRows()) {
    const rid = alias.get(w.race_id);
    const rc = rid ? race.get(rid) : undefined;
    if (!rid || !rc) throw new Error(`statewide race ${w.race_id} is not in data/standard`);
    const field = rows.get(`${rid}|${rc.deciding_round}`) ?? [];
    const dem = field.find((t) => t.slot === "D"), rep = field.find((t) => t.slot === "R");
    const src = source.get(rid);
    const rec: Row = {
      race_id: w.race_id, seat_id: w.seat_id, state: rc.state, office: w.office, office_slug: w.office_slug, seat: w.seat,
      year: rc.year, date: rc.date, special: rc.type === "special" ? "1" : "0",
      dem_candidate: dem ? shownName(dem) : "", dem_party: w.dem_party, dem_party_label: w.dem_party_label,
      rep_candidate: rep ? shownName(rep) : "", rep_party: w.rep_party, rep_party_label: w.rep_party_label,
      winner_slot: dem?.winner ? "dem" : rep?.winner ? "rep" : "",
      dem_votes: "", rep_votes: "", total_votes: "", dem_pct: "", rep_pct: "",
      counties: w.counties, source: w.source, status: src?.status_in_file ?? "", source_detail: src?.source_as_written ?? "", note: src?.note ?? "",
    };
    // A race with no count on file (the office was filled without a vote) keeps its blanks.
    if (rc.status !== "no_count") {
      const d = Number(dem?.votes || 0), r = Number(rep?.votes || 0);
      const total = Number(carried.get(`${rid}|total_votes`) ?? rc.total_votes);
      rec.dem_votes = String(d); rec.rep_votes = String(r); rec.total_votes = String(total);
      rec.dem_pct = carried.get(`${rid}|dem_pct`) ?? String(Number(((100 * d) / total).toFixed(2)));
      rec.rep_pct = carried.get(`${rid}|rep_pct`) ?? String(Number(((100 * r) / total).toFixed(2)));
    }
    out.push(rec);
  }
  return out;
}
