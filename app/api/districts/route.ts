import { atlasSliceUrl, districtPath, type AtlasChamber, type AtlasDistrict } from "@/lib/stateLegAtlas";
import { NextRequest, NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { statesData } from "@/data/statesData";
import { houseData, electionYear, senateData, senateNoElection, senateHoldovers, governorData, governorNoElection, type PastResult } from "@/lib/raceData";
import { officeholders } from "@/data/officeholders";
import { findRepresentingDistricts } from "@/lib/districtLookup";
import type { Chamber, StateLegDistrict } from "@/data/stateLegDistricts";
import { censusJson, tidyCensusAddress } from "@/lib/censusGeocoder";
import { candidatePhoto } from "@/lib/candidatePhotos";
import { raceResult2026, secondOutside, type RaceResult2026 } from "@/lib/raceResults2026";
import coverageJson from "@/data/precincts/coverage.json";
import { shows2026 } from "@/data/precincts/certified2026";

/**
 * Who represents one address, resolved on the server so the district finder's client bundle
 * carries none of the datasets behind it (the 2.7 MB state-leg district file above all).
 * Shapes match what DistrictFinder.tsx renders directly as office rows.
 */
export type OfficeRowData = {
  label: string;
  name: string;
  party?: string | null;
  nextElection?: number | null;
  href?: string | null;
};

export type SeatParty = "D" | "R" | "I" | "O";
export type SeatCandidate = { name: string; party: SeatParty; votes: number | null; pct: number | null; winner: boolean; incumbent: boolean; photo: string | null };
/** One election for a seat: the 2026 count where the seat was up, else the seat's last election. */
export type SeatElection = {
  year: number;
  /** What sets this race apart from the seat's ordinary one: "Special election", "Position 2". */
  note: string | null;
  /** Most votes first; the minor candidates are folded into `otherPct`. */
  candidates: SeatCandidate[];
  otherPct: number | null;
  total: number | null;
  /** Winner over runner-up in points of all votes; null unopposed, for several seats at once, or with no count. */
  margin: number | null;
  /** The winner's party (the leader's while uncalled); null where several seats split. */
  party: SeatParty | null;
  called: boolean;
  /** The seat changed party; null where the files do not say. */
  flip: boolean | null;
  unopposed: boolean;
  /** How many members the race elected. */
  seats: number;
};
export type SeatHolder = { name: string; party: SeatParty | null; photo: string | null; nextElection: number | null };
/** One office the address is represented in, as the finder's result section draws it. */
export type Seat = {
  key: string;
  group: "federal" | "state";
  /** "U.S. Senate", "U.S. House", "Governor", "State Senate", "State House", "Legislature". */
  office: string;
  /** "NY-12", "District 27", "Rockingham 13 (floterial)"; null for a statewide office. */
  district: string | null;
  href: string | null;
  /** Sitting members; empty for a vacant seat. */
  holders: SeatHolder[];
  /** The next regular election after the latest one on file; null where unknown. */
  nextElection: number | null;
  /** The seat was on this cycle's ballot. */
  upThisCycle: boolean;
  elections: SeatElection[];
  /** The 2024 presidential vote in the district, R-positive points; state-legislative districts only. */
  pres2024: number | null;
  /** The district's id in the site's boundary files, for the map; null statewide or for an overlay district. */
  geoid: string | null;
};

export type AddressLookup = {
  /** `id` is the state page's slug; empty for the District of Columbia, which has none. */
  state: { id: string; name: string; abbr: string } | null;
  /** Every office for the address in ballot order: federal, then state. */
  seats: Seat[];
  /** Election years with precinct results for the state (public/precincts/results/{ST}/{year}.json); empty where none. */
  precinctYears: number[];
  /** Governor, then the two senators in race-page order (/senate/{abbr} before /senate/{abbr}2). */
  statewide: OfficeRowData[];
  usHouse: OfficeRowData | null;
  /** State senate (or Nebraska's single chamber), then state house. */
  legislature: OfficeRowData[];
  isUnicameral: boolean;
};

export type DistrictsResponse = {
  result?: { geographies?: Record<string, Record<string, string>[]> };
  lookup: AddressLookup | null;
  /** Present on an address lookup only: where the Census placed the address. */
  match?: { lat: number; lng: number; matchedAddress: string };
};

type Geographies = Record<string, Record<string, string>[]>;

/**
 * The Senate race page for a sitting senator. A state's two seats live in three different
 * exports depending on when they are next up — this cycle's races in senateData, the class after
 * in senateHoldovers, the one after that in senateNoElection — and the URL differs per bucket.
 */
function senateHref(abbr: string, name: string): string | null {
  const race = senateData.find((r) => r.id.slice(0, 2) === abbr && r.seatHolder === name);
  if (race) return `/senate/${race.id.toLowerCase().replace(/-2$/, "2")}`;
  if (senateNoElection.some((e) => e.abbr === abbr && e.incumbent === name)) return `/senate/${abbr.toLowerCase()}`;
  if (senateHoldovers.some((e) => e.abbr === abbr && e.incumbent === name)) return `/senate/${abbr.toLowerCase()}2`;
  return null;
}

/** A chamber's seats for one address — a district can elect more than one member, and in New
 *  Hampshire an address is also covered by a floterial district that elects more on top. */
function chamberRows(districts: StateLegDistrict[], chamberLabel: string, hrefFor: (key: string) => string): OfficeRowData[] {
  const rows: OfficeRowData[] = [];
  for (const d of districts) {
    const href = hrefFor(d.number);
    const name = (d.label ?? d.number)
      .replace(/^(State\s+)?(House|Senate|Legislative|Delegate|Assembly)\s+(Sub)?District\s+/i, "District ")
      .replace(/\s+(State\s+(House|Senate)\s+)?(Senatorial\s+)?District$/i, "");
    const label = `${chamberLabel} · ${name}${d.overlay ? " (floterial)" : ""}`;
    const incumbents = d.incumbents ?? [];
    if (incumbents.length === 0) {
      rows.push({ label, name: "Vacant", party: null, nextElection: d.nextElection, href });
      continue;
    }
    for (const inc of incumbents) {
      rows.push({ label, name: inc.name, party: inc.party, nextElection: inc.nextElection ?? d.nextElection, href });
    }
  }
  return rows;
}

function firstEntry(geo: Record<string, Record<string, string>[]>, match: (key: string) => boolean) {
  const key = Object.keys(geo).find(match);
  return key ? (geo[key] ?? [])[0] ?? null : null;
}

// ── Seats: holder, photo and the latest election for each office ─────────────

const pct = (votes: number | null | undefined, total: number | null | undefined) => (votes != null && total ? (votes / total) * 100 : null);
const toParty = (p: string | null | undefined): SeatParty => (p === "D" || p === "R" || p === "I" ? p : "O");
const NOT_A_PERSON = /write.?in|scatter|blank|none of|^others?$/i;
/** A lone named candidate is "unopposed" only while the unnamed vote stays under this share: some
 *  sources name the winner alone and leave a real opponent in the rest. */
const UNOPPOSED_MAX_OTHER_PCT = 10;
/** How many candidates a race lists before the rest are folded into "Others". */
const MAX_LISTED = 4;

/** A statewide or US House race's 2026 count (lib/raceResults2026.ts). */
function election2026(r: RaceResult2026, abbr: string): SeatElection {
  // The two slots (Alaska's RCV final round, Louisiana's finalists) decide the margin, as on the state page.
  const slots = r.candidates.filter((c) => c.slot);
  const [w, l] = (slots.length >= 1 ? slots : r.candidates).slice().sort((a, b) => Number(b.winner) - Number(a.winner) || b.votes - a.votes);
  // Where another candidate finished second, the lead over them.
  const second = r.rcv ? null : secondOutside(r);
  const margin = second ? Math.abs(second.lead) : !w || !l || r.total <= 0 ? null : r.rcv && r.slotMargin != null ? Math.abs(r.slotMargin) : ((w.votes - l.votes) / r.total) * 100;
  const party = toParty(r.winnerParty ?? w?.party);
  const listed = r.candidates.slice(0, MAX_LISTED);
  const listedPct = listed.reduce((sum, c) => sum + c.pct, 0);
  return {
    year: electionYear,
    note: null,
    candidates: listed.map((c) => ({ name: c.name, party: toParty(c.party), votes: c.votes, pct: c.pct, winner: c.winner, incumbent: !!c.incumbent, photo: candidatePhoto(c.name, abbr) })),
    otherPct: r.total > 0 ? Math.max(0, 100 - listedPct) : null,
    total: r.total || null,
    margin,
    party: w ? party : null,
    called: r.called,
    flip: r.seatParty ? r.seatParty !== party : r.flip,
    unopposed: !l && !second,
    seats: 1,
  };
}

/** A statewide seat's last election from the forecast files' past results (two slots, D and R). */
function electionFromPast(r: PastResult, abbr: string): SeatElection {
  const one = (name: string | undefined, party: SeatParty, votes: number | undefined, share: number, incumbent: boolean | undefined, shown?: string): SeatCandidate | null =>
    name || share > 0 ? { name: shown ?? name ?? (party === "D" ? "Democrat" : party === "R" ? "Republican" : "Independent"), party, votes: votes ?? null, pct: share, winner: false, incumbent: !!incumbent, photo: candidatePhoto(name, abbr) } : null;
  const pair = [
    one(r.demCandidate, toParty(r.demParty ?? "D"), r.demVotes, r.demPct, r.demIncumbent, r.demShown),
    one(r.repCandidate, toParty(r.repParty ?? "R"), r.repVotes, r.repPct, r.repIncumbent, r.repShown),
  ].filter((c): c is SeatCandidate => !!c).sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0));
  if (pair[0]) pair[0].winner = true;
  const unopposed = pair.length < 2 || !(pair[1].pct! > 0);
  return {
    year: r.year,
    note: /special/i.test(r.electionType ?? "") ? "Special election" : null,
    candidates: unopposed ? pair.slice(0, 1) : pair,
    otherPct: Math.max(0, 100 - r.demPct - r.repPct),
    total: r.totalVotes ?? null,
    margin: unopposed ? null : pair[0].pct! - pair[1].pct!,
    party: pair[0]?.party ?? null,
    called: true,
    flip: null,
    unopposed,
    seats: 1,
  };
}

