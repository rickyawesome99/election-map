// A nested JSON document as flat tables, and back again, value for value and in the same key order.
//
// The frozen 2026 forecast was written as page-shaped JSON documents. Here each document is split into
// tables: one table per collection (a keyed map of records, or a list), one row per entry, one column
// per scalar field; a record nested inside a row becomes columns ("finance_detail.dem.spent"); a collection
// nested inside a row becomes a child table that repeats the parent's key columns. Nothing is
// computed, rounded or dropped: `decode(encode(doc))` serializes to the same text as the document.
//
// Pure functions, no file access: scripts/standard/forecast-2026.ts (removed 2026-12-23, in git history) writes the tables once,
// lib/final2026.ts reads them.

export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

/** How a document is cut into tables. Patterns are paths with the keys left out: ".field" steps into a
 *  record's field, "{}" into a map's entries, "[]" into a list's elements ("" is the document itself). */
export type FlatSpec = {
  /** The file-level name: table names start with it. */
  name: string;
  /** Objects that are keyed maps (not records), with the name of their key column. */
  maps: Record<string, string>;
  /** Lists of numbers stored whole in one cell ("1.5;2;3"), for long series that would repeat their keys on every row. */
  packed?: string[];
  /** Lists that are fixed rows of values (a year, a kind, a margin …): each position becomes a named column. */
  tuples?: Record<string, string[]>;
  /** Table names by collection pattern; the default joins the pattern's field names. */
  tables?: Record<string, string>;
};

export type FieldKind = "num" | "str" | "bool" | "json" | "nums" | "record" | "map" | "list" | "tuple";
export type FlatField = { col: string; path: string[]; kind: FieldKind; always?: boolean };
export type FlatTable = {
  name: string;
  /** The collection this table holds, as a pattern. */
  pattern: string;
  /** Key columns, outermost first: a map's key, or a list's position (from 0). */
  keys: string[];
  /** "value": the entries are scalars, in the column `value`. */
  scalar?: boolean;
  /** No file: every entry is a collection that its child table's rows give (the level above "races by office"). */
  implied?: boolean;
  /** Set when the rows list their keys in orders no single column order gives: each row's `_order` cell
   *  is the position here of the order its keys go in. */
  orders?: string[][];
  fields: FlatField[];
};
export type FlatSchema = { name: string; tables: FlatTable[] };
export type FlatTables = Record<string, string[][]>;

const snake = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, "$1_$2").replace(/[^A-Za-z0-9]+/g, "_").toLowerCase();
const isRecord = (v: Json): v is { [k: string]: Json } => v !== null && typeof v === "object" && !Array.isArray(v);
const SHORT = 4;

// ── cells ───────────────────────────────────────────────────────────────────────────────────────
// "" = the key is absent. null = "null" (for text: "\N"). Text is written as it is; an empty text is
// "\E" and a text that begins with a backslash gets one more.
function cell(kind: FieldKind, v: Json | undefined): string {
  if (v === undefined) return "";
  switch (kind) {
    case "num": return v === null ? "null" : String(v);
    case "bool": return v === null ? "null" : v ? "true" : "false";
    case "str": return v === null ? "\\N" : v === "" ? "\\E" : (v as string).startsWith("\\") ? "\\" + v : (v as string);
    case "nums": return v === null ? "null" : (v as number[]).length ? (v as (number | null)[]).map((x) => (x === null ? "null" : String(x))).join(";") : "[]";
    case "json": return JSON.stringify(v);
    default: return v === null ? "null" : "y"; // record, map, list: only whether it is there
  }
}
function uncell(kind: FieldKind, t: string): Json | undefined {
  if (t === "") return undefined;
  switch (kind) {
    case "num": return t === "null" ? null : Number(t);
    case "bool": return t === "null" ? null : t === "true";
    case "str": return t === "\\N" ? null : t === "\\E" ? "" : t.startsWith("\\\\") ? t.slice(1) : t;
    case "nums": return t === "null" ? null : t === "[]" ? [] : t.split(";").map((x) => (x === "null" ? null : Number(x)));
    case "json": return JSON.parse(t) as Json;
    case "record": return t === "null" ? null : {};
    case "map": return t === "null" ? null : {};
    case "tuple": return t === "null" ? null : [];
    default: return t === "null" ? null : [];
  }
}

