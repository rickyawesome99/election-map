import "server-only";
import { stateLegComposition } from "@/data/stateLegComposition";
import { officeholders } from "@/data/officeholders";
import { stateLegDistricts, type Chamber } from "@/data/stateLegDistricts";
import { vacatedParties } from "@/lib/stateLegSpecials2026";
import { chamberResults2026, districtResults2026 } from "@/lib/stateLegResults2026";
import type { LegChamberResult, LegSeats } from "@/lib/postElectionTypes";
import { personKey } from "@/lib/stateLegAtlas";

// The state legislative seats behind the post-election analysis (/overview), from the official 2026 results in
// the standard through lib/stateLegResults2026.ts (the same races, winners, seats not up and flips the
// legislature pages show). Nothing here reads the saved AP snapshot. A chamber with only specials on the ballot
// counts as having no 2026 election and shows its pre-election seats.
//
// A flip is a seat won by a party other than the one that held it (data/stateLegDistricts.ts, or the party of
// the member who left, for a seat a special is filling). A re-elected incumbent holds the seat whatever label
// the count gives them, a single-seat race's incumbent on the ballot says who held it, and a seat with no
// known holder never counts as a flip. A special for the rest of a term whose seat is also on the regular
// ballot is one seat, counted once (the regular race).

export type StateLegSnapshot = { asOf: number; byState: Record<string, LegChamberResult[]> };

const empty = (): LegSeats => ({ dem: 0, rep: 0, oth: 0 });
const KEY = { D: "dem", R: "rep", I: "oth" } as const;
type Bucket = keyof LegSeats;
const bucket = (party: string): Bucket => (party === "D" ? "dem" : party === "R" ? "rep" : "oth");

/** Seats vacant in our incumbent data, by the party that last won them (data/stateLegResults.ts). */
const VACANT_SEAT_PRIOR: Record<string, Bucket> = {
  "FL-house-113": "rep", "GA-senate-12": "dem", "GA-senate-7": "dem", "GA-house-177": "dem", "MA-house-17th Middlesex": "dem", "MA-house-1st Franklin": "dem",
  "MO-senate-10": "rep", "MO-house-110": "rep", "MO-house-114": "rep", "MO-house-149": "rep", "MO-house-160": "rep", "MO-house-95": "rep", "OK-house-99": "dem",
};

/** Chambers no party ran going into 2026, though one had more seats: Alaska's bipartisan coalitions and Minnesota's tied House (67-67, one seat vacant in our count). */
const NO_PRIOR_CONTROL = new Set(["AK-house", "AK-senate", "MN-house"]);

export function readStateLegSnapshot(): StateLegSnapshot {
  let asOf = 0;
  const byState: Record<string, LegChamberResult[]> = {};
  for (const [state, list] of Object.entries(stateLegComposition)) {
    const incumbentGovernor = officeholders[state]?.governor.party ?? "";
    byState[state] = (["house", "senate"] as Chamber[]).flatMap((chamber): LegChamberResult[] => {
      const now = list[chamber];
      if (!now) return [];
      const priorControl = NO_PRIOR_CONTROL.has(`${state}-${chamber}`) ? null : now.dem > now.rep ? "D" : now.rep > now.dem ? "R" : null;
      const result = chamberResults2026(state, chamber);
      if (!result) {
        return [{ chamber, total: now.total, up: 0, calledSeats: 0, noElection: true, seats: { dem: now.dem, rep: now.rep, oth: now.oth }, leading: empty(), flipped: empty(), net: empty(), incumbentGovernor, priorControl }];
      }
      asOf = Math.max(asOf, Date.parse(result.asOf) || 0);
      const leading = empty(), flipped = empty(), net = empty();
      const specials = new Map([...vacatedParties()].map(([k, party]) => [k, bucket(party)]));
      let up = 0, calledSeats = 0;
      for (const [key, d] of districtResults2026(state, chamber)) {
        const district = (stateLegDistricts[state]?.[chamber] ?? []).find((x) => x.number === key);
        const regular = d.races.some((r) => !r.special);
        let prior: Bucket[] | null = null;
        for (const r of d.races) {
          // the special is the regular race's own seat unless the district has more seats than are up (West Virginia's pairs)
          if (r.special && regular && (district?.seats ?? district?.incumbents?.length ?? 1) <= d.races.filter((x) => !x.special).reduce((n, x) => n + x.seats, 0)) continue;
          up += r.seats;
          for (const p of ["D", "R", "I"] as const) {
            if (r.called) calledSeats += r.winners[p];
            else leading[KEY[p]] += r.winners[p];
          }
          if (!r.called) continue;
          if (!prior) {
            const members = (district?.incumbents ?? []).filter((i) => r.special || (i.nextElection ?? district?.nextElection) === 2026);
            const vacated = specials.get(`${state}-${chamber}-${key}`);
            prior = r.special && vacated ? [vacated] : members.length ? members.map((i) => bucket(i.party)) : vacated ? [vacated] : [];
            const vacant = VACANT_SEAT_PRIOR[`${state}-${chamber}-${key}`];
            if (!prior.length && vacant) prior.push(vacant);
          }
          // The seat's own member: a candidate marked incumbent who sits in this district on our list (a member
          // who moved over from another district holds nothing here); where the list has nobody, the mark alone.
          const sitting = new Set((district?.incumbents ?? []).map((i) => personKey(i.name)));
          const holds = (c: { name: string; incumbent?: boolean }) => !!c.incumbent && (sitting.size === 0 || sitting.has(personKey(c.name)));
          const onBallot = r.candidates.filter(holds);
          // A single-seat race's incumbent says who holds it, whatever our data has for the seat.
          if (r.seats === 1 && onBallot.length === 1) {
            const at = prior.indexOf(bucket(onBallot[0].party));
            if (at >= 0) prior.splice(at, 1);
            else prior.shift();
            prior.unshift(bucket(onBallot[0].party));
          }
          // Incumbents first: they hold their seats, so the rest are measured against who's left.
          for (const w of r.candidates.filter((c) => c.winner).sort((x, y) => Number(holds(y)) - Number(holds(x)))) {
            const to = bucket(w.party);
            const at = prior.indexOf(to);
            if (holds(w)) { prior.splice(at >= 0 ? at : 0, 1); continue; }
            if (at >= 0) { prior.splice(at, 1); continue; }
            const from = prior.shift();
            if (!from) continue;
            flipped[to]++;
            net[to]++;
            net[from]--;
          }
        }
      }
      return [{
        chamber, total: now.total, up, calledSeats, noElection: false,
        seats: { dem: result.seats.dem - leading.dem, rep: result.seats.rep - leading.rep, oth: result.seats.oth - leading.oth },
        leading, flipped, net, incumbentGovernor, priorControl,
      }];
    });
  }
  return { asOf, byState };
}
