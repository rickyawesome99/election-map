import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseCsv } from "@/lib/turnout";
import { shownCandidate } from "@/lib/standard/names";
import type { Chamber } from "@/data/stateLegDistricts";

// Legislative candidates who were out before the round the results hold: Louisiana's first round where
// a runoff followed (2019, 2023) and Alaska's earlier ranked-choice rounds (2022, 2024). The results list
// only the deciding round, so these people are kept here for the one thing that still needs them: their
// campaign-finance filings stay on the district (the user's decision, 2026-12-23). Hand-kept:
// data-entry/state-leg-finance/first_round_candidates.csv. Read by lib/stateLegMoney.ts (the district's
// candidate list for money) and scripts/assign-state-leg-finance.ts (the pool a filing is matched to).

export type FirstRoundCandidate = { district: string; name: string; party: "D" | "R" | "O"; incumbent: boolean };

let cache: Map<string, FirstRoundCandidate[]> | null = null;
export function firstRoundCandidates(abbr: string, cycle: number, chamber: Chamber): FirstRoundCandidate[] {
  if (!cache) {
    cache = new Map();
    for (const r of parseCsv(readFileSync(join(process.cwd(), "data-entry", "state-leg-finance", "first_round_candidates.csv"), "utf8"))) {
      const key = `${r.state}|${r.cycle}|${r.chamber}`;
      const row: FirstRoundCandidate = { district: r.district, name: shownCandidate(r.candidate, r.state), party: r.party === "D" || r.party === "R" ? r.party : "O", incumbent: r.incumbent === "1" };
      cache.set(key, [...(cache.get(key) ?? []), row]);
    }
  }
  return cache.get(`${abbr}|${cycle}|${chamber}`) ?? [];
}
