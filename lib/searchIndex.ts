import "server-only";

import {
  electionYear,
  houseData,
  senateData,
  senateNoElection,
  senateHoldovers,
  governorData,
  governorNoElection,
} from "@/lib/raceData";

import { getAllCandidateSlugs, getCandidatePage } from "@/lib/candidateIndex";
import { pastElectionSearchEntries } from "@/lib/pastElections";
import { stateLegDistricts, UNICAMERAL_STATES } from "@/data/stateLegDistricts";
import { statesData } from "@/data/statesData";
import { districtPath, shortDistrictName } from "@/lib/stateLegAtlas";
import { getAllStateLegCandidatePages } from "@/lib/stateLegCandidateIndex";
import { statewideOwnPeople } from "@/lib/statewideCandidatePages";
import { holderTitle } from "@/lib/statewideCandidateIndex";
import type { LegislatorSearchRow } from "@/lib/searchQuery";
import { candidateAddress, standardOnlyPeople } from "@/lib/candidatePages";

import type { SearchEntry } from "@/lib/searchQuery";
export type { SearchEntry };

function buildIndex(): SearchEntry[] {
  const entries: SearchEntry[] = [];

  // Collect all unique states (abbr → name)
  // Strip any "-2" seat suffix from senate ids before keying
  const baseAbbr = (id: string) => id.replace(/-\d+$/, "");
  const stateMap = new Map<string, string>();
  for (const r of senateData)         stateMap.set(baseAbbr(r.id), r.name);
  for (const e of senateNoElection)   stateMap.set(e.abbr, e.state);
  for (const e of senateHoldovers)    stateMap.set(e.abbr, e.state);
  for (const r of governorData)       stateMap.set(baseAbbr(r.id), r.name);
  for (const e of governorNoElection) stateMap.set(e.abbr, e.state);

  // States
  for (const [abbr, name] of stateMap) {
    entries.push({
      label: name,
      sublabel: "State",
      href: `/states/${abbr.toLowerCase()}`,
      terms: `${name} ${abbr} state`.toLowerCase(),
    });
  }

  // Senate — active races
  for (const r of senateData) {
    entries.push({
      label: `${r.name} Senate (Seat ${r.id.endsWith("-2") ? 2 : 1})`,
      sublabel: "Senate Race",
      href: `/senate/${r.id.toLowerCase().replace(/-2$/, "2")}`,
      terms: `${r.name} ${baseAbbr(r.id)} senate seat ${r.id.endsWith("-2") ? 2 : 1}`.toLowerCase(),
    });
  }

  // Senate — seat 1 not up in 2026
  for (const e of senateNoElection) {
    entries.push({
      label: `${e.state} Senate (Seat 1)`,
      sublabel: "Senate (No Election)",
      href: `/senate/${e.abbr.toLowerCase()}`,
      terms: `${e.state} ${e.abbr} senate seat 1`.toLowerCase(),
    });
  }

  // Senate — holdover seat 2
  for (const e of senateHoldovers) {
    entries.push({
      label: `${e.state} Senate (Seat 2)`,
      sublabel: "Senate Holdover",
      href: `/senate/${e.abbr.toLowerCase()}2`,
      terms: `${e.state} ${e.abbr} senate seat 2`.toLowerCase(),
    });
  }

  // Governor — active races
  for (const r of governorData) {
    entries.push({
      label: `${r.name} Governor`,
      sublabel: "Governor Race",
      href: `/governor/${r.id.toLowerCase()}`,
      terms: `${r.name} ${r.id} governor`.toLowerCase(),
    });
  }

  // Governor — no election
  for (const e of governorNoElection) {
    entries.push({
      label: `${e.state} Governor`,
      sublabel: "Governor (No Election)",
      href: `/governor/${e.abbr.toLowerCase()}`,
      terms: `${e.state} ${e.abbr} governor`.toLowerCase(),
    });
  }

  // House districts
  for (const r of houseData) {
    const abbr = r.name.split("-")[0];
    entries.push({
      label: r.name,
      sublabel: "House District",
      href: `/house/${r.name.toLowerCase()}`,
      terms: `${r.name} ${r.state} ${abbr} house district`.toLowerCase(),
    });
  }

  for (const entry of entries) {
    entry.kind = entry.sublabel === "State" ? "state" : "seat";
    if (entry.kind === "seat") entry.sublabel = entry.href.startsWith("/house") ? "House seat" : entry.href.startsWith("/senate") ? "Senate seat" : "Governor seat";
  }

  // Current elections live on the seat page; historical elections have year routes.
  for (const [office, races] of [["house", houseData], ["senate", senateData], ["governor", governorData]] as const) {
    for (const race of races) {
      const id = office === "house" ? race.name.toLowerCase() : race.id.toLowerCase().replace(/-2$/, "2");
      const seat = entries.find((entry) => entry.href === `/${office}/${id}`);
      if (seat) entries.push({ ...seat, kind: "race", label: `${seat.label} · ${electionYear}`, sublabel: `${electionYear} election · Forecast`, terms: `${seat.terms} ${electionYear} election race`, year: electionYear });
    }
  }
  for (const office of ["house", "senate", "governor", "president"] as const) {
    for (const race of pastElectionSearchEntries(office)) {
      const label = office === "house" ? race.id.toUpperCase() : `${race.state} ${office === "senate" ? `Senate (Seat ${race.seat})` : office === "governor" ? "Governor" : "President"}`;
      entries.push({
        kind: "race", year: race.year,
        label: `${label} · ${race.year}`,
        sublabel: `${race.special ? "Special election" : "Election"} · ${race.candidates}`,
        href: race.href,
        terms: `${label} ${race.state} ${race.abbr} ${office} district ${race.year} ${race.candidates} ${race.special ? "special" : ""} election race`,
      });
    }
  }
  for (const slug of getAllCandidateSlugs()) {
    const candidate = getCandidatePage(slug);
    if (!candidate) continue;
    entries.push({
      kind: "candidate", label: candidate.name,
      sublabel: `Candidate · ${candidate.party} · ${candidate.currentPosition ?? `${candidate.state} ${candidate.tab}`}`,
      href: `/candidates/${candidateAddress(slug)}`,
      terms: `${candidate.name} candidate ${candidate.state} ${candidate.tab} ${candidate.history.map((race) => `${race.raceName} ${race.raceId} ${race.raceType}`).join(" ")}`,
    });
    for (const race of candidate.history.filter((race) => race.isCurrent)) {
      const entry = entries.find((entry) => entry.kind === "race" && entry.href === race.racePath && entry.year === race.year);
      if (entry) entry.terms += ` ${candidate.name}`;
    }
  }
  // State legislative districts: one entry per district, landing on its atlas page. Added after
  // the kind/sublabel pass above so the "/states" href is not relabelled as a governor seat.
  for (const state of statesData) {
    const chambers = stateLegDistricts[state.abbr];
    if (!chambers) continue;
    const unicameral = UNICAMERAL_STATES.has(state.abbr);
    for (const chamber of ["house", "senate"] as const) {
      const districts = chambers[chamber];
      if (!districts || (unicameral && chamber === "house")) continue;
      const chamberLabel = unicameral ? "Legislature" : chamber === "house" ? "State House" : "State Senate";
      for (const d of districts) {
        const members = (d.incumbents ?? []).map((i) => i.name).join(", ");
        entries.push({
          kind: "seat",
          label: `${state.name} ${chamberLabel} District ${d.number}`,
          sublabel: `State legislative district${members ? ` · ${members}` : ""}`,
          href: districtPath(state.id, chamber, d.number),
          terms: `${state.name} ${state.abbr} ${chamberLabel} ${chamber === "house" ? "hd" : "sd"} ${d.number} district legislature legislative ${members}`.toLowerCase(),
        });
      }
    }
  }
  return [...new Map(entries.map((entry) => [`${entry.kind}:${entry.href}`, entry])).values()];
}

