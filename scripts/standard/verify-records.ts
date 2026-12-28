// Compares every record the site builds from data/standard/ with the race files as the site held
// them in December 2026 (data-entry/site_files_2026-12/, frozen copies of the files the standard
// replaced) and with the result files still in data-entry/. Run: npm run standard:verify-ts
// Every section must print 0 differences.
//
// A figure the build corrected (data/standard/corrections_applied.csv) is expected to differ from its file:
// such a difference is printed under "of corrected races" and does not fail the run. A difference counts as
// one when the record names the correction's state, holds the correction's old value on the file's side and
// its new value on the standard's (shares, margins and totals of the same record move with it). Where only
// fingerprints are compared (county modules, district tables), the state and the correction's level decide.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { PastResult, PresResult } from "@/data/forecastData";
import { stateLegResults } from "@/lib/stateLegResults";
import * as R from "@/lib/raceData";
import { standardSpecials } from "@/lib/standard/specials";
import { statewideRaceRows } from "@/lib/standard/statewide";
import { results2026CandidateRows, results2026RaceRows } from "@/lib/standard/results2026";
import { parseCsv, specialDetailRows } from "@/lib/standard/tables";
import { FIPS_TO_STATE } from "@/lib/fips";

/** The standard name a record carries beside the source's spelling (the name printed): not in the older files. */
const SHOWN_KEYS = new Set(["demShown", "repShown", "shown"]);

/** Canonical text of a value: keys sorted, undefined and false dropped (an absent flag and a false one read the same). */
function canon(v: unknown): string {
  return JSON.stringify(v, (_k, x) => {
    if (x && typeof x === "object" && !Array.isArray(x)) {
      const o: Record<string, unknown> = {};
      for (const k of Object.keys(x).sort()) if (x[k] !== undefined && x[k] !== false && !SHOWN_KEYS.has(k)) o[k] = x[k];
      return o;
    }
    return x;
  });
}

