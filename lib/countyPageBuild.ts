import "server-only";
import { countyPresidentialData } from "@/lib/countyPresidentialData";
import { countySenateData } from "@/lib/countySenateData";
import { senateCandidatesByYear, specialSenateCandidatesByYear } from "@/data/senateCandidatesByYear";
import { countyGovernorData } from "@/lib/countyGovernorData";
import { governorCandidatesByYear } from "@/data/governorCandidatesByYear";
import { countyHouseData } from "@/lib/countyHouseData";
import { houseData, senateData, senateNoElection, senateHoldovers } from "@/lib/raceData";
import { countyDemographics } from "@/data/countyDemographics";
import { countyRaces2026 } from "@/lib/raceResults2026";
import { FIPS_TO_STATE } from "@/lib/fips";
import { countyDescription } from "@/lib/countyDescription";
import { calculateCountyModel, calculateStateTpl, getMedianStateTpl } from "@/lib/tplCompute";
import { countyTplForState } from "@/lib/countyTpl";
import { countyLeanTrend } from "@/lib/leanTrend";
import { pastElectionHref } from "@/lib/pastElections";
import { countyTurnoutHistory } from "@/lib/countyTurnout";
import { statewideCounties, statewideHref, statewideSeats } from "@/lib/statewideRaces";
import { countyModelSlice } from "@/lib/modelSlices";
import type { DetailPastResult } from "@/components/PastResultsSections";
import { shownCandidate } from "@/lib/standard/names";
import type { CountyCompareData, CountyPagePayload } from "@/lib/countyPagePayload";

// The heavy side of the county pages: every figure a county page shows, computed per county. Two
// callers: scripts/buildCountyPages.ts writes each county's payload to public/county-data/ for the
// static shell people get, and app/states/[id]/counties/[fips]/page.tsx (the server version preview
// bots and search engines get) computes the one it serves. Both draw it with
// components/county/CountyProfile.tsx. Moved here unchanged from the old county page.

const YEARS = [2008, 2012, 2016, 2020, 2024] as const;

const PRESIDENTIAL_CANDIDATES: Record<(typeof YEARS)[number], { dem: string; rep: string }> = {
  2008: { dem: "Barack Obama", rep: "John McCain" },
  2012: { dem: "Barack Obama", rep: "Mitt Romney" },
  2016: { dem: "Hillary Clinton", rep: "Donald Trump" },
  2020: { dem: "Joe Biden", rep: "Donald Trump" },
  2024: { dem: "Kamala Harris", rep: "Donald Trump" },
};

// Determines tie-break order when more than one race type shares a year (e.g. 2024
// President + 2024 Senate), matching the type order used in the Counties map toggle.
// "Senate Special" sits right after "Senate" so a same-year regular+special pair (e.g.
// GA 2020) sorts predictably instead of the special row jumping ahead of President/
// Governor (RACE_TYPE_ORDER.indexOf returns -1 for any unlisted string, which sorts first).
const RACE_TYPE_ORDER = ["President", "Governor", "Senate", "Senate Special", "House"];

export function getAreaLabel(abbr: string): string {
  if (abbr === "LA") return "Parish";
  if (abbr === "AK") return "Borough";
  return "County";
}

// A county's House number is the SUM of every congressional district touching it (see
// lib/countyHouseData.ts), and which district(s) those are can change year to year via
// redistricting - so this is computed per year, not once for the county as a whole.
function formatDistrictLabel(stateAbbr: string, districts: number[]): string | undefined {
  if (districts.length === 0) return undefined;
  return joinLabels(districts.map((d) => `${stateAbbr}-${String(d).padStart(2, "0")}`));
}

function joinLabels(labels: string[]): string {
  if (labels.length === 1) return labels[0];
  if (labels.length === 2) return `${labels[0]} & ${labels[1]}`;
  return `${labels.slice(0, -1).join(", ")} & ${labels[labels.length - 1]}`;
}

