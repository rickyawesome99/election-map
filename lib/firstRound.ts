import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// The round before a runoff, for the past-election pages' "First round" view: Georgia's and
// Mississippi's November general, Louisiana's all-party primary. The site counts those races on
// their runoff everywhere else. Ranked-choice races (Alaska, Maine's 2nd District) are here too: their first
// choices, every candidate; the site shows the final round, and TPL reads the first-choice party vote. data/firstRoundResults.json is written by
// scripts/build-first-round-results.py; keys are lib/pastElections.ts DECIDED_ON's
// ("senate-GA-2020-special", "house-LA-05-2026").

/** D, R, L(ibertarian), G(reen), I(ndependent), N (no party), W (write-ins), O (other). */
export type FirstRoundParty = "D" | "R" | "L" | "G" | "I" | "N" | "W" | "O";

export interface FirstRound {
  office: "senate" | "governor" | "house";
  state: string;
  year: number;
  /** ISO date of the round. */
  date: string;
  /** "General election", "Special general election", "All-party primary". */
  label: string;
  /** Set when a runoff followed. */
  runoffDate?: string;
  /** Ranked-choice races: "rcv" went to a tabulation (the page's other view is the final round), "majority"
   *  was won on first choices (the other view is the leader against the runner-up). Absent for a runoff. */
  mode?: "rcv" | "majority";
  source: string;
  /** Most votes first; every row's `votes` array below follows this order. */
  candidates: { name: string; party: FirstRoundParty; votes: number }[];
  total: number;
  counties: { fips: string; name: string; votes: number[]; total: number }[];
  /** Statewide races: by congressional district. `est` = share of the district's votes from divided counties. */
  districts?: { district: number; votes: number[]; total: number; est: number }[];
  districtNote?: string;
}

let cache: Record<string, FirstRound> | null = null;

export function firstRoundFor(key: string): FirstRound | null {
  cache ??= JSON.parse(readFileSync(join(process.cwd(), "data", "firstRoundResults.json"), "utf8")) as Record<string, FirstRound>;
  return cache[key] ?? null;
}