type Applied = { id: string; level: string; race_id: string; round: string; place_id: string; candidate: string; source: string; old: string; new: string };
const appliedPath = join(process.env.STANDARD_DIR ?? join(process.cwd(), "data", "standard"), "corrections_applied.csv");
const applied: Applied[] = (() => {
  let text = "";
  try { text = readFileSync(appliedPath, "utf8"); } catch { return []; }
  const [head, ...body] = parseCsv(text);
  return body.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])) as Applied);
})();
const holds = (text: string, figure: string) => new RegExp(`(^|[^0-9.])${figure}([^0-9]|$)`).test(text);
const FINGERPRINTS = /^[\[\]{}",:\w]*$/;
/** The applied correction that accounts for a difference, if one does (see the note at the top). */
function correctionFor(sectionName: string, label: string, a: string, b: string): Applied | undefined {
  const printsOnly = /[0-9a-f]{16}/.test(a) && FINGERPRINTS.test(a) && FINGERPRINTS.test(b);
  return applied.find((c) => {
    const st = c.race_id.split("-")[1] ?? "";
    // the state by its letters, or by its number at the head of a district code ("house 4807")
    const fips = Object.keys(FIPS_TO_STATE).find((f) => FIPS_TO_STATE[f].abbr === st) ?? "--";
    const named = label.includes(c.race_id) || new RegExp(`(^|[^A-Za-z])${st}([^A-Za-z]|$)`, "i").test(label) || new RegExp(`(^|\\D)${fips}\\d\\d(\\D|$)`).test(label) || a.includes(`"${st}"`);
    if (printsOnly) {
      if (sectionName.startsWith("County results")) return c.level === "county" && named;
      if (sectionName.startsWith("District table")) return c.level === "district" && (named || /^(fingerprint )?[\d ]+$/.test(label));
      return false;
    }
    if (!named) return false;
    // a by-district file that prints a total and no other-votes column: a corrected "slot O" shows only as the total moved by the same amount
    if (c.level === "district" && c.candidate === "slot O" && c.new !== "absent" && label.endsWith((c.place_id.split("@")[0].split("-").pop() ?? "").padStart(2, "0")) && label.split(" ").includes(c.race_id.slice(0, 4))) {
      const step = Number(c.new) - Number(c.old);
      const total = /"total_votes":"(\d+)"/.exec(a)?.[1];
      if (total && step && holds(b, String(Number(total) + step))) return true;
    }
    if (!holds(a, c.old)) return false;
    return c.new === "absent" ? !holds(b, c.old) : holds(b, c.new);
  });
}

const sections: [string, number, string[], string[]][] = [];
function section(name: string, run: (differ: (label: string, want: unknown, have: unknown) => void) => number) {
  const out: string[] = [], corrected: string[] = [];
  const absent = applied.filter((c) => c.new === "absent").length;
  const n = run((label, want, have) => {
    const a = canon(want) ?? "(none)", b = canon(have) ?? "(none)";
    if (a === b) return;
    const c = correctionFor(name, label, a, b);
    // a line a correction took out: the file has that many rows more
    if (!c && label === "row count" && absent && typeof want === "number" && typeof have === "number" && want > have && want - have <= absent) return void corrected.push(`${label}: ${want} in the file, ${have} in the standard (${absent} line${absent > 1 ? "s" : ""} taken out by correction)`);
    if (c) corrected.push(`${label} (correction ${c.id}: ${c.race_id} ${c.candidate} ${c.old} -> ${c.new})`);
    else out.push(`${label}\n      today    ${a.slice(0, 300)}\n      standard ${b.slice(0, 300)}`);
  });
  sections.push([name, n, out, corrected]);
}

// The race files as the site held them in December 2026 (data-entry/site_files_2026-12/, frozen).
type Filed = PastResult & { office: string; key: string; list: string; name?: string; state?: string };
const site = JSON.parse(readFileSync(join(process.cwd(), "data-entry", "site_files_2026-12", "races.json"), "utf8")) as { fedRaces: Filed[]; pres: PresResult[] };
const siteLeg = (JSON.parse(readFileSync(join(process.cwd(), "data-entry", "site_files_2026-12", "stateleg.json"), "utf8")) as { legResults: { abbr: string; year: number; chamber: "house" | "senate"; source: string; note: string | null; districts: Record<string, unknown> }[] }).legResults;
const specialsRaw = JSON.parse(readFileSync(join(process.cwd(), "data-entry", "site_files_2026-12", "special_elections.json"), "utf8")) as { id: string }[];

/** office | list | key -> that entry's past results, in the order filed. */
const filed = new Map<string, PastResult[]>();
for (const { office, key, list, name: _n, state: _s, ...p } of site.fedRaces) {
  const k = `${office}|${list}|${key}`;
  if (!filed.has(k)) filed.set(k, []);
  filed.get(k)!.push(p);
}
const seen = new Set<string>();

// Changes made in the past-results files themselves since the copy was frozen (docs/data-standard.md, "3.5"):
// not the copy's any more, and not corrections. (1) A printed share or margin was set to what the votes give:
// allowed where the standard's figure is the votes' figure. (2) A race total entered from the state office,
// "year:total in the copy:total now": Louisiana's 2023 governor primary (the 64 parishes added up) and 15
// Senate totals that included blank, over and under votes.
const PAST_TOTALS = new Set([
  "2023:1062504:1062498",
  "2012:437159:430483", "2014:369703:353774", "2016:437664:416562", "2018:398657:388351", "2022:419363:408517", // Hawaii
  "2012:3184196:3156553", "2014:2186789:2084972", "2018:2752665:2707090", "2020:3658005:3564136", // Massachusetts
  "2016:320467:313809", "2022:291955:287100", // Vermont
  "2012:292746:292762", // Vermont 2012: other votes from the canvassing committee report (correction C03719, on the Other line the file does not print)
  "2020:1700130:1671828", "2022:1230416:1216646", // Iowa
  "2020:828305:819183", // Maine
  "2024:1472387:1463509", // Utah
  "2024:820782:821072", "2018:634345:634409", // Maine Senate: the corrected tabulation of 5 December 2024; the Others line of 2018
  "2020:3020296:3020388", // Indiana governor: Rainwater 345,567 in the certified results, 92 more than the file's remainder
  // Massachusetts House 2016-2024 (the state's "All Others" added), Massachusetts governor 2014-2022, Vermont (2026-12-25, state election archives)
  "2016:320818:321539", "2016:275487:280411", "2016:344232:344592", "2016:378878:379213", "2016:285606:289807", "2016:308923:314055", "2016:253354:256911", "2016:373763:374265", "2016:379484:379895", "2018:211790:216900", "2018:284723:284893", "2018:279192:279327", "2018:245289:251016", "2018:311099:311324", "2018:333810:333975", "2018:216557:220411", "2018:259159:263307", "2018:323810:323928", "2020:276650:285332", "2020:382074:382452", "2020:286896:293539", "2020:411576:412823", "2020:395778:396183", "2020:437072:437677", "2020:306744:308650", "2020:383000:385401", "2020:424240:424601", "2020:354837:354840", "2022:256021:256399", "2022:272595:272871", "2022:243081:243301", "2022:201882:208279", "2022:275485:275671", "2022:314884:315081", "2022:178954:179511", "2022:272113:272564", "2022:334170:334320", "2024:356877:358058", "2024:365506:366328", "2024:264698:271559", "2024:290446:297725", "2024:286689:291890", "2024:321186:328377", "2024:232094:239001", "2024:376070:376830", "2024:445753:446395", "2012:289931:290643", "2022:2485728:2485796", "2018:2674658:2674615", "2014:2158412:2158326", "2024:362848:362837", "2022:285075:284801", "2020:362390:362711", "2018:272330:272624", 
]);
// Candidate figures set to the state's in the same files, "year:votes in the copy:votes now" (Massachusetts House 7 2018 and Senate 2024; Vermont 2012 and 2020).
const PAST_VOTES = new Set(["2024:427331:427570", "2024:284338:284434", "2018:216557:216559", "2020:238827:238833", "2012:208600:209312", "2020:99214:99215", "2024:2041693:2041668", "2024:1365445:1365440"]);
let pastIntended = 0;
function settlePast(want: PastResult[], have: PastResult[]): PastResult[] {
  if (want.length !== have.length) return want;
  return want.map((w, i) => {
    const h = have[i];
    if (w.year !== h.year) return w;
    const out = { ...w } as PastResult & Record<string, unknown>;
    for (const f of ["demVotes", "repVotes"] as const) if (w[f] !== h[f] && PAST_VOTES.has(`${w.year}:${w[f]}:${h[f]}`)) { out[f] = h[f]; pastIntended++; }
    if (out.demVotes !== h.demVotes || out.repVotes !== h.repVotes) return w;
    if (w.totalVotes !== h.totalVotes && PAST_TOTALS.has(`${w.year}:${w.totalVotes}:${h.totalVotes}`)) { out.totalVotes = h.totalVotes; pastIntended++; }
    const t = h.totalVotes ?? 0;
    if (!t || out.totalVotes !== h.totalVotes) return out;
    const votes = { demPct: ((h.demVotes ?? 0) / t) * 100, repPct: ((h.repVotes ?? 0) / t) * 100, margin: (((h.repVotes ?? 0) - (h.demVotes ?? 0)) / t) * 100 };
    for (const f of ["demPct", "repPct", "margin"] as const) {
      const hv = h[f];
      // a margin is the votes' margin, or the difference of the two shares as printed (two decimals each)
      const ok = typeof hv === "number" && (Math.abs(hv - votes[f]) < 0.0051 || (f === "margin" && Math.abs(hv - (Math.round(votes.repPct * 100) - Math.round(votes.demPct * 100)) / 100) < 0.0051));
      if (w[f] !== hv && ok) { out[f] = hv as number; pastIntended++; }
    }
    return out;
  });
}

function lists(differ: (label: string, want: unknown, have: unknown) => void, office: string, list: string, entries: { key: string; pastResults?: PastResult[] }[]): number {
  let n = 0;
  for (const e of entries) {
    const k = `${office}|${list}|${e.key}`;
    seen.add(k);
    const want = filed.get(k) ?? [];
    n += want.length;
    differ(`${office} ${e.key} (${list})`, settlePast(want, e.pastResults ?? []), e.pastResults ?? []);
  }
  return n;
}

section("Senate past results", (differ) =>
  lists(differ, "senate", "up2026", R.senateData.map((r) => ({ key: r.id, pastResults: r.pastResults })))
  + lists(differ, "senate", "noElection", R.senateNoElection.map((r) => ({ key: r.abbr, pastResults: r.pastResults })))
  + lists(differ, "senate", "holdover", R.senateHoldovers.map((r) => ({ key: r.abbr + "-2", pastResults: r.pastResults }))));

section("Governor past results", (differ) =>
  lists(differ, "governor", "up2026", R.governorData.map((r) => ({ key: r.id, pastResults: r.pastResults })))
  + lists(differ, "governor", "noElection", R.governorNoElection.map((r) => ({ key: r.abbr, pastResults: r.pastResults }))));

section("House past results", (differ) =>
  lists(differ, "house", "up2026", R.houseData.map((r) => ({ key: r.id, pastResults: r.pastResults })))
  + lists(differ, "house", "formerDistrict", Object.entries(R.housePastResults).map(([key, pastResults]) => ({ key, pastResults }))));

section("Every filed race list has a reader", (differ) => {
  differ("lists nothing reads", [...filed.keys()].filter((k) => !seen.has(k)), []);
  differ("former districts, in order", [...filed.keys()].filter((k) => k.startsWith("house|formerDistrict|")).map((k) => k.split("|")[2]), Object.keys(R.housePastResults));
  return filed.size;
});

section("Presidential results by state", (differ) => {
  const want: Record<string, PresResult[]> = {};
  for (const p of site.pres) (want[p.stateAbbr] ??= []).push(p);
  differ("states, in order", Object.keys(want), Object.keys(R.presPastResults));
  for (const [st, list] of Object.entries(want)) differ(`president ${st}`, list, R.presPastResults[st] ?? []);
  return site.pres.length;
});

// Districts changed in data-entry/state-leg-results/ since the copy was frozen: no longer the copy's.
const LEG_CHANGED: Record<string, string> = {
  "IA 2022 house 38": "2026-12-24 (Iowa 2022 county files): a third candidate on the ballot was missing from the compiled file (Michael Wood 503); county auditors' precinct results as posted by the Secretary of State",
  "IA 2022 house 40": "2026-12-24 (Iowa 2022 county files): a third candidate on the ballot was missing from the compiled file (Jeni Kadel 469); county auditors' precinct results as posted by the Secretary of State",
  "IA 2022 house 48": "2026-12-24 (Iowa 2022 county files): a third candidate on the ballot was missing from the compiled file (Luke Barnes 317); county auditors' precinct results as posted by the Secretary of State",
  "IA 2022 house 85": "2026-12-24 (Iowa 2022 county files): a third candidate on the ballot was missing from the compiled file (Jacob Wenck 484); county auditors' precinct results as posted by the Secretary of State",
  "IA 2022 senate 42": "2026-12-24 (Iowa 2022 county files): a third candidate on the ballot was missing from the compiled file (Bruce A. Gardner 954); county auditors' precinct results as posted by the Secretary of State",
  "LA 2015 house 72": "2026-12-24 (first rounds): the runoff's winner is Robby Carter (8,156), not a second Hunter Carter; Louisiana Secretary of State, 21 November 2015",
  "WV 2016 senate 3": "2026-12-24 (hand downloads): the file summed the regular seat and the same-day special for the unexpired term; the regular seat is Boley 27,172, Vanzile 14,826 (Secretary of State official results)",
  "VA 2019 house 86": "2026-12-24 (hand downloads): the February 2019 special (Samirah 3,740, Nelson 2,162) taken out of the regular race; November was Samirah 14,730 with no Republican (Department of Elections precinct results)",
  "AZ 2022 senate 6": "2026-12-24 (certified write-ins): write-in candidates the official canvass lists with a party are lines of the race (Arizona Secretary of State, canvass of 5 December 2022)",
  "AZ 2022 senate 7": "2026-12-24 (certified write-ins): write-in candidates the official canvass lists with a party are lines of the race (Arizona Secretary of State, canvass of 5 December 2022)",
  "AZ 2022 senate 14": "2026-12-24 (certified write-ins): write-in candidates the official canvass lists with a party are lines of the race (Arizona Secretary of State, canvass of 5 December 2022)",
  "AZ 2022 senate 20": "2026-12-24 (certified write-ins): write-in candidates the official canvass lists with a party are lines of the race (Arizona Secretary of State, canvass of 5 December 2022)",
  "AZ 2022 senate 22": "2026-12-24 (certified write-ins): write-in candidates the official canvass lists with a party are lines of the race (Arizona Secretary of State, canvass of 5 December 2022)",
  "AZ 2022 house 22": "2026-12-24 (certified write-ins): write-in candidates the official canvass lists with a party are lines of the race (Arizona Secretary of State, canvass of 5 December 2022)",
  "OH 2018 house 1": "2026-12-24 (stage 3 leftovers): the minor-party candidate on the ballot added from the Secretary of State's amended canvass",
  "OH 2018 house 2": "2026-12-24 (stage 3 leftovers): the minor-party candidate on the ballot added from the Secretary of State's amended canvass",
  "OH 2018 house 26": "2026-12-24 (stage 3 leftovers): the minor-party candidate on the ballot added from the Secretary of State's amended canvass",
  "OH 2018 house 55": "2026-12-24 (stage 3 leftovers): the minor-party candidate on the ballot added from the Secretary of State's amended canvass",
  "OH 2018 house 68": "2026-12-24 (stage 3 leftovers): the minor-party candidate on the ballot added from the Secretary of State's amended canvass",
  "OH 2018 house 77": "2026-12-24 (stage 3 leftovers): the minor-party candidate on the ballot added from the Secretary of State's amended canvass",
  "OH 2018 house 86": "2026-12-24 (stage 3 leftovers): the minor-party candidate on the ballot added from the Secretary of State's amended canvass",
  "OH 2018 senate 13": "2026-12-24 (stage 3 leftovers): the minor-party candidate on the ballot added from the Secretary of State's amended canvass",
  "OH 2018 senate 19": "2026-12-24 (stage 3 leftovers): the minor-party candidate on the ballot added from the Secretary of State's amended canvass",
  "TN 2012 house 3": "2026-12-24 (hand downloads): the Green candidate on the ballot added from the state's county totals",
  "TN 2012 house 13": "2026-12-24 (hand downloads): the independent candidate on the ballot added from the state's county totals",
  "TN 2012 house 32": "2026-12-24 (hand downloads): the independent candidate on the ballot added from the state's county totals",
  "TN 2012 house 69": "2026-12-24 (hand downloads): the independent candidate on the ballot added from the state's county totals",
  "TN 2012 house 70": "2026-12-24 (hand downloads): the independent candidate on the ballot added from the state's county totals",
  "TN 2012 house 75": "2026-12-24 (hand downloads): the independent candidate on the ballot added from the state's county totals",
  "AL 2018 house 100": "2026-12-24 (stage 3.3): Gaston 11,963 -> 12,086, the Secretary of State's certified results",
  "CO 2020 house 51": "2026-12-24 (stage 3.3): the Democratic write-in's 2,390 votes added from the state abstract",
  "CT 2018 house 35": "2026-12-24 (stage 3.3): MacLachlan's second ballot line and the Green candidate added from the Secretary of the State's data",
  "VA 2025 house 48": "2026-12-24 (stage 3.3): the January 2024 special taken out of the regular race",
  "WV 2024 senate 3": "2026-12-24 (stage 3): the unopposed winner is marked",
  "WV 2024 senate 17": "2026-12-24 (stage 3): the winner is marked",
  "LA 2015 house 60": "2026-12-24 (stage 3): the winner is marked (no runoff was held: the Secretary of State lists none for 21 November 2015, and Brown, first in the primary, took the seat)",
  "AK 2022 house 11": "2026-12-26 (Alaska ranked choice): the final round is the Division of Elections' RCV report (recount where there was one), not our tabulation of the cast vote record",
  "AK 2022 house 15": "2026-12-26 (Alaska ranked choice): the final round is the Division of Elections' RCV report (recount where there was one), not our tabulation of the cast vote record",
  "AK 2022 house 18": "2026-12-26 (Alaska ranked choice): the final round is the Division of Elections' RCV report (recount where there was one), not our tabulation of the cast vote record",
  "AK 2022 senate E": "2026-12-26 (Alaska ranked choice): the final round is the Division of Elections' RCV report (recount where there was one), not our tabulation of the cast vote record",
  "AK 2024 house 6": "2026-12-26 (Alaska ranked choice): the final round is the Division of Elections' RCV report (recount where there was one), not our tabulation of the cast vote record",
  "AK 2024 house 28": "2026-12-26 (Alaska ranked choice): the final round is the Division of Elections' RCV report (recount where there was one), not our tabulation of the cast vote record; the recount elected Moore, 3,243 to 3,234",
  "AK 2024 house 36": "2026-12-26 (Alaska ranked choice): the final round is the Division of Elections' RCV report (recount where there was one), not our tabulation of the cast vote record",
  "AK 2024 house 38": "2026-12-26 (Alaska ranked choice): the final round is the Division of Elections' RCV report (recount where there was one), not our tabulation of the cast vote record",
  "AK 2024 house 40": "2026-12-26 (Alaska ranked choice): the final round is the Division of Elections' RCV report (recount where there was one), not our tabulation of the cast vote record",
  "AK 2024 senate D": "2026-12-26 (Alaska ranked choice): the final round is the Division of Elections' RCV report (recount where there was one), not our tabulation of the cast vote record",
  "AK 2024 senate F": "2026-12-26 (Alaska ranked choice): the final round is the Division of Elections' RCV report (recount where there was one), not our tabulation of the cast vote record",
  "AK 2024 senate L": "2026-12-26 (Alaska ranked choice): the final round is the Division of Elections' RCV report (recount where there was one), not our tabulation of the cast vote record",
};
// Vermont House 2012 to 2020 (2026-12-26): the copy holds 12 groups of districts each year ("Rutland-5"); the standard holds the districts the state drew
// ("Rutland-5-1" to "Rutland-5-4"), from the state's election archive. A group is compared as the sum of its districts: every candidate, with the same votes.
const VT_GROUP_YEARS = new Set([2012, 2014, 2016, 2018, 2020]);
// On the 2014 ballot, in the state's archive, and not in the copy.
const VT_ADDED = new Set(["Loyal Ploof", "Roy Collette", "Lillith Soleil", "Dana Rushford"]);
type VtLine = { name: string; party: string; votes: number };
const vtParts = (districts: Record<string, unknown>, group: string) => Object.keys(districts).filter((k) => k.startsWith(`${group}-`) && /^\d+$/.test(k.slice(group.length + 1)));
const vtLines = (list: VtLine[]) => list.map((c) => `${c.name}|${c.party}|${c.votes}`).sort();
section("Legislative district results", (differ) => {
  let n = 0;
  const have = stateLegResults;
  const order: Record<string, Record<string, string[]>> = {};
  for (const e of siteLeg) ((order[e.abbr] ??= {})[String(e.year)] ??= []).push(e.chamber);
  differ("states, in order", Object.keys(order), Object.keys(have));
  for (const [abbr, years] of Object.entries(order)) differ(`${abbr}: years and chambers, in order`, Object.entries(years), Object.entries(have[abbr] ?? {}).map(([y, c]) => [y, Object.keys(c)]));
  for (const e of siteLeg) {
    const mine = have[e.abbr]?.[String(e.year)]?.[e.chamber];
    differ(`${e.abbr} ${e.year} ${e.chamber}: source and note`, { source: e.source, note: e.note ?? undefined }, { source: mine?.source, note: mine?.note });
    const now = mine?.districts ?? {};
    const groups = e.abbr === "VT" && e.chamber === "house" && VT_GROUP_YEARS.has(Number(e.year)) ? Object.keys(e.districts).filter((k) => !now[k] && vtParts(now, k).length > 1) : [];
    const partOf = new Map(groups.flatMap((g) => vtParts(now, g).map((k) => [k, g] as const)));
    differ(`${e.abbr} ${e.year} ${e.chamber}: districts, in order`, Object.keys(e.districts), Object.keys(now).map((k) => partOf.get(k) ?? k).filter((k, i, all) => all.indexOf(k) === i));
    for (const [key, d] of Object.entries(e.districts)) {
      if (LEG_CHANGED[`${e.abbr} ${e.year} ${e.chamber} ${key}`]) continue;
      n++;
      if (groups.includes(key)) {
        const split = vtParts(now, key).flatMap((k) => (now[k] as { candidates: VtLine[] }).candidates);
        differ(`${e.abbr} ${e.year} ${e.chamber} ${key}: the candidates of its districts`, vtLines((d as { candidates: VtLine[] }).candidates), vtLines(split.filter((c) => !(Number(e.year) === 2014 && VT_ADDED.has(c.name)))));
        continue;
      }
      differ(`${e.abbr} ${e.year} ${e.chamber} ${key}`, d, mine?.districts[key]);
    }
  }
  return n;
});

// Stage 3 (2026-12-24), from the state offices: the runoff that decided each of these is now the entry (it held the first round only).
const RUNOFF_ADDED = ["SLH-GA-2-2014-01-07", "SLH-GA-22-2014-01-07", "SLS-LA-2-2017-05-27", "SLH-LA-77-2017-11-18", "SLH-TX-100-2019-11-05", "SLH-TX-148-2019-11-05", "SLH-TX-28-2019-11-05",
  "SLS-GA-39-2020-11-03", "SLH-TX-2-2023-11-07", "SLS-TX-9-2025-11-04", "SLH-GA-23-2025-12-09"];
// 2026-12-27 (the user's completeness rule: totals and county results for every special), from state and county election offices.
// County results entered for these federal specials (New Jersey 1st 2014 and Wisconsin 7th 2020 with their totals corrected to the
// state documents; Louisiana 5th 2013, Georgia 6th 2017 and California 34th 2017 with their first rounds):
const COUNTIES_ADDED_1227 = ["H-AZ-08-2018-04-24", "H-CA-34-2017-06-06", "H-FL-13-2014-03-11", "H-GA-05-2020-12-01", "H-GA-06-2017-06-20", "H-HI-01-2016-11-08", "H-IL-02-2013-04-09", "H-IL-18-2015-09-10", "H-KS-04-2017-04-11", "H-KY-01-2016-11-08", "H-KY-04-2012-11-06", "H-LA-05-2013-11-16", "H-MA-05-2013-12-10", "H-MI-13-2018-11-06", "H-MT-01-2017-05-25", "H-NC-03-2019-09-10", "H-NC-09-2019-09-10", "H-NC-12-2014-11-04", "H-NJ-01-2014-11-04", "H-NY-11-2015-05-05", "H-OH-12-2018-08-07", "H-PA-02-2016-11-08", "H-PA-18-2018-03-13", "H-TX-18-2024-11-05", "H-TX-27-2018-06-30", "H-UT-03-2017-11-07", "H-VA-07-2014-11-04", "H-WA-01-2012-11-06", "H-WI-07-2020-05-12", "S-CA-2024-11-05", "S-CA2-2022-11-08"];
// The user's hand downloads of 2026-12-27: county results from the state files (Ohio 8th 2016 with its total corrected from ballots
// to votes; Georgia 5th 2020, already above, gains its first round); two South Carolina House specials of 2017 gain their write-ins.
const HAND_DOWNLOADS_1227 = ["H-SC-01-2013-05-07", "H-SC-05-2017-06-20", "H-FL-19-2014-06-24", "H-OH-08-2016-06-07", "H-OH-11-2021-11-02", "H-MI-11-2012-11-06", "SLH-SC-48-2017-06-20", "SLH-SC-70-2017-06-20"];
// Mississippi specials read from the county recapitulations and state certifications the user supplied: a runoff with its first round; House 29 (2021) held no election.
const MS_SCANS_1227 = ["SLH-MS-52-2012-11-06", "SLS-MS-19-2012-11-06", "SLS-MS-17-2014-11-04", "SLH-MS-89-2016-11-08", "SLH-MS-106-2016-11-08", "SLH-MS-29-2021-11-02", "SLH-MS-45-2015-05-05", "SLH-MS-16-2025-11-04", "SLH-MS-36-2025-11-04", "SLH-MS-39-2025-11-04", "SLH-MS-41-2025-11-04", "SLS-MS-34-2025-11-04", "SLS-MS-41-2025-11-04", "SLS-MS-42-2025-11-04"];
// Iowa canvass summaries and Oklahoma results-site captures the user supplied.
const IA_OK_1227 = ["SLS-IA-22-2012-12-11", "SLH-IA-5-2015-11-03", "SLH-IA-21-2015-12-08", "SLS-IA-45-2016-12-27", "SLS-IA-25-2018-04-10", "SLS-OK-34-2016-01-12", "SLS-OK-28-2020-11-03", "SLS-OK-48-2024-11-05", "SLS-WI-33-2012-12-04", "SLS-WI-20-2015-04-07", "SLH-WI-99-2015-09-29", "SLH-MN-46A-2015-11-03", "SLH-MN-50B-2016-02-09", "SLH-SC-63-2015-04-14", "SLH-SC-100-2016-08-30", "SLS-ME-32-2016-03-29"];
const NO_ELECTION_1228 = ["SW-OK-ok-corporation-commission-seat-3-2012-11-06", "SLH-AL-34-2012-12-11", "SLH-AL-11-2013-05-07", "SLH-AL-74-2013-12-03", "SLH-AL-31-2014-02-04", "SLH-AL-79-2016-11-29", "SLH-AL-58-2017-05-23", "SLH-TX-38-2022-05-07", "SLS-FL-24-2024-11-05", "SLH-AL-5-2016-02-16", "SLH-CT-121-2016-02-02", "SLH-CT-75-2016-04-26"];
const PRIMARY_RUNOFF_1228 = ["SLS-SC-32-2014-11-04", "SLS-SC-45-2015-10-20", "SLH-SC-106-2015-09-15", "SLS-AR-16-2015-02-10"];
const FIRST_ROUNDS_1228 = ["SLS-TX-6-2013-01-26", "SLH-TX-50-2013-11-05", "SLH-TX-123-2015-01-06", "SLH-TX-17-2015-01-06", "SLS-TX-26-2015-01-06", "SLH-TX-13-2015-01-13", "SLH-TX-124-2015-04-21", "SLH-TX-118-2015-11-03", "SLH-TX-120-2016-05-07", "SLS-TX-19-2018-09-18", "SLH-TX-145-2019-03-05", "SLH-TX-125-2019-03-12", "SLH-LA-66-2015-02-21", "SLH-LA-29-2016-04-09", "SLH-LA-8-2017-04-29", "H-LA-02-2021-04-24", "H-CA-25-2020-05-12", "H-CA-22-2022-06-07", "H-CA-20-2024-05-21", "SLS-TX-30-2020-12-19", "SLH-TX-68-2021-02-23", "H-TX-06-2021-07-27", "SLH-TX-10-2021-09-28", "SLH-TX-118-2021-11-02", "H-TX-18-2026-01-31", "H-GA-14-2026-04-07", "H-GA-13-2026-08-25", "SLS-GA-32-2017-04-18"];
// An official count entered for these legislative specials, which held none (decided at an all-party primary: that round and its date):
const COUNTS_ADDED_1227 = ["SLH-AR-9-2016-11-08", "SLH-CA-11-2022-06-07", "SLH-CA-32-2025-04-29", "SLH-CA-49-2022-04-19", "SLH-CA-54-2018-06-05", "SLH-CA-54-2021-07-20", "SLH-CA-79-2021-06-08", "SLH-CT-90-2016-11-08", "SLH-FL-94-2022-03-08", "SLH-GA-100-2013-11-05", "SLH-GA-129-2022-12-20", "SLH-GA-90-2021-03-09", "SLH-LA-101-2022-04-30", "SLH-LA-102-2021-12-11", "SLH-LA-16-2021-12-11", "SLH-LA-26-2019-02-23", "SLH-LA-54-2020-08-15", "SLH-LA-67-2025-06-07", "SLH-MA-10th Essex-2016-05-10", "SLH-MA-13th Suffolk-2014-04-01", "SLH-MA-2nd Suffolk-2014-04-01", "SLH-MA-5th Suffolk-2014-04-29", "SLH-MA-8th Suffolk-2013-06-25", "SLH-MA-9th Plymouth-2016-03-01", "SLH-MI-11-2016-11-08", "SLH-MI-28-2016-11-08", "SLH-MO-76-2013-04-02", "SLH-NJ-16-2012-11-06", "SLH-NJ-18-2016-11-08", "SLH-NJ-26-2012-11-06", "SLH-NJ-29-2016-11-08", "SLH-NJ-4-2012-11-06", "SLH-NY-27-2017-11-07", "SLH-NY-59-2016-04-19", "SLH-NY-62-2016-04-19", "SLH-NY-65-2016-04-19", "SLH-NY-71-2017-11-07", "SLH-PA-168-2016-07-12", "SLH-PA-192-2016-03-15", "SLH-PA-200-2016-03-15", "SLH-PA-57-2016-03-15", "SLH-RI-49-2014-02-25", "SLH-TN-14-2015-09-29", "SLH-TN-91-2013-11-21", "SLH-TX-62-2018-11-06", "SLH-VA-77-2016-11-08", "SLH-VA-89-2012-12-18", "SLH-WI-98-2013-04-02", "SLS-AR-16-2018-05-22", "SLS-AR-29-2018-05-22", "SLS-CA-21-2015-05-19", "SLS-CA-26-2013-09-17", "SLS-CA-30-2021-05-04", "SLS-CA-36-2025-04-29", "SLS-GA-54-2016-12-13", "SLS-KY-16-2012-12-18", "SLS-KY-19-2012-11-06", "SLS-LA-14-2025-03-29", "SLS-LA-17-2022-12-10", "SLS-LA-23-2025-03-29", "SLS-LA-27-2021-12-11", "SLS-LA-5-2022-12-10", "SLS-LA-7-2021-07-10", "SLS-MA-First Suffolk and Middlesex-2016-05-10", "SLS-MA-Third Essex-2018-03-06", "SLS-MA-plymouthnorfolk-2016-05-10", "SLS-MI-4-2016-11-08", "SLS-MO-4-2016-11-08", "SLS-NJ-18-2016-11-08", "SLS-NJ-5-2015-11-03", "SLS-PA-9-2016-04-26", "SLS-VA-14-2013-08-06", "SLS-VA-33-2019-01-08", "SLS-VA-5-2016-11-08", "SLS-WA-45-2017-11-07"];
// No ballots cast in the special itself: the count stays empty, the note and source say what the state's record shows.
const NO_BALLOT_NOTES_1227 = ["SLH-AL-27-2024-07-16", "SLH-AL-55-2023-09-26", "SLH-AL-80-2016-04-12", "SLH-AR-36-2019-11-05", "SLH-AR-45-2018-11-06", "SLH-AR-83-2018-05-22", "SLH-FL-97-2019-06-18", "SLH-GA-42-2017-11-07", "SLH-LA-10-2018-11-06", "SLH-LA-35-2021-03-20", "SLH-LA-45-2025-06-07", "SLH-LA-8-2015-02-21", "SLH-LA-80-2016-11-08", "SLH-LA-85-2016-08-06", "SLH-LA-87-2013-11-16", "SLH-LA-97-2014-11-04", "SLH-OK-97-2025-09-09", "SLH-TX-41-2012-11-06", "SLH-UT-58-2015-07-30", "SLS-AL-35-2013-01-29", "SLS-AL-9-2024-04-23", "SLS-HI-5-2024-11-05"];
// Entries taken out of the list, and entries added to it, since the copy was frozen.
const SPECIALS_REMOVED: Record<string, string> = {
  "SLH-ND-15-2024-11-05-2": "2026-12-24: the same two-seat contest as SLH-ND-15-2024-11-05, listed twice",
  "SLH-GA-28-2019-04-09-2": "2026-12-24: the April 2019 rerun of the House 28 primary, listed twice",
  "SLH-ND-9A-2024-11-05": "2026-12-27: one two-seat contest for District 9 (SLH-ND-9-2024-11-05), listed as two after the former subdistricts",
  "SLH-ND-9B-2024-11-05": "2026-12-27: one two-seat contest for District 9 (SLH-ND-9-2024-11-05), listed as two after the former subdistricts",
};
const SPECIALS_ADDED: Record<string, string> = {
  "SLS-WV-3-2016-11-08": "2026-12-24 (hand downloads): the unexpired term on the ballot with the regular seat; West Virginia Secretary of State official results",
  "SLH-NJ-15-2018-11-06-2": "2026-12-24: the district held two separate one-seat specials that day",
  "SLH-NJ-38-2018-11-06-2": "2026-12-24: the district held two separate one-seat specials that day",
  "SLH-ND-9-2024-11-05": "2026-12-27: North Dakota Secretary of State, one contest for two seats (was SLH-ND-9A and SLH-ND-9B)",
};
const SPECIALS_CHANGED: Record<string, string> = {
  "SLH-AR-8-2026-11-03": "2026-12-24 (hand downloads): 7,063 to 4,764 -> 7,070 to 4,771, Benton County official results",
  ...Object.fromEntries(RUNOFF_ADDED.map((id) => [id, "2026-12-24: the runoff is the entry, the first round is kept as a round"])),
  "SLH-NJ-15-2018-11-06": "2026-12-24: one of two one-seat specials (was filed as one race with two winners)",
  "SLH-NJ-38-2018-11-06": "2026-12-24: one of two one-seat specials (was filed as one race with two winners)",
  "SLH-ND-15-2024-11-05": "2026-12-24: one contest for two seats",
  "SLH-GA-14-2018-12-18": "2026-12-24: Scoggins 2,048 -> 2,049, the Secretary of State's export",
  "SLH-GA-28-2019-04-09": "2026-12-24: source is the Secretary of State's export (same figures)",
  "SLH-MS-70-2026-12-01": "2026-12-24: the first round is the certified one (3,427, 2,432, 1,823); source is the Secretary of State",
  "SLH-MS-77-2026-12-01": "2026-12-24: the runoff's figures are the state's (2,133 to 1,143), not the earlier count",
  "S-FL2-2026-11-03": "2026-12-23: read from the official 2026 results file, not the saved feed (source text only)",
  "S-OH2-2026-11-03": "2026-12-23: read from the official 2026 results file, not the saved feed (total 4,686,101 -> 4,686,455)",
  "H-MA-05-2013-12-10": "2026-12-25: total 61,380 -> 61,296, the 84 blank ballots taken out (Secretary of the Commonwealth)",
  ...Object.fromEntries(COUNTIES_ADDED_1227.map((id) => [id, "2026-12-27: county results entered from the state or county election office"])),
  ...Object.fromEntries(HAND_DOWNLOADS_1227.map((id) => [id, "2026-12-27: entered from the state file the user supplied"])),
  ...Object.fromEntries(IA_OK_1227.map((id) => [id, "2026-12-27: entered from the state canvass or results page the user supplied"])),
  ...Object.fromEntries(NO_ELECTION_1228.map((id) => [id, "2026-12-28: no-election note, or a press count where no canvass is online"])),
  ...Object.fromEntries(PRIMARY_RUNOFF_1228.map((id) => [id, "2026-12-28: the list held a party primary runoff; the entry is now the general election"])),
  ...Object.fromEntries(FIRST_ROUNDS_1228.map((id) => [id, "2026-12-28: first round entered from the state's results; the list's date corrected to the runoff's"])),
  ...Object.fromEntries(MS_SCANS_1227.map((id) => [id, "2026-12-27: entered from the Mississippi county and state documents the user supplied"])),
  ...Object.fromEntries(COUNTS_ADDED_1227.map((id) => [id, "2026-12-27: an official count entered where the list held none"])),
  ...Object.fromEntries(NO_BALLOT_NOTES_1227.map((id) => [id, "2026-12-27: no ballots cast; note and source rewritten from the state's record"])),
  "SW-SD-sd-public-utilities-commission-seat-1-2012-11-06": "2026-12-23: the list is rebuilt from statewide_races.csv, whose figures the standard already held (D 111,448, R 226,588, total 338,036)",
};
section("Special elections", (differ) => {
  const have = standardSpecials();
  differ("ids, in order", specialsRaw.map((e) => e.id).filter((id) => !SPECIALS_REMOVED[id]), have.map((e) => e.id).filter((id) => !SPECIALS_ADDED[id]));
  const byId = new Map(have.map((e) => [e.id, e]));
  // null in the older file reads as absent
  const drop = (v: unknown) => JSON.parse(JSON.stringify(v, (_k, x) => (x === null ? undefined : x)));
  // Specials changed through data-entry/specials/special_elections.csv since the copy was frozen: no longer the copy's.
  // A special whose race holds a later count shows the race's figures (special_details.csv, `list_figures`): not the copy's either.
  const fromRace = new Set(specialDetailRows().filter((d) => d.list_figures).map((d) => d.special_id));
  for (const e of specialsRaw as { id: string }[]) if (!SPECIALS_CHANGED[e.id] && !SPECIALS_REMOVED[e.id] && !fromRace.has(e.id)) differ(e.id, drop(e), byId.get(e.id));
  return specialsRaw.length - Object.keys(SPECIALS_CHANGED).length - fromRace.size;
});

section("Statewide offices (rows of statewide_races.csv)", (differ) => {
  const text = readFileSync(join(process.cwd(), "data-entry", "statewide", "statewide_races.csv"), "utf8");
  const [head, ...body] = parseCsv(text);
  const today = body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
  const have = statewideRaceRows();
  differ("ids, in order", today.map((r) => r.race_id), have.map((r) => r.race_id));
  const byId = new Map(have.map((r) => [r.race_id, r]));
  // figures compare as numbers ("41.40" and "41.4" are one share); a blank stays a blank
  const norm = (r: Record<string, string> | undefined) => r && Object.fromEntries(Object.entries(r).map(([k, v]) => [k, /_(pct|votes)$/.test(k) && v !== "" ? Number(v) : v]));
  for (const r of today) differ(r.race_id, norm(r), norm(byId.get(r.race_id)));
  return today.length;
});

const fileRows = (text: string) => { const [head, ...body] = parseCsv(text); return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""]))) as Record<string, string>[]; };
// Only the columns the standard rebuilds are compared; figures compare as numbers, and a blank figure as 0
// (the loaders read both alike).
const FIGURE = /^(vote_for|.*_votes|pct|votes)$/;
function sameColumns(differ: (label: string, want: unknown, have: unknown) => void, label: string, today: Record<string, string>, have: Record<string, string> | undefined) {
  if (!have) return differ(label, today, undefined);
  const pick = (r: Record<string, string>) => Object.fromEntries(Object.keys(have).filter((k) => k !== "standard_winner").map((k) => [k, FIGURE.test(k) ? (k === "vote_for" ? Math.max(1, Number(r[k] || 0)) : Number(r[k] || 0)) : k === "incumbent" || k === "called_winner" && !("leader" in have) ? (r[k] === "1" ? "1" : "") : r[k]]));
  differ(label, pick(today), pick(have));
}
section("2026 results file: races", (differ) => {
  const today = fileRows(readFileSync(join(process.cwd(), "data-entry", "results-2026", "races.csv"), "utf8"));
  const have = results2026RaceRows();
  differ("ids, in order", today.map((r) => `${r.office} ${r.race_id}`), have.map((r) => `${r.office} ${r.race_id}`));
  const byId = new Map(have.map((r) => [`${r.office} ${r.race_id}`, r]));
  for (const r of today) sameColumns(differ, `${r.office} ${r.race_id}`, r, byId.get(`${r.office} ${r.race_id}`));
  return today.length;
});
section("2026 results file: candidates", (differ) => {
  const today = fileRows(readFileSync(join(process.cwd(), "data-entry", "results-2026", "candidates.csv"), "utf8"));
  const have = results2026CandidateRows();
  differ("row count", today.length, have.length);
  // candidate_id is the standard's own column (the person behind the line); the file has none.
  today.forEach((r, i) => { const { candidate_id: _id, ...row } = have[i] ?? {}; sameColumns(differ, `${r.office} ${r.race_id} ${r.candidate}`, r, have[i] ? row : have[i]); });
  return today.length;
});

