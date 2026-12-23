import "server-only";
import { decode, parseCsv, type FlatSchema, type FlatTables, type Json } from "./flatJson";
import { forecast2026Schemas, forecast2026TableText, type Forecast2026Document } from "./forecast2026Tables";
import { shownCandidate } from "./names";
import { FILED_NAMES } from "./tables";

// The final 2026 forecast, read from its flat tables (data/forecast-2026/) and handed back as the
// documents the forecast was frozen as, value for value: `npm run check-final-2026` rebuilds each
// document and compares its hash with the one recorded at the freeze. Nothing here runs a model.
//
// The one thing changed on the way out is a person's name: the tables keep the spelling the forecast
// was published with (the hashes are of those), and each name is handed to the site as the standard's
// (docs/data-standard.md, "Names"), so a forecast row and a result row name the same person the same
// way. `STANDARD_NAMES=filed` hands back the published spellings.

let schemas: Record<string, FlatSchema> | null = null;

const cache = new Map<string, Json>();
/** One document of the forecast record ("races.json", "turnout.json", "archive/races.json", …), rebuilt once per process. */
export function forecast2026Document<T>(document: Forecast2026Document): NonNullable<T> {
  if (!cache.has(document)) {
    schemas ??= (JSON.parse(forecast2026Schemas()) as { documents: Record<string, FlatSchema> }).documents;
    const tables: FlatTables = {};
    for (const [name, text] of Object.entries(forecast2026TableText(document))) tables[name] = parseCsv(text);
    const doc = decode(schemas[document], tables);
    if (!FILED_NAMES) standardNames(document, doc);
    cache.set(document, doc);
  }
  return cache.get(document) as NonNullable<T>;
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
/** obj[key] (a name) put on the standard's spelling for the state. */
function fix(obj: unknown, key: string, state: string | undefined): void {
  if (isObj(obj) && typeof obj[key] === "string" && state) obj[key] = shownCandidate(obj[key] as string, state);
}
let fips: Map<string, string> | null = null;
/** The state of a race key: "AK", "DE2" (a second Senate seat), "senate/ak", or a House id "1001" (state FIPS + district). */
function stateOf(key: string, table: () => Map<string, string>): string | undefined {
  const tail = key.split("/").pop()!;
  if (/^\d{4}$/.test(tail)) return table().get(tail.slice(0, 2));
  return /^[A-Za-z]{2}/.test(tail) ? tail.slice(0, 2).toUpperCase() : undefined;
}
function standardNames(document: Forecast2026Document, doc: Json): void {
  // House ids carry the state as a FIPS code; the priors list each House race with both.
  const table = () => (fips ??= new Map((forecast2026Document<Record<string, { races: { id: string; state: string }[] }>>("results-priors.json").house.races).map((r) => [r.id.slice(0, 2), r.state])));
  const d = doc as unknown as Obj;
  const each = (o: unknown, f: (key: string, v: Obj) => void) => { if (isObj(o)) for (const [k, v] of Object.entries(o)) if (isObj(v)) f(k, v); };
  if (document === "results-priors.json") {
    each(d, (_, office) => {
      for (const r of (office.races as Obj[]) ?? []) {
        const st = r.state as string;
        fix(r.dem, "name", st); fix(r.rep, "name", st); fix(r, "seatHolder", st);
        for (const p of (r.past as Obj[]) ?? []) { fix(p.dem, "name", st); fix(p.rep, "name", st); }
      }
    });
  } else if (document === "race-cards.json") {
    each(d, (_, office) => each(office, (id, card) => { const st = stateOf(id, table), q = card.quality as Obj | undefined; fix(q?.dem, "name", st); fix(q?.rep, "name", st); }));
  } else if (document === "projections.json") {
    each(d.races, (_, office) => each(office, (id, r) => { const st = typeof r.label === "string" && /^[A-Z]{2}-/.test(r.label) ? r.label.slice(0, 2) : stateOf(id, table); fix(r, "demName", st); fix(r, "repName", st); }));
  } else if (document === "archive/races.json") {
    each(d, (key, r) => { const st = stateOf(key, table); fix(r.dem, "name", st); fix(r.rep, "name", st); fix(r, "seatHolder", st); });
  } else if (document === "state-leg-districts.json") {
    each(d.chambers, (key, c) => {
      const st = key.slice(0, 2);
      for (const row of (c.chamber as Obj[]) ?? []) {
        for (const x of ((row.candidates2026 as Obj | undefined)?.candidates as Obj[]) ?? []) fix(x, "name", st);
        fix(row.indep, "name", st); fix(row.indep, "opponent", st);
      }
    });
  } else if (document === "state-leg-archive/districts.json") {
    each(d, (key, r) => {
      const st = key.slice(0, 2);
      for (const x of (r.field as Obj[]) ?? []) fix(x, "name", st);
      fix(r.indep, "name", st); fix(r.indep, "opponent", st);
    });
  }
}

/** When the forecast was locked and frozen (the record's own header). */
export function forecast2026Record(): { lockedAt: string; frozenAt: string; commit: string } {
  return JSON.parse(forecast2026Schemas()) as { lockedAt: string; frozenAt: string; commit: string };
}