export const searchIndex = buildIndex();

/** [name, slug, state abbr, party, chamber + district, latest year, sitting 1/0] per state legislative candidate. */
export const legislatorSearchRows: LegislatorSearchRow[] = getAllStateLegCandidatePages()
  .filter((p) => p.races.length > 0 || p.position)
  .map((p) => {
    const latest = p.races[0];
    const seat = p.positionChamber && p.positionDistrict ? { chamber: p.positionChamber, district: p.positionDistrict } : latest ? { chamber: latest.chamber, district: latest.district } : null;
    const where = seat ? `${UNICAMERAL_STATES.has(p.abbr) ? "Legislature" : seat.chamber === "house" ? "State House" : "State Senate"} ${shortDistrictName(seat.chamber, seat.district)}` : "";
    return [p.name, candidateAddress(p.slug), p.abbr, p.party, where, latest?.year ?? 0, p.position ? 1 : 0] as LegislatorSearchRow;
  })
  // Down-ballot statewide candidates with no federal or legislative page ride along in the same
  // lazy index: where = the office held, else the latest office run for.
  .concat(statewideOwnPeople().map((p): LegislatorSearchRow => [
    p.name, candidateAddress(p.ownSlug), p.abbr, p.party === "I" ? p.partyLabel ?? "I" : p.party,
    p.position ? p.position.split(" · ")[0] : holderTitle(p.races[0].office), p.races[0].year, p.position ? 1 : 0, 1,
  ]))
  // People whose page comes from the standard alone (special elections, minor parties, a first round lost): where = their latest race.
  .concat(standardOnlyPeople().map(([name, id, abbr, party, where, year]): LegislatorSearchRow => [name, id, abbr, party, where, year, 0, 1]));