// County modules: the four tables the pages import (lib/county*Data.ts), against the fingerprints taken of
// the data/ modules they replaced before those were removed (scripts/standard/county-prints.ts): the
// counties in order, and per state every county's name, years and figures.
import { countyGovernorResults, countyHouseResults, countyPresidentialResults, countySenateResults } from "@/lib/standard/countyRecords";
import { countyModulePrints, type CountyModulePrints } from "./county-prints";
const countyPrints = JSON.parse(readFileSync(join(process.cwd(), "data-entry", "site_files_2026-12", "county_module_prints.json"), "utf8")) as Record<string, CountyModulePrints>;
function countyModule(name: string, file: string, have: Record<string, { state: string }>) {
  section(`County results: ${name}`, (differ) => {
    const was = countyPrints[file], now = countyModulePrints(have);
    differ("counties", was.counties, now.counties);
    differ("county-years", was.countyYears, now.countyYears);
    differ("counties, in order", was.order, now.order);
    for (const st of new Set([...Object.keys(was.states), ...Object.keys(now.states)])) differ(`${st}: names, years and figures`, was.states[st], now.states[st]);
    return was.countyYears;
  });
}
countyModule("president", "president", countyPresidentialResults());
countyModule("Senate", "senate", countySenateResults());
countyModule("governor", "governor", countyGovernorResults());
countyModule("U.S. House", "house", countyHouseResults());

