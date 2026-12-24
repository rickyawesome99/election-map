import "server-only";
import { getAllCandidateSlugs, getCandidatePage, type CandidateHistoryEntry } from "@/lib/candidateIndex";
import { findStateLegCandidate, getAllStateLegCandidatePages, getStateLegCandidatePage, type StateLegCandidatePage, type StateLegRace } from "@/lib/stateLegCandidateIndex";
import { pastElectionHref } from "@/lib/pastElections";
import { warForCandidate, warSlice, type WarSlim } from "@/lib/modelSlices";
import { stateLegMoney } from "@/lib/stateLegMoney";
import { personKey } from "@/lib/stateLegForecast";
import { projectDistrict } from "@/lib/final2026"; // the 2026 projection as published
import { fieldPersons } from "@/lib/stateLegAtlas";
import { stateLegDistricts } from "@/data/stateLegDistricts";
import type { LegProjection, RaceMoney } from "@/components/candidates/StateLegRaceRow";
import type { CandidatePagePayload, CandidateResult2026, StatewideRecord } from "@/lib/candidatePagePayload";
import type { StatewidePerson } from "@/lib/statewideCandidateIndex";
import { statewideMatches } from "@/lib/statewideCandidatePages";
import { raceResult2026, secondOutside } from "@/lib/raceResults2026";
import { districtResults2026 } from "@/lib/stateLegResults2026";
import { legWarForRace } from "@/lib/stateLegWar";
import type { LegWarSlim } from "@/components/tpl/types";
import { candidateSlug } from "@/lib/candidateSlug";
import { candidateIdFor, sharedCandidateName, shownCandidate, shownNameForAddress } from "@/lib/standard/names";

// The heavy side of the candidate pages: joins the federal and state legislative records and
// computes the per-race figures, for scripts/buildCandidatePages.ts. Only that script imports
// this module; the page itself reads the generated shards (lib/candidatePages.ts).

/** Both records behind one slug, in either order. A person with both (a state legislator who ran
 *  for Congress) gets one page: the two indexes are joined on name and state. */
export function resolveCandidate(slug: string): { federal: ReturnType<typeof getCandidatePage>; leg: StateLegCandidatePage | null } {
  const federal = getCandidatePage(slug);
  let leg = getStateLegCandidatePage(slug);
  // The two records are joined on name and state, so not where the standard's list holds two people of
  // that name in the state (U.S. Rep. Mike Johnson and the Louisiana state representative).
  if (federal && !leg && !sharedCandidateName(federal.name, federal.state)) leg = findStateLegCandidate(federal.name, federal.state);
  let fed = federal;
  if (leg && !fed && !sharedCandidateName(leg.name, leg.abbr)) {
    const f = getCandidatePage(candidateSlug(leg.name, leg.abbr));
    if (f && f.state === leg.stateName) fed = f;
  }
  return { federal: fed, leg };
}

/** The race's own spelling of this person (the finance join is keyed on the atlas's list for that year). */
function legName(leg: StateLegCandidatePage, race: StateLegRace): string {
  const m = stateLegMoney(race.abbr, race.chamber, race.district, race.year);
  return m?.candidates.find((c) => leg.spellings.includes(c.name))?.name ?? leg.name;
}

/** The candidate's own contributions in a race, and everyone else's, from the state filings. */
function legMoney(race: StateLegRace, name: string): RaceMoney {
  const m = stateLegMoney(race.abbr, race.chamber, race.district, race.year);
  if (!m) return null;
  const mine = m.candidates.find((c) => c.name === name) ?? m.candidates.find((c) => c.matched && c.party === race.party && race.others.every((o) => o.name !== c.name));
  if (!mine?.matched) return null;
  const others = m.candidates.filter((c) => c !== mine && c.matched && c.contributions != null);
  return { contributions: mine.contributions, opponents: others.length ? others.reduce((s, c) => s + (c.contributions ?? 0), 0) : null, dataThrough: m.dataThrough, source: m.source };
}

