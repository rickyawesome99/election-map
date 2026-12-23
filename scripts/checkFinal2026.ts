// Guards the final 2026 forecast (data/forecast-2026/, cut once from the frozen documents by
// scripts/standard/forecast-2026.ts (removed 2026-12-23, in git history)). Three checks, none of which runs the model:
//   1. every table and paper listed in tables.json still hashes to what was written, and no unlisted
//      file sits beside them;
//   2. every document, rebuilt from its tables and written in its text form, hashes to the file it was
//      frozen as (the hash recorded at the freeze on 2026-11-19, or the archive file's at the lock);
//   3. the 13 frozen hashes in tables.json are the ones in the freeze's own manifest (record/).
// It fails only if someone edits or regenerates the record.
//
// Run: npm run check-final-2026   (a CI step)

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { decode, parseCsv, type FlatSchema, type FlatTables } from "../lib/standard/flatJson";
import { TEXT_FORMS } from "../lib/standard/forecast2026Text";

const DIR = path.join(process.cwd(), "data", "forecast-2026");
const sha = (b: Buffer | string) => crypto.createHash("sha256").update(b).digest("hex");
type Listed = Record<string, { bytes: number; sha256: string }>;
const index = JSON.parse(fs.readFileSync(path.join(DIR, "tables.json"), "utf8")) as {
  documents: Record<string, FlatSchema & { sha256: string; text: string }>;
  files: Listed;
  record: Listed;
};
const problems: string[] = [];

const listed: Listed = { ...index.files, ...index.record };
for (const [name, want] of Object.entries(listed)) {
  const file = path.join(DIR, name);
  if (!fs.existsSync(file)) { problems.push(`${name}: missing`); continue; }
  if (sha(fs.readFileSync(file)) !== want.sha256) problems.push(`${name}: changed since it was written`);
}
const walk = (dir: string, under = ""): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name), `${under}${e.name}/`) : [`${under}${e.name}`]));
for (const name of walk(DIR)) if (name !== "tables.json" && name !== ".DS_Store" && !listed[name]) problems.push(`${name}: not listed in tables.json`);

if (!problems.length) {
  for (const [name, schema] of Object.entries(index.documents)) {
    const tables: FlatTables = {};
    for (const t of schema.tables) if (!t.implied) tables[t.name] = parseCsv(fs.readFileSync(path.join(DIR, `${t.name}.csv`), "utf8"));
    const write = TEXT_FORMS[schema.text];
    if (!write) { problems.push(`${name}: unknown text form ${schema.text}`); continue; }
    if (sha(write(decode(schema, tables))) !== schema.sha256) problems.push(`${name}: its tables no longer rebuild the document that was frozen`);
  }
  const frozen = JSON.parse(fs.readFileSync(path.join(DIR, "record", "frozen-manifest.json"), "utf8")) as { files: Listed };
  for (const [name, want] of Object.entries(frozen.files)) {
    if (index.documents[name]?.sha256 !== want.sha256) problems.push(`${name}: tables.json does not carry the hash recorded at the freeze`);
  }
}

if (problems.length) {
  console.error(`Final 2026 forecast FAILED:\n  ${problems.join("\n  ")}\nThe 2026 forecast is a record: restore these files from git rather than regenerating them.`);
  process.exit(1);
}
console.log(`Final 2026 forecast OK: ${Object.keys(index.files).length} tables and ${Object.keys(index.record).length} papers match their hashes; ${Object.keys(index.documents).length} documents rebuild to the files they were frozen as`);
