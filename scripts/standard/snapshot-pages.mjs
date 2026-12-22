// Saves the visible text of every server-rendered page, so a later run can be compared with it.
//   node scripts/standard/snapshot-pages.mjs <name> [--base http://localhost:3000] [--only /house]
// Output (untracked): .standard-work/pages/<name>/{manifest.json, text/<path>.txt.gz}
// Candidate and county pages are static shells that fetch public/candidate-data and public/county-data,
// so they are covered by snapshot-files.py instead of being rendered here.
import { mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";

const args = process.argv.slice(2);
const name = args[0];
if (!name || name.startsWith("--")) { console.error("usage: snapshot-pages.mjs <name> [--base URL] [--only PREFIX] [--workers N]"); process.exit(1); }
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BASE = opt("--base", "http://localhost:3000");
const ONLY = opt("--only", "");
const WORKERS = Number(opt("--workers", "3"));
const OUT = join(".standard-work", "pages", name);
const SKIP = [/^\/candidates\//, /^\/states\/[^/]+\/counties\//];
// Pages the sitemap leaves out; the last two also list detail pages that are followed.
const EXTRA = ["/specials", "/analysis/statewide-offices", "/precincts", "/analysis/calendar", "/analysis/state-leg-models", "/analysis/delegation", "/analysis", "/about", "/house", "/senate", "/governor", "/model"];
const FOLLOW = [/^\/specials\/[^/"?#]+$/, /^\/statewide\/[^/"?#]+\/\d{4}$/];

async function get(path, tries = 4) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(BASE + path, { redirect: "manual", signal: AbortSignal.timeout(180000) });
      const body = r.status >= 300 && r.status < 400 ? "REDIRECT " + (r.headers.get("location") ?? "") : await r.text();
      if (r.status >= 500 && i < tries) throw new Error("status " + r.status);
      return { status: r.status, body };
    } catch (e) {
      if (i >= tries) return { status: 0, body: "FETCH FAILED " + e.message };
      await new Promise((ok) => setTimeout(ok, 5000 * (i + 1)));
    }
  }
}
const ENT = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#x27;": "'", "&#39;": "'", "&nbsp;": " " };
function visibleText(html) {
  return html
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ").replace(/<style\b[\s\S]*?<\/style>/gi, " ").replace(/<template\b[\s\S]*?<\/template>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<\/(p|div|tr|li|h[1-6]|section|table|dd|dt|figcaption|text)>/gi, "\n").replace(/<br\s*\/?>/gi, "\n").replace(/<\/(td|th)>/gi, "\t")
    .replace(/<[^>]+>/g, "")
    .replace(/&(amp|lt|gt|quot|#x27|#39|nbsp);/g, (m) => ENT[m])
    .split("\n").map((l) => l.replace(/[ \t]+/g, " ").trim()).filter(Boolean).join("\n");
}

let urls = new Set(EXTRA);
for (let i = 0; i < 20; i++) {
  const r = await get(`/sitemap/${i}.xml`, 1);
  if (r.status !== 200) break;
  for (const m of r.body.matchAll(/<loc>https?:\/\/[^/]+([^<]*)<\/loc>/g)) urls.add(m[1] || "/");
}
// Special election and statewide office pages are not in the sitemap; they are linked from these pages.
const hubs = ["/specials", "/analysis/statewide-offices", ...[...urls].filter((u) => /^\/states\/[a-z]{2}$/.test(u))];
for (const hub of hubs) {
  const r = await get(hub);
  for (const m of r.body.matchAll(/href="([^"]+)"/g)) if (FOLLOW.some((re) => re.test(m[1]))) urls.add(m[1]);
}
const list = [...urls].filter((u) => !SKIP.some((re) => re.test(u)) && (!ONLY || u.startsWith(ONLY))).sort();
mkdirSync(OUT, { recursive: true });
const manifestPath = join(OUT, "manifest.json");
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : {};
const todo = list.filter((u) => !(u in manifest) || manifest[u].status === 0 || manifest[u].status >= 500);
console.log(`${list.length} pages, ${todo.length} to fetch → ${OUT}`);
let done = 0, bad = 0, streak = 0;
const save = () => writeFileSync(manifestPath, JSON.stringify(manifest));
async function worker() {
  for (;;) {
    const u = todo.shift();
    if (u === undefined) return;
    const r = await get(u);
    const text = r.status === 200 ? visibleText(r.body) : r.body.slice(0, 300);
    const file = join(OUT, "text", (u === "/" ? "/_root" : u) + ".txt.gz");
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, gzipSync(text));
    manifest[u] = { status: r.status, sha: createHash("sha256").update(text).digest("hex").slice(0, 16), chars: text.length };
    if (r.status !== 200) bad++;
    // A run of server errors means the site is down, not that the pages are broken: stop and say so.
    streak = r.status >= 500 || r.status === 0 ? streak + 1 : 0;
    if (streak >= 15) { save(); console.error(`stopped: ${streak} server errors in a row (last ${u}). Fix the server and run again; failed pages are retried.`); process.exit(2); }
    if (++done % 200 === 0) { save(); console.log(`${done}/${done + todo.length}  not-200: ${bad}`); }
  }
}
await Promise.all(Array.from({ length: WORKERS }, worker));
save();
const by = {}; for (const v of Object.values(manifest)) by[v.status] = (by[v.status] ?? 0) + 1;
console.log("done", JSON.stringify(by));