function legProjection(race: StateLegRace, name: string): LegProjection {
  if (!race.isCurrent) return null;
  const d = stateLegDistricts[race.abbr]?.[race.chamber]?.find((x) => x.number === race.district);
  if (!d) return null;
  const p = projectDistrict(race.abbr, race.chamber, d);
  const indep = p.indep ? {
    isMe: personKey(p.indep.name) === personKey(name), name: p.indep.name, opp: (p.indep.slot === "D" ? "R" : "D") as "D" | "R",
    advantage: p.indep.advantage, pI: p.pI ?? 0, sameElectorate: p.indep.sameElectorate,
  } : null;
  const persons = p.candidates2026 ? fieldPersons(p.candidates2026, d.incumbents ?? []).filter((x) => !x.writeIn) : [];
  return { margin: p.margin, rating: p.rating, pD: p.pD, contest: p.contest, indep, pI: p.pI, guaranteed: p.guaranteed, nominees: { dem: persons.filter((x) => x.party === "D").length, rep: persons.filter((x) => x.party === "R").length } };
}

// A past Senate or Governor row opens that election's own page; everything else opens the seat page.
function historyHref(entry: CandidateHistoryEntry): string {
  if (entry.isCurrent || entry.raceType === "president") return entry.racePath;
  const seatId = entry.racePath.split("/").pop() ?? "";
  return pastElectionHref(entry.raceType, seatId, entry.year) ?? entry.racePath;
}

const surnameOf = (name: string) => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[.,]/g, "").split(/\s+/).filter((w) => w && !/^(jr|sr|ii|iii|iv)$/.test(w)).pop() ?? "";
const twoParty = (dem: number, rep: number) => (dem + rep > 0 ? (dem / (dem + rep)) * 100 : null);

/** A current federal race as counted, with this candidate marked; null when the race has no saved
 *  result or the candidate is not in the slot the record puts them in (lost a primary, withdrew). */
function federalResult2026(entry: CandidateHistoryEntry, name: string, opponentSlug: string | undefined): CandidateResult2026 | null {
  if (!entry.isCurrent || entry.raceType === "president") return null;
  const res = raceResult2026(entry.raceType, entry.raceId);
  if (!res || res.total <= 0) return null;
  const me = res.candidates.find((c) => c.slot === entry.side);
  if (!me || surnameOf(me.name) !== surnameOf(name)) return null;
  const dem = res.candidates.find((c) => c.slot === "dem"), rep = res.candidates.find((c) => c.slot === "rep");
  const second = res.rcv ? null : secondOutside(res), first = res.candidates[0];
  return {
    contestants: res.candidates.map((c) => ({
      name: c === me ? name : c.name, party: c.party, partyTag: c.party === "I" && c.partyLabel ? c.partyLabel : c.party, votes: c.votes, pct: c.pct,
      winner: res.called && c.winner, self: c === me, incumbent: c === me ? entry.incumbent : undefined,
      slug: c !== me && c.slot && opponentSlug ? opponentSlug : undefined,
    })),
    // The bar is the winner against the runner-up, whoever that was.
    ...(second
      ? first.slot === "rep"
        ? { demShare: twoParty(second.votes, first.votes), barParties: [second.party, first.party] as [string, string] }
        : { demShare: twoParty(first.votes, second.votes), barParties: [first.party, second.party] as [string, string] }
      : { demShare: twoParty(dem?.votes ?? 0, rep?.votes ?? 0) }),
    margin: second?.lead ?? res.slotMargin ?? (rep && dem ? rep.pct - dem.pct : null),
    called: res.called, won: res.called ? me.winner : null, counted: res.countedShare,
  };
}