// ── encode ──────────────────────────────────────────────────────────────────────────────────────
type Container = "record" | "map" | "list" | "nums" | "tuple";
type Draft = { table: FlatTable; rows: { keys: string[]; values: Map<string, Json | undefined> }[]; order: string[]; byCol: Map<string, { path: string[]; kinds: Set<string>; container?: Container; missing: boolean }> };

export function encode(doc: Json, spec: FlatSpec): { schema: FlatSchema; tables: FlatTables } {
  // pass 1: which lists of numbers are short everywhere (kept in the row) and which are packed by the spec
  const listStats = new Map<string, { scalar: boolean; numbers: boolean; max: number }>();
  (function scan(v: Json, pattern: string) {
    if (Array.isArray(v)) {
      const s = listStats.get(pattern) ?? listStats.set(pattern, { scalar: true, numbers: true, max: 0 }).get(pattern)!;
      s.max = Math.max(s.max, v.length);
      for (const x of v) {
        if (x !== null && typeof x === "object") s.scalar = false;
        if (x !== null && typeof x !== "number") s.numbers = false;
        scan(x, pattern + "[]");
      }
    } else if (isRecord(v)) {
      const map = pattern in spec.maps;
      for (const [k, x] of Object.entries(v)) scan(x, map ? pattern + "{}" : `${pattern}.${k}`);
    }
  })(doc, "");
  const inRow = (pattern: string) => { const s = listStats.get(pattern)!; return s.scalar && s.numbers && (s.max <= SHORT || (spec.packed ?? []).includes(pattern)); };

  const drafts = new Map<string, Draft>();
  const usedNames = new Set<string>();
  function draft(pattern: string, keys: string[], scalar: boolean): Draft {
    let d = drafts.get(pattern);
    if (!d) {
      const fields = pattern.split(/\{\}|\[\]/).join("").split(".").filter(Boolean);
      const taken = new Set(Object.values(spec.tables ?? {}));
      let name = spec.tables?.[pattern] ?? [spec.name, ...fields.map(snake)].join("_");
      while (!spec.tables?.[pattern] && (usedNames.has(name) || taken.has(name))) name += "_level";
      usedNames.add(name);
      d = { table: { name, pattern, keys, ...(scalar ? { scalar: true } : {}), fields: [] }, rows: [], order: [], byCol: new Map() };
      drafts.set(pattern, d);
    }
    return d;
  }
  const keyNames = (pattern: string): string[] => {
    // the key column of every map and list level on the way down
    const out: string[] = [];
    let at = "";
    for (const step of pattern.match(/\.[^.{[]+|\{\}|\[\]/g) ?? []) {
      if (step === "{}") out.push(spec.maps[at]);
      else if (step === "[]") out.push("n");
      at += step;
    }
    return out.map((k, i) => (out.indexOf(k) === i ? k : `${k}${out.slice(0, i).filter((x) => x === k).length + 1}`));
  };
  function put(d: Draft, row: Draft["rows"][number], path: string[], v: Json | undefined, container?: Container) {
    // an entry that is itself a scalar is the column "value"; one that is null or a collection is marked in "_"
    const col = path.map(snake).join(".") || (container ? "_" : "value");
    let c = d.byCol.get(col);
    if (!c) { c = { path, kinds: new Set(), container, missing: false }; d.byCol.set(col, c); d.order.push(col); }
    if (c.path.join("\u0000") !== path.join("\u0000")) throw new Error(`${d.table.name}: two fields share the column ${col} (${c.path.join(".")} and ${path.join(".")})`);
    if (!container) c.kinds.add(v === null ? "null" : typeof v);
    row.values.set(col, v);
  }
  // fills one row from a record (or a scalar entry); collections inside it become child tables
  function fill(d: Draft, row: Draft["rows"][number], v: Json, pattern: string, path: string[]) {
    if (Array.isArray(v)) {
      const names = spec.tuples?.[pattern];
      if (names) {
        if (v.length !== names.length) throw new Error(`${d.table.name}: a row of ${v.length} values where ${names.length} are named (${pattern})`);
        put(d, row, path, v, "tuple");
        v.forEach((x, i) => put(d, row, [...path, names[i]], x));
        return;
      }
      if (inRow(pattern)) { put(d, row, path, v, "nums"); return; }
      put(d, row, path, v, "list");
      collection(v.map((x, i) => [String(i), x] as [string, Json]), pattern + "[]", row.keys);
    } else if (isRecord(v)) {
      if (pattern in spec.maps) {
        put(d, row, path, v, "map");
        collection(Object.entries(v), pattern + "{}", row.keys);
      } else {
        if (path.length) put(d, row, path, v, "record");
        for (const [k, x] of Object.entries(v)) {
          if (x === null && (isContainer(`${pattern}.${k}`))) put(d, row, [...path, k], null, containerKind(`${pattern}.${k}`));
          else fill(d, row, x, `${pattern}.${k}`, [...path, k]);
        }
      }
    } else put(d, row, path, v);
  }
  // a pattern that holds an object or a list somewhere in the document: its null is a null container
  const containers = new Map<string, Container>();
  (function scan(v: Json, pattern: string) {
    if (Array.isArray(v) && spec.tuples?.[pattern]) containers.set(pattern, "tuple");
    else if (Array.isArray(v)) { containers.set(pattern, inRow(pattern) ? "nums" : "list"); v.forEach((x) => scan(x, pattern + "[]")); }
    else if (isRecord(v)) { const map = pattern in spec.maps; containers.set(pattern, map ? "map" : "record"); for (const [k, x] of Object.entries(v)) scan(x, map ? pattern + "{}" : `${pattern}.${k}`); }
  })(doc, "");
  const isContainer = (pattern: string) => containers.has(pattern);
  const containerKind = (pattern: string) => containers.get(pattern)!;

  function collection(entries: [string, Json][], pattern: string, parentKeys: string[]) {
    const scalar = !containers.has(pattern);
    const d = draft(pattern, keyNames(pattern), scalar);
    for (const [k, v] of entries) {
      const row = { keys: [...parentKeys, k], values: new Map<string, Json | undefined>() };
      d.rows.push(row);
      if (v === null && !scalar) put(d, row, [], null, containerKind(pattern)); // a null where a record or list would be
      else fill(d, row, v, pattern, []);
    }
  }
  // the document itself: a map or a list is a collection; a record is one row of a table with no keys
  if (Array.isArray(doc)) collection(doc.map((x, i) => [String(i), x] as [string, Json]), "[]", []);
  else if (isRecord(doc) && "" in spec.maps) collection(Object.entries(doc), "{}", []);
  else { const d = draft("", [], false); const row = { keys: [], values: new Map<string, Json | undefined>() }; d.rows.push(row); fill(d, row, doc, "", []); }

  const schema: FlatSchema = { name: spec.name, tables: [] };
  const tables: FlatTables = {};
  for (const d of drafts.values()) {
    // Column order: one order that every row's own key order is part of, so each rebuilt record lists its
    // keys as the document did (a key only some rows have can sit between two that all have).
    const after = new Map<string, Set<string>>(d.order.map((c) => [c, new Set<string>()]));
    const waits = new Map<string, number>(d.order.map((c) => [c, 0]));
    for (const r of d.rows) {
      let prev: string | null = null;
      for (const c of r.values.keys()) {
        if (prev !== null && !after.get(prev)!.has(c)) { after.get(prev)!.add(c); waits.set(c, waits.get(c)! + 1); }
        prev = c;
      }
    }
    const sorted: string[] = [];
    const left = new Set(d.order);
    while (left.size) {
      const next = d.order.find((c) => left.has(c) && waits.get(c) === 0);
      if (next === undefined) break;
      sorted.push(next);
      left.delete(next);
      for (const c of after.get(next)!) waits.set(c, waits.get(c)! - 1);
    }
    let variants: Map<string, number> | null = null;
    if (left.size) {
      // no single order: keep the columns as first seen and note each row's own order
      variants = new Map();
      for (const r of d.rows) { const k = [...r.values.keys()].join("\u0000"); if (!variants.has(k)) variants.set(k, variants.size); }
      d.table.orders = [...variants.keys()].map((k) => k.split("\u0000"));
    } else d.order = sorted;
    for (const col of d.order) {
      const c = d.byCol.get(col)!;
      const present = d.rows.filter((r) => r.values.has(col));
      let kind: FieldKind;
      if (c.container) kind = c.container;
      else {
        const kinds = [...c.kinds].filter((k) => k !== "null");
        kind = kinds.length === 0 ? "num" : kinds.length > 1 ? "json" : kinds[0] === "number" ? "num" : kinds[0] === "boolean" ? "bool" : "str";
      }
      // a record, map or list that every row has (and never as null) needs no column of its own
      const always = (kind === "record" || kind === "map" || kind === "list" || kind === "tuple") && present.length === d.rows.length && present.every((r) => r.values.get(col) !== null);
      d.table.fields.push({ col, path: c.path, kind, ...(always ? { always: true } : {}) });
    }
    if (d.table.keys.some((k) => d.table.fields.some((f) => f.col === k))) throw new Error(`${d.table.name}: a key column has a field's name (${d.table.keys.join(", ")})`);
    const cols = d.table.fields.filter((f) => !f.always);
    schema.tables.push(d.table);
    // a level whose entries are all non-empty collections is given by the rows of the table below it
    const f0 = d.table.fields[0];
    if (d.table.fields.length === 1 && f0.col === "_" && f0.always && (f0.kind === "map" || f0.kind === "list") && d.rows.every((r) => { const v = r.values.get("_") as Json; return Array.isArray(v) ? v.length > 0 : Object.keys(v as object).length > 0; })) { d.table.implied = true; continue; }
    const orderCell = (r: Draft["rows"][number]) => (variants ? [String(variants.get([...r.values.keys()].join("\u0000")))] : []);
    tables[d.table.name] = [[...d.table.keys, ...(variants ? ["_order"] : []), ...cols.map((f) => f.col)], ...d.rows.map((r) => [...r.keys, ...orderCell(r), ...cols.map((f) => cell(f.kind, r.values.get(f.col)))])];
  }
  return { schema, tables };
}

// ── decode ──────────────────────────────────────────────────────────────────────────────────────
export function decode(schema: FlatSchema, tables: FlatTables): Json {
  // tables parent first: a child's pattern extends its parent's
  const order = [...schema.tables].sort((a, b) => a.pattern.length - b.pattern.length);
  // every row object (or, for a scalar table, nothing) by its table's pattern and key chain
  const rows = new Map<string, Map<string, { [k: string]: Json }>>();
  let root: Json | undefined;
  const patterns = new Set(schema.tables.map((t) => t.pattern));
  // the table whose rows hold the collection at `pattern`, and the field path inside that row
  const owner = (pattern: string): { parent: string; path: string[] } | null => {
    const body = pattern.slice(0, -2);
    const steps = body.match(/\.[^.{[]+|\{\}|\[\]/g) ?? [];
    const path: string[] = [];
    while (steps.length && steps[steps.length - 1].startsWith(".")) path.unshift(steps.pop()!.slice(1));
    const parent = steps.join("");
    return parent === "" && !patterns.has("") ? null : { parent, path };
  };
  const at = (obj: { [k: string]: Json }, path: string[]): Json => path.reduce<Json>((o, k) => (o as { [k: string]: Json })[k], obj);
  const byPattern = new Map(schema.tables.map((t) => [t.pattern, t]));
  // the collection an implied level's entry is, made the first time a row below it needs it
  const ensure = (pattern: string, keys: string[]): { [k: string]: Json } => {
    const mine = rows.get(pattern)!;
    const id = keys.join("\u0000");
    let v = mine.get(id);
    if (v) return v;
    const t = byPattern.get(pattern)!;
    if (!t.implied) throw new Error(`${t.name}: no row ${keys.join(" / ")}`);
    v = (t.fields[0].kind === "list" ? [] : {}) as unknown as { [k: string]: Json };
    mine.set(id, v);
    const own = owner(pattern);
    const container = own ? at(ensure(own.parent, keys.slice(0, -1)), own.path) : (root ??= pattern.endsWith("[]") ? [] : {});
    if (pattern.endsWith("[]")) (container as Json[]).push(v);
    else (container as { [k: string]: Json })[keys[keys.length - 1]] = v;
    return v;
  };
  for (const t of order) {
    if (t.implied) { rows.set(t.pattern, new Map()); continue; }
    const [head, ...body] = tables[t.name];
    const col = new Map(head.map((h, i) => [h, i]));
    const mine = new Map<string, { [k: string]: Json }>();
    rows.set(t.pattern, mine);
    const own = t.pattern === "" ? null : owner(t.pattern);
    const isList = t.pattern.endsWith("[]");
    if (t.pattern !== "" && !own && root === undefined) root = isList ? [] : {};
    const nKeys = t.keys.length;
    const fieldOf = new Map(t.fields.map((f) => [f.col, f]));
    const variantFields = t.orders?.map((o) => o.map((c) => fieldOf.get(c)!));
    const selfValue = t.fields.find((f) => f.col === "value" && f.path.length === 0);
    const selfContainer = t.fields.find((f) => f.col === "_" && f.path.length === 0);
    for (const r of body) {
      // the value of this entry: a scalar, null, a collection of its own, or a record of the row's fields
      let value: Json;
      const cellOf = (f: FlatField | undefined) => (f ? (f.always ? "y" : r[col.get(f.col)!]) : "");
      const sv = cellOf(selfValue), sc = cellOf(selfContainer);
      if (sv !== "") value = uncell(selfValue!.kind, sv) as Json;
      else if (sc === "null") value = null;
      else if (sc !== "" && selfContainer!.kind !== "record" && selfContainer!.kind !== "tuple") {
        value = selfContainer!.kind === "nums" ? (uncell("nums", sc) as Json) : selfContainer!.kind === "list" ? [] : {};
        mine.set(r.slice(0, nKeys).join("\u0000"), value as { [k: string]: Json });
      } else {
        const obj = (selfContainer?.kind === "tuple" ? [] : {}) as { [k: string]: Json };
        for (const f of variantFields ? variantFields[Number(r[col.get("_order")!])] : t.fields) {
          if (f.path.length === 0) continue;
          const v = f.always ? (f.kind === "list" || f.kind === "tuple" ? [] : {}) : uncell(f.kind, r[col.get(f.col)!]);
          if (v === undefined) continue;
          let o = obj;
          for (let i = 0; i < f.path.length - 1; i++) o = o[f.path[i]] as { [k: string]: Json };
          if (Array.isArray(o)) o.push(v); // a named position of a fixed row of values
          else o[f.path[f.path.length - 1]] = v;
        }
        value = obj;
        mine.set(r.slice(0, nKeys).join("\u0000"), obj);
      }
      if (t.pattern === "") { root = value; continue; }
      const container = own ? at(ensure(own.parent, r.slice(0, nKeys - 1)), own.path) : root!;
      if (isList) (container as Json[]).push(value);
      else (container as { [k: string]: Json })[r[nKeys - 1]] = value;
    }
  }
  return root as Json;
}

/** RFC 4180 text of a table. */
export function toCsv(rows: string[][]): string {
  return rows.map((r) => r.map((c) => (/[",\n\r]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(",")).join("\n") + "\n";
}

/** RFC 4180 rows; most lines have no quoted field and are split directly. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let i = 0, quote = text.indexOf('"');
  const n = text.length;
  if (quote < 0) quote = n;
  while (i < n) {
    let end = text.indexOf("\n", i);
    if (end < 0) end = n;
    if (quote < i) { quote = text.indexOf('"', i); if (quote < 0) quote = n; }
    if (quote > end) { rows.push(text.slice(i, end).split(",")); i = end + 1; continue; }
    // a line with a quoted field: character by character (a quoted field may hold commas, quotes and line breaks)
    const row: string[] = [];
    let field = "", quoted = false;
    for (; i < n; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false; }
        else field += c;
      } else if (c === '"') quoted = true;
      else if (c === ",") { row.push(field); field = ""; }
      else if (c === "\n") break;
      else field += c;
    }
    row.push(field);
    rows.push(row);
    i++;
  }
  return rows;
}
