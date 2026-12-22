// Lists pages whose saved text differs between two snapshots.
//   node scripts/standard/compare-pages.mjs <before> <after> [--show N]
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { join } from "node:path";
const [a, b] = process.argv.slice(2);
const show = Number((process.argv[process.argv.indexOf("--show") + 1]) || 5);
const dir = (n) => join(".standard-work", "pages", n);
const A = JSON.parse(readFileSync(join(dir(a), "manifest.json"), "utf8")), B = JSON.parse(readFileSync(join(dir(b), "manifest.json"), "utf8"));
const text = (n, u) => gunzipSync(readFileSync(join(dir(n), "text", (u === "/" ? "/_root" : u) + ".txt.gz"))).toString().split("\n");
const only = (X, Y) => Object.keys(X).filter((u) => !(u in Y)).sort();
const changed = Object.keys(A).filter((u) => u in B && (A[u].sha !== B[u].sha || A[u].status !== B[u].status)).sort();
console.log(`${Object.keys(A).length} before, ${Object.keys(B).length} after; changed ${changed.length}, gone ${only(A, B).length}, new ${only(B, A).length}`);
for (const u of only(A, B).slice(0, 20)) console.log("gone", u);
for (const u of only(B, A).slice(0, 20)) console.log("new ", u);
const section = {}; for (const u of changed) { const k = u.split("/").slice(0, 2).join("/"); section[k] = (section[k] ?? 0) + 1; }
console.log(JSON.stringify(section));
for (const u of changed.slice(0, show)) {
  const x = text(a, u), y = new Set(text(b, u)), xs = new Set(x);
  console.log("\n" + u);
  for (const l of x.filter((l) => !y.has(l)).slice(0, 8)) console.log("  - " + l.slice(0, 160));
  for (const l of [...y].filter((l) => !xs.has(l)).slice(0, 8)) console.log("  + " + l.slice(0, 160));
}
process.exit(changed.length || only(A, B).length ? 1 : 0);