/** A current state legislative race as counted: the race (post or special) this person is in. */
function legResult2026(leg: StateLegCandidatePage, race: StateLegRace): CandidateResult2026 | null {
  if (!race.isCurrent) return null;
  const district = districtResults2026(race.abbr, race.chamber).get(race.district);
  if (!district) return null;
  const mine = new Set([leg.name, ...leg.spellings].map(personKey));
  const contest = district.races.find((r) => r.special === !!race.special && r.candidates.some((c) => mine.has(personKey(c.name))))
    ?? district.races.find((r) => r.candidates.some((c) => mine.has(personKey(c.name))));
  if (!contest) return null;
  const votesOf = (p: "D" | "R") => contest.candidates.reduce((t, c) => (c.party === p ? t + (c.votes ?? 0) : t), 0);
  const dem = votesOf("D"), rep = votesOf("R");
  const slugOf = (n: string) => race.others.find((o) => personKey(o.name) === personKey(n))?.slug;
  const me = contest.candidates.find((c) => mine.has(personKey(c.name)))!;
  return {
    contestants: contest.candidates.map((c) => ({
      name: c === me ? leg.name : c.name, party: c.party, partyTag: c.party === "D" || c.party === "R" ? c.party : c.partyLabel?.replace(/ Party$/, "") ?? "I",
      votes: c.votes, pct: c.pct, winner: contest.called && !!c.winner, self: c === me, incumbent: c.incumbent, slug: c === me ? undefined : slugOf(c.name),
    })),
    demShare: twoParty(dem, rep),
    margin: contest.total > 0 ? ((rep - dem) / contest.total) * 100 : null,
    called: contest.called, won: contest.called ? !!me.winner : null, counted: contest.counted,
  };
}

// The other candidate's WAR in each scored race, keyed by the race.
const raceKey = (r: WarSlim) => `${r.state}|${r.office}|${r.race}|${r.year}`;
let warByRace: Map<string, WarSlim[]> | null = null;
function opponentWar(row: WarSlim): number | null {
  if (!warByRace) {
    warByRace = new Map();
    for (const r of warSlice()) { const list = warByRace.get(raceKey(r)); if (list) list.push(r); else warByRace.set(raceKey(r), [r]); }
  }
  return warByRace.get(raceKey(row))?.find((r) => r.candidate !== row.candidate)?.war ?? null;
}

const r2 = (x: number) => Math.round(x * 100) / 100;
/** The race's legislative WAR row, slimmed to what the page draws. */
function legWar(leg: StateLegCandidatePage, race: StateLegRace): LegWarSlim | undefined {
  const r = legWarForRace(leg, race);
  if (!r) return undefined;
  return {
    candidate: r.candidate, party: r.party, office: "L", race: r.race, state: r.state, year: r.year,
    actual: r2(r.actual), expected: r2(r.expected), vsOpp: r2(r.expectedVsOpponent), residual: r2(r.residual), incumb: r2(r.replacementPts), effect: r2(r.effect), effectN: r.effectN,
    oppEffect: r2(r.opponentEffect), war: r2(r.war),
    base: r.generic == null ? null : r2(r.generic), baseW: r2(r.genericWeight), leanBase: r.modelled == null ? undefined : r2(r.modelled), others: r2(r.others),
    record: r2(r.record), effectW: r2(r.effectW), ...(r.crossStart != null ? { crossStart: r2(r.crossStart) } : {}),
    place: `${race.stateName} ${race.districtShort}`, placeHref: race.href, chamberLabel: race.chamberLabel, basis: r.basis, basisNote: r.note || undefined, offices: r.offices,
    opp: r.opponent ? { candidate: r.opponent.name, party: r.opponent.party, war: r2(r.opponent.war) } : null,
  };
}

// ── Down-ballot statewide races ──────────────────────────────────────────────
// Each person in lib/statewideCandidateIndex.ts joins the federal or state legislative page of the
// same name in the same state (any spelling on file); a person with neither gets a page of their own.
type StatewideJoin = { bySlug: Map<string, StatewidePerson[]>; pageSlug: Map<string, string>; own: StatewidePerson[] };
let statewideJoin: StatewideJoin | null = null;
function joinStatewide(): StatewideJoin {
  if (statewideJoin) return statewideJoin;
  const bySlug = new Map<string, StatewidePerson[]>(), pageSlug = new Map<string, string>(), own: StatewidePerson[] = [];
  for (const { person: p, federal: fed, leg } of statewideMatches()) {
    let slugs: string[];
    if (fed || leg) {
      const r = resolveCandidate(fed?.slug ?? leg!.slug);
      slugs = [...new Set([fed?.slug ?? r.federal?.slug, leg?.slug ?? r.leg?.slug].filter((x): x is string => !!x))];
    } else {
      slugs = [p.ownSlug];
      own.push(p);
    }
    pageSlug.set(p.key, slugs[0]);
    for (const s of slugs) bySlug.set(s, [...(bySlug.get(s) ?? []), p]);
  }
  return (statewideJoin = { bySlug, pageSlug, own });
}

