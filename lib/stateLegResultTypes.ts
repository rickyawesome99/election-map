// Per-district state legislative ELECTION results: the legislative race itself, not the
// presidential vote inside the district. The data is in data/standard/ (races and totals);
// lib/stateLegResults.ts hands it out in this shape.
//
// A chamber-year that has not been sourced is absent, and one that is present can still be
// incomplete. The Klarner years (2016-2022) list every district and mark the ones with no published
// count `noCount: true` with null votes; the MEDSL year (2024) and the Louisiana file leave such a
// district out. Either way the chamber sum sits below statewide turnout in states that declare
// unopposed candidates elected. /audit/state-leg-results reports both cases.

export type StateLegDistrictResult = {
  /**
   * Votes cast, or NULL where the district held the seat but no count was ever published.
   * Oklahoma, Florida, Texas and Hawaii declare an unopposed candidate elected without
   * printing the race, so no ballot is cast for that office in that district - null, not
   * zero, which would assert a real 0-0 result. Indiana prints unopposed races and so has a
   * count for every district. Always check `noCount` (or a null) before dividing.
   */
  demVotes: number | null;
  repVotes: number | null;
  othVotes: number | null;
  totalVotes: number | null;
  /** True when no vote count exists for this district; all four vote fields are then null. */
  noCount?: boolean;
  /** True when every contest in this district had a single candidate. */
  uncontested?: boolean;
  /**
   * Who was on the ballot, votes descending. Two sources name people: Klarner's candidate-level
   * SLERS file for 2016-2022 (scripts/build-state-leg-candidates-from-klarner.py - names,
   * incumbency and winners) and MEDSL's precinct returns for 2024 (scripts/build-state-leg-
   * candidates-from-medsl.py - names only). The hand-entered odd-year and gap files (LA/MS/NJ/
   * NM/NY/NH/VT/Wikipedia) were transcribed as party columns and are being named in a separate
   * pass. Absent means "this source did not name anyone", never "nobody ran" - so render the
   * party vote bars whenever this is missing rather than treating it as an empty field.
   *
   * Entries' votes sum EXACTLY to demVotes + repVotes + othVotes (both scripts drop any
   * district where they do not), write-in and scattering lines included as their own entry.
   * `votes` is null only in a `noCount` district, where the names are known but the state
   * printed no tally. `incumbent` and `winner` are set where the source carries them (Klarner
   * years); where absent the winner is not marked, and the top entry is not always one:
   * Idaho's SEAT A/B and Washington's POS. 1/2 are separate races merged into one district
   * (`post` tells them apart where known), and multi-member districts elect several people.
   */
  candidates?: { name: string; party: "D" | "R" | "O"; votes: number | null; incumbent?: boolean; winner?: boolean; post?: string; /** the person's id in data/standard/candidates.csv */ id?: string; /** not set since names are the standard's (2026-12-23) */ shown?: string }[];
};

export type StateLegChamberResults = {
  /**
   * Where these district figures came from. Compared against the statewide row's source in
   * data-entry/state_leg.csv by the audit page: when the two match, the aggregate-vs-statewide
   * check is comparing a source to itself and proves plumbing rather than accuracy.
   */
  source: string;
  note?: string;
  /** District key matches StateLegDistrict.number, e.g. "12", "12A". */
  districts: Record<string, StateLegDistrictResult>;
};