// County files read while the site runs: rebuilt rows against the files, keyed, every rebuilt column.
import { housePieceFileRows, results2026CountyFileRows, specialCountyFileRows, statewideCountyFileRows, thirdCandidateFileRows } from "@/lib/standard/countyFiles";
function countyFile(name: string, path: string, have: Record<string, string>[], key: (r: Record<string, string>) => string, opts: { merge?: Record<string, string>; skip?: (r: Record<string, string>) => boolean; sort?: (x: Record<string, string>, y: Record<string, string>) => number } = {}) {
  section(`County file: ${name}`, (differ) => {
    const numeric = /^(dem|gop|oth|total|votes|county_total|.*_votes)$/;
    const cols = Object.keys(have[0] ?? {});
    let today = fileRows(readFileSync(join(process.cwd(), ...path.split("/")), "utf8")).filter((r) => !opts.skip?.(r));
    if (opts.sort) today = today.sort(opts.sort);
    if (opts.merge) {
      // The listed difference: the file's two 2020 Alaska census areas are one place in the standard.
      // The file's rows are added together under the standard's code; the name is the standard's.
      const names = new Map(have.map((r) => [r.county_fips, r.county_name]));
      const folded = new Map<string, Record<string, string>>();
      for (const row of today) {
        const to = opts.merge[row.county_fips];
        const r = to ? { ...row, county_fips: to, county_name: names.get(to) ?? "" } : row;
        const at = folded.get(key(r));
        if (!at) folded.set(key(r), r);
        else for (const k of cols) if (numeric.test(k)) at[k] = String(Number(at[k] || 0) + Number(r[k] || 0));
      }
      today = [...folded.values()];
    }
    const norm = (r: Record<string, string>) => Object.fromEntries(cols.map((k) => [k, numeric.test(k) ? Number(r[k] || 0) : r[k] ?? ""]));
    const mine = new Map(have.map((r) => [key(r), r]));
    differ("row count", today.length, have.length);
    // the merged place sits where its own code sorts, so it is left out of the order comparison only
    const moved = new Set(Object.values(opts.merge ?? {}));
    const order = (rows: Record<string, string>[]) => rows.filter((r) => !moved.has(r.county_fips)).map(key).slice(0, 5000);
    differ("keys, in order", order(today), order(have));
    for (const r of today) { const m = mine.get(key(r)); differ(key(r), norm(r), m && norm(m)); }
    return today.length;
  });
}
const ALASKA_2026 = { "02063": "02261", "02066": "02261" };
const pieceKey = (r: Record<string, string>) => `${r.year} ${r.state}-${r.district} ${r.county_fips}`;
countyFile("House pieces 2016-2024", "data-entry/house_district_county_results.csv", housePieceFileRows("house_pieces"), pieceKey);
countyFile("House pieces 2012-2014", "data-entry/house_district_county_results_2012_2014.csv", housePieceFileRows("house_pieces_2012_2014"), pieceKey);
countyFile("House pieces 2026", "data-entry/results-2026/house_district_county_results_2026.csv", housePieceFileRows("house_pieces_2026"), pieceKey, { merge: ALASKA_2026 });
countyFile("statewide offices", "data-entry/statewide/statewide_county_results.csv", statewideCountyFileRows(), (r) => `${r.race_id} ${r.county_fips}`);
countyFile("third candidates", "data-entry/county_third_candidates.csv", thirdCandidateFileRows(), (r) => `${r.office}|${r.year}|${r.special}|${r.state}|${r.district}|${r.fips}`);
// each special's counties in the file's order; the specials themselves are compared in id order
countyFile("special list", "data-entry/specials/special_county_results.csv", [...specialCountyFileRows()].sort((x, y) => x.special_id.localeCompare(y.special_id)), (r) => `${r.special_id} ${r.county}`, { sort: (x, y) => x.special_id.localeCompare(y.special_id) });
// County rows entered by hand from an office's own report (data-entry/results_2026_official_rows.csv) name that office in the
// file; the standard files a race's county rows under the race's source. The figures are compared; the label is the file's.
const HAND_COUNTY_SOURCE = new Map<string, string>();
for (const r of fileRows(readFileSync(join(process.cwd(), "data-entry", "results_2026_official_rows.csv"), "utf8"))) {
  if (r.level === "county" || r.level === "runoff_county") HAND_COUNTY_SOURCE.set(`${r.office} ${r.state} ${r.seat} ${r.special}`, r.source);
}
countyFile("2026 candidates", "data-entry/results-2026/counties.csv", results2026CountyFileRows().map((r) => ({ ...r, source: HAND_COUNTY_SOURCE.get(`${r.office} ${r.state} ${r.seat} ${r.special}`) ?? r.source })), (r) => `${r.office} ${r.race_id} ${r.county_fips} ${r.candidate}`, { merge: ALASKA_2026 });