/** Every spelling of a statewide candidate, state-qualified ("daniel-mckee-ri"), → the page it
 *  lands on (alias slug → page slug), for the redirect list. */
export function statewideSlugAliases(): Record<string, string> {
  const { pageSlug } = joinStatewide();
  const out: Record<string, string> = {};
  for (const { person: p } of statewideMatches()) {
    const page = pageSlug.get(p.key);
    if (!page) continue;
    for (const n of p.spellings) { const a = `${candidateSlug(n)}-${p.abbr.toLowerCase()}`; if (a !== page) out[a] = page; }
  }
  return out;
}

function statewideRecord(slug: string): StatewideRecord | null {
  const { bySlug, pageSlug } = joinStatewide();
  const people = bySlug.get(slug);
  if (!people?.length) return null;
  const head = people[0];
  const races = people.flatMap((p) => p.races).sort((a, b) => b.year - a.year || a.office.localeCompare(b.office))
    .map((r) => { const oppSlug = r.opponent ? pageSlug.get(r.opponent.key) : undefined; return oppSlug ? { ...r, oppSlug } : r; });
  return {
    name: head.name, slug: pageSlug.get(head.key) ?? head.ownSlug, abbr: head.abbr, stateName: head.stateName, party: head.party,
    ...(head.partyLabel ? { partyLabel: head.partyLabel } : {}),
    ...(people.find((p) => p.position) ? { position: people.find((p) => p.position)!.position, positionHref: people.find((p) => p.position)!.positionHref } : {}),
    races,
  };
}

/** The payload with every person under their standard name (lib/standard/names.ts). Runs last, on what the page
 *  draws: every join above reads the source spellings. The photo registry is keyed by the name on file, so a federal
 *  page whose name changes carries that name as `photoName`. */
function withShownNames(p: CandidatePagePayload): CandidatePagePayload {
  const contestants = (r: CandidateResult2026 | null | undefined, st: string, self: string) =>
    r ? { ...r, contestants: r.contestants.map((c) => ({ ...c, name: c.self ? self : shownCandidate(c.name, st) })) } : r;
  let federal = p.federal;
  if (federal) {
    const name = shownNameForAddress(federal.slug) ?? shownCandidate(federal.name, federal.state);
    const stateOf = (raceId: string) => raceId.slice(0, 2);
    federal = {
      ...federal, name, ...(name !== federal.name ? { photoName: federal.name } : {}),
      ...(federal.currentRace?.opponent ? { currentRace: { ...federal.currentRace, opponent: { ...federal.currentRace.opponent, name: shownCandidate(federal.currentRace.opponent.name, stateOf(federal.currentRace.id)) } } } : {}),
      history: federal.history.map((h) => (h.oppName ? { ...h, oppName: shownCandidate(h.oppName, stateOf(h.raceId)) } : h)),
    };
  }
  let leg = p.leg;
  if (leg) {
    const abbr = leg.abbr;
    leg = {
      ...leg, name: shownNameForAddress(leg.slug) ?? shownCandidate(leg.name, abbr),
      races: leg.races.map((r) => ({ ...r, others: r.others.map((o) => ({ ...o, name: shownCandidate(o.name, r.abbr) })) })),
    };
  }
  const name = federal?.name ?? leg?.name ?? "";
  const statewide = p.statewide ? {
    ...p.statewide, name: federal || leg ? name : shownNameForAddress(p.statewide.slug) ?? shownCandidate(p.statewide.name, p.statewide.abbr),
    races: p.statewide.races.map((r) => (r.opponent ? { ...r, opponent: { ...r.opponent, name: shownCandidate(r.opponent.name, r.abbr) } } : r)),
  } : p.statewide;
  return {
    ...p, federal, leg, ...(p.statewide !== undefined ? { statewide } : {}),
    legRaces: p.legRaces.map((x, i) => ({
      ...x,
      ...(x.result2026 ? { result2026: contestants(x.result2026, p.leg!.races[i].abbr, name) } : {}),
      ...(x.war ? { war: { ...x.war, candidate: name, opp: x.war.opp ? { ...x.war.opp, candidate: shownCandidate(x.war.opp.candidate, x.war.state) } : null } } : {}),
    })),
    ...(p.historyResults2026 ? { historyResults2026: p.historyResults2026.map((r, i) => contestants(r, p.federal!.history[i].raceId.slice(0, 2), name) ?? null) } : {}),
    war: p.war.map((r) => ({ ...r, candidate: name })),
  };
}