/** What the finder keeps of a chamber's atlas slice, per district key. */
type LegDistrict = Pick<AtlasDistrict, "key" | "seats" | "results" | "result2026" | "presCurrent">;
const sliceCache = new Map<string, Promise<Map<string, LegDistrict> | null>>();
const SLICE_CACHE_MAX = 24;

/**
 * A chamber's districts from its atlas slice (public/state-leg-atlas/, the file the legislature
 * pages read), fetched from this deployment's own static files so the 46 MB of slices never join
 * the function bundle. null when the file cannot be read: the seat is then listed without results.
 */
function legDistricts(origin: string, abbr: string, chamber: Chamber): Promise<Map<string, LegDistrict> | null> {
  const key = `${abbr}|${chamber}`;
  const hit = sliceCache.get(key);
  if (hit) return hit;
  const load = (async () => {
    try {
      const res = await fetch(new URL(atlasSliceUrl(abbr, chamber), origin), { cache: "no-store", signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(String(res.status));
      const slice = (await res.json()) as AtlasChamber;
      return new Map(slice.districts.map((d) => [d.key, { key: d.key, seats: d.seats, results: d.results.slice(0, 1), result2026: d.result2026, presCurrent: d.presCurrent }]));
    } catch {
      sliceCache.delete(key); // a failure is retried on the next lookup, not remembered
      return null;
    }
  })();
  if (sliceCache.size >= SLICE_CACHE_MAX) sliceCache.delete(sliceCache.keys().next().value!);
  sliceCache.set(key, load);
  return load;
}

/** A legislative district's elections: each 2026 race where it was on the ballot, else its last one. */
function legElections(d: LegDistrict | undefined, abbr: string): SeatElection[] {
  if (!d) return [];
  if (d.result2026?.races.length) {
    const several = d.result2026.races.length > 1;
    return d.result2026.races.map((race) => {
      const named = race.candidates.filter((c) => !NOT_A_PERSON.test(c.name));
      const listed = named.slice(0, Math.max(MAX_LISTED, race.seats + 1));
      const single = race.seats === 1;
      const [w, l] = named;
      const winners = named.filter((c) => c.winner);
      // Uncalled: the leaders stand in for the winners, unmarked.
      const party = single && w ? toParty(race.called ? (winners[0] ?? w).party : w.party) : null;
      return {
        year: electionYear,
        note: race.special ? "Special election" : race.post ? (/^\d+$/.test(race.post) ? `Position ${race.post}` : `Seat ${race.post}`) : several ? "Regular election" : null,
        candidates: listed.map((c) => ({ name: c.name, party: toParty(c.party), votes: c.votes, pct: c.pct, winner: !!c.winner, incumbent: !!c.incumbent, photo: candidatePhoto(c.name, abbr) })),
        otherPct: race.total > 0 ? Math.max(0, 100 - listed.reduce((sum, c) => sum + (c.pct ?? 0), 0)) : null,
        total: race.total || null,
        margin: single && w && l && w.pct != null && l.pct != null ? w.pct - l.pct : null,
        party,
        called: race.called,
        // The district's own flip covers a one-race district; a race among several is left unsaid.
        flip: several ? null : d.result2026!.flip ? true : d.result2026!.held ? false : null,
        unopposed: named.length <= race.seats && (race.total <= 0 || (race.others / race.total) * 100 < UNOPPOSED_MAX_OTHER_PCT),
        seats: race.seats,
      };
    });
  }
  const last = d.results[0];
  if (!last) return [];
  const seats = d.seats ?? 1;
  const total = last.totalVotes;
  const named = (last.candidates ?? []).filter((c) => !NOT_A_PERSON.test(c.name));
  // The source names nobody (hand-entered party columns): the two party totals stand in.
  const rows: SeatCandidate[] = named.length
    ? named.map((c) => ({ name: c.name, party: toParty(c.party), votes: c.votes ?? null, pct: pct(c.votes, total), winner: !!c.winner, incumbent: !!c.incumbent, photo: candidatePhoto(c.name, abbr) }))
    : ([["Democrat", "D", last.demVotes], ["Republican", "R", last.repVotes]] as const)
        .filter(([, , v]) => (v ?? 0) > 0)
        .map(([name, party, v]) => ({ name, party, votes: v, pct: pct(v, total), winner: false, incumbent: false, photo: null }));
  rows.sort((a, b) => (b.votes ?? 0) - (a.votes ?? 0));
  // Where the source flags no winner, the top vote-getters took the seats.
  if (!rows.some((c) => c.winner) && !last.noCount) rows.slice(0, seats).forEach((c) => { c.winner = true; });
  const listed = rows.slice(0, Math.max(MAX_LISTED, seats + 1));
  const [w, l] = rows;
  const single = seats === 1;
  return [{
    year: last.year,
    note: null,
    candidates: listed,
    otherPct: total ? Math.max(0, 100 - listed.reduce((sum, c) => sum + (c.pct ?? 0), 0)) : null,
    total: total ?? null,
    margin: single && w && l && w.pct != null && l.pct != null ? w.pct - l.pct : null,
    party: single && w ? w.party : null,
    called: true,
    flip: null,
    unopposed: !!last.uncontested || (rows.length <= seats && (!total || 100 - rows.reduce((sum, c) => sum + (c.pct ?? 0), 0) < UNOPPOSED_MAX_OTHER_PCT)),
    seats,
  }];
}

/** A chamber's seats for one address, one per district: its members, its elections, its 2024 presidential vote. */
function chamberSeats(districts: StateLegDistrict[], office: string, chamber: Chamber, abbr: string, slice: Map<string, LegDistrict> | null, hrefFor: (key: string) => string): Seat[] {
  return districts.map((d) => {
    const name = (d.label ?? d.number)
      .replace(/^(State\s+)?(House|Senate|Legislative|Delegate|Assembly)\s+(\((House|Senate)\)\s+)?(Sub)?District\s+/i, "District ")
      .replace(/\s+(State\s+(House|Senate)\s+)?(Senatorial\s+)?District$/i, "");
    const atlas = slice?.get(d.number);
    const elections = legElections(atlas, abbr);
    const up = elections.some((e) => e.year === electionYear) || d.nextElection === electionYear;
    const next = d.nextElection != null && d.nextElection > electionYear ? d.nextElection : null;
    return {
      key: `${chamber}-${d.number}`,
      group: "state" as const,
      office,
      district: `${name}${d.overlay ? " (floterial)" : ""}`,
      href: hrefFor(d.number),
      holders: (d.incumbents ?? []).map((inc) => ({ name: inc.name, party: toParty(inc.party), photo: candidatePhoto(inc.name, abbr), nextElection: inc.nextElection ?? d.nextElection ?? null })),
      nextElection: next,
      upThisCycle: up,
      elections,
      pres2024: atlas?.presCurrent["2024"]?.margin ?? null,
      geoid: d.geoid ?? null,
    };
  });
}

const HOUSE_TERM = 2;
const SENATE_TERM = 6;

/** Election years with precinct results per state, 2026 only where the state's count is shown (data/precincts/certified2026.ts). */
const PRECINCT_YEARS: Record<string, number[]> = Object.fromEntries(
  Object.entries((coverageJson as unknown as { states: Record<string, { years: Record<string, Record<string, { status: string }>> }> }).states).map(([abbr, st]) => [
    abbr,
    Object.entries(st.years)
      .filter(([y, cells]) => (y !== "2026" || shows2026(abbr)) && Object.values(cells).some((c) => c.status === "reconciled" || c.status === "explained" || c.status === "loaded"))
      .map(([y]) => Number(y))
      .sort((a, b) => a - b),
  ]),
);

async function resolveLookup(geo: Record<string, Record<string, string>[]>, origin: string): Promise<AddressLookup | null> {
  const stateName = (geo["States"] ?? [])[0]?.NAME ?? null;
  const stateMatch = stateName ? statesData.find((s) => s.name === stateName) : undefined;
  // The District has no state page and none of the offices below, but its precincts are on file.
  if (stateName === "District of Columbia") {
    return { state: { id: "", name: stateName, abbr: "DC" }, seats: [], precinctYears: PRECINCT_YEARS["DC"] ?? [], statewide: [], usHouse: null, legislature: [], isUnicameral: false };
  }
  if (!stateMatch) return null;
  const abbr = stateMatch.abbr;

  const cdEntry = firstEntry(geo, isCongressional);
  const cdGEOID = cdEntry?.GEOID ?? null;
  const cdRace = cdGEOID ? houseData.find((r) => r.id === cdGEOID) : undefined;

  const sldl = firstEntry(geo, (k) => k.includes("Legislative Districts") && k.endsWith("- Lower"));
  const sldu = firstEntry(geo, (k) => k.includes("Legislative Districts") && k.endsWith("- Upper"));
  // Nebraska's one chamber is filed under "senate" in the district data, and the Census returns it
  // as the upper chamber too.
  const senateDistricts = findRepresentingDistricts(abbr, "senate", sldu?.GEOID ?? null, sldu?.BASENAME ?? null);
  const houseDistricts = findRepresentingDistricts(abbr, "house", sldl?.GEOID ?? null, sldl?.BASENAME ?? null);
  const isUnicameral = abbr === "NE";
  // Straight to the district's view in the chamber atlas.
  const legislatureHref = (chamber: "house" | "senate") => (key: string) => districtPath(stateMatch.id, chamber, key);

  const statewideData = officeholders[abbr];
  const statewide: OfficeRowData[] = [];
  if (statewideData) {
    statewide.push({
      label: "Governor",
      name: statewideData.governor.name,
      party: statewideData.governor.party,
      nextElection: statewideData.governor.nextElection,
      href: `/governor/${abbr.toLowerCase()}`,
    });
    // The seat whose page is /senate/{abbr} leads, then /senate/{abbr}2.
    const senators = statewideData.senators
      .map((sen) => ({ sen, href: senateHref(abbr, sen.name) }))
      .sort((a, b) => Number(!!a.href?.endsWith("2")) - Number(!!b.href?.endsWith("2")));
    for (const { sen, href } of senators) {
      statewide.push({ label: "US Senate", name: sen.name, party: sen.party, nextElection: sen.nextElection, href });
    }
  }

  // ── The same offices as seats, with photos and the latest election (the finder's result section) ──
  const seats: Seat[] = [];
  if (statewideData) {
    for (const sen of statewideData.senators.slice().sort((a, b) => Number(!!senateHref(abbr, a.name)?.endsWith("2")) - Number(!!senateHref(abbr, b.name)?.endsWith("2")))) {
      const race = senateData.find((r) => r.id.slice(0, 2) === abbr && r.seatHolder === sen.name);
      const count = race ? raceResult2026("senate", race.id) : null;
      const past = race?.pastResults ?? [...senateNoElection, ...senateHoldovers].find((e) => e.abbr === abbr && e.incumbent === sen.name)?.pastResults;
      seats.push({
        key: `senate-${sen.seat}`,
        group: "federal",
        office: "U.S. Senate",
        district: null,
        href: senateHref(abbr, sen.name),
        holders: [{ name: sen.name, party: toParty(sen.party), photo: candidatePhoto(sen.name, abbr), nextElection: sen.nextElection }],
        nextElection: race ? electionYear + SENATE_TERM : sen.nextElection,
        upThisCycle: !!race,
        elections: count ? [election2026(count, abbr)] : past?.[0] ? [electionFromPast(past[0], abbr)] : [],
        pres2024: null,
        geoid: null,
      });
    }
  }
  if (cdRace) {
    const count = raceResult2026("house", cdRace.id);
    seats.push({
      key: `house-${cdRace.id}`,
      group: "federal",
      office: "U.S. House",
      district: cdRace.name,
      href: `/house/${cdRace.name.toLowerCase()}`,
      holders: cdRace.seatHolder ? [{ name: cdRace.seatHolder, party: cdRace.seatParty ? toParty(cdRace.seatParty) : null, photo: candidatePhoto(cdRace.seatHolder, abbr), nextElection: electionYear }] : [],
      nextElection: electionYear + HOUSE_TERM,
      upThisCycle: true,
      elections: count ? [election2026(count, abbr)] : [],
      pres2024: null,
      geoid: cdRace.id,
    });
  }
  if (statewideData) {
    const gov = statewideData.governor;
    const race = governorData.find((r) => r.id.slice(0, 2) === abbr);
    const count = race ? raceResult2026("governor", race.id) : null;
    const past = race?.pastResults ?? governorNoElection.find((e) => e.abbr === abbr)?.pastResults;
    seats.push({
      key: "governor",
      group: "state",
      office: "Governor",
      district: null,
      href: `/governor/${abbr.toLowerCase()}`,
      holders: [{ name: gov.name, party: toParty(gov.party), photo: candidatePhoto(gov.name, abbr), nextElection: gov.nextElection }],
      nextElection: race ? electionYear + gov.termYears : gov.nextElection,
      upThisCycle: !!race,
      elections: count ? [election2026(count, abbr)] : past?.[0] ? [electionFromPast(past[0], abbr)] : [],
      pres2024: null,
      geoid: null,
    });
  }
  const [senateSlice, houseSlice] = await Promise.all([
    senateDistricts.length ? legDistricts(origin, abbr, "senate") : null,
    !isUnicameral && houseDistricts.length ? legDistricts(origin, abbr, "house") : null,
  ]);
  seats.push(...chamberSeats(senateDistricts, isUnicameral ? "Legislature" : "State Senate", "senate", abbr, senateSlice, legislatureHref("senate")));
  if (!isUnicameral) seats.push(...chamberSeats(houseDistricts, "State House", "house", abbr, houseSlice, legislatureHref("house")));

  return {
    state: { id: stateMatch.id, name: stateMatch.name, abbr },
    seats,
    precinctYears: PRECINCT_YEARS[abbr] ?? [],
    statewide,
    // Every US House seat is up every cycle, so the year here is always the current one.
    usHouse: cdRace
      ? { label: `US House · ${cdRace.name}`, name: cdRace.seatHolder ?? "Vacant", party: cdRace.seatParty, nextElection: electionYear, href: `/house/${cdRace.name.toLowerCase()}` }
      : null,
    legislature: [
      ...chamberRows(senateDistricts, isUnicameral ? "Legislature" : "State Senate", legislatureHref("senate")),
      ...(isUnicameral ? [] : chamberRows(houseDistricts, "State House", legislatureHref("house"))),
    ],
    isUnicameral,
  };
}

const VINTAGE = { vintage: "Current_Current" };
/** The districts at a point change only with a redraw, so a Census answer is kept for a week. */
const CACHE_SECONDS = 7 * 24 * 60 * 60;
/** Four decimals is about 11 m — coarse enough that nearby lookups share a cache entry. */
const COORD_DECIMALS = 4;

/**
 * States where the Census's current congressional layer (the 120th Congress) carries lines that
 * are not the ones on the 2026 ballot, keyed by state FIPS, with the Census vintage that does
 * carry them. Missouri: the Census drew the 2025 redraw, which the Missouri Supreme Court threw
 * out on 2026-09-03 — the election runs on the 2022 lines, which the 119th-Congress vintages hold.
 * scripts/audit-district-finder-lines.mjs checks every state against the site's own 2026 map.
 */
const CD_VINTAGE_OVERRIDE: Record<string, string> = { "29": "ACS2025_Current" };

const isCongressional = (key: string) => key.toLowerCase().includes("congressional district");

/** Swaps in the congressional district on the lines actually in force, where the Census's differ. */
async function withBallotLines(geographies: Geographies, lat: string, lng: string): Promise<Geographies> {
  const vintage = CD_VINTAGE_OVERRIDE[(geographies["States"] ?? [])[0]?.STATE ?? ""];
  if (!vintage) return geographies;
  const result = await censusJson("geographies/coordinates", { x: lng, y: lat, vintage });
  const inForce = Object.entries((result.geographies ?? {}) as Geographies).find(([key]) => isCongressional(key));
  if (!inForce) throw new Error(`Census ${vintage} returned no congressional district`);
  const kept = Object.fromEntries(Object.entries(geographies).filter(([key]) => !isCongressional(key)));
  return { ...kept, [inForce[0]]: inForce[1] };
}

const geographiesAt = unstable_cache(
  async (lat: string, lng: string): Promise<Geographies> => {
    const result = await censusJson("geographies/coordinates", { ...VINTAGE, x: lng, y: lat });
    if (!result.geographies) throw new Error("Census returned no geographies");
    return withBallotLines(result.geographies as Geographies, lat, lng);
  },
  ["census-geographies-at-v2"],
  { revalidate: CACHE_SECONDS },
);

type AddressMatch = { lat: number; lng: number; matchedAddress: string; geographies: Geographies };

/** The Census's own address geocoder — the finder's fallback when Nominatim is down or finds
 *  nothing. It places a street address and returns its districts in one call. null = no match. */
const geographiesForAddress = unstable_cache(
  async (address: string): Promise<AddressMatch | null> => {
    const result = await censusJson("geographies/onelineaddress", { ...VINTAGE, address });
    const match = (result.addressMatches as { matchedAddress: string; coordinates: { x: number; y: number }; geographies?: Geographies }[] | undefined)?.[0];
    if (!match) return null;
    const geographies = await withBallotLines(match.geographies ?? {}, String(match.coordinates.y), String(match.coordinates.x));
    return { lat: match.coordinates.y, lng: match.coordinates.x, matchedAddress: match.matchedAddress, geographies };
  },
  ["census-geographies-for-address-v2"],
  { revalidate: CACHE_SECONDS },
);

// The CDN keeps an answer for a day; a deploy (new officeholder data, new lines) clears it.
const CACHE_HEADERS = { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" };

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const address = searchParams.get("address")?.trim().replace(/\s+/g, " ");

  if (address) {
    try {
      const match = await geographiesForAddress(address.toLowerCase());
      if (!match) return NextResponse.json({ error: "Address not found" }, { status: 404 });
      return NextResponse.json(
        {
          result: { geographies: match.geographies },
          lookup: await resolveLookup(match.geographies, request.nextUrl.origin),
          match: { lat: match.lat, lng: match.lng, matchedAddress: tidyCensusAddress(match.matchedAddress) },
        } satisfies DistrictsResponse,
        { headers: CACHE_HEADERS },
      );
    } catch (err) {
      console.error("Census address geocoder error:", err);
      return NextResponse.json({ error: "Census geocoder error" }, { status: 502 });
    }
  }

  const lat = Number(searchParams.get("lat") ?? NaN);
  const lng = Number(searchParams.get("lng") ?? NaN);
  if (!(Math.abs(lat) <= 90) || !(Math.abs(lng) <= 180)) {
    return NextResponse.json({ error: "lat and lng (or address) are required" }, { status: 400 });
  }

  try {
    const geographies = await geographiesAt(lat.toFixed(COORD_DECIMALS), lng.toFixed(COORD_DECIMALS));
    return NextResponse.json(
      { result: { geographies }, lookup: await resolveLookup(geographies, request.nextUrl.origin) } satisfies DistrictsResponse,
      { headers: CACHE_HEADERS },
    );
  } catch (err) {
    console.error("Census geocoder error:", err);
    return NextResponse.json({ error: "Census geocoder error" }, { status: 502 });
  }
}