function senateSeatHref(
  stateAbbr: string,
  year: number,
  demCandidate: string | undefined,
  repCandidate: string | undefined,
  isSpecial: boolean,
): string {
  const seats = [
    ...senateData
      .filter((seat) => seat.id.replace(/-2$/, "") === stateAbbr)
      .map((seat) => ({ href: `/senate/${seat.id.toLowerCase().replace(/-2$/, "2")}`, pastResults: seat.pastResults ?? [] })),
    ...senateNoElection
      .filter((seat) => seat.abbr === stateAbbr)
      .map((seat) => ({ href: `/senate/${seat.abbr.toLowerCase()}`, pastResults: seat.pastResults ?? [] })),
    ...senateHoldovers
      .filter((seat) => seat.abbr === stateAbbr)
      .map((seat) => ({ href: `/senate/${seat.abbr.toLowerCase()}2`, pastResults: seat.pastResults ?? [] })),
  ];

  const candidateMatch = seats.find((seat) => seat.pastResults.some((result) =>
    result.year === year &&
    result.demCandidate === demCandidate &&
    result.repCandidate === repCandidate &&
    (result.electionType?.toLowerCase().includes("special") ?? false) === isSpecial
  ));
  if (candidateMatch) return pastElectionHref("senate", candidateMatch.href.split("/").pop() ?? "", year) ?? candidateMatch.href;

  // Regular Senate classes recur every six years. This covers older county rows
  // that predate the history currently displayed on the corresponding seat page.
  const seatClass = year % 6 === 2 ? 1 : year % 6 === 4 ? 2 : 3;
  const classHref = seats.find((seat) => seat.pastResults.some((result) => result.seatClass === seatClass))?.href
    ?? `/senate/${stateAbbr.toLowerCase()}`;
  return pastElectionHref("senate", classHref.split("/").pop() ?? "", year) ?? classHref;
}

/** The county's own result in every tracked state office below governor (attorney general, secretary
 *  of state…), newest first, then in ballot order. A race with one candidate is left out, as on the
 *  House pages' State Offices tab. */
function stateOfficeResults(fips: string, stateAbbr: string): DetailPastResult[] {
  return statewideSeats()
    .filter((seat) => seat.stateAbbr === stateAbbr)
    .sort((a, b) => a.order - b.order || a.label.localeCompare(b.label, "en", { numeric: true }))
    .flatMap((seat) => seat.races.flatMap((race): DetailPastResult[] => {
      const r = race.result;
      const county = statewideCounties(race.raceId).get(fips);
      if (!county || !r.demCandidate || !r.repCandidate) return [];
      // Swing against the seat's previous regular election, when both were a Democrat against a Republican.
      const prev = race.special ? undefined : seat.races.filter((x) => !x.special && x.year < race.year).sort((a, b) => b.year - a.year)[0];
      const twoParty = (x: typeof race) => !!x.result.demCandidate && !!x.result.repCandidate && !x.result.demParty && !x.result.repParty;
      const before = prev && twoParty(prev) && twoParty(race) ? statewideCounties(prev.raceId).get(fips) : undefined;
      return [{
        year: race.year,
        demPct: county.demPct,
        repPct: county.repPct,
        demVotes: county.demVotes,
        repVotes: county.repVotes,
        demCandidate: r.demCandidate,
        repCandidate: r.repCandidate,
        demParty: r.demParty,
        repParty: r.repParty,
        demIncumbent: r.demIncumbent,
        repIncumbent: r.repIncumbent,
        electionType: `${seat.label}${race.special ? " Special" : ""}`,
        electionHref: statewideHref(seat.seatId, race.year),
        swing: before ? parseFloat((county.margin - before.margin).toFixed(1)) : null,
      }];
    }))
    .sort((a, b) => b.year - a.year);
}

/** "How X compares": the county's TPL, its state's, the median state's and every county in the state. */
// The state's figures are the same for each of its counties: computed once per state per process.
const stateCompare = new Map<string, Omit<CountyCompareData, "countyTpl">>();
function countyCompare(fips: string, stateAbbr: string, stateName: string): CountyCompareData | null {
  const calc = calculateCountyModel(fips);
  if (!calc || calc.races.every((r) => r.NM == null)) return null;
  let st = stateCompare.get(stateAbbr);
  if (!st) {
    const peers = Object.entries(countyTplForState(stateAbbr))
      .filter((e): e is [string, number] => e[1] != null)
      .map(([f, tpl]) => ({ fips: f, tpl, name: countyPresidentialData[f]?.countyName ?? f }))
      .sort((a, b) => a.tpl - b.tpl);
    st = { stateTpl: calculateStateTpl(stateAbbr, stateName), nationalTpl: getMedianStateTpl(), peers };
    stateCompare.set(stateAbbr, st);
  }
  return { countyTpl: calc.tpl, ...st };
}