export function buildCandidatePayload(slug: string): CandidatePagePayload | null {
  const p = buildCandidatePayloadAsFiled(slug);
  return p && withShownNames(p);
}

function buildCandidatePayloadAsFiled(slug: string): CandidatePagePayload | null {
  const { federal, leg } = resolveCandidate(slug);
  const statewide = statewideRecord(slug);
  if (!federal && !leg) return statewide ? { federal: null, leg: null, legRaces: [], historyHrefs: [], war: [], statewide } : null;
  const name = federal?.name ?? leg!.name;
  return {
    ...(statewide ? { statewide } : {}),
    federal,
    leg,
    legRaces: (leg?.races ?? []).map((race) => { const n = legName(leg!, race); const war = legWar(leg!, race); return { projection: legProjection(race, n), money: legMoney(race, n), result2026: legResult2026(leg!, race), ...(war ? { war } : {}) }; }),
    historyHrefs: (federal?.history ?? []).map(historyHref),
    historyResults2026: (federal?.history ?? []).map((entry) => federalResult2026(entry, federal!.name, entry.raceId === federal!.currentRace?.id ? federal!.currentRace?.opponent?.slug : entry.oppSlug)),
    // WAR rows are found by name. With a federal record the record's state settles whose they are; a
    // page without one (a state legislator) keeps only rows from races in its own state, or
    // Virginia's Phil Scott picks up the Vermont governor's.
    // A federal page of a person who shares the name with someone in another state keeps its own person's rows.
    war: warForCandidate(name, federal?.state ?? leg?.abbr)
      .filter((r) => (federal ? ownWarRow(r, federal.photoName ?? federal.name, federal.state) : r.state === leg?.abbr && r.office !== "P"))
      .map((r) => ({ ...r, oppWar: opponentWar(r) })),
  };
}

/** False for a WAR row the standard's list gives to another person of the page's name (a different state's). */
function ownWarRow(r: WarSlim, name: string, state: string): boolean {
  const mine = candidateIdFor(name, state), theirs = r.office === "P" ? null : candidateIdFor(r.candidate, r.state);
  return !mine || !theirs || mine === theirs;
}

/** The WAR rows of a person whose page comes from the standard alone (a member for a House district no longer
 *  on the map): found by name in their own state, and not where two people in the state share the name. */
export function warForStandardOnly(name: string, abbr: string): CandidatePagePayload["war"] {
  if (sharedCandidateName(name, abbr)) return [];
  return warForCandidate(name, abbr).filter((r) => r.state === abbr && r.office !== "P").map((r) => ({ ...r, oppWar: opponentWar(r) }));
}

/** Every slug that resolves to a page and the shard it belongs in: a state legislative slug goes
 *  in its state's file, a federal slug in federal.json (either kind may carry both records). */
export function allCandidateSlugs(): { slug: string; shard: string }[] {
  const out: { slug: string; shard: string }[] = [];
  for (const slug of getAllCandidateSlugs()) out.push({ slug, shard: "federal" });
  for (const p of getAllStateLegCandidatePages()) out.push({ slug: p.slug, shard: p.abbr });
  // Down-ballot statewide candidates with no other record: their own page, in their state's file.
  for (const p of joinStatewide().own) out.push({ slug: p.ownSlug, shard: p.abbr });
  return out;
}