// By-district files: rebuilt rows against the files, keyed, every column as text (figures without thousands separators).
// The rows come back in the standard's order (year, race, map, district), not the file's.
import { downballotFileRows, govSenate2026DistrictFileRows, houseStatewideFileRows, pres2026LinesFileRows, presByVintageFileRows, presOldLinesFileRows, statewideDistrictFileRows } from "@/lib/standard/districtFiles";
function districtFile(name: string, path: string, have: Record<string, string>[], key: (r: Record<string, string>) => string, join_?: (r: Record<string, string>) => Record<string, string>) {
  section(`District file: ${name}`, (differ) => {
    const figure = /votes|pct|margin|total|_dem$|_rep$/;
    let today = fileRows(readFileSync(join(process.cwd(), ...path.split("/")), "utf8"));
    if (join_) today = today.map(join_);
    const norm = (r: Record<string, string>) => Object.fromEntries(Object.keys(r).map((k) => [k, figure.test(k) ? (r[k] ?? "").replace(/,/g, "").trim() : r[k] ?? ""]));
    const mine = new Map(have.map((r) => [key(r), r]));
    differ("row count", today.length, have.length);
    differ("keys, each once", new Set(today.map(key)).size, mine.size);
    for (const r of today) { const m = mine.get(key(r)); differ(key(r), norm(r), m && norm(m)); }
    return today.length;
  });
}
// the 2012-2015 rows carry how they were built, from the file beside the main one
const builtHow = new Map(fileRows(readFileSync(join(process.cwd(), "data-entry", "statewide_by_cd_2012_2015", "methods.csv"), "utf8")).map((m) => [`${m.year}|${m.state}|${m.race}|${m.district_id}`, m]));
districtFile("president, Senate, governor on each year's lines", "data-entry/house_statewide_results.csv", houseStatewideFileRows(), (r) => `${r.year} ${r.race} ${r.district_id}`, (r) => {
  const m = builtHow.get(`${r.year}|${r.state_abbr}|${r.race}|${r.district_id}`);
  return m ? { ...r, method: m.method, est_pct: m.est_pct, method_source: m.source } : r;
});
districtFile("president on the 2026 lines", "data-entry/house_pres_2026_dist.csv", pres2026LinesFileRows(), (r) => r.district_id);
districtFile("statewide offices", "data-entry/statewide/statewide_district_results.csv", statewideDistrictFileRows(), (r) => `${r.race_id} ${r.district_id}`);
districtFile("governor and Senate 2026", "data-entry/statewide/gov_senate_district_results_2026.csv", govSenate2026DistrictFileRows(), (r) => `${r.race_id} ${r.district_id}`);
districtFile("president on each House map", "data-entry/pres_by_boundary_vintage.csv", presByVintageFileRows(), (r) => `${r.boundary_year} ${r.pres_year} ${r.district_id}`);
for (const m of ["2012", "2016", "2018", "2020", "2024"] as const) districtFile(`The Downballot, ${m} lines`, `data-entry/pres_by_cd_downballot/pres_by_cd_${m}_lines.csv`, downballotFileRows(m), (r) => `${r.pres_year} ${r.district}`);
districtFile("Florida 2012 on the 2016 lines", "data-entry/pres_2012_fl_2016_lines.csv", downballotFileRows("fl_2016"), (r) => `${r.pres_year} ${r.district}`);
districtFile("president on older lines from precincts", "data-entry/pres_on_old_lines_precinct.csv", presOldLinesFileRows(), (r) => `${r.boundary_year} ${r.pres_year} ${r.district_name}`);

