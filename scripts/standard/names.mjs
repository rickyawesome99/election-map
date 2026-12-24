// The standard's names for the builders of the hand-kept lists (docs/data-standard.md, "Names").
// A builder converts each name as it reads it, so its own joins (a party file, the roster) compare
// standard names on both sides. scripts/standard/apply-names.py does the same to a finished file.
import { readFileSync } from "fs";

function rows(path) {
  const text = readFileSync(path, "utf8");
  const out = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell); out.push(row); row = []; cell = ""; }
    else if (ch !== "\r") cell += ch;
  }
  if (cell || row.length) { row.push(cell); out.push(row); }
  const head = out.shift();
  return out.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
}

// First initial and surname, as lib/stateLegAtlas.ts personKey.
const personKey = (name) => {
  const parts = name.toLowerCase().replace(/["“”(][^"“”)]*["“”)]/g, " ").replace(/[^a-z\s-]/g, " ").split(/\s+/)
    .filter((x) => x && !["jr", "sr", "ii", "iii", "iv"].includes(x));
  return parts.length ? `${parts[0][0]} ${parts[parts.length - 1]}` : name.toLowerCase();
};
const seatKey = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export function standardNames() {
  const nameOf = new Map(rows("data/standard/candidates.csv").map((r) => [r.candidate_id, r.name]));
  const bySpelling = new Map();
  for (const r of rows("data/standard/candidate_spellings.csv")) if (nameOf.has(r.candidate_id)) bySpelling.set(`${r.state}|${r.spelling}`, nameOf.get(r.candidate_id));
  // The people of each 2026 legislative race, by seat.
  const inSeat = new Map();
  for (const t of rows("data/standard/totals/2026.csv")) {
    const m = /^2026-([A-Z]{2})-state_(house|senate)-(.+?)(?:-post\w+)?(?:-special)?$/.exec(t.race_id);
    if (!m || !t.candidate_id) continue;
    const k = `${m[1]}|${m[2]}|${seatKey(m[3])}`;
    if (!inSeat.has(k)) inSeat.set(k, new Set());
    inSeat.get(k).add(t.candidate);
  }
  /** The standard name of a spelling in a state; the spelling itself where the standard does not know it. */
  const name = (state, spelling) => bySpelling.get(`${state}|${spelling}`) ?? spelling;
  /** The same for a name on a 2026 seat: where the seat's own race has one candidate with that first initial and
   *  surname, that person's name (two people of one name in a state are told apart by the seat). */
  const nameInSeat = (state, chamber, key, spelling) => {
    const plain = name(state, spelling);
    const here = inSeat.get(`${state}|${chamber}|${seatKey(key)}`);
    if (!here || here.has(plain)) return plain;
    const close = [...here].filter((n) => personKey(n) === personKey(plain));
    return close.length === 1 ? close[0] : plain;
  };
  return { name, nameInSeat };
}
