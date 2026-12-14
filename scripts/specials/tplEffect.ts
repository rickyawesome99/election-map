// State TPL for every state, one line each: run twice (TPL_SPECIAL_RULE=off TPL_LEG_SPECIALS=off, then plain)
// and diff, to measure what the special-election rule moves.
//   npx tsx --conditions=react-server scripts/specials/tplEffect.ts
import { statesData } from "@/data/statesData";
import { calculateStateTpl } from "@/lib/tplCompute";

for (const s of statesData) {
  if (s.abbr === "DC") continue;
  console.log(s.abbr, calculateStateTpl(s.abbr, s.name).toFixed(3));
}
