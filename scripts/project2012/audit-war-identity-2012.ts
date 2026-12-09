// Project 2012, Phase 8: same-surname candidates in one state whose WAR keys differ, where at least
// one of them ran in 2012–2015. Each group is either one person under two spellings (add to
// SAME_PERSON_IN_STATE in lib/candidateSlug.ts) or two people. Read-only; prints the groups.
// Usage: npx tsx --conditions=react-server scripts/project2012/audit-war-identity-2012.ts
import { computeWarTable, warCandidateKey } from "@/lib/tplCompute";

const war = computeWarTable();
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z ]/g, "").replace(/\s+/g, " ").trim();
const SUFFIX = /^(jr|sr|ii|iii|iv|v)$/;
const surname = (n: string) => { const p = norm(n).split(" ").filter((x) => !SUFFIX.test(x)); return p[p.length - 1] ?? ""; };
const byKey = new Map<string, { names: Set<string>; races: string[]; early: boolean; state: string; sur: string }>();
for (const r of war) {
  const k = warCandidateKey(r.state, r.party, r.candidate);
  const e = byKey.get(k) ?? { names: new Set(), races: [], early: false, state: r.state, sur: surname(r.candidate) };
  e.names.add(r.candidate); e.races.push(`${r.year} ${r.race}`); if (r.year < 2016) e.early = true;
  byKey.set(k, e);
}
const groups = new Map<string, string[]>();
for (const [k, e] of byKey) { const g = `${e.state}|${e.sur}`; groups.set(g, [...(groups.get(g) ?? []), k]); }
let n = 0;
for (const [g, keys] of [...groups].sort()) {
  if (keys.length < 2 || !keys.some((k) => byKey.get(k)!.early)) continue;
  n++;
  console.log(g);
  for (const k of keys) { const e = byKey.get(k)!; console.log(`   ${k}  [${[...e.names].join(" / ")}]  ${e.races.sort().join(", ")}`); }
}
console.log(n, "groups");
