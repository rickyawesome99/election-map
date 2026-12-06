import "server-only";
import raw from "@/data/statewideOffices.json";
import { statesData } from "@/data/statesData";

// Statewide elected offices below Senate / Governor / President: the reference research behind
// /analysis/statewide-offices. data/statewideOffices.json is the hand-kept source (one entry per
// state, compiled from Ballotpedia, Wikipedia and state sources in December 2026); nothing else on
// the site reads it yet. Edit the JSON to correct a rule or add an election.

export type OfficeCategory = "executive" | "commission" | "education" | "judicial";
export type OfficeMethod = "partisan" | "nonpartisan" | "retention" | "mixed";
export type OfficeCycle = "midterm" | "presidential" | "odd" | "two_year" | "staggered";
export type TermLimitKind = "none" | "consecutive" | "lifetime" | "other";

// Which offices the site will carry as "Statewide Races": single-winner partisan contests for a
// state office below governor. tracking_rule says which rule put the office where it is.
export type Tracking = "tracked" | "elsewhere" | "not_tracked" | "undecided";
export type TrackingRule =
  | "partisan_office" | "separate_ltgov"
  | "governor" | "joint_ticket" | "nonpartisan" | "retention" | "multi_winner" | "abolished"
  | "partisan_court" | "body_single_seat" | "nonpartisan_endorsed" | "court_clerk";

export const TRACKING_RULE: Record<TrackingRule, { label: string; why: string }> = {
  partisan_office: { label: "Partisan statewide office", why: "A single officer elected by the whole state on a partisan ballot." },
  separate_ltgov: { label: "Lt. governor elected separately", why: "Has its own line on the general-election ballot, so its result differs from the governor's." },
  governor: { label: "Governor", why: "Covered by the governor pages." },
  joint_ticket: { label: "Lt. governor on the governor's ticket", why: "One vote elects both, so the result is the governor's." },
  nonpartisan: { label: "Nonpartisan", why: "No party label on the ballot." },
  retention: { label: "Retention vote", why: "A yes/no vote on a sitting judge, with no opponent." },
  multi_winner: { label: "Multi-winner contest", why: "Several seats are filled in one vote-for-N contest." },
  abolished: { label: "No longer elected", why: "The office was made appointive; its elections from 2016 on are tracked." },
  partisan_court: { label: "Court seat on a partisan ballot", why: "A partisan contest, but for a judge; no courts are tracked for now." },
  body_single_seat: { label: "Seat on a multi-member body", why: "The body has several members, but each seat is its own single-winner partisan contest." },
  nonpartisan_endorsed: { label: "Nonpartisan, parties take sides", why: "No party label, though parties back candidates; not tracked for now." },
  court_clerk: { label: "Partisan court officer", why: "A single partisan office attached to a court, held by a clerk, not a judge; tracked." },
};

/** How one election fits "a regular D v R race". */
export type ElectionShape = "dvr" | "unopposed" | "same_party" | "other";
const side = (p: string | null) => { const parts = (p ?? "").split("/"); return parts.includes("D") ? "D" : parts.includes("R") ? "R" : p; };
export function electionShape(e: OfficeElection): ElectionShape {
  if (!e.runner_up) return "unopposed";
  const a = side(e.winner_party), b = side(e.runner_up_party);
  if ((a === "D" && b === "R") || (a === "R" && b === "D")) return "dvr";
  return a === b ? "same_party" : "other";
}

export type OfficeElection = {
  year: number;
  date: string | null;
  type: "regular" | "special" | "recall" | "retention";
  seat: string;
  winner: string | null;
  winner_party: string | null;
  winner_pct: number | null;
  runner_up: string | null;
  runner_up_party: string | null;
  runner_up_pct: number | null;
  note: string;
};

export type StatewideOffice = {
  office: string;
  category: OfficeCategory;
  seats: number;
  method: OfficeMethod;
  method_note: string;
  term_years: number;
  term_limit_kind: TermLimitKind;
  term_limit: string;
  cycle: OfficeCycle;
  cycle_note: string;
  last_regular: number | null;
  next_regular: number | null;
  established_note: string;
  /** No longer filled by election: kept for its past elections, left out of the counts. */
  abolished?: boolean;
  tracking: Tracking;
  tracking_rule: TrackingRule;
  elections: OfficeElection[];
  sources: string[];
};