// President by legislative district: each state's document rebuilt against the files (data-entry/state-leg-pres*/), without "meta".
import { readdirSync } from "node:fs";
import { legPres2012ByEraDocs, legPres2024Docs, legPresByEraDocs, legPresOwnDocs, legPresRedrawExtraDocs } from "@/lib/standard/districtFiles";
function legDocs(name: string, folder: string, have: Record<string, unknown>) {
  section(`Legislative district file: ${name}`, (differ) => {
    const files = readdirSync(join(process.cwd(), "data-entry", folder)).filter((f) => /^[A-Z]{2}\.json$/.test(f)).sort();
    differ("states", files.map((f) => f.slice(0, 2)), Object.keys(have).sort());
    let n = 0;
    for (const f of files) {
      const { meta: _meta, ...doc } = JSON.parse(readFileSync(join(process.cwd(), "data-entry", folder, f), "utf8")) as Record<string, Record<string, unknown>>;
      const mine = (have[f.slice(0, 2)] ?? {}) as Record<string, Record<string, unknown>>;
      for (const chamber of new Set([...Object.keys(doc), ...Object.keys(mine)])) {
        const a = doc[chamber] ?? {}, b = mine[chamber] ?? {};
        differ(`${f} ${chamber}: keys, in order`, Object.keys(a), Object.keys(b));
        for (const k of Object.keys(a)) { differ(`${f} ${chamber} ${k}`, a[k], b[k]); n++; }
      }
    }
    return n;
  });
}
legDocs("president 2024 on today's lines", "state-leg-pres2024", legPres2024Docs());
legDocs("president 2016-2024 on every map", "state-leg-pres-by-era", legPresByEraDocs());
legDocs("cells the by-era files lack", "state-leg-pres-redraw-extra", legPresRedrawExtraDocs());
legDocs("president 2012 and 2016 from that year's own precincts", "state-leg-pres-own-precincts", legPresOwnDocs());
legDocs("president 2012 on the 2012-2015 lines", "state-leg-pres-2012-by-era", legPres2012ByEraDocs());

