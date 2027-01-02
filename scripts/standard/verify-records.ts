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
  "CO 2012 senate 22": "2027-01-01 (build 196): the unnamed Democratic and Republican lines named, figures unchanged: Andy Kerr 38,845 and Ken Summers 35,008, the Secretary of State's official precinct results",
  "CO 2012 senate 32": "2027-01-01 (build 196): the unnamed Democratic and Republican lines named, figures unchanged: Irene Aguilar 47,995 and Roger D. Logan 20,505, the Secretary of State's official precinct results",
  "IA 2012 senate 49": "2027-01-01 (build 196): the unnamed Democratic and Republican lines named, figures unchanged: Rita Hart 17,305 and Andrew Naeve 14,398, the Secretary of State's official precinct results",
  "MT 2012 senate 17": "2027-01-01 (build 196): the unnamed Democratic and Republican lines named, figures unchanged: Greg Jergeson 3,823 and Don Richman 3,391, the precinct returns",
  "NV 2012 senate 13": "2027-01-01 (build 196): the unnamed Democratic and Republican lines named, figures unchanged: Debbie Smith 25,975 and Kathy Martin 14,151, the precinct returns (the figures on file are 13 to 29 votes above the precinct sum; left as they are)",
  "NV 2012 senate 9": "2027-01-01 (build 196): the unnamed Democratic and Republican lines named, figures unchanged: Justin Jones 21,849 and Mari St. Martin 21,548, the precinct returns (the figures on file are 13 to 29 votes above the precinct sum; left as they are)",
  "OR 2012 senate 17": "2027-01-01 (build 196): the unnamed Democratic and Republican lines named, figures unchanged: Elizabeth Steiner Hayward 37,545 and John Verbeek 18,879, the Secretary of State's precinct results",
  "UT 2012 senate 28": "2027-01-01 (build 196): the unnamed Democratic and Republican lines named, figures unchanged: Evan Vickers 28,073 and Geoffrey Chesnut 5,894, the county canvass precinct results",
  "WA 2012 senate 46": "2027-01-01 (build 196): the unnamed Democratic and Republican lines named, figures unchanged: David Frockt 56,124, unopposed, the Secretary of State's precinct results",
  "HI 2014 senate 5": "2027-01-01 (build 196): the unnamed Democratic and Republican lines named, figures unchanged: Gil Coloma Keith-Agaran 9,770 and Joe Kamaka 4,149, the Office of Elections' precinct results",
  "OK 2014 senate 5": "2027-01-01 (build 196): the unnamed Democratic and Republican lines named, figures unchanged: Joseph Silk 8,505 and Curtis McDaniel 7,159, the State Election Board's precinct results",
  "TN 2014 senate 30": "2027-01-01 (build 196): the unnamed Democratic and Republican lines named, figures unchanged: Sara Kyle 18,377 and George Flinn 7,044, the Division of Elections' precinct results (David W. Vinciarelli, independent, 858, is not in the total on file)",
  "WA 2014 senate 28": "2027-01-01 (build 196): the unnamed Democratic and Republican lines named, figures unchanged: Steve Oban 20,945 and Tami Green 17,503, the Secretary of State's precinct results",
  "OR 2016 senate 3": "2027-01-01 (build 196): the unnamed Democratic and Republican lines named, figures unchanged: Alan DeBoer 32,980 and Tonia Moro 32,585, the Secretary of State's precinct results",
  "WA 2016 senate 36": "2027-01-01 (build 196): the unnamed Democratic and Republican lines named, figures unchanged: Reuven Carlyle 72,385, unopposed, the Secretary of State's precinct results",
  "HI 2018 senate 19": "2027-01-01 (build 196): the unnamed Democratic and Republican lines named, figures unchanged: Kurt Fevella 6,204 and Matthew Lopresti 6,087, the Office of Elections' precinct results",
  "OR 2018 senate 1": "2027-01-01 (build 196): the unnamed Democratic and Republican lines named, figures unchanged: Dallas Heard 37,901 and Shannon Souza 21,012, the Secretary of State's precinct results",
  "OR 2018 senate 30": "2027-01-01 (build 196): the unnamed Democratic and Republican lines named, figures unchanged: Cliff Bentz 39,536 and Solea Kabakov 15,525, the Secretary of State's precinct results",
  "UT 2018 senate 8": "2027-01-01 (build 196): the unnamed Democratic and Republican lines named, figures unchanged: Kathleen Riebe 23,221 and Brian Zehnder 17,328, the county canvass precinct results",
  "WA 2018 senate 39": "2027-01-01 (build 196): the unnamed Democratic and Republican lines named, figures unchanged: Keith Wagoner 34,971 and Claus Joens 24,374, the Secretary of State's precinct results",
  "IL 2020 senate 6": "2027-01-01 (build 196): the unnamed Democratic and Republican lines named, figures unchanged: Sara Feigenholtz 106,220, unopposed, the precinct returns (unopposed)",
  "UT 2022 senate 21": "2027-01-01 (build 196): the unnamed Democratic and Republican lines named, figures unchanged: Mike Kennedy 35,671, unopposed, the county canvass precinct results",
  "NM 2024 house 57": "2027-01-01 (build 196): the unnamed Democratic and Republican lines named, figures unchanged: Catherine Cullen 8,374 and Michelle Sandoval 8,244, the Secretary of State's results, the State Canvassing Board's certification of 16 December 2024 after the recount (Ballotpedia, Source NM)",
  "NM 2024 house 70": "2027-01-01 (build 196): the unnamed Democratic and Republican lines named, figures unchanged: Anita Gonzales 8,342, unopposed, the Secretary of State's results, the State Canvassing Board's certification of 16 December 2024 after the recount (Ballotpedia, Source NM)",
  "NY 2024 house 26": "2026-12-31 (build 185): Robert J. Speranza's Conservative (11,944) and Common Sense (794) lines joined, 12,738, the fusion rule (a candidate's party lines count together); figures unchanged",
  "HI 2016 senate 1": "2026-12-31 (build 176): candidates named, figures unchanged: Kaialii (Kai) Kahele 14,488 and Kimberly Arianoff (Libertarian) 1,816, the Office of Elections' 2016 results (the election for the unexpired term)",
  "AK 2020 senate M": "2026-12-31 (build 176): candidates named, figures unchanged: Josh Revak 10,410 and Andy Holleman 7,607, the Division of Elections' official precinct results",
  "CO 2014 senate 19": "2026-12-31 (build 176): candidates named, figures unchanged: Laura Woods 29,907, Rachel Zenzinger 29,244 and Gregg Miller (Libertarian) 3,664, the Secretary of State's official precinct results",
  "NE 2016 senate 29": "2026-12-31 (build 176): candidates named, figures unchanged: Kate Bolz 14,281 and Melody Vaccaro 2,936, the precinct returns",
  "NV 2016 senate 13": "2026-12-31 (build 176): candidates named, figures unchanged: Julia Ratti 27,280, Kent Bailey 15,811 and Brandon Jacobs (Libertarian) 2,406, the precinct returns",
  "OR 2014 senate 23": "2026-12-31 (build 176): candidates named, figures unchanged: Michael Dembrow 40,948 and Michael Marvin (Libertarian) 6,097, the Secretary of State's official precinct results",
  "ME 2024 senate 7": "2026-12-30 (build 164): Nicole Grohoski 15,686 to 15,692 and Sherman Hutchins 9,603 to 9,606, the Secretary of State's certified tabulation (State Senator FINAL workbook, held under raw/ME/), overseas (UOCAVA) ballots included",
  "MA 2016 senate First Suffolk and Middlesex": "2026-12-30 (build 164): Joseph A. Boncore 53,407 to 50,978, the Secretary of the Commonwealth's results by town (electionstats, pages supplied by the user); the file had added the special of 10 May 2016 (2,429), held as its own race",
  "RI 2024 house Statewide": "2026-12-30 (build 164): removed: the 10,473 write-in votes are every House district's unnamed write-ins added together (the Board of Elections' totals by district, supplied by the user); unnamed write-ins are not entered",
  "RI 2024 senate Statewide": "2026-12-30 (build 164): removed: the 10,831 write-in votes are every Senate district's unnamed write-ins added together (the Board of Elections' totals by district, supplied by the user); unnamed write-ins are not entered",
  "GA 2020 senate 39": "2026-12-30 (build 163): the unnamed Democratic line (5,490) named: Sonya Halpern 4,435, Linda Pritchett 1,055, the special Democratic primary runoff of 1 December 2020, which filled the seat (the nominee withdrew; no Republican ran); its first round of 3 November is the race's first_round (same-day rule, 2026-12-21)",
  "GA 2012 senate 30": "2026-12-30 (build 163): no count; the November ballot carried a special Republican primary for the seat (the Secretary of State's county summaries), not a general election, and the seat was filled by the special of 8 January 2013; the file had held 6,463 Republican votes as the general's",
  "CO 2012 house 62": "2026-12-30 (build 163): Edward Vigil 21,124 to 21,125: the Secretary of State's county results (pages copied by the user), which the official precinct file agrees with",
  "CO 2012 senate 35": "2026-12-30 (build 163): Crestina Martinez 29,617 to 29,618, William Stuart Bartley (Libertarian, 2,461) added: the Secretary of State's county results (pages copied by the user), which the official precinct file agrees with",
  "NE 2022 senate 30": "2026-12-30 (build 163): Myron Dorn unopposed, 12,603 (Gage 6,646, Lancaster 5,957): the Secretary of State's 2022 General Canvass Book, p. 21, which the precinct file agrees with; the file had held District 30 and the District 31 two-year term printed beside it as one race (20,679 = 12,603 + 8,076; 7,306 = Royers)",
  "MN 2016 house 32B": "2026-12-30 (build 163): no count; the general election was not certified (the nominee was found not to live in the district) and the seat was filled by the special of 14 February 2017, whose figures (3,789 and 3,327) the file had held as the general's",
  "AR 2022 senate 18": "2026-12-30 (build 163): James Burk (independent, 882) added: the Secretary of State's county results (pages copied by the user), whose total is 26,897",
  "OH 2012 house 3": "2026-12-30 (build 163): Nathan Eberly (Libertarian, 2,780) added: the Secretary of State's official results by county (workbook supplied by the user), which the official precinct file agrees with",
  "OH 2012 house 6": "2026-12-30 (build 163): Anielski 33,675 to 33,678, Fossaceca 27,077 to 27,078: the Secretary of State's official results by county (workbook supplied by the user), which the official precinct file agrees with",
  "OH 2012 house 7": "2026-12-30 (build 163): Dovilla 27,731 to 27,735, Patten 27,613 to 27,615: the Secretary of State's official results by county (workbook supplied by the user), which the official precinct file agrees with",
  "OH 2012 house 8": "2026-12-30 (build 163): Budish 40,877 to 40,881: the Secretary of State's official results by county (workbook supplied by the user), which the official precinct file agrees with",
  "OH 2012 house 9": "2026-12-30 (build 163): Boyd 43,389 to 43,390: the Secretary of State's official results by county (workbook supplied by the user), which the official precinct file agrees with",
  "OH 2012 house 10": "2026-12-30 (build 163): Patmon 28,910 to 28,911: the Secretary of State's official results by county (workbook supplied by the user), which the official precinct file agrees with",
  "OH 2012 house 11": "2026-12-30 (build 163): Williams 27,890 to 27,898: the Secretary of State's official results by county (workbook supplied by the user), which the official precinct file agrees with",
  "OH 2012 house 12": "2026-12-30 (build 163): Barnes 36,425 to 36,429: the Secretary of State's official results by county (workbook supplied by the user), which the official precinct file agrees with",
  "OH 2012 house 13": "2026-12-30 (build 163): Antonio 28,562 to 28,563: the Secretary of State's official results by county (workbook supplied by the user), which the official precinct file agrees with",
  "OH 2012 house 14": "2026-12-30 (build 163): Foley 29,197 to 29,200: the Secretary of State's official results by county (workbook supplied by the user), which the official precinct file agrees with",
  "OH 2012 house 16": "2026-12-30 (build 163): Baker 34,456 to 34,458, Meyer 24,827 to 24,828: the Secretary of State's official results by county (workbook supplied by the user), which the official precinct file agrees with",
  "OH 2012 house 28": "2026-12-30 (build 163): Robert Ryan (Libertarian, 2,860) added: the Secretary of State's official results by county (workbook supplied by the user), which the official precinct file agrees with",
  "OH 2012 house 48": "2026-12-30 (build 163): John Deagan (Libertarian, 2,423) added: the Secretary of State's official results by county (workbook supplied by the user), which the official precinct file agrees with",
  "OH 2012 house 74": "2026-12-30 (build 163): Hackett 31,471 to 31,472, Key 17,122 to 17,120: the Secretary of State's official results by county (workbook supplied by the user), which the official precinct file agrees with",
  "OH 2012 house 79": "2026-12-30 (build 163): McGregor 28,151 to 28,163, Herier 22,824 to 22,830: the Secretary of State's official results by county (workbook supplied by the user), which the official precinct file agrees with",
  "OH 2012 house 91": "2026-12-30 (build 163): Rosenberger 28,866 to 28,869, Pence 18,124 to 18,129: the Secretary of State's official results by county (workbook supplied by the user), which the official precinct file agrees with",
  "OH 2012 house 98": "2026-12-30 (build 163): Landis 23,392 to 23,393, O'Farrell 23,378 to 23,385: the Secretary of State's official results by county (workbook supplied by the user), which the official precinct file agrees with",
  "OH 2012 senate 1": "2026-12-30 (build 163): the unnamed Republican line named Cliff Hite (107,472, unexpired term): the Secretary of State's official results by county (workbook supplied by the user), which the official precinct file agrees with",
  "OH 2012 senate 17": "2026-12-30 (build 163): the unnamed Republican line named Bob Peterson, 93,829 to 93,835 (unexpired term): the Secretary of State's official results by county (workbook supplied by the user), which the official precinct file agrees with",
  "OH 2012 senate 10": "2026-12-30 (build 163): Widener 95,440 to 95,455, Robertson 60,191 to 60,199: the Secretary of State's official results by county (workbook supplied by the user), which the official precinct file agrees with",
  "OH 2012 senate 24": "2026-12-30 (build 163): Patton 104,247 to 104,252, Brady 72,592 to 72,594: the Secretary of State's official results by county (workbook supplied by the user), which the official precinct file agrees with",
  "FL 2014 house 13": "2026-12-30 (build 162): no count; no general election was held (the incumbent did not qualify) and the seat was filled by the special of 17 February 2015, whose figures (4,581 and 3,486) the file had held as the general's",
  "CT 2012 house 24": "2026-12-30 (build 162): Lopes 4,962 to 5,749, Steele 2,531 to 3,114, Thomas A. Bozek (petitioning, 404) added: the Secretary of the State's election history by town, which the official precinct file agrees with",
  "OR 2014 senate 6": "2026-12-30 (build 162): Lee Beyer 26,080 to 25,990, the Secretary of State's official results abstract, which the precinct files agree with",
  "CT 2018 house 144": "2026-12-30 (build 162): Caroline Simmons 7,202 to 7,242, the Secretary of the State's election history (Stamford), which the precinct file agrees with",
  "CT 2020 house 1": "2026-12-30 (build 162): Ritter 5,269 to 5,193, Greenstein 296 to 290, Piper 177 to 176, the Secretary of the State's election history (Hartford), which the precinct file agrees with",
  "GA 2018 house 14": "2026-12-30 (build 158): no count; the general election was set aside and the seat filled by the special of 18 December 2018, whose figures (3,174) the file had held as the general's",
  "GA 2018 house 28": "2026-12-30 (build 158): no count; the general election was set aside and the seat filled by the special of 9 April 2019, whose figures (6,107) the file had held as the general's",
  "GA 2014 house 170": "2026-12-30 (build 153): L. P. Houston 8,996 to 8,812, the Secretary of State's county results (export supplied by the user); the precinct table holds 8,812 twice",
  "GA 2014 senate 7": "2026-12-30 (build 153): Tyler Harper 28,190 to 28,015, the Secretary of State's county results (export supplied by the user); the precinct table holds 28,015 twice",
  "NY 2024 senate 5": "2026-12-30 (build 153): Lisa Lin 66,977 to 66,978, the State Board's results by county (elstats export, supplied by the user) and the precinct sums",
  "NY 2024 senate 6": "2026-12-30 (build 153): Siela Bynoe 78,937 to 78,951, the State Board's results by county (elstats export, supplied by the user) and the precinct sums",
  "NY 2024 house 14": "2026-12-30 (build 153): Ellen DeFrancesco 27,906 to 27,907, the State Board's results by county (elstats export, supplied by the user) and the precinct sums",
  "AK 2022 senate J": "2026-12-30 (build 151): back to the Division of Elections' certified first choices, Dunbar 4,306, Satterfield 2,813, Tarr 1,443 (no ranked-choice count was run: Dunbar won outright; the earlier figures were our tabulation of the cast vote record)",
  "AK 2012 house 34": "2026-12-30 (build 151): set to the Division of Elections' recount of 3 December 2012: Kreiss-Tomkins 4,125 to 4,130, Thomas 4,091 to 4,098",
  "AK 2012 senate J": "2026-12-30 (build 151): set to the Division of Elections' recount (Senate J statement of votes cast): French 7,593 to 7,605, Bell 7,542 to 7,546",
  "IN 2016 house 53": "2026-12-30 (build 150): set to the counties' certified statements (Election Division consolidated statement of 2 December 2016): Robert W. Cherry 19,964 to 19,957, Nancy L. Webb-Tibbett 6,780 to 6,779",
  "IN 2016 house 75": "2026-12-30 (build 150): set to the counties' certified statements (Election Division consolidated statement of 2 December 2016): Ron Bacon 21,146 to 19,765",
  "IN 2016 house 88": "2026-12-30 (build 150): set to the counties' certified statements (Election Division consolidated statement of 2 December 2016): Brian Bosma 24,550 to 24,548, Dana Black 13,059 to 13,058",
  "IN 2016 house 91": "2026-12-30 (build 150): set to the counties' certified statements (Election Division consolidated statement of 2 December 2016): Robert W. Behning 17,393 to 17,394",
  "IN 2016 senate 13": "2026-12-30 (build 150): set to the counties' certified statements (Election Division consolidated statement of 2 December 2016): C. Susan Glick 33,720 to 33,721",
  "IN 2016 senate 28": "2026-12-30 (build 150): set to the counties' certified statements (Election Division consolidated statement of 2 December 2016): Michael R. Crider 38,404 to 38,397, Ken Kern 21,166 to 21,163",
  "IN 2016 senate 35": "2026-12-30 (build 150): set to the counties' certified statements (Election Division consolidated statement of 2 December 2016): R. Michael Young 26,631 to 26,632",
  "IN 2016 senate 36": "2026-12-30 (build 150): set to the counties' certified statements (Election Division consolidated statement of 2 December 2016): Sean Gorman 23,384 to 18,384",
  "IN 2016 house 19": "2026-12-30 (build 150): set to the counties' certified statements (Election Division consolidated statement of 2 December 2016): Libertarian Evan J. Demaree (1,288) added",
  "IN 2016 senate 30": "2026-12-30 (build 150): set to the counties' certified statements (Election Division consolidated statement of 2 December 2016): Libertarian Zachary Roberts (2,564) added",
  "NV 2022 senate 14": "2026-12-30 (build 149): set to the Secretary of State's 2022 results page by county: Ira Hansen 47,891 to 47,925",
  "NM 2024 senate 42": "2026-12-30 (build 148): set to the Secretary of State's 2024 results export by county: Larry Scott 15,583 to 15,579",
  "NM 2012 senate 9": "2026-12-30 (build 148): set to the Secretary of State's 2012 statewide canvass: David L. Doyle 11,493 to 11,492",
  "CA 2022 house 32": "2026-12-30 (build 147): set to the Secretary of State's Statement of Vote (state senate and assembly workbooks): Vince Fong 129,323 to 129,326",
  "CA 2022 house 35": "2026-12-30 (build 147): set to the Secretary of State's Statement of Vote (state senate and assembly workbooks): Jasmeet Bains 35,997 to 35,998; Leticia Perez 23,707 to 23,709",
  "CA 2022 senate 12": "2026-12-30 (build 147): set to the Secretary of State's Statement of Vote (state senate and assembly workbooks): Shannon Grove 196,014 to 196,017; Susanne Gundy 89,469 to 89,471",
  "CA 2022 senate 16": "2026-12-30 (build 147): set to the Secretary of State's Statement of Vote (state senate and assembly workbooks): Melissa Hurtado 68,457 to 68,460; David Shepard 68,437 to 68,438",
  "VA 2017 house 20": "2026-12-30 (build 146): set to the Department of Elections' official results by precinct (results.elections.virginia.gov export): Richard P. Bell 14,344 to 14,345; Michele Dixon Edwards 11,197 to 11,198",
  "VA 2023 house 29": "2026-12-30 (build 146): set to the Department of Elections' official results by precinct (results.elections.virginia.gov export): Jonathan Mark Rogers 13,362 to 13,621",
  "VA 2023 house 61": "2026-12-30 (build 146): set to the Department of Elections' official results by precinct (results.elections.virginia.gov export): Michael Webert 20,612 to 20,607; Larry Jackson 10,952 to 10,937",
  "VA 2023 house 62": "2026-12-30 (build 146): set to the Department of Elections' official results by precinct (results.elections.virginia.gov export): Nick Freitas 16,402 to 16,389; Sara Ratcliffe 10,169 to 10,141",
  "VA 2023 senate 11": "2026-12-30 (build 146): set to the Department of Elections' official results by precinct (results.elections.virginia.gov export): Creigh Deeds 48,676 to 48,675",
  "VA 2023 senate 13": "2026-12-30 (build 146): set to the Department of Elections' official results by precinct (results.elections.virginia.gov export): Lashrecse Aird 35,470 to 35,472; Eric Ditri 23,725 to 23,727",
  "VA 2023 senate 28": "2026-12-30 (build 146): set to the Department of Elections' official results by precinct (results.elections.virginia.gov export): Bryce Reeves 44,737 to 44,718; Jason Ford 24,412 to 24,374; Elizabeth Melson 2,305 to 2,302",
  "VA 2023 senate 4": "2026-12-30 (build 146): set to the Department of Elections' official results by precinct (results.elections.virginia.gov export): Trish White-Boyd 28,108 to 28,109",
  "NJ 2015 house 1": "2026-12-30 (build 146): set to the Division of Elections' official results by municipality: Sam Fiocchi 16,818 to 16,838",
  "NJ 2015 house 9": "2026-12-30 (build 146): set to the Division of Elections' official results by municipality: Fran Zimmer 12,638 to 12,628",
  "NJ 2019 house 22": "2026-12-30 (build 146): set to the Division of Elections' official results by municipality: Patricia Quattrocchi 9,919 to 9,904",
  "NJ 2019 house 23": "2026-12-30 (build 146): set to the Division of Elections' official results by municipality: John Dimaio 28,620 to 28,616",
  "NJ 2019 house 24": "2026-12-30 (build 146): set to the Division of Elections' official results by municipality: F. Parker Space 30,867 to 30,804",
  "NY 2012 house 1": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Fred W. Thiele Jr. 38,005 to 38,145",
  "NY 2012 house 10": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Chad A. Lupinacci 26,310 to 26,410; Joseph S. Dujmic Jr. 21,241 to 21,331",
  "NY 2012 house 101": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Daniel R. Carter 17,543 to 17,542",
  "NY 2012 house 102": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Peter D. Lopez 35,171 to 35,292; James A. Miller 18,423 to 18,522",
  "NY 2012 house 103": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Kevin A. Cahill 46,665 to 47,352",
  "NY 2012 house 104": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Frank K. Skartados 26,987 to 27,000; Christine M. Bello 12,972 to 12,979",
  "NY 2012 house 109": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Patricia A. Fahy 37,966 to 37,967",
  "NY 2012 house 11": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Robert K. Sweeney 27,854 to 28,064; Rashad Cureton 7,287 to 7,326",
  "NY 2012 house 12": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Andrew P. Raia 38,641 to 38,726",
  "NY 2012 house 2": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Daniel P. Losquadro 34,305 to 34,379; Nicholas F. Deegan 18,159 to 18,226",
  "NY 2012 house 24": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): David I. Weprin 26,357 to 26,358",
  "NY 2012 house 3": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Edward J. Hennessey 19,295 to 19,379; Dean Murray 19,056 to 19,117",
  "NY 2012 house 30": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Margaret M. Markey 19,618 to 19,619",
  "NY 2012 house 32": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Vivian E. Cook 34,414 to 34,415",
  "NY 2012 house 38": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Michael G. Miller 19,812 to 19,814",
  "NY 2012 house 4": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Steven Englebright 28,506 to 28,653; Deborah J. McKee 16,929 to 16,990",
  "NY 2012 house 40": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Ron Kim 13,460 to 13,461",
  "NY 2012 house 5": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Alfred C. Graf 24,438 to 24,493; Victor E. Salamone 17,128 to 17,183",
  "NY 2012 house 6": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Philip R. Ramos 22,506 to 22,623; Manuel Troche 5,358 to 5,375",
  "NY 2012 house 64": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): John M. Mancuso 13,239 to 13,241",
  "NY 2012 house 65": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Sheldon Silver 25,128 to 25,144; Wave Chan 4,906 to 4,907",
  "NY 2012 house 66": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Deborah J. Glick 40,104 to 40,142",
  "NY 2012 house 67": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Linda B. Rosenthal 43,196 to 43,192",
  "NY 2012 house 68": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Robert J. Rodriguez 31,517 to 31,543",
  "NY 2012 house 69": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Daniel J. Odonnell 44,468 to 44,593",
  "NY 2012 house 7": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Andrew R. Garbarino 28,435 to 28,501; Christopher D. Bodkin 21,659 to 21,701",
  "NY 2012 house 70": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Keith L. T. Wright 40,387 to 40,352",
  "NY 2012 house 71": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Herman D. Farrell Jr. 36,239 to 36,220",
  "NY 2012 house 72": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Gabriela Rosa 28,815 to 28,896; Ronnie Cabrera 2,006 to 2,010",
  "NY 2012 house 73": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Dan Quart 32,146 to 32,153; David B. Casavis 14,501 to 14,503",
  "NY 2012 house 74": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Brian P. Kavanagh 34,736 to 34,875",
  "NY 2012 house 75": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Richard N. Gottfried 38,718 to 38,762",
  "NY 2012 house 76": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Micah Z. Kellner 33,410 to 33,409; Michael K. Zumbluskas 11,317 to 11,320",
  "NY 2012 house 8": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Michael J. Fitzpatrick 35,775 to 35,842; Jesse A. Safer 15,558 to 15,586",
  "NY 2012 house 81": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Jeffrey Dinowitz 32,251 to 32,250",
  "NY 2012 house 9": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Joseph S. Saladino 34,287 to 34,333; Jay S. Cherlin 15,585 to 15,617",
  "NY 2012 senate 1": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Kenneth P. Lavalle 75,783 to 76,006; Bridget M. Fleming 51,023 to 51,301",
  "NY 2012 senate 11": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Tony Avella 64,775 to 64,776",
  "NY 2012 senate 14": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Malcolm A. Smith 86,417 to 86,419",
  "NY 2012 senate 15": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Joseph P. Addabbo Jr. 42,187 to 42,190",
  "NY 2012 senate 16": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Toby Ann Stavisky 43,979 to 43,980; J. D. Kim 13,506 to 13,507",
  "NY 2012 senate 2": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): John J. Flanagan 79,784 to 80,004; Errol D. Toulon Jr. 38,322 to 38,482",
  "NY 2012 senate 23": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Diane J. Savino 50,553 to 50,555",
  "NY 2012 senate 26": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Daniel Squadron 70,306 to 71,621; Jacqueline Haro 10,787 to 10,943",
  "NY 2012 senate 27": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Brad M. Hoylman 93,469 to 93,569",
  "NY 2012 senate 28": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Liz Krueger 83,327 to 83,503; David Paul Garland 29,403 to 29,440",
  "NY 2012 senate 29": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Jose M. Serrano 72,637 to 72,650; Robert Goodman 3,381 to 3,382",
  "NY 2012 senate 3": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Lee M. Zeldin 51,920 to 52,057; Francis T. Genco 41,139 to 41,372",
  "NY 2012 senate 30": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Bill Perkins 98,201 to 98,138",
  "NY 2012 senate 31": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Adriano Espaillat 84,944 to 85,162; Martin Chicon 8,184 to 8,190",
  "NY 2012 senate 34": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Jeffrey D. Klein 80,421 to 80,422",
  "NY 2012 senate 4": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Philip M. Boyle 54,312 to 54,515; Ricardo Montano 48,951 to 49,223",
  "NY 2012 senate 42": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): John J. Bonacic 72,374 to 72,878",
  "NY 2012 senate 5": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Carl L. Marcellino 73,824 to 73,947; David B. Wright 49,528 to 49,647",
  "NY 2012 senate 51": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Howard Leib 34,966 to 34,967",
  "NY 2012 senate 8": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Charles J. Fuschillo Jr. 68,677 to 68,708; Carol A. Gordon 47,317 to 47,393",
  "NY 2018 senate 37": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Shelley B. Mayer 76,839 to 78,182",
  "NY 2020 senate 1": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Anthony H. Palumbo 86,975 to 87,563; Laura A. Ahearn 81,265 to 82,900",
  "NY 2020 senate 2": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Mario R. Mattera 90,984 to 93,224; Michael G. Siderakis 66,575 to 70,833",
  "NY 2020 senate 3": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Alexis Weik 68,362 to 68,363; Monica R. Martinez 63,285 to 63,286",
  "NY 2020 senate 34": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Alessandra Biaggi 83,730 to 83,731",
  "NY 2020 senate 35": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Andrea Stewart-Cousins 103,811 to 103,839",
  "NY 2020 senate 36": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Jamaal T. Bailey 98,096 to 98,098",
  "NY 2020 senate 37": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Shelley B. Mayer 90,124 to 90,146; Liviu Saimovici 54,026 to 54,036",
  "NY 2020 senate 39": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): James G. Skoufis 72,518 to 72,556; Steve Brescia 54,598 to 54,604",
  "NY 2020 senate 4": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Philip M. Boyle 79,565 to 79,576; Christine Pellegrino 64,007 to 64,056",
  "NY 2020 senate 40": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Peter B. Harckham 83,817 to 83,819",
  "NY 2020 senate 42": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Mike Martucci 67,745 to 67,759; Jen Metzger 66,376 to 66,394",
  "NY 2020 senate 45": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Daniel G. Stec 78,130 to 78,136; Kimberly A. Davis 56,925 to 56,928",
  "NY 2020 senate 47": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Joseph A. Griffo 99,923 to 100,740",
  "NY 2020 senate 48": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Patricia A. Ritchie 98,311 to 98,315",
  "NY 2020 senate 5": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): James F. Gaughran 84,374 to 84,480; Edmund J. Smyth 81,239 to 81,263",
  "NY 2020 senate 50": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): John W. Mannion 82,955 to 83,182; Angi Renna 74,873 to 75,043",
  "NY 2020 senate 51": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Peter Oberacker 72,997 to 73,000; Jim Barber 58,685 to 58,691",
  "NY 2020 senate 52": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Thomas Daniel Quiter 13,803 to 13,802",
  "NY 2020 senate 53": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Rachel May 66,643 to 66,699; Sam Rodgers 53,734 to 53,798",
  "NY 2020 senate 54": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Pamela A. Helming 91,262 to 90,987; Shauna Otoole 51,782 to 51,609",
  "NY 2020 senate 55": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Samra G. Brouk 90,435 to 90,410; Christopher M. Missick 67,122 to 67,083",
  "NY 2020 senate 57": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Frank V. Puglisi 34,713 to 34,714",
  "NY 2020 senate 59": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Patrick M. Gallivan 106,057 to 106,058",
  "NY 2020 senate 60": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Sean M. Ryan 91,008 to 91,030; Joshua Mertzlufft 58,817 to 58,823",
  "NY 2020 senate 61": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Edward A. Rath III 79,454 to 79,457; Jacqualine G. Berger 68,224 to 68,230",
  "NY 2020 senate 63": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): Timothy M. Kennedy 95,417 to 95,484",
  "NY 2020 senate 8": "2026-12-30 (build 145): set to the State Board of Elections' certified results by county (search export supplied by the user): John E. Brooks 92,901 to 92,960",
  "PA 2020 house 66": "2026-12-30 (build 145): set to the Department of State's official returns by county (extract supplied by the user): Brian A. Smith 28,036 to 28,093",
  "PA 2020 senate 25": "2026-12-30 (build 145): set to the Department of State's official returns by county (extract supplied by the user): Cris Dush 88,951 to 88,994; Margaret Satterwhite Brown 30,574 to 30,608",
  "FL 2020 senate 20": "2026-12-29 (build 125): the Election Day special held as party sums now names its candidates (Division of Elections official results)",
  "HI 2020 senate 16": "2026-12-29 (build 125): the Election Day special held as party sums now names its candidates (Office of Elections statewide summary)",
  "IL 2020 senate 11": "2026-12-29 (build 125): the Election Day special held as party sums now names its candidates (State Board of Elections vote totals)",
  "OR 2020 senate 10": "2026-12-29 (build 125): the Election Day special held as party sums now names its candidates (Secretary of State official abstract; Libertarian Taylor Rickey (2,775) added)",
  "WA 2020 senate 38": "2026-12-29 (build 125): the Election Day special held as party sums now names its candidates (Secretary of State results export)",
  "MT 2022 senate 15": "2026-12-29 (build 125): the Election Day special held as party sums now names its candidates (Secretary of State legislative canvass)",
  "MT 2022 senate 39": "2026-12-29 (build 125): the Election Day special held as party sums now names its candidates (Secretary of State legislative canvass)",
  "OR 2022 senate 18": "2026-12-29 (build 125): the Election Day special held as party sums now names its candidates (Secretary of State official results; total 54,040 with 59 miscellaneous votes)",
  "WA 2022 senate 27": "2026-12-29 (build 125): the Election Day special held as party sums now names its candidates (Secretary of State results export)",
  "TN 2018 senate 2": "2026-12-29 (build 125): the Election Day special held as party sums now names its candidates (Secretary of State results by county)",
  "ND 2016 house 15": "2026-12-29 (build 125): the Election Day special held as party sums now names its candidates (Secretary of State results; contested, not uncontested)",
  "ME 2014 senate 10": "2026-12-30 (build 140): corrected to the Secretary of State's tabulation by municipality: Andre E. Cushing III 10,434 to 10,428; Jaric Travis Fontaine 4,597 to 4,585",
  "ME 2014 senate 15": "2026-12-30 (build 140): corrected to the Secretary of State's tabulation by municipality: Roger J. Katz 11,938 to 11,930; Rebecca A. Cornell du Houx 4,600 to 4,599",
  "ME 2014 house 25": "2026-12-30 (build 140): corrected to the Secretary of State's tabulation by municipality: Patrick W. Corey 2,008 to 2,007",
  "ME 2014 house 27": "2026-12-30 (build 140): corrected to the Secretary of State's tabulation by municipality: Tyler K. Kinney 1,674 to 1,673",
  "ME 2014 house 46": "2026-12-30 (build 140): corrected to the Secretary of State's tabulation by municipality: Paul Chace 2,504 to 2,503; Anne P. Graham 2,304 to 2,303",
  "ME 2014 house 56": "2026-12-30 (build 140): corrected to the Secretary of State's tabulation by municipality: Dale J. Crafts 3,423 to 3,421",
  "ME 2014 house 57": "2026-12-30 (build 140): corrected to the Secretary of State's tabulation by municipality: Stephen J. Wood 2,677 to 2,674",
  "ME 2014 house 67": "2026-12-30 (build 140): corrected to the Secretary of State's tabulation by municipality: Susan M. Austin 2,799 to 2,798",
  "ME 2014 house 72": "2026-12-30 (build 140): corrected to the Secretary of State's tabulation by municipality: James F. Bradley 1,347 to 1,346",
  "ME 2014 house 74": "2026-12-30 (build 140): corrected to the Secretary of State's tabulation by municipality: C. Harvey Calden 1,343 to 1,341",
  "ME 2014 house 77": "2026-12-30 (build 140): corrected to the Secretary of State's tabulation by municipality: Robert W. Nutting 2,225 to 2,220; Alan B. Tibbetts 1,902 to 1,897",
  "ME 2014 house 78": "2026-12-30 (build 140): corrected to the Secretary of State's tabulation by municipality: Catherine Nadeau 2,233 to 2,232",
  "ME 2014 house 83": "2026-12-30 (build 140): corrected to the Secretary of State's tabulation by municipality: Gay M. Grant 2,233 to 2,232",
  "ME 2014 house 102": "2026-12-30 (build 140): corrected to the Secretary of State's tabulation by municipality: Stacey K. Guerin 3,229 to 3,226",
  "TN 2012 senate 4": "2026-12-30 (build 138): corrected to the Division of Elections' county totals of 5 Dec 2012: Ron Ramsey 54,451 to 55,913.",
  "TN 2012 senate 2": "2026-12-30 (build 138): corrected to the Division of Elections' county totals of 5 Dec 2012: Doug Overbey 60,488 to 60,517",
  "TN 2012 senate 6": "2026-12-30 (build 138): corrected to the Division of Elections' county totals of 5 Dec 2012: Becky Duncan Massey 49,712 to 49,744; Evelyn Gill 22,665 to 22,691",
  "TN 2012 senate 8": "2026-12-30 (build 138): corrected to the Division of Elections' county totals of 5 Dec 2012: Frank Niceley 43,671 to 43,687",
  "TN 2012 senate 10": "2026-12-30 (build 138): corrected to the Division of Elections' county totals of 5 Dec 2012: Todd Gardenhire 36,540 to 36,557; Andrae McGary 30,740 to 30,745",
  "TN 2012 senate 12": "2026-12-30 (build 138): corrected to the Division of Elections' county totals of 5 Dec 2012: Ken Yager 51,050 to 51,076",
  "TN 2012 senate 14": "2026-12-30 (build 138): corrected to the Division of Elections' county totals of 5 Dec 2012: Jim Tracy 50,206 to 50,235",
  "TN 2012 senate 16": "2026-12-30 (build 138): corrected to the Division of Elections' county totals of 5 Dec 2012: Janice Bowling 40,109 to 40,139; Jim Lewis 23,608 to 23,636",
  "TN 2012 senate 18": "2026-12-30 (build 138): corrected to the Division of Elections' county totals of 5 Dec 2012: Ferrell Haile 49,442 to 49,472; Maria A. Brewer 21,953 to 21,970",
  "TN 2012 senate 20": "2026-12-30 (build 138): corrected to the Division of Elections' county totals of 5 Dec 2012: Steven Reid Dickerson 46,230 to 46,254; Phillip L. North 39,250 to 39,280",
  "TN 2012 senate 22": "2026-12-30 (build 138): corrected to the Division of Elections' county totals of 5 Dec 2012: Mark E. Green 31,868 to 31,963; Tim Barnes 28,141 to 28,257",
  "TN 2012 senate 24": "2026-12-30 (build 138): corrected to the Division of Elections' county totals of 5 Dec 2012: John Stevens 38,656 to 38,667; Brad Thompson 29,799 to 29,807",
  "TN 2012 senate 26": "2026-12-30 (build 138): corrected to the Division of Elections' county totals of 5 Dec 2012: Dolores Gresham 42,965 to 42,990; Meryl Rice 28,112 to 28,131",
  "TN 2012 senate 28": "2026-12-30 (build 138): corrected to the Division of Elections' county totals of 5 Dec 2012: Joey Hensley 37,351 to 37,361; Tyler Cobb 30,365 to 30,375",
  "TN 2012 senate 30": "2026-12-30 (build 138): corrected to the Division of Elections' county totals of 5 Dec 2012: Jim Kyle 47,786 to 47,822",
  "TN 2012 senate 32": "2026-12-30 (build 138): corrected to the Division of Elections' county totals of 5 Dec 2012: Mark Norris 69,764 to 69,818",
  "MA 2022 house 2nd Essex": "2026-12-30 (build 138): corrected to the recount result in the Secretary of the Commonwealth's election statistics: Kristin E. Kassner (D) 11,763, Leonard Mirra (R) 11,762; the file held the count before the recount (Mirra 11,754, Kassner 11,744) with Mirra as the winner.",
  "MA 2022 house 1st Middlesex": "2026-12-30 (build 138): corrected to the recount result in the Secretary of the Commonwealth's election statistics: Scarsdale 9,409, Shepherd 9,402, Lundeen 1,075 (from 9,384, 9,367 and 1,074).",
  "RI 2018 house 73": "2026-12-30 (build 136): David A. Quiroa Jr. (206) is an independent, a second candidate beside David A. Quiroa (R, 812), per the Board of Elections' results by town; the file held both as Republicans.",
  "NC 2016 senate 1": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Bill Cook 53,300 to 53,138; Brownie Futrell 36,866 to 36,759",
  "NC 2016 senate 2": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Norman Sanderson 58,026 to 58,032; Dorothea E. White 29,502 to 29,505",
  "NC 2016 senate 3": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Erica Smith-Ingram 57,506 to 57,507",
  "NC 2016 senate 4": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Angela R. Bryant 56,589 to 56,584; Richard Scott 27,039 to 27,038",
  "NC 2016 senate 5": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Don Davis 57,952 to 57,882",
  "NC 2016 senate 7": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Louis Milford Pate Jr. 66,070 to 66,035",
  "NC 2016 senate 8": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Bill Rabon 78,231 to 78,274",
  "NC 2016 senate 9": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Michael Lee 60,170 to 60,174; Andrew Barnhill 44,741 to 44,743",
  "NC 2016 senate 11": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Rick Horner 55,764 to 55,765",
  "NC 2016 senate 13": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Danny Earl R. Britt 34,117 to 34,126; Jane W. Smith 27,933 to 27,940",
  "NC 2016 senate 14": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Dan Blue 73,868 to 73,870",
  "NC 2016 senate 16": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Jay Chaudhuri 68,840 to 68,842",
  "NC 2016 senate 17": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Susan P. Evans 58,062 to 58,063",
  "NC 2016 senate 18": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Chad Barefoot 57,119 to 57,121; Gil Johnson 46,103 to 46,105",
  "NC 2016 senate 20": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Floyd B. McKissick Jr. 71,831 to 71,865; Barbara Howe 16,185 to 16,202",
  "NC 2016 senate 21": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Ben Clark 49,079 to 49,081",
  "NC 2016 senate 22": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Mike Woodard 74,551 to 74,693; T. Greg Doucette 39,155 to 39,198",
  "NC 2016 senate 24": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Rick Gunn 51,820 to 51,833; John Thorpe 33,441 to 33,456",
  "NC 2016 senate 29": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Jerry W. Tillman 71,644 to 71,648",
  "NC 2016 senate 31": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Joyce Krawiec 83,579 to 83,599",
  "NC 2016 senate 32": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Paul Lowe Jr. 63,667 to 63,691",
  "NC 2016 senate 33": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Cathy Dunn 59,354 to 59,367; Jim Beallgraham 23,802 to 23,809",
  "NC 2016 senate 35": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Tommy Tucker 73,030 to 73,032",
  "NC 2016 senate 36": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Paul R. Newton 59,556 to 59,584; Robert Brown 35,649 to 35,664",
  "NC 2016 senate 42": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Andy Wells 69,300 to 69,301",
  "NC 2016 senate 45": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Deanna Ballard 56,759 to 56,758",
  "NC 2016 senate 47": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Ralph Hise 56,020 to 56,021",
  "NC 2016 senate 48": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Chuck Edwards 61,450 to 61,455; Norman Bossert 37,592 to 37,596",
  "NC 2016 senate 49": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Terry van Duyn 71,802 to 71,828; William Meredith 24,665 to 24,672",
  "NC 2016 senate 50": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Jim Davis 59,026 to 59,028; Jane Hipps 35,475 to 35,476",
  "NC 2016 house 3": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Michael Speciale 23,269 to 23,273; Marva Fisher Baldwin 12,637 to 12,638",
  "NC 2016 house 6": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Beverly Boswell 22,153 to 22,022; Warren Judge 20,620 to 20,471",
  "NC 2016 house 10": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: John R. Bell 26,465 to 26,440; Evelyn Paul 10,529 to 10,514",
  "NC 2016 house 11": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Duane Hall 24,623 to 24,624",
  "NC 2016 house 12": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: George Graham 23,757 to 23,689",
  "NC 2016 house 17": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Frank Iler 32,755 to 32,757",
  "NC 2016 house 18": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Gerald Benton 14,010 to 14,011",
  "NC 2016 house 19": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Ted Davis Jr. 31,132 to 31,133",
  "NC 2016 house 20": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Holly Grange 32,573 to 32,576",
  "NC 2016 house 22": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: William Brisson 21,055 to 21,091",
  "NC 2016 house 25": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Jeffrey L. Collins 27,968 to 27,969",
  "NC 2016 house 29": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Larry D. Hall 39,510 to 39,607",
  "NC 2016 house 30": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Paul Luebke 37,009 to 37,094; Elissa Fuchs 13,098 to 13,132",
  "NC 2016 house 31": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Hm Michaux Jr. 34,477 to 34,540",
  "NC 2016 house 32": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Terry Garrison 29,147 to 29,142",
  "NC 2016 house 33": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Rosa U. Gill 33,092 to 33,094",
  "NC 2016 house 34": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Grier Martin 31,334 to 31,335",
  "NC 2016 house 35": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Chris Malone 25,116 to 25,117; Terence Everitt 22,144 to 22,145",
  "NC 2016 house 36": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Jennifer Ferrell 23,874 to 23,875",
  "NC 2016 house 39": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Darren Jackson 31,899 to 31,901",
  "NC 2016 house 40": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Joe John 23,793 to 23,786",
  "NC 2016 house 41": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Gale Adcock 27,490 to 27,491",
  "NC 2016 house 46": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Brenden Jones 19,589 to 19,607; Tim Benton 11,825 to 11,836",
  "NC 2016 house 48": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Garland E. Pierce 24,074 to 24,076",
  "NC 2016 house 50": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Graig R. Meyer 27,253 to 27,278; Rod Chaney 20,329 to 20,347",
  "NC 2016 house 52": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Jamie Boles 31,143 to 31,146",
  "NC 2016 house 55": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Kim Hargett 13,718 to 13,719",
  "NC 2016 house 63": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Stephen Ross 26,057 to 26,068",
  "NC 2016 house 64": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Dennis Riddell 23,849 to 23,857",
  "NC 2016 house 65": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Bert Jones 21,858 to 21,857",
  "NC 2016 house 69": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Dean Arp 23,248 to 23,249; Gordon B. Daniels 11,969 to 11,970",
  "NC 2016 house 71": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Evelyn Terry 25,407 to 25,414",
  "NC 2016 house 72": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Edward Hanes Jr. 28,180 to 28,192",
  "NC 2016 house 74": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Debra Conrad 27,204 to 27,209; Marilynn Baker 15,624 to 15,626",
  "NC 2016 house 75": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Donny C. Lambeth 30,808 to 30,831",
  "NC 2016 house 76": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Carl Ford 29,588 to 29,590",
  "NC 2016 house 78": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Allen Ray McNeill 27,039 to 27,040",
  "NC 2016 house 79": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Julia Craven Howard 31,254 to 31,255",
  "NC 2016 house 80": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Sam Watford 31,280 to 31,287",
  "NC 2016 house 81": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Larry W. Potts 24,371 to 24,379; Andy Hedrick 11,434 to 11,438",
  "NC 2016 house 82": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Larry G. Pittman 24,626 to 24,636; Earle Schecter 17,894 to 17,900",
  "NC 2016 house 83": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Linda P. Johnson 22,913 to 22,927; Jeremy Hachen 13,397 to 13,407",
  "NC 2016 house 93": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Jonathan C. Jordan 21,911 to 21,910",
  "NC 2016 house 112": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: David Rogers 22,936 to 22,938",
  "NC 2016 house 113": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Cody Henson 26,847 to 26,848",
  "NC 2016 house 114": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Susan C. Fisher 39,227 to 39,243",
  "NC 2016 house 115": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: John Ager 25,249 to 25,257; Frank Moretz 20,176 to 20,183",
  "NC 2016 house 116": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Brian Turner 28,004 to 28,014",
  "NC 2016 house 120": "2026-12-30 (build 135): corrected to the State Board of Elections' final precinct results file of 16 Dec 2016: Kevin Corbin 29,046 to 29,047; Randy Hogsed 11,281 to 11,282",
  "AL 2018 senate 1": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Tim Melson 32,905 to 33,141; Caroline Self 15,725 to 15,830",
  "AL 2018 senate 2": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Tom Butler 31,849 to 31,997; Amy Wasyluka 26,725 to 26,911",
  "AL 2018 senate 3": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Arthur Orr 37,175 to 37,295",
  "AL 2018 senate 4": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Garlan Gudger 39,750 to 39,817",
  "AL 2018 senate 5": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Greg J. Reed 42,356 to 42,404",
  "AL 2018 senate 6": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Larry Stutts 22,631 to 22,683; Johnny Mack Morrow 21,732 to 21,796",
  "AL 2018 senate 7": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Sam Givhan 29,952 to 30,080; Deborah Barros 24,222 to 24,363",
  "AL 2018 senate 8": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Steve Livingston 37,850 to 37,913",
  "AL 2018 senate 9": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Clay Scofield 35,153 to 35,192",
  "AL 2018 senate 10": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Andrew Jones 25,810 to 25,902; Craig Ford 16,699 to 16,759",
  "AL 2018 senate 11": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Jim McClendon 36,138 to 36,192; Carl Carter 11,386 to 11,411",
  "AL 2018 senate 12": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Del Marsh 27,352 to 27,416; Jim Williams 14,971 to 15,010",
  "AL 2018 senate 13": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Randy Price 31,545 to 31,614; Darrell Turner 12,804 to 12,839",
  "AL 2018 senate 14": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Cam Ward 34,910 to 34,957; Jerry McDonald 13,135 to 13,173",
  "AL 2018 senate 15": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Dan Roberts 44,691 to 44,792",
  "AL 2018 senate 16": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: J. T. Waggoner 37,000 to 37,068; Lindsey Deckard 21,770 to 21,851",
  "AL 2018 senate 17": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Shay Shelnutt 45,925 to 45,964",
  "AL 2018 senate 18": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Rodger M. Smitherman 39,724 to 39,819",
  "AL 2018 senate 19": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Priscilla Dunn 38,570 to 38,668",
  "AL 2018 senate 20": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Linda Coleman-Madison 36,401 to 36,478",
  "AL 2018 senate 21": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Gerald Allen 33,331 to 33,368; Rick Burnham 15,956 to 16,005",
  "AL 2018 senate 22": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Greg Albritton 34,452 to 34,507",
  "AL 2018 senate 23": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Malika Sanders-Fortier 30,140 to 30,193; Mark Story 15,768 to 15,796",
  "AL 2018 senate 24": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Bobby Singleton 37,362 to 37,394",
  "AL 2018 senate 25": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Will Barfoot 32,968 to 33,029; David A. Sadler 20,777 to 20,866",
  "AL 2018 senate 26": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: David Burkette 31,857 to 31,973; D. J. Johnson 7,843 to 7,863",
  "AL 2018 senate 27": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Tom Whatley 29,658 to 29,741; Nancy Carlton Bendinger 20,503 to 20,587",
  "AL 2018 senate 28": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Billy Beasley 28,329 to 28,445",
  "AL 2018 senate 29": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Donnie Chesteen 34,170 to 34,273",
  "AL 2018 senate 30": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Clyde Chambliss Jr. 35,226 to 35,259",
  "AL 2018 senate 31": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Jimmy W. Holley 33,059 to 33,137",
  "AL 2018 senate 32": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Chris Elliott 45,687 to 45,726; Jason Fisher 15,165 to 15,193",
  "AL 2018 senate 33": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Vivian Davis Figures 34,633 to 34,995",
  "AL 2018 senate 34": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Jack Williams 34,822 to 35,093",
  "AL 2018 senate 35": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: David Sessions 28,816 to 29,046; Tom Holmes 13,694 to 13,896",
  "AL 2018 house 1": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Phillip Pettus 7,300 to 7,348; Bobby James Dolan III 4,300 to 4,336",
  "AL 2018 house 2": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Lynn Greer 12,969 to 13,056; Lora Kay Morrow 4,780 to 4,798",
  "AL 2018 house 3": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Andrew Sorrell 9,427 to 9,448; Chad Young 8,515 to 8,540",
  "AL 2018 house 4": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Parker Duncan Moore 11,039 to 11,074; Jo Ann Cummings 4,292 to 4,325; Polan Willis Jr. 1,611 to 1,620",
  "AL 2018 house 5": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Danny F. Crawford 12,304 to 12,395; Brian D. Williams 4,677 to 4,725",
  "AL 2018 house 6": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Andy Whitt 11,839 to 11,893",
  "AL 2018 house 7": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Proncey Robertson 10,851 to 10,892; Kenneth A. Brackins 3,572 to 3,592",
  "AL 2018 house 8": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Terri Collins 8,771 to 8,803; Billy Jackson 5,442 to 5,469",
  "AL 2018 house 9": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Scott Stadthagen 13,264 to 13,297",
  "AL 2018 house 10": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Mike Ball 11,186 to 11,240; J. B. King 8,476 to 8,565; Elijah J. Boyd 1,116 to 1,130",
  "AL 2018 house 11": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Randall Shedd 13,091 to 13,098",
  "AL 2018 house 12": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Corey Harbison 14,677 to 14,687",
  "AL 2018 house 13": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Connie Cooner Rowe 13,748 to 13,755",
  "AL 2018 house 14": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Tim Wadsworth 13,387 to 13,394",
  "AL 2018 house 15": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Allen Farley 14,198 to 14,212; Suzanna Coleman 6,930 to 6,951",
  "AL 2018 house 16": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Kyle South 14,670 to 14,681",
  "AL 2018 house 17": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Tracy Estes 12,157 to 12,158",
  "AL 2018 house 18": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Jamie Kiel 9,824 to 9,845; Eddie Britton 3,876 to 3,886",
  "AL 2018 house 19": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Laura Hall 12,625 to 12,675",
  "AL 2018 house 20": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Howard Sanderford 14,538 to 14,589; Linda Meigs 8,481 to 8,527",
  "AL 2018 house 21": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Rex Reynolds 13,245 to 13,311; Terry Jones 8,337 to 8,391",
  "AL 2018 house 22": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Ritchie Whorton 13,889 to 13,929",
  "AL 2018 house 23": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Tommy Hanes 10,808 to 10,823",
  "AL 2018 house 24": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Nathaniel Ledbetter 12,385 to 12,394",
  "AL 2018 house 25": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Mac McCutcheon 14,902 to 14,974",
  "AL 2018 house 26": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Kerry Rich 8,934 to 8,948",
  "AL 2018 house 27": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Wes Kitchens 13,240 to 13,245; Bill Jones 2,452 to 2,456",
  "AL 2018 house 28": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Gil F. Isbell 7,079 to 7,091; Kyle Pierce 5,715 to 5,731",
  "AL 2018 house 29": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Becky Nordgren 11,489 to 11,528; Jared Millican 3,013 to 3,032",
  "AL 2018 house 30": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: B. Craig Lipscomb 13,721 to 13,779; Jared Vaughn 2,909 to 2,931",
  "AL 2018 house 31": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Mike Holmes 14,313 to 14,323",
  "AL 2018 house 32": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Barbara Bigsby Boyd 7,745 to 7,761; James Allenlloyd 4,500 to 4,513",
  "AL 2018 house 33": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Ron Johnson 10,142 to 10,155; Scott Brewer 4,921 to 4,928",
  "AL 2018 house 34": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: David Standridge 13,324 to 13,331",
  "AL 2018 house 35": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Steve Hurst 11,551 to 11,567",
  "AL 2018 house 36": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Randy Wood 11,380 to 11,399; Nicki Arnold-Swindle 4,241 to 4,256",
  "AL 2018 house 37": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Bob Fincher 11,137 to 11,153; Charlotte A. Clark-Frieson 4,494 to 4,505",
  "AL 2018 house 38": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Debbie Hamby Wood 11,109 to 11,151; Brian McGee 4,927 to 4,944",
  "AL 2018 house 39": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Ginny Shaver 11,570 to 11,585",
  "AL 2018 house 40": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Koven Brown 11,159 to 11,188; Pamela Jean Howard 3,817 to 3,819",
  "AL 2018 house 41": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Corley Ellis 14,034 to 14,088; Emily Anne Marcum 4,586 to 4,610",
  "AL 2018 house 42": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: James M. Martin 12,398 to 12,412",
  "AL 2018 house 43": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Arnold G. Mooney II 14,999 to 15,035; Carin Mayo 5,817 to 5,847",
  "AL 2018 house 44": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Danny Garrett 14,581 to 14,597",
  "AL 2018 house 45": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Dickie Drake 13,629 to 13,669; Jenn Gray 7,109 to 7,148",
  "AL 2018 house 46": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: David Faulkner 13,322 to 13,341; Felicia Stewart 8,421 to 8,445",
  "AL 2018 house 47": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: David Wheeler 9,150 to 9,170; Jim Toomey 7,696 to 7,721",
  "AL 2018 house 48": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Jim Carns 14,764 to 14,789; Alli Summerford 7,801 to 7,832",
  "AL 2018 house 49": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: April Weaver 10,780 to 10,795",
  "AL 2018 house 50": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Jim Hill 14,399 to 14,412",
  "AL 2018 house 51": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Allen Treadaway 15,375 to 15,390; Veronica R. Johnson 3,165 to 3,174",
  "AL 2018 house 52": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: John W. Rogers Jr. 13,254 to 13,284",
  "AL 2018 house 53": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Anthony Daniels 8,311 to 8,375",
  "AL 2018 house 54": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Neil Rafferty 13,265 to 13,287; Joseph Casper Baker III 1,433 to 1,436",
  "AL 2018 house 55": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Roderick Hampton Scott 13,093 to 13,109",
  "AL 2018 house 56": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Louise Alexander 13,731 to 13,769",
  "AL 2018 house 57": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Merika Coleman 12,787 to 12,831",
  "AL 2018 house 58": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Rolanda Hollis 12,474 to 12,498",
  "AL 2018 house 59": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Mary Moore 12,021 to 12,036",
  "AL 2018 house 60": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Juandalynn Givan 14,401 to 14,432",
  "AL 2018 house 61": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Rodney Sullivan 12,393 to 12,407; Thomas Hyche 6,481 to 6,491",
  "AL 2018 house 62": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Rich Wingo 11,267 to 11,282; Will Benton 5,255 to 5,265",
  "AL 2018 house 63": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Bill Poole 10,222 to 10,239",
  "AL 2018 house 64": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Harry Shiver 13,016 to 13,030; Amber Selman-Lynn 3,995 to 4,022",
  "AL 2018 house 65": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Brett Easterbrook 10,068 to 10,095; Elaine Beech 8,998 to 9,010",
  "AL 2018 house 66": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Alan Baker 10,428 to 10,431; Susan E. Smith 4,007 to 4,008",
  "AL 2018 house 67": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Prince Chestnut 11,624 to 11,635",
  "AL 2018 house 68": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Thomas E. Jackson 10,342 to 10,382",
  "AL 2018 house 69": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Kelvin Jamichael Lawrence 12,861 to 12,867",
  "AL 2018 house 70": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Christopher John England 11,527 to 11,541",
  "AL 2018 house 71": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Artis McCampbell 12,384 to 12,400",
  "AL 2018 house 72": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Ralph A. Howard 12,799 to 12,811",
  "AL 2018 house 73": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Matt Fridy 12,889 to 12,913; Jack Jacobs 5,760 to 5,772",
  "AL 2018 house 74": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Dimitri Polizos 9,431 to 9,449; Rayford Mack 6,124 to 6,160",
  "AL 2018 house 75": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Reed Ingram 13,198 to 13,229",
  "AL 2018 house 76": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Thad McClammy 11,645 to 11,681",
  "AL 2018 house 77": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Tashina Morris 10,590 to 10,638",
  "AL 2018 house 78": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Kirk Hatcher 9,461 to 9,506; Tijuanna Adetunji 1,854 to 1,860",
  "AL 2018 house 79": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Joe Lovvorn 9,679 to 9,717; Mary Wynne Kling 6,977 to 7,015",
  "AL 2018 house 80": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Chris E. Blackshear 8,501 to 8,506; Christopher F. Davis 3,396 to 3,407",
  "AL 2018 house 81": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Ed Oliver 12,796 to 12,823; Jeremy Jeffcoat 4,681 to 4,697",
  "AL 2018 house 82": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Pebblin Walker Warren 11,367 to 11,411",
  "AL 2018 house 83": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Jeremy Gray 8,927 to 8,943; Michael J. Holden II 5,126 to 5,143",
  "AL 2018 house 84": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Berry Forte 9,903 to 9,962",
  "AL 2018 house 85": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Dexter Grimsley 7,279 to 7,315; J. Ron Wilson 6,249 to 6,266",
  "AL 2018 house 86": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Paul W. Lee 11,186 to 11,226; Kristy M. Kirkland 3,219 to 3,238",
  "AL 2018 house 87": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Jeff Sorrells 13,794 to 13,835",
  "AL 2018 house 88": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Will Dismukes 11,494 to 11,500; Cory Creel 4,785 to 4,793",
  "AL 2018 house 89": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Wes Allen 7,794 to 7,804; Joel Lee Williams 5,344 to 5,348",
  "AL 2018 house 90": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Chris Sells 11,035 to 11,063; Joanne Whetstone 6,034 to 6,051",
  "AL 2018 house 91": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Rhett Marques 11,394 to 11,445",
  "AL 2018 house 92": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Mike Jones Jr. 11,895 to 11,912",
  "AL 2018 house 93": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Steve Clouse 11,954 to 11,974",
  "AL 2018 house 94": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Joe Faust 15,291 to 15,302; Danielle Mashburn-Myrick 6,243 to 6,257",
  "AL 2018 house 95": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Steve McMillan 16,992 to 17,008",
  "AL 2018 house 96": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Matt Simpson 13,685 to 13,699; Maurice Horsey 5,013 to 5,019; J. Matthew Shelby 1,099 to 1,106",
  "AL 2018 house 97": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Adline C. Clarke 8,651 to 8,740; Stephen McNair 4,566 to 4,605",
  "AL 2018 house 98": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Napoleon Bracy Jr. 9,604 to 9,674",
  "AL 2018 house 99": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Sam Jones 11,655 to 11,794; Charles W. Talbert 4,239 to 4,270",
  "AL 2018 house 101": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Chris Pringle 10,160 to 10,274",
  "AL 2018 house 102": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Shane Stringer 10,987 to 11,048",
  "AL 2018 house 103": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Barbara Drummond 8,725 to 8,818",
  "AL 2018 house 104": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Margie Wilcox 10,088 to 10,152; Arlene Cunninghameasley 4,636 to 4,695",
  "AL 2018 house 105": "2026-12-30 (build 135): corrected to the certified canvass of 27 Nov 2018: Chip Brown 10,092 to 10,176",
  "TX 2012 house 144": "2026-12-30 (build 132): Robb Rourke (LIB) 573 added from the Secretary of State county results; total 23,904",
  "TX 2012 senate 21": "2026-12-30 (build 132): Joseph Morse (LIB) 6,147 added from the Secretary of State county results; total 192,073",
  "TX 2012 house 45": "2026-12-30 (build 132): Jim Duke (LIB) 2,495 added from the Secretary of State county results; total 62,656",
  "TX 2012 house 125": "2026-12-30 (build 132): Timothy Giddens (GRN) 799 added from the Secretary of State county results; total 47,157",
  "TX 2012 house 14": "2026-12-30 (build 132): Joshua Baker (LIB) 1,463 added from the Secretary of State county results; total 40,346",
  "TX 2012 senate 9": "2026-12-30 (build 132): Dave McElwee (LIB) 8,034 added from the Secretary of State county results; total 233,577",
  "TX 2012 house 93": "2026-12-30 (build 132): Bruce Beckman (LIB) 1,768 added from the Secretary of State county results; total 50,092",
  "TX 2012 house 97": "2026-12-30 (build 132): Rod Wingo (LIB) 1,873 added from the Secretary of State county results; total 64,171",
  "TX 2012 house 99": "2026-12-30 (build 132): Dan Hawkins (LIB) 2,009 added from the Secretary of State county results; total 55,487",
  "TX 2012 house 47": "2026-12-30 (build 132): Nick Tanner (LIB) 4,216 added from the Secretary of State county results; total 84,730",
  "TX 2012 house 48": "2026-12-30 (build 132): Joe Edgar (LIB) 4,134 added from the Secretary of State county results; total 78,568",
  "TX 2012 house 38": "2026-12-30 (build 132): Nancy Mishou (LIB) 1,274 added from the Secretary of State county results; total 31,666",
  "TX 2012 senate 8": "2026-12-30 (build 132): Ed Kless (LIB) 8,899 added from the Secretary of State county results; total 286,147",
  "TX 2012 house 105": "2026-12-30 (build 132): Saul Arechar (GRN) 725 added from the Secretary of State county results; total 43,353",
  "TX 2012 house 115": "2026-12-30 (build 132): Preston Poulter (LIB) 1,711 added from the Secretary of State county results; total 52,577",
  "TX 2012 house 64": "2026-12-30 (build 132): Ian C. Kull (LIB) 2,526 added from the Secretary of State county results; total 56,046",
  "TX 2012 house 65": "2026-12-30 (build 132): Alex Mendoza (GRN) 1,224 added from the Secretary of State county results; total 53,091",
  "TX 2012 house 27": "2026-12-30 (build 132): John Henry Petter IV (LIB) 920 added from the Secretary of State county results; total 61,343",
  "TX 2014 senate 7": "2026-12-30 (build 132): Whitney Bilyeu (LIB) 3,244 added from the Secretary of State county results; total 172,025",
  "TX 2014 senate 15": "2026-12-30 (build 132): Gilberto Velasquez Jr. (LIB) 2,947 added from the Secretary of State county results; total 125,388",
  "TX 2014 senate 17": "2026-12-30 (build 132): George Hardy (LIB) 3,642 added from the Secretary of State county results; total 178,393; David Courtney (GRN) 1,303 added from the Secretary of State county results; total 179,696",
  "TX 2014 senate 25": "2026-12-30 (build 132): Brandin P. Lea (LIB) 7,106 added from the Secretary of State county results; total 235,654",
  "TX 2014 senate 5": "2026-12-30 (build 132): Matthew Whittington (LIB) 6,595 added from the Secretary of State county results; total 173,811",
  "TX 2014 house 20": "2026-12-30 (build 132): Jarrod Weaver (LIB) 1,884 added from the Secretary of State county results; total 47,877",
  "TX 2014 house 16": "2026-12-30 (build 132): Bob Townsend (LIB) 887 added from the Secretary of State county results; total 34,767",
  "TX 2014 house 14": "2026-12-30 (build 132): Bruce L. Pugh (LIB) 765 added from the Secretary of State county results; total 22,316",
  "TX 2014 senate 10": "2026-12-30 (build 132): Gene Lord (LIB) 3,340 added from the Secretary of State county results; total 179,744; John Tunmire (GRN) 1,094 added from the Secretary of State county results; total 180,838",
  "TX 2014 house 91": "2026-12-30 (build 132): Felecia Whatley (LIB) 1,021 added from the Secretary of State county results; total 33,172",
  "TX 2014 house 94": "2026-12-30 (build 132): Robert Harris (LIB) 1,172 added from the Secretary of State county results; total 40,699",
  "TX 2014 house 50": "2026-12-30 (build 132): David Dreesen (LIB) 1,620 added from the Secretary of State county results; total 38,669",
  "TX 2014 house 52": "2026-12-30 (build 132): Irene Johnson (LIB) 1,633 added from the Secretary of State county results; total 32,320",
  "TX 2014 house 136": "2026-12-30 (build 132): Justin Billiot (LIB) 1,811 added from the Secretary of State county results; total 38,494",
  "TX 2014 senate 23": "2026-12-30 (build 132): Jonathan F. Erhardt (LIB) 2,204 added from the Secretary of State county results; total 124,826",
  "TX 2014 house 105": "2026-12-30 (build 132): W. Carl Spiller (LIB) 449 added from the Secretary of State county results; total 24,527",
  "TX 2014 house 115": "2026-12-30 (build 132): Kim Kelley (LIB) 999 added from the Secretary of State county results; total 29,765",
  "TX 2014 house 64": "2026-12-30 (build 132): Braeden Wright (GRN) 1,059 added from the Secretary of State county results; total 37,344",
  "TX 2014 house 106": "2026-12-30 (build 132): Rodney Caston (LIB) 886 added from the Secretary of State county results; total 34,919",
  "TX 2016 house 53": "2026-12-30 (build 132): Brian Holk (LIB) 2,170 added from the Secretary of State county results; total 71,167",
  "TX 2016 house 126": "2026-12-30 (build 132): Eric B. Moquin (LIB) 1,735 added from the Secretary of State county results; total 61,254",
  "TX 2016 house 134": "2026-12-30 (build 132): Gilberto Velasquez Jr. (LIB) 2,831 added from the Secretary of State county results; total 89,981",
  "TX 2016 house 137": "2026-12-30 (build 132): Dan Biggs (LIB) 735 added from the Secretary of State county results; total 27,001",
  "TX 2016 house 147": "2026-12-30 (build 132): Brian M. Harrison (GRN) 1,676 added from the Secretary of State county results; total 57,561",
  "TX 2016 senate 19": "2026-12-30 (build 132): Maximilian Martin (LIB) 8,948 added from the Secretary of State county results; total 241,627",
  "TX 2016 house 33": "2026-12-30 (build 132): Rick Donaldson (LIB) 2,783 added from the Secretary of State county results; total 83,784",
  "TX 2016 house 97": "2026-12-30 (build 132): Patrick Wentworth (LIB) 2,531 added from the Secretary of State county results; total 69,087",
  "TX 2016 house 47": "2026-12-30 (build 132): Scott G. McKinlay (LIB) 4,838 added from the Secretary of State county results; total 102,258",
  "TX 2016 house 66": "2026-12-30 (build 132): Shawn W. Jones (LIB) 2,726 added from the Secretary of State county results; total 70,334",
  "TX 2016 house 67": "2026-12-30 (build 132): Ray Brewer (LIB) 2,704 added from the Secretary of State county results; total 73,180",
  "TX 2016 house 70": "2026-12-30 (build 132): Rachel Wester (LIB) 3,160 added from the Secretary of State county results; total 83,901; Emmett Merwin (GRN) 598 added from the Secretary of State county results; total 84,499",
  "TX 2016 house 89": "2026-12-30 (build 132): Bob Worthington (LIB) 2,890 added from the Secretary of State county results; total 76,092",
  "TX 2016 house 114": "2026-12-30 (build 132): Anthony Holan (LIB) 2,502 added from the Secretary of State county results; total 67,457",
  "TX 2018 senate 3": "2026-12-30 (build 132): Bruce Quarles (LIB) 3,301 added from the Secretary of State county results; total 274,757",
  "TX 2018 senate 7": "2026-12-30 (build 132): Tom Glass (LIB) 5,878 added from the Secretary of State county results; total 307,974",
  "TX 2018 senate 15": "2026-12-30 (build 132): Gilberto Velasquez Jr. (LIB) 6,229 added from the Secretary of State county results; total 234,763",
  "TX 2018 senate 17": "2026-12-30 (build 132): Lauren LaCount (LIB) 5,396 added from the Secretary of State county results; total 307,637",
  "TX 2018 house 129": "2026-12-30 (build 132): Joseph Majsterski (LIB) 1,076 added from the Secretary of State county results; total 64,684",
  "TX 2018 house 130": "2026-12-30 (build 132): Roy Eriksen (LIB) 1,428 added from the Secretary of State county results; total 76,132",
  "TX 2018 house 132": "2026-12-30 (build 132): Daniel Arevalo (LIB) 1,106 added from the Secretary of State county results; total 66,675",
  "TX 2018 house 135": "2026-12-30 (build 132): Paul Bilyeu (LIB) 867 added from the Secretary of State county results; total 56,041",
  "TX 2018 house 4": "2026-12-30 (build 132): D. Allen Miller (LIB) 1,029 added from the Secretary of State county results; total 60,279",
  "TX 2018 house 10": "2026-12-30 (build 132): Matt Savino (LIB) 1,453 added from the Secretary of State county results; total 63,550",
  "TX 2018 senate 14": "2026-12-30 (build 132): Micah M. Verlander (LIB) 10,889 added from the Secretary of State county results; total 383,775",
  "TX 2018 senate 5": "2026-12-30 (build 132): Amy Lyons (LIB) 10,500 added from the Secretary of State county results; total 329,842",
  "TX 2018 house 121": "2026-12-30 (build 132): Mallory Olfers (LIB) 1,529 added from the Secretary of State county results; total 73,051",
  "TX 2018 house 92": "2026-12-30 (build 132): Eric P. Espinoza (LIB) 1,644 added from the Secretary of State county results; total 59,726",
  "TX 2018 house 94": "2026-12-30 (build 132): Jessica Pallett (LIB) 2,230 added from the Secretary of State county results; total 61,823",
  "TX 2018 house 95": "2026-12-30 (build 132): Joshua G. Burns (LIB) 737 added from the Secretary of State county results; total 43,158",
  "TX 2018 house 96": "2026-12-30 (build 132): Stephen Parmer (LIB) 1,256 added from the Secretary of State county results; total 64,314",
  "TX 2018 house 97": "2026-12-30 (build 132): Rod Wingo (LIB) 1,289 added from the Secretary of State county results; total 66,125",
  "TX 2018 house 98": "2026-12-30 (build 132): H. Todd J. Moore (LIB) 2,007 added from the Secretary of State county results; total 83,217",
  "TX 2018 house 46": "2026-12-30 (build 132): Kevin Ludlow (LIB) 1,608 added from the Secretary of State county results; total 57,026",
  "TX 2018 house 136": "2026-12-30 (build 132): Zack Parks (LIB) 2,258 added from the Secretary of State county results; total 77,934",
  "TX 2018 house 23": "2026-12-30 (build 132): Lawrence Johnson (LIB) 1,234 added from the Secretary of State county results; total 58,366",
  "TX 2018 house 62": "2026-12-30 (build 132): David Schaab (LIB) 1,072 added from the Secretary of State county results; total 55,142",
  "TX 2018 house 64": "2026-12-30 (build 132): Nick Dietrich (LIB) 1,852 added from the Secretary of State county results; total 68,626",
  "TX 2018 house 24": "2026-12-30 (build 132): Dick Illyes (LIB) 1,405 added from the Secretary of State county results; total 69,036",
  "TX 2020 senate 4": "2026-12-29 (build 130): Cameron Brock 10,277 added from the Secretary of State county canvass; total 417,401",
  "TX 2020 senate 11": "2026-12-29 (build 130): Jared Wissel 9,519 added from the Secretary of State county canvass; total 389,012",
  "TX 2020 senate 19": "2026-12-29 (build 130): Jo-Anne Valdivia 11,465 added from the Secretary of State county canvass; total 318,404",
  "TX 2020 house 24": "2026-12-29 (build 130): Dick Illyes 2,356 added from the Secretary of State county canvass; total 93,764",
  "TX 2020 house 44": "2026-12-29 (build 130): Julian Mardock 3,100 added from the Secretary of State county canvass; total 99,841",
  "TX 2020 house 47": "2026-12-29 (build 130): Michael Clark 3,311 added from the Secretary of State county canvass; total 135,601",
  "TX 2020 house 49": "2026-12-29 (build 130): Kenneth M. Moore 3,248 added from the Secretary of State county canvass; total 101,783",
  "TX 2020 house 61": "2026-12-29 (build 130): J. K. Stephenson 3,049 added from the Secretary of State county canvass; total 105,515",
  "TX 2020 house 66": "2026-12-29 (build 130): Shawn Jones 1,600 added from the Secretary of State county canvass; total 86,207",
  "TX 2020 house 85": "2026-12-29 (build 130): Michael L. Miller 1,838 added from the Secretary of State county canvass; total 76,234",
  "TX 2020 house 89": "2026-12-29 (build 130): Ed Kless 2,466 added from the Secretary of State county canvass; total 98,405",
  "TX 2020 house 92": "2026-12-29 (build 130): Brody Mulligan 1,513 added from the Secretary of State county canvass; total 78,384",
  "TX 2020 house 94": "2026-12-29 (build 130): Jessica Pallett 2,371 added from the Secretary of State county canvass; total 75,730",
  "TX 2020 house 96": "2026-12-29 (build 130): Nelson Range 2,362 added from the Secretary of State county canvass; total 87,965",
  "TX 2020 house 97": "2026-12-29 (build 130): Rod Wingo 1,884 added from the Secretary of State county canvass; total 83,443",
  "TX 2020 house 105": "2026-12-29 (build 130): Bret Bolton 1,724 added from the Secretary of State county canvass; total 57,313",
  "TX 2020 house 108": "2026-12-29 (build 130): Ed Rankin 2,340 added from the Secretary of State county canvass; total 101,159",
  "TX 2020 house 112": "2026-12-29 (build 130): Shane D. Newsom 1,719 added from the Secretary of State county canvass; total 69,015",
  "TX 2020 house 117": "2026-12-29 (build 130): Tony Quinones 3,518 added from the Secretary of State county canvass; total 91,321",
  "TX 2020 house 118": "2026-12-29 (build 130): Eric Jason Velasquez 1,952 added from the Secretary of State county canvass; total 58,558",
  "TX 2020 house 119": "2026-12-29 (build 130): Arthur M. Thomas IV 1,370 added from the Secretary of State county canvass; total 60,098; Antonio Padron 828 added from the Secretary of State county canvass; total 60,926",
  "TX 2020 house 120": "2026-12-29 (build 130): Shawn Huckabay 1,950 added from the Secretary of State county canvass; total 60,784",
  "TX 2020 house 133": "2026-12-29 (build 130): James Harren 1,490 added from the Secretary of State county canvass; total 88,825",
  "TX 2020 house 135": "2026-12-29 (build 130): Paul Bilyeu 1,703 added from the Secretary of State county canvass; total 74,923",
  "TX 2020 house 136": "2026-12-29 (build 130): Brian Elliott 3,653 added from the Secretary of State county canvass; total 101,073",
  "TX 2020 house 145": "2026-12-29 (build 130): Richard Aaron Howell 970 added from the Secretary of State county canvass; total 42,830",
  "TX 2020 house 150": "2026-12-29 (build 130): Jesse Herrera 3,206 added from the Secretary of State county canvass; total 97,184",
  "TX 2022 senate 3": "2026-12-29 (build 130): Desarae Lindsey 3,941 added from the Secretary of State county canvass; total 275,514",
  "TX 2022 senate 8": "2026-12-29 (build 130): Edward Kless 9,293 added from the Secretary of State county canvass; total 325,446",
  "TX 2022 senate 21": "2026-12-29 (build 130): Arthur DiBianca 5,282 added from the Secretary of State county canvass; total 210,913",
  "TX 2022 house 17": "2026-12-29 (build 130): Linda Curtis 2,388 added from the Secretary of State county canvass; total 60,884",
  "TX 2022 house 24": "2026-12-29 (build 130): Ryan L. McCamy 1,374 added from the Secretary of State county canvass; total 69,456",
  "TX 2022 house 46": "2026-12-29 (build 130): Thomas Kost 1,726 added from the Secretary of State county canvass; total 62,627",
  "TX 2022 house 49": "2026-12-29 (build 130): J. David Roberson 1,768 added from the Secretary of State county canvass; total 82,436",
  "TX 2022 house 50": "2026-12-29 (build 130): Ted Brown 1,392 added from the Secretary of State county canvass; total 47,991",
  "TX 2022 house 69": "2026-12-29 (build 130): Michael Neumann 1,100 added from the Secretary of State county canvass; total 50,927",
  "TX 2022 house 85": "2026-12-29 (build 130): Michael L. Miller 1,308 added from the Secretary of State county canvass; total 66,868",
  "TX 2022 house 122": "2026-12-29 (build 130): Stephanie Berlin 2,420 added from the Secretary of State county canvass; total 85,329",
  "TX 2022 house 133": "2026-12-29 (build 130): James Harren 1,297 added from the Secretary of State county canvass; total 59,972",
  "TX 2022 house 134": "2026-12-29 (build 130): Carol Unsicker 1,058 added from the Secretary of State county canvass; total 80,714",
  "TX 2022 house 136": "2026-12-29 (build 130): Burton Culley 1,552 added from the Secretary of State county canvass; total 58,929",
  "TX 2022 house 148": "2026-12-29 (build 130): Grizzle Trojacek 697 added from the Secretary of State county canvass; total 36,844",
  "TX 2022 house 149": "2026-12-29 (build 130): Braxton Bogue 799 added from the Secretary of State county canvass; total 31,808",
  "TX 2024 senate 10": "2026-12-29 (build 130): corrected to the Secretary of State county canvass: King 227,473 to 227,475; Morris 141,162 to 141,163",
  "TX 2024 senate 14": "2026-12-29 (build 130): corrected to the Secretary of State county canvass: Eckhardt 321,021 to 321,035",
  "TX 2024 senate 17": "2026-12-29 (build 130): corrected to the Secretary of State county canvass: Huffman 238,324 to 238,328; Cheng 133,126 to 133,127",
  "TX 2024 senate 25": "2026-12-29 (build 130): corrected to the Secretary of State county canvass: Campbell 321,652 to 321,653",
  "TX 2024 senate 27": "2026-12-29 (build 130): corrected to the Secretary of State county canvass: Hinojosa 126,081 to 126,073; Lamantia 123,310 to 123,305; Vargas 5,957 to 5,956",
  "TX 2024 senate 29": "2026-12-29 (build 130): corrected to the Secretary of State county canvass: Blanco 174,722 to 174,731",
  "TX 2024 house 5": "2026-12-29 (build 130): corrected to the Secretary of State county canvass: Nichols 905 to 910",
  "TX 2024 house 9": "2026-12-29 (build 130): corrected to the Secretary of State county canvass: Ashby 73,993 to 74,006",
  "TX 2024 house 11": "2026-12-29 (build 130): corrected to the Secretary of State county canvass: Shofner 62,320 to 62,338",
  "TX 2024 house 13": "2026-12-29 (build 130): corrected to the Secretary of State county canvass: Orr 55,326 to 55,317; Hunter 17,303 to 17,301",
  "TX 2024 house 19": "2026-12-29 (build 130): corrected to the Secretary of State county canvass: Troxclair 87,415 to 87,416",
  "TX 2024 house 23": "2026-12-29 (build 130): corrected to the Secretary of State county canvass: Leo Wilson 53,832 to 53,841; Merugumala 26,675 to 26,680",
  "TX 2024 house 30": "2026-12-29 (build 130): corrected to the Secretary of State county canvass: Louderback 57,176 to 57,180; Bassham 17,115 to 17,120",
  "TX 2024 house 31": "2026-12-29 (build 130): corrected to the Secretary of State county canvass: Guillen 50,642 to 50,653",
  "TX 2024 house 41": "2026-12-29 (build 130): two candidates named Guerra were held as one unopposed line of 57,207: Bobby Guerra (D) 30,589, John Robert Guerra (R) 26,618, Secretary of State county canvass",
  "TX 2024 house 42": "2026-12-29 (build 130): corrected to the Secretary of State county canvass: Raymond 38,622 to 38,584",
  "TX 2024 house 43": "2026-12-29 (build 130): corrected to the Secretary of State county canvass: Lozano 43,816 to 43,812; Casarez 21,847 to 21,842",
  "TX 2024 house 46": "2026-12-29 (build 130): corrected to the Secretary of State county canvass: Cole 60,830 to 60,832",
  "TX 2024 house 47": "2026-12-29 (build 130): corrected to the Secretary of State county canvass: Goodwin 59,013 to 59,016; Firsing 39,065 to 39,066",
  "TX 2024 house 49": "2026-12-29 (build 130): corrected to the Secretary of State county canvass: Hinojosa 80,490 to 80,498",
  "TX 2024 house 50": "2026-12-29 (build 130): corrected to the Secretary of State county canvass: Talarico 48,288 to 48,289",
  "TX 2024 house 68": "2026-12-29 (build 130): corrected to the Secretary of State county canvass: Spiller 79,552 to 79,554; Swann 11,704 to 11,705",
  "TX 2024 house 69": "2026-12-29 (build 130): corrected to the Secretary of State county canvass: Frank 53,577 to 53,583; Coppage 14,514 to 14,518",
  "TX 2024 house 74": "2026-12-29 (build 130): corrected to the Secretary of State county canvass: Morales 28,197 to 28,203; Garza 26,367 to 26,378",
  "TX 2024 house 80": "2026-12-29 (build 130): corrected to the Secretary of State county canvass: McLaughlin 31,174 to 31,182; Castellano 21,225 to 21,231",
  "TX 2024 house 81": "2026-12-29 (build 130): corrected to the Secretary of State county canvass: Landgraf 41,552 to 41,508",
  "TX 2024 house 83": "2026-12-29 (build 130): corrected to the Secretary of State county canvass: Burrows 69,894 to 69,899",
  "TX 2024 house 87": "2026-12-29 (build 130): corrected to the Secretary of State county canvass: McGunegle 43 to 55",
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
  "IA 2024 house 63": "2027-01-01 (build 205, the minor-candidate rule): Kayla Koether, the write-in runner-up (984 of the race's 1,272 write-ins, 6.6%), named on her own line from the county canvass",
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
    // a district taken out (Rhode Island 2024 "Statewide") is left out of the copy's list when LEG_CHANGED says why
    const gone = (k: string) => !now[k] && !partOf.size && Boolean(LEG_CHANGED[`${e.abbr} ${e.year} ${e.chamber} ${k}`]);
    differ(`${e.abbr} ${e.year} ${e.chamber}: districts, in order`, Object.keys(e.districts).filter((k) => !gone(k)), Object.keys(now).map((k) => partOf.get(k) ?? k).filter((k, i, all) => all.indexOf(k) === i));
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
const FIRST_ROUNDS_1228 = ["SLS-TX-6-2013-01-26", "SLH-TX-50-2013-11-05", "SLH-TX-123-2015-01-06", "SLH-TX-17-2015-01-06", "SLS-TX-26-2015-01-06", "SLH-TX-13-2015-01-13", "SLH-TX-124-2015-04-21", "SLH-TX-118-2015-11-03", "SLH-TX-120-2016-05-07", "SLS-TX-19-2018-09-18", "SLH-TX-145-2019-03-05", "SLH-TX-125-2019-03-12", "SLH-LA-66-2015-02-21", "SLH-LA-29-2016-04-09", "SLH-LA-8-2017-04-29", "H-LA-02-2021-04-24", "H-CA-25-2020-05-12", "H-CA-22-2022-06-07", "H-CA-20-2024-05-21", "SLS-TX-30-2020-12-19", "SLH-TX-68-2021-02-23", "H-TX-06-2021-07-27", "SLH-TX-10-2021-09-28", "SLH-TX-118-2021-11-02", "H-TX-18-2026-01-31", "H-GA-14-2026-04-07", "H-GA-13-2026-08-25", "SLS-GA-32-2017-04-18", "SLS-GA-11-2013-01-08", "SLH-GA-21-2013-01-08", "SLH-GA-71-2013-02-05", "SLS-GA-14-2013-11-05", "SLH-GA-24-2015-06-16", "SLH-GA-55-2015-06-16", "SLH-GA-80-2015-07-14", "SLH-GA-146-2015-07-14", "SLH-GA-155-2015-07-14", "SLS-GA-43-2015-11-03", "SLH-GA-122-2015-11-03", "SLH-GA-58-2016-01-19", "SLH-GA-162-2016-03-29", "SLS-GA-6-2017-11-07", "SLS-GA-39-2017-11-07", "SLH-GA-60-2017-11-07", "SLH-GA-89-2017-11-07", "SLH-GA-5-2019-02-05", "SLH-GA-176-2019-03-12", "SLH-GA-71-2019-10-01", "SLH-GA-152-2019-12-03", "SLS-GA-13-2020-03-03", "SLS-GA-4-2020-08-11", "SLH-GA-34-2021-07-13", "SLH-GA-156-2021-07-13", "SLH-GA-45-2022-05-03", "SLH-GA-7-2023-01-31", "SLH-GA-119-2023-02-28", "SLH-GA-68-2023-06-13", "SLH-GA-125-2024-03-12", "SLH-GA-139-2024-05-07", "SLS-GA-21-2025-09-23", "SLH-GA-106-2025-12-02", "SLS-GA-35-2025-12-16", "SLS-GA-18-2026-02-17", "SLH-GA-94-2026-04-07", "SLH-GA-130-2026-04-07", "SLS-GA-53-2026-04-07", "SLH-GA-177-2026-06-09", "SLS-GA-7-2026-06-16", "SLS-MS-28-2013-02-05", "SLH-MS-36-2013-03-12", "SLH-MS-11-2013-03-26", "SLH-MS-5-2013-11-05", "SLH-MS-110-2013-11-05", "SLH-MS-29-2016-06-07", "SLH-MS-72-2016-08-23", "SLH-MS-102-2017-09-12", "SLH-MS-54-2017-11-07", "SLS-MS-10-2017-11-07", "SLH-MS-38-2017-11-07", "SLH-MS-23-2023-01-31", "SLH-MS-23-2025-04-22", "SLS-MS-15-2020-10-13", "SLH-MS-37-2020-10-13", "SLH-MS-66-2020-10-13", "SLS-MS-39-2020-10-13", "SLH-MS-77-2018-07-31", "SLH-MS-60-2018-03-13", "SLH-MS-101-2019-04-02", "SLS-MS-32-2021-11-23", "SLH-MS-82-2025-04-22", "SLS-MS-24-2025-12-02", "SLS-MS-26-2025-12-02", "SLH-MS-31-2018-11-27", "SLH-MS-85-2018-11-27", "SLH-MS-87-2020-11-24", "H-MS-01-2015-06-02"];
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
  "SLS-TX-4-2026-05-02": "2026-12-31 (user's downloads, after build 190): source relabelled to the state election office (Texas Secretary of State results by county); figures unchanged",
  "SLH-PA-193-2026-03-17": "2026-12-31 (user's downloads, after build 190): source relabelled to the state election office (Pennsylvania Department of State official returns by county); figures unchanged",
  "SLH-OK-35-2026-02-10": "2026-12-31 (user's downloads, after build 190): source relabelled to the state election office (Oklahoma State Election Board results by county); figures unchanged",
  "SLH-MN-47A-2026-01-27": "2026-12-31 (user's downloads, after build 190): source relabelled to the state election office (Minnesota Secretary of State results by reporting district); figures unchanged",
  "SLS-MI-35-2026-05-05": "2026-12-31 (user's downloads, after build 190): source relabelled to the state election office (Michigan Secretary of State official results by county); figures unchanged",
  "SLS-MA-First Middlesex-2026-03-03": "2026-12-31 (user's downloads, after build 190): source relabelled to the state election office (Massachusetts electionstats; every town in Middlesex County); figures unchanged",
  "SLH-AL-38-2026-02-03": "2026-12-31 (user's downloads, after build 190): source relabelled to the state election office (Alabama Secretary of State results by county); figures unchanged",
  "H-CA-14-2026-08-18": "2026-12-31 (user's downloads, after build 190): the 16 June first round entered from the California Secretary of State's Statement of Results (eleven candidates; the note had listed eight)",
  "H-CA-01-2026-06-02": "2026-12-31 (user's downloads, after build 190): source relabelled to the state election office (California Secretary of State Statement of Results); figures unchanged",
  "SLH-AR-44-2026-08-04": "2026-12-31 (user's downloads, after build 190): source relabelled to the state election office (Arkansas Secretary of State results by county); figures unchanged",
  "SLH-GA-94-2026-04-07": "2026-12-31 (user's downloads, after build 190): source relabelled to the state election office (Georgia Secretary of State official results); figures unchanged",
  "SLS-GA-53-2026-04-07": "2026-12-31 (user's downloads, after build 190): source relabelled to the state election office (Georgia Secretary of State official results); figures unchanged",
  "SLS-GA-18-2026-02-17": "2026-12-31 (user's downloads, after build 190): source relabelled to the state election office (Georgia Secretary of State official results); figures unchanged",
  "SLS-LA-3-2026-03-14": "2026-12-31 (user's downloads, after build 190): source relabelled to the state election office (Louisiana Secretary of State results by parish); figures unchanged",
  "SLH-LA-100-2026-03-14": "2026-12-31 (user's downloads, after build 190): source relabelled to the state election office (Louisiana Secretary of State results by parish); figures unchanged",
  "SLH-VA-77-2026-01-06": "2026-12-31 (user's downloads, after build 190): source relabelled to the state election office (Virginia Department of Elections results by locality); figures unchanged",
  "SLS-VA-15-2026-01-06": "2026-12-31 (user's downloads, after build 190): source relabelled to the state election office (Virginia Department of Elections results by locality); figures unchanged",
  "SLH-VA-11-2026-01-13": "2026-12-31 (user's downloads, after build 190): source relabelled to the state election office (Virginia Department of Elections results by locality); figures unchanged",
  "SLH-VA-23-2026-01-13": "2026-12-31 (user's downloads, after build 190): source relabelled to the state election office (Virginia Department of Elections results by locality); figures unchanged",
  "SLS-VA-39-2026-02-10": "2026-12-31 (user's downloads, after build 190): source relabelled to the state election office (Virginia Department of Elections results by locality); figures unchanged",
  "H-OK-01-2026-11-03": "2026-12-31 (build 190): source relabelled to the state election office (Oklahoma State Election Board; the special is the regular race's vote); figures unchanged",
  "SLS-NE-41-2026-11-03": "2026-12-31 (build 190): to the Nebraska Secretary of State's figures (Johnson 7,578 -> 7,600, Heneger 4,396 -> 4,407; Ballotpedia's were not the state's)",
  "H-PA-07-2018-11-06": "2026-12-31 (build 185): source relabelled to the state election office (Pennsylvania Department of State official returns); figures unchanged",
  "H-NY-27-2020-06-23": "2026-12-31 (build 185): source relabelled to the state election office (New York State Board of Elections certified results); figures unchanged",
  "H-NM-01-2021-06-01": "2026-12-31 (build 185): source relabelled to the state election office (New Mexico Secretary of State certified results); figures unchanged",
  "SLH-CA-45-2013-09-17": "2026-12-29: corrected to the state's result file (Shelley 14,665 -> 14,655)",
  "SLH-VA-4-2014-12-09": "2026-12-29: corrected to the state's result file (Pillion 4,570 -> 4,568, Rife 2,327 -> 2,330)",
  "SLH-VA-74-2015-07-21": "2026-12-29: corrected to the state's result file (had held a copy of the January special; now Bagby 2,192, Lambert 399)",
  "SLH-AR-99-2016-11-08": "2026-12-29: corrected to the state's result file (Fortner 8,086 -> 9,487, Bernard 1,759 -> 2,165)",
  "SLH-VA-93-2016-11-08": "2026-12-29: corrected to the state's result file (write-ins 93 -> 97)",
  "SLS-VA-1-2016-11-08": "2026-12-29: corrected to the state's result file (write-ins 237 -> 286)",
  "SLS-MA-Fourth Middlesex-2017-07-25": "2026-12-29: corrected to the state's result file (Friedman 7,874 -> 7,876)",
  "SLS-MA-Bristol and Norfolk-2017-10-17": "2026-12-29: corrected to the state's result file (the 9 blank ballots taken out)",
  "SLS-MA-Worcester and Middlesex-2017-12-05": "2026-12-29: corrected to the state's result file (the 28 blank ballots taken out)",
  "SLH-FL-39-2018-05-01": "2026-12-29: corrected to the state's result file (Shirah 6,628 -> 6,631)",
  "SLH-NY-43-2015-05-05": "2026-12-29: corrected to the city board's certified recap (Raitport's two lines joined, blank ballots removed)",
  "SLS-NY-26-2017-11-07": "2026-12-29: corrected to the city board's certified recap (had held New York County alone)",
  "SLS-NY-9-2016-04-19": "2026-12-29: corrected to the state board's certified count by county",
  "SLH-NY-9-2017-05-23": "2026-12-29: corrected to the state board's certified count by county",
  "SLH-NY-102-2018-04-24": "2026-12-29: corrected to the state board's certified count by county",
  "SLH-NY-107-2018-04-24": "2026-12-29: corrected to the state board's certified count by county",
  "SLS-TN-14-2018-03-13": "2026-12-29: corrected to the state's county totals document",
  "SLH-PA-59-2021-05-18": "2026-12-29: corrected to the state returns site",
  "SLS-PA-22-2021-05-18": "2026-12-29: corrected to the state returns site",
  "SLH-IA-7-2025-12-09": "2026-12-29: write-ins corrected to the state canvass summary",
  "SLS-OR-18-2022-11-08": "2026-12-29: Rich Vial corrected to the official abstract (5,599, from 4,956)",
  "SLH-MN-23B-2018-02-12": "2026-12-29: Munson corrected to the state results file (3,941, from 3,943), with its 57 write-ins",
  "SLH-GA-139-2024-05-07": "2026-12-29: runoff corrected to the Secretary of State results (Rice 1,157, Knox 918)",
  "SLS-IA-3-2017-12-12": "2026-12-29: overvote and undervote lines removed",
  "SLS-SC-42-2013-10-01": "2026-12-29: Kimpson corrected to the State Election Commission official results (6,268, from 6,255); 6 write-ins replace the Rodney Travis line",
  "SLS-SC-19-2024-01-02": "2026-12-29: corrected to the state's result file (Devine 4,568; 4 write-ins apart)",
  "SLH-VA-8-2018-11-06": "2026-12-29: corrected to the state's result file (write-ins 47 -> 50)",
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
  // a special's county rows are the standard's since 2026-12-31 (user): compared apart from the record (County file: special list)
  const noCounties = (e: unknown) => { if (!e) return e; const { counties: _c, ...rest } = e as Record<string, unknown>; return rest; };
  for (const e of specialsRaw as { id: string }[]) if (!SPECIALS_CHANGED[e.id] && !SPECIALS_REMOVED[e.id] && !fromRace.has(e.id)) differ(e.id, noCounties(drop(e)), noCounties(byId.get(e.id)));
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
countyFile("third candidates", "data-entry/county_third_candidates.csv", thirdCandidateFileRows(), (r) => `${r.office}|${r.year}|${r.special}|${r.state}|${r.district}|${r.fips}|${r.candidate}`); // several named candidates per county since 2026-12-31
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
import { legPres2012ByEraDocs, legPres2012PublishedDocs, legPres2024Docs, legPresByEraDocs, legPresOwnDocs, legPresRedrawExtraDocs } from "@/lib/standard/districtFiles";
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
legDocs("president 2012 by legislative district as published", "state-leg-pres-2012-published", legPres2012PublishedDocs());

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
    // the 2012 table also takes the count Daily Kos Elections published (store leg_pres2012_published, ranked above the overlay since 2027-01-01)
    const holds = (doc: Record<string, unknown>, st: string, chamber: string) => Object.values(((doc as Record<string, Record<string, unknown>>)[st]?.[chamber] ?? {}) as Record<string, Record<string, Record<string, unknown>>>).some((era) => Object.values(era).some((d) => ownYears.some((y) => d[y])));
    const ownHolds = (st: string, chamber: string) => holds(legPresOwnDocs(), st, chamber) || (name === "stateLegPres2012ByEra" && holds(legPres2012PublishedDocs(), st, chamber));
    if (was) for (const k of new Set([...Object.keys(was), ...Object.keys(now)])) {
      n++;
      const a = was[k] as Record<string, string> | undefined, b = now[k] as Record<string, string> | undefined;
      if (ownYear && b && typeof b === "object" && (a === undefined || typeof a === "object")) {
        const changed = [...new Set([...Object.keys(a ?? {}), ...Object.keys(b)])].filter((c) => a?.[c] !== b[c]);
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

// Since 2026-12-31 the pages read county results from the standard by race and round, with no old file's own figure
// (user): the county modules and county files are no longer the old files, so their differences are listed, not failures.
const LISTED_ONLY = (name: string) => (name.startsWith("County results: ") || name.startsWith("County file: ")) && name !== "County file: 2026 candidates" && name !== "County file: third candidates";
let bad = 0;
for (const [name, n, out, corrected] of sections) {
  console.log(`${name}: ${n.toLocaleString()} compared, ${out.length} differ${corrected.length ? `, ${corrected.length} of corrected races` : ""}${LISTED_ONLY(name) && out.length ? " (listed: pages read the standard since 2026-12-31)" : ""}`);
  for (const line of out.slice(0, 8)) console.log("    " + line);
  for (const line of corrected.slice(0, 8)) console.log("    corrected: " + line);
  if (!LISTED_ONLY(name)) bad += out.length;
}
if (pastIntended) console.log(`${pastIntended} figure(s) of the past-results files changed at the source since the copy were taken into account (printed shares set from the votes; ${PAST_TOTALS.size} race totals).`);
if (ownTaken) console.log(`${ownTaken} state chamber(s) of the president-by-era tables take that year's own precincts in place of the overlay (store leg_pres_own): expected to differ from the overlay's fingerprint.`);
if (applied.length) console.log(`${applied.length} correction(s) applied by the build were taken into account (data/standard/corrections_applied.csv).`);
process.exitCode = bad ? 1 : 0;
