// npm run precinct-files (in the prebuild and predev chains, before the steps that read the files):
// writes public/precincts/results/{ST}/{year}.json, the compact precinct result files the map and the
// server read, from data/standard/ (precinct_converted, precinct_splits, places/precinct_years,
// places/precincts, precinct_converted/files.csv).
//
// Build output only: the data lives in data/standard/, and a change takes the standard's route
// (docs/data-standard.md). The files are the same, byte for byte, as
// `python3 scripts/standard/write-precinct-files.py --write` gives (rebuild() in scripts/standard/precinct.py
// is the description of the layout; keep the two in step). This copy exists because the deploy build has
// no pyarrow.
//
//   npx tsx --conditions=react-server scripts/standard/write-precinct-files.ts            write every file
//   npx tsx --conditions=react-server scripts/standard/write-precinct-files.ts --check    compare with the files on disk, write nothing
//   npx tsx --conditions=react-server scripts/standard/write-precinct-files.ts --out DIR  write under DIR instead
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readParquetSync, type Columns } from "@/lib/standard/parquetSync";

const ROOT = process.cwd();
const STD = join(ROOT, "data", "standard");
const OFFICE: Record<string, string> = { PRES: "president", USS: "senate", USSS: "senate", GOV: "governor", USH: "house", SLDU: "state_senate", SLDL: "state_house" };
const SLOT: Record<string, number> = { D: 0, R: 1, O: 2 };

type FileRow = Record<string, string>;

function parseCsv(text: string): FileRow[] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (ch !== "\r") cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const head = rows[0];
  return rows.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
}