// The by-district tables the pages import (lib/*.ts), against the generated data/ modules they replace.
// While those modules exist they are compared value for value, and a fingerprint of each is kept
// (data-entry/site_files_2026-12/district_module_prints.json, `-- --write-district-prints`); once they
// are removed the fingerprint is what is compared.
import { createHash } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { districtPresidentialData } from "@/lib/districtPresidentialData";
import { presByBoundaryVintage } from "@/lib/presByBoundaryVintage";
import { stateLegPres2024 } from "@/lib/stateLegPres2024";
import { stateLegPresByEra } from "@/lib/stateLegPresByEra";
import { stateLegPres2012ByEra } from "@/lib/stateLegPres2012ByEra";
const printsPath = join(process.cwd(), "data-entry", "site_files_2026-12", "district_module_prints.json");
const print = (v: unknown) => createHash("sha256").update(canon(v) ?? "").digest("hex").slice(0, 16);
/** A table's fingerprint: one hash per top-level key, and per second-level key under it. */
const printsOf = (table: Record<string, unknown>) => Object.fromEntries(Object.entries(table).map(([k, v]) => [k, v && typeof v === "object" ? Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k2, v2]) => [k2, print(v2)])) : print(v)]));
const districtModules: [string, string, string, Record<string, unknown>][] = [
  ["president on the 2026 lines", "districtPresidentialData", "districtPresidentialData", districtPresidentialData],
  ["president on each House map", "presByBoundaryVintage", "presByBoundaryVintage", presByBoundaryVintage as unknown as Record<string, unknown>],
  ["president 2024 by legislative district", "stateLegPres2024", "stateLegPres2024", stateLegPres2024],
  ["president by legislative district and era", "stateLegPresByEra", "stateLegPresByEra", stateLegPresByEra],
  ["president 2012 by legislative district and era", "stateLegPres2012ByEra", "stateLegPres2012ByEra", stateLegPres2012ByEra],
  ["president, Senate, governor by district (the copy in forecastData)", "forecastData", "houseStatewideResults", R.houseStatewideResults],
];
const oldModules: Record<string, Record<string, unknown>> = {};
for (const [, file, name] of districtModules) {
  if (!existsSync(join(process.cwd(), "data", `${file}.ts`))) continue;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const table = (require(`../../data/${file}`) as Record<string, Record<string, unknown>>)[name];
  if (table) oldModules[name] = table;
}
if (process.argv.includes("--write-district-prints")) {
  writeFileSync(printsPath, JSON.stringify(Object.fromEntries(Object.entries(oldModules).map(([file, table]) => [file, printsOf(table)])), null, 1) + "\n");
  console.log(`wrote ${printsPath} (${Object.keys(oldModules).length} modules)`);
}
let ownTaken = 0;
const districtPrints = existsSync(printsPath) ? (JSON.parse(readFileSync(printsPath, "utf8")) as Record<string, Record<string, unknown>>) : {};
for (const [label, , name, have] of districtModules) {
  section(`District table: ${label}`, (differ) => {
    const old = oldModules[name];
    let n = 0;
    if (old) {
      for (const k of new Set([...Object.keys(old), ...Object.keys(have)])) {
        const a = old[k] as Record<string, unknown> | undefined, b = have[k] as Record<string, unknown> | undefined;
        if (!a || !b || typeof a !== "object") { differ(k, a, b); n++; continue; }
        for (const k2 of new Set([...Object.keys(a), ...Object.keys(b)])) {
          const x = a[k2], y = b[k2];
          if (x && y && typeof x === "object" && !Array.isArray(x) && Object.keys(x).length > 40) for (const k3 of new Set([...Object.keys(x), ...Object.keys(y as object)])) { differ(`${k} ${k2} ${k3}`, (x as Record<string, unknown>)[k3], (y as Record<string, unknown>)[k3]); n++; }
          else { differ(`${k} ${k2}`, x, y); n++; }
        }
      }
    }
    const was = districtPrints[name], now = printsOf(have);
    // President from that year's own precincts (store leg_pres_own, ranked above the overlay since 2026-12-26): a chamber
    // the store holds for the table's year is meant to differ from the fingerprint of the overlay; no other chamber may.
    const ownYears = name === "stateLegPresByEra" ? ["2016", "2020"] : name === "stateLegPres2012ByEra" ? ["2012"] : []; // 2020 added 2026-12-26
    const ownYear = ownYears.length ? "y" : "";
    const ownHolds = (st: string, chamber: string) => Object.values((legPresOwnDocs()[st]?.[chamber as "house" | "senate"] ?? {}) as Record<string, Record<string, Record<string, unknown>>>).some((era) => Object.values(era).some((d) => ownYears.some((y) => d[y])));
    if (was) for (const k of new Set([...Object.keys(was), ...Object.keys(now)])) {
      n++;
      const a = was[k] as Record<string, string> | undefined, b = now[k] as Record<string, string> | undefined;
      if (ownYear && a && b && typeof a === "object" && typeof b === "object") {
        const changed = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((c) => a[c] !== b[c]);
        if (changed.length && changed.every((c) => ownHolds(k, c))) { ownTaken += changed.length; continue; }
      }
      differ(`fingerprint ${k}`, was[k], now[k]);
    }
    else if (!old) differ("no module and no fingerprint to compare with", 1, 0);
    return n;
  });
}