/** The county page's payload, or null for a FIPS with no county on file. */
export function buildCountyPayload(fips: string): CountyPagePayload | null {
  const county = countyPresidentialData[fips];
  if (!county) return null;
  const stateName = FIPS_TO_STATE[fips.slice(0, 2)]?.name ?? county.state;
  const areaLabel = getAreaLabel(county.state);
  // Each person under their standard name (lib/standard/names.ts); the row keeps the spelling on file for its link.
  const shown = (r: DetailPastResult): DetailPastResult => {
    const d = shownCandidate(r.demCandidate, county.state), rp = shownCandidate(r.repCandidate, county.state);
    return d === r.demCandidate && rp === r.repCandidate ? r : { ...r, ...(d !== r.demCandidate ? { demShown: d } : {}), ...(rp !== r.repCandidate ? { repShown: rp } : {}) };
  };


  const presidentResults: DetailPastResult[] = YEARS
    .filter((y) => county.years[y])
    .map((y) => {
      const r = county.years[y]!;
      const candidates = PRESIDENTIAL_CANDIDATES[y];
      return {
        year: y,
        demPct: r.demPct,
        repPct: r.repPct,
        demVotes: r.demVotes,
        repVotes: r.repVotes,
        demCandidate: candidates.dem,
        repCandidate: candidates.rep,
        electionType: "President",
        electionHref: pastElectionHref("president", county.state.toLowerCase(), y) ?? `/states/${county.state.toLowerCase()}`,
      };
    });

  const senateCounty = countySenateData[fips];
  const senateResults: DetailPastResult[] = senateCounty
    ? Object.entries(senateCounty.years)
        .filter(([, r]) => r)
        .map(([y, r]) => {
          const year = Number(y);
          const candidates = senateCandidatesByYear[county.state]?.[year];
          return {
            year,
            demPct: r!.demPct,
            repPct: r!.repPct,
            demVotes: r!.demVotes,
            repVotes: r!.repVotes,
            demCandidate: candidates?.dem,
            repCandidate: candidates?.rep,
            electionType: "Senate",
            electionHref: senateSeatHref(county.state, year, candidates?.dem, candidates?.rep, false),
          };
        })
    : [];

  // A state can hold a SEPARATE special Senate election the same year as its regular one
  // (e.g. GA 2020, MN/MS 2018, OK 2022, NE 2024) - specialYears/specialSenateCandidatesByYear
  // are the sibling structures countySenateData.ts/senateCandidatesByYear.ts keep for that
  // second race (see [[project_county_election_scrape]] memory). electionType "Senate
  // Special" matches the convention PastElectionResultsSection already understands
  // (badges it, excludes it from swing calc) for the live /senate/[id] pages.
  const specialSenateResults: DetailPastResult[] = senateCounty
    ? Object.entries(senateCounty.specialYears)
        .filter(([, r]) => r)
        .map(([y, r]) => {
          const year = Number(y);
          const candidates = specialSenateCandidatesByYear[county.state]?.[year];
          return {
            year,
            demPct: r!.demPct,
            repPct: r!.repPct,
            demVotes: r!.demVotes,
            repVotes: r!.repVotes,
            demCandidate: candidates?.dem,
            repCandidate: candidates?.rep,
            electionType: "Senate Special",
            electionHref: senateSeatHref(county.state, year, candidates?.dem, candidates?.rep, true),
          };
        })
    : [];

  const governorCounty = countyGovernorData[fips];
  const governorResults: DetailPastResult[] = governorCounty
    ? Object.entries(governorCounty.years)
        .filter(([, r]) => r)
        .map(([y, r]) => {
          const year = Number(y);
          const candidates = governorCandidatesByYear[county.state]?.[year];
          return {
            year,
            demPct: r!.demPct,
            repPct: r!.repPct,
            demVotes: r!.demVotes,
            repVotes: r!.repVotes,
            demCandidate: candidates?.dem,
            repCandidate: candidates?.rep,
            electionType: "Governor",
            electionHref: pastElectionHref("governor", county.state.toLowerCase(), year) ?? `/governor/${county.state.toLowerCase()}`,
          };
        })
    : [];

  const houseCounty = countyHouseData[fips];
  const houseResults: DetailPastResult[] = houseCounty
    ? Object.entries(houseCounty.years)
        .filter(([, r]) => r)
        .map(([y, r]) => {
          const year = Number(y);
          const votesKnown = r!.votesKnown !== false;
          const soleDistrict = r!.districts.length === 1 ? r!.districts[0] : null;
          const districtId = soleDistrict == null
            ? null
            : `${county.state}-${String(soleDistrict).padStart(2, "0")}`;
          return {
            year,
            demPct: r!.demPct,
            repPct: r!.repPct,
            demVotes: votesKnown ? r!.demVotes : undefined,
            repVotes: votesKnown ? r!.repVotes : undefined,
            electionType: "House",
            // The election's own page when it has one, even for a district that no longer exists.
            electionHref: districtId == null
              ? undefined
              : pastElectionHref("house", districtId.toLowerCase(), year)
                ?? (houseData.some((race) => race.name === districtId) ? `/house/${districtId.toLowerCase()}` : undefined),
            note: r!.samePartyNote ?? (votesKnown ? undefined : "Uncontested race - no vote count is available for this county."),
            districtLabel: formatDistrictLabel(county.state, r!.districts),
          };
        })
    : [];

  // 2026: the saved results the race pages show (lib/raceResults2026.ts), until 2026 is merged into
  // the historical county files. Senate and governor are shares of every vote, like the race
  // pages; House is the two-party split of every district piece in the county, like the past
  // House rows above, so its swing compares like with like.
  const races2026 = countyRaces2026(fips);
  const statewide2026: DetailPastResult[] = races2026
    .filter((r) => r.office !== "house")
    .map((r) => ({
      year: 2026,
      demPct: (r.demVotes / r.total) * 100,
      repPct: (r.repVotes / r.total) * 100,
      demVotes: r.demVotes,
      repVotes: r.repVotes,
      demCandidate: r.demName,
      repCandidate: r.repName,
      demParty: r.demParty,
      repParty: r.repParty,
      electionType: r.office === "governor" ? "Governor" : r.special ? "Senate Special" : "Senate",
      electionHref: r.office === "governor"
        ? pastElectionHref("governor", r.raceId.toLowerCase(), 2026) ?? `/governor/${r.raceId.toLowerCase()}`
        : pastElectionHref("senate", r.raceId.toLowerCase().replace(/-2$/, "2"), 2026) ?? `/senate/${r.raceId.toLowerCase().replace(/-2$/, "2")}`,
    }));
  const housePieces = races2026.filter((r) => r.office === "house").sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
  const house2026: DetailPastResult[] = [];
  if (housePieces.length > 0) {
    const d = housePieces.reduce((a, r) => a + r.partyD, 0), rep = housePieces.reduce((a, r) => a + r.partyR, 0);
    const sole = housePieces.length === 1 ? housePieces[0] : null;
    const odd = housePieces.filter((r) => r.contest !== "contested");
    if (d + rep > 0) {
      house2026.push({
        year: 2026,
        demPct: (d / (d + rep)) * 100,
        repPct: (rep / (d + rep)) * 100,
        demVotes: d,
        repVotes: rep,
        // One contested district: its candidates by name; several, or an odd contest, the parties.
        ...(sole && sole.contest === "contested"
          ? { demCandidate: sole.demName, repCandidate: sole.repName, demParty: sole.demParty, repParty: sole.repParty }
          : {}),
        electionType: "House",
        electionHref: sole
          ? pastElectionHref("house", sole.label.toLowerCase(), 2026) ?? (houseData.some((race) => race.name === sole.label) ? `/house/${sole.label.toLowerCase()}` : undefined)
          : undefined,
        districtLabel: joinLabels(housePieces.map((r) => r.label)),
        note: odd.length > 0
          ? `${joinLabels(odd.map((r) => r.label))} had ${odd.length === 1 ? "an " : ""}${odd.some((r) => r.contest.startsWith("uncontested")) ? "uncontested or single-party" : "single-party"} general election${odd.length === 1 ? "" : "s"}; the split counts every candidate by party.`
          : undefined,
      });
    }
  }

  const merged: DetailPastResult[] = [...presidentResults, ...governorResults, ...senateResults, ...specialSenateResults, ...houseResults, ...statewide2026, ...house2026].sort(
    (a, b) =>
      b.year - a.year ||
      RACE_TYPE_ORDER.indexOf(a.electionType!) - RACE_TYPE_ORDER.indexOf(b.electionType!)
  );

  // Swing compares each race to the most recent prior result of the *same* race type -
  // computed here (rather than left to PastElectionResultsSection's built-in swingCycleYears
  // auto-calc) because that calc assumes one fixed cycle length and a single race type; with
  // President (4-year) and Senate (6-year) rows interleaved, a naive year-cycle match would
  // wrongly diff a Senate result against a President result from 4 years earlier.
  const results: DetailPastResult[] = merged.map((res) => {
    const prev = merged
      .filter((r) => r.electionType === res.electionType && r.year < res.year)
      .sort((a, b) => b.year - a.year)[0];
    const swing = prev ? parseFloat(((prev.demPct - prev.repPct) - (res.demPct - res.repPct)).toFixed(1)) : null;
    return { ...shown(res), swing };
  });

  // TPL aggregation covers 2016–2026 incl. odd years (a county's 2026 rows come from the overlay, lib/tpl2026Inputs.ts) (see G.YEARS / G.YEAR_WEIGHTS in
  // data/tplModelData.ts, which calculateCountyModel already keys off) — only the Past
  // Race Results ledger above reaches back to 2008.
  const calc = calculateCountyModel(fips);
  const trend = countyLeanTrend(fips);
  const hasCountyData = !!calc && calc.races.some((r) => r.NM != null);
  const tpl = hasCountyData ? calc!.tpl : null;

  const sortedResults = results.slice().sort((a, b) => b.year - a.year);
  const latestHouse = sortedResults.find((r) => r.electionType === "House" && r.districtLabel);
  const districtCount = latestHouse?.districtLabel
    ? latestHouse.districtLabel.split(/,|&/).filter((s) => s.trim().length > 0).length
    : null;

  const knownYearAggs = hasCountyData
    ? calc!.yearAggregations.filter((agg) => agg.racesPresent.length > 0).sort((a, b) => a.year - b.year)
    : [];
  const swing =
    knownYearAggs.length >= 2
      ? parseFloat((knownYearAggs[knownYearAggs.length - 1].WRS - knownYearAggs[knownYearAggs.length - 2].WRS).toFixed(1))
      : null;
  const swingFromYear = knownYearAggs.length >= 2 ? knownYearAggs[knownYearAggs.length - 2].year : null;

  const soleDistrictHref = latestHouse?.districtLabel && districtCount === 1 && houseData.some((r) => r.name === latestHouse.districtLabel)
    ? `/house/${latestHouse.districtLabel.toLowerCase()}`
    : null;
  // FIPS and the swing first: both are short. The districts come last and may wrap, since a large
  // county's list (Cook: eleven districts) is wider than the page. Its hyphens are non-breaking, so
  // the list breaks between districts and never inside "IL-06".
  const facts = [
    { label: "FIPS", value: fips },
    ...(swing != null && swingFromYear != null
      ? [{
          label: `Swing Since ${swingFromYear}`,
          value: swing === 0 ? "EVEN" : `${swing > 0 ? "R" : "D"}+${Math.abs(swing).toFixed(1)}`,
          color: swing === 0 ? undefined : swing > 0 ? "var(--party-rep)" : "var(--party-dem)",
        }]
      : []),
    ...(latestHouse?.districtLabel
      ? [{ label: `District${districtCount !== 1 ? "s" : ""}`, value: latestHouse.districtLabel.replace(/-/g, "\u2011"), href: soleDistrictHref, wrap: true }]
      : []),
  ];
  const demographics = countyDemographics[fips];
  const turnout = countyTurnoutHistory(fips);

  return {
    fips, stateAbbr: county.state, stateName, countyName: county.countyName, areaLabel,
    results, stateOffices: stateOfficeResults(fips, county.state).map(shown), tpl, trendLast: trend ? trend.last : null, facts,
    description: countyDescription(fips) ?? null,
    demographics: demographics ?? null,
    turnout,
    compare: hasCountyData ? countyCompare(fips, county.state, stateName) : null,
    tplSlice: countyModelSlice(fips, `${county.countyName} ${areaLabel}`),
  };
}

/** Every county with a page. */
export const allCountyFips = (): string[] => Object.keys(countyPresidentialData);