// A text the way Python's json.dumps writes it: everything outside printable ASCII as \uXXXX.
function str(s: string): string {
  return JSON.stringify(s).replace(/[^\x20-\x7e]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
}

// JSON text from files.csv with the spaces between its parts taken out (the file holds json.dumps's default layout).
function compact(json: string): string {
  let out = "", inString = false;
  for (let i = 0; i < json.length; i++) {
    const ch = json[i];
    if (inString) {
      out += ch;
      if (ch === "\\") out += json[++i];
      else if (ch === '"') inString = false;
    } else if (ch === '"') { inString = true; out += ch; }
    else if (ch !== " " && ch !== "\n" && ch !== "\t" && ch !== "\r") out += ch;
  }
  return out;
}

function load(rel: string, columns: string[]): Columns | null {
  const p = join(STD, rel);
  return existsSync(p) ? readParquetSync(readFileSync(p), columns).columns : null;
}

function rebuild(st: string, year: string, rows: FileRow[]): string {
  const head = rows.find((r) => r.office === "")!;
  const offices = rows.filter((r) => r.office).sort((a, b) => Number(a.position) - Number(b.position));
  const codes = offices.map((r) => r.office);
  const ids = load(`places/precincts/${st}.parquet`, ["precinct_id"])!.precinct_id;
  const n = ids.length, first = Number(ids[0]);

  // The file's office code a race id is filed under; a special on the same file as the regular race is told apart by the id's ending.
  const codeOf = new Map<string, number>();
  const codeFor = (rid: string): number => {
    let at = codeOf.get(rid);
    if (at === undefined) {
      const parts = rid.split("-");
      let code: string;
      if (parts[2] === "senate") {
        if (codes.includes("USSS") && codes.includes("USS")) code = parts[parts.length - 1] === "special" ? "USSS" : "USS";
        else code = codes.includes("USSS") ? "USSS" : "USS";
      } else code = codes.find((c) => OFFICE[c] === parts[2])!;
      at = codes.indexOf(code);
      if (at < 0) throw new Error(`${st} ${year}: ${rid} has no office in the file list`);
      codeOf.set(rid, at);
    }
    return at;
  };

  const got = codes.map(() => new Float64Array(n * 3));
  const est = codes.map(() => new Float64Array(n));
  const t = load(`precinct_converted/${year}/${st}.parquet`, ["race_id", "place_id", "slot", "votes", "estimated"]);
  if (t) {
    const { race_id, place_id, slot, votes, estimated } = t;
    for (let i = 0; i < race_id.length; i++) {
      const c = codeFor(race_id[i] as string), place = Number(place_id[i]) - first;
      got[c][place * 3 + SLOT[slot[i] as string]] += Number(votes[i]);
      est[c][place] = Number(estimated[i]);
    }
  }
  const triples = (a: Float64Array, k: number) => {
    const parts: string[] = new Array(k);
    for (let i = 0; i < k; i++) parts[i] = `[${a[i * 3]},${a[i * 3 + 1]},${a[i * 3 + 2]}]`;
    return parts;
  };
  const obj = (pairs: [string, string][]) => "{" + pairs.map(([k, v]) => `${str(k)}:${v}`).join(",") + "}";

  const out: [string, string][] = [
    ["year", String(Number(year))],
    ["st", str(st)],
    ["n", String(n)],
    ["first_pid", String(first)],
    ["offices", obj(codes.map((c, i) => [c, "[" + triples(got[i], n).join(",") + "]"]))],
  ];

  const withDistricts = offices.filter((r) => r.has_districts === "1").map((r) => r.office);
  const dist = new Map(withDistricts.map((c) => [c, new Array<string>(n).fill("")]));
  const dy = load(`places/precinct_years/${year}/${st}.parquet`, ["precinct_id", "office", "district"]);
  if (dy) {
    for (let i = 0; i < dy.office.length; i++) {
      const list = dist.get(dy.office[i] as string);
      if (list) list[Number(dy.precinct_id[i]) - first] = dy.district[i] as string;
    }
  }
  out.push(["districts", obj(withDistricts.map((c) => [c, "[" + dist.get(c)!.map(str).join(",") + "]"]))]);
  out.push(["basis", obj(offices.map((r) => [r.office, str(r.basis)]))]);
  if (head.has_estimates === "1") {
    out.push(["est", obj(offices.filter((r) => r.has_estimates === "1").map((r) => [r.office, "[" + Array.from(est[codes.indexOf(r.office)]).join(",") + "]"]))]);
  }
  out.push(["src", compact(head.sources)]);
  if (head.has_split === "1") {
    const sp = load(`precinct_splits/${year}/${st}.parquet`, ["race_id", "place_id", "slot", "votes", "district", "piece"]);
    const pairs: [string, string][] = [];
    for (const r of offices) {
      if (r.has_split !== "1") continue;
      const c = codes.indexOf(r.office), k = Number(r.split_pieces);
      const have = new Float64Array(k * 3);
      const at: ([number, string] | null)[] = new Array(k).fill(null);
      if (sp && k) {
        for (let i = 0; i < sp.race_id.length; i++) {
          if (codeFor(sp.race_id[i] as string) !== c) continue;
          const piece = Number(sp.piece[i]);
          have[piece * 3 + SLOT[sp.slot[i] as string]] += Number(sp.votes[i]);
          at[piece] = [Number(sp.place_id[i]) - first, sp.district[i] as string];
        }
      }
      const parts = at.map((a, i) => (a ? `[${a[0]},${str(a[1])},${have[i * 3]},${have[i * 3 + 1]},${have[i * 3 + 2]}]` : "null"));
      pairs.push([r.office, "[" + parts.join(",") + "]"]);
    }
    out.push(["split", obj(pairs)]);
  }
  if (head.reconciled) out.push(["reconciled", obj(offices.filter((r) => r.reconciled).map((r) => [r.office, compact(r.reconciled)]))]);
  return obj(out) + "\n";
}

function main() {
  const t0 = performance.now();
  const args = process.argv.slice(2);
  const check = args.includes("--check");
  const outAt = args.indexOf("--out");
  const dir = outAt >= 0 ? args[outAt + 1] : join(ROOT, "public", "precincts", "results");
  const by = new Map<string, FileRow[]>();
  for (const r of parseCsv(readFileSync(join(STD, "precinct_converted", "files.csv"), "utf8"))) {
    const k = `${r.state} ${r.year}`;
    if (!by.has(k)) by.set(k, []);
    by.get(k)!.push(r);
  }
  let wrote = 0, same = 0;
  const differ: string[] = [];
  for (const [k, rows] of [...by].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const [st, year] = k.split(" ");
    const text = rebuild(st, year, rows);
    const path = join(dir, st, `${year}.json`);
    const onDisk = existsSync(path) ? readFileSync(path, "utf8") : null;
    if (onDisk === text) { same++; continue; }
    if (check) { differ.push(k); continue; }
    mkdirSync(join(dir, st), { recursive: true });
    writeFileSync(path, text);
    wrote++;
  }
  const secs = ((performance.now() - t0) / 1000).toFixed(1);
  if (check) {
    console.log(`precinct files: ${same} the same as the tables give, ${differ.length} differ (${secs} s)`);
    if (differ.length) { console.log("  " + differ.slice(0, 40).join(", ")); process.exit(1); }
  } else console.log(`precinct files: ${wrote} written, ${same} already as the tables give (${secs} s)`);
}

main();