// First counts (runoff and ranked-choice races): each rebuilt against data/firstRoundResults.json.
import { firstRounds } from "@/lib/firstRound";
section("First rounds", (differ) => {
  const file = JSON.parse(readFileSync(join(process.cwd(), "data", "firstRoundResults.json"), "utf8")) as Record<string, Record<string, unknown>>;
  const have = firstRounds() as unknown as Record<string, Record<string, unknown>>;
  differ("keys", Object.keys(file).sort(), Object.keys(have).sort());
  let n = 0;
  for (const [k, fr] of Object.entries(file)) for (const part of Object.keys({ ...fr, ...have[k] })) {
    const a = fr[part], b = have[k]?.[part];
    if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) a.forEach((x, i) => { differ(`${k} ${part} ${i}`, x, b[i]); n++; });
    else { differ(`${k} ${part}`, a, b); n++; }
  }
  return n;
});

let bad = 0;
for (const [name, n, out, corrected] of sections) {
  console.log(`${name}: ${n.toLocaleString()} compared, ${out.length} differ${corrected.length ? `, ${corrected.length} of corrected races` : ""}`);
  for (const line of out.slice(0, 8)) console.log("    " + line);
  for (const line of corrected.slice(0, 8)) console.log("    corrected: " + line);
  bad += out.length;
}
if (pastIntended) console.log(`${pastIntended} figure(s) of the past-results files changed at the source since the copy were taken into account (printed shares set from the votes; ${PAST_TOTALS.size} race totals).`);
if (ownTaken) console.log(`${ownTaken} state chamber(s) of the president-by-era tables take that year's own precincts in place of the overlay (store leg_pres_own): expected to differ from the overlay's fingerprint.`);
if (applied.length) console.log(`${applied.length} correction(s) applied by the build were taken into account (data/standard/corrections_applied.csv).`);
process.exitCode = bad ? 1 : 0;