export type StateOffices = {
  state: string;
  summary: string;
  not_elected: { office: string; how_filled: string }[];
  offices: StatewideOffice[];
};

const DATA = raw as unknown as Record<string, StateOffices>;

export const stateOffices = (abbr: string): StateOffices | null => DATA[abbr.toUpperCase()] ?? null;

// The offices most states share, for the 50-state comparison. Each is matched by name; an office
// that fits none of them counts under "other".
export const COMMON_OFFICES = [
  { key: "ltgov", label: "Lt. Gov.", full: "Lieutenant Governor", re: /lieutenant governor/i },
  { key: "ag", label: "AG", full: "Attorney General", re: /attorney general/i },
  { key: "sos", label: "SoS", full: "Secretary of State", re: /secretary of (the )?(state|commonwealth)/i },
  { key: "treasurer", label: "Treas.", full: "Treasurer", re: /treasurer|chief financial officer/i },
  { key: "auditor", label: "Auditor", full: "Auditor", re: /auditor|examiner of public accounts/i },
  { key: "comptroller", label: "Compt.", full: "Comptroller / Controller", re: /comptroller|controller/i },
  { key: "education", label: "Supt.", full: "Superintendent of Public Instruction / Education", re: /superintendent|commissioner of (education|schools)/i },
  { key: "agriculture", label: "Agric.", full: "Commissioner / Secretary of Agriculture", re: /agricultur/i },
  { key: "insurance", label: "Insur.", full: "Insurance Commissioner", re: /insurance/i },
  { key: "labor", label: "Labor", full: "Commissioner of Labor", re: /labor/i },
  { key: "lands", label: "Lands", full: "Commissioner of Public Lands", re: /land/i },
] as const;
export type CommonOfficeKey = (typeof COMMON_OFFICES)[number]["key"];

export const commonKey = (o: StatewideOffice): CommonOfficeKey | null =>
  o.category !== "executive" || /^governor$/i.test(o.office.trim()) ? null : COMMON_OFFICES.find((c) => c.re.test(o.office))?.key ?? null;

export type StateOfficeRow = {
  abbr: string;
  id: string;
  name: string;
  /** Statewide executive offices, the governor included. */
  executive: number;
  /** Statewide-elected commissions and boards (bodies, not seats). */
  bodies: number;
  /** Courts elected or retained statewide. */
  courts: number;
  common: Partial<Record<CommonOfficeKey, StatewideOffice>>;
  other: StatewideOffice[];
  governor: StatewideOffice | null;
  tracked: StatewideOffice[];
  undecided: StatewideOffice[];
  /** Elections 2016 on, across every office listed except governor. */
  elections: number;
  specials: number;
};

export function stateOfficeRows(): StateOfficeRow[] {
  return statesData.flatMap((s) => {
    const d = DATA[s.abbr];
    if (!d) return [];
    const live = d.offices.filter((o) => !o.abolished);
    const exec = live.filter((o) => o.category === "executive");
    const common: StateOfficeRow["common"] = {};
    const other: StatewideOffice[] = [];
    let governor: StatewideOffice | null = null;
    for (const o of exec) {
      if (/^governor$/i.test(o.office.trim())) { governor = o; continue; }
      const k = commonKey(o);
      if (k && !common[k]) common[k] = o; else other.push(o);
    }
    const all = d.offices.filter((o) => !/^governor$/i.test(o.office.trim())).flatMap((o) => o.elections);
    return [{
      abbr: s.abbr, id: s.id, name: s.name,
      executive: exec.length,
      bodies: live.filter((o) => o.category === "commission" || o.category === "education").length,
      courts: live.filter((o) => o.category === "judicial").length,
      common, other, governor,
      tracked: d.offices.filter((o) => o.tracking === "tracked"),
      undecided: d.offices.filter((o) => o.tracking === "undecided"),
      elections: all.length,
      specials: all.filter((e) => e.type === "special" || e.type === "recall").length,
    }];
  });
}
