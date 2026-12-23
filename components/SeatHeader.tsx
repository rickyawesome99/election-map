import { rowMargin } from "@/lib/rowMargin";
import Link from "next/link";
import type { ReactNode } from "react";
import CandidateLink from "@/components/CandidateLink";
import { PARTY_COLOR, PARTY_NAME, SERIF, SeatFact, SeatHolder, type Party } from "@/components/SeatSummary";
import { OfficePill, StatePill } from "@/components/RaceHeroPills";
import { titleSize } from "@/components/RaceHero";
import type { PastResult } from "@/data/forecastData";
import type { RaceResult2026 } from "@/lib/raceResults2026";
import { PAGE_CONTAINER, heroTint } from "@/lib/pageLayout";

// The top of a House, Senate seat or governor page: the heading (with the district locator map on
// House pages), the demographics, then who holds the office. A Senate page puts seat tabs above the holder: the heading and demographics are the
// same on both of a state's seat pages, the tabs switch between the pages (/senate/sd,
// /senate/sd2), and everything below them belongs to the chosen seat.

/** An office's holder, latest election and next one. */
export type SeatInfo = {
  /** Null when the office is vacant. */
  incumbent: string | null;
  party: Party | null;
  photo: string | null;
  /** The latest election: who won it and by how much. */
  last: { year: number; special: boolean; winner: string; party: Party; margin: string } | null;
  nextElection: number | null;
  /** The last fact in the row: a Senate seat's class, a governor's term length. */
  extra: { label: string; value: string } | null;
};
export type SeatCard = SeatInfo & { seat: 1 | 2; href: string };

/** An office's latest election, with the winner under their own party label. `counted` is the 2026
 *  count when that is the latest race: its margin over the runner-up, so this and the page's 2026
 *  Election section always agree. */
export function lastElection(results: PastResult[] | undefined, counted?: RaceResult2026 | null): SeatInfo["last"] {
  const r = [...(results ?? [])].sort((a, b) => b.year - a.year)[0];
  if (!r) return null;
  const demWon = r.demPct > r.repPct;
  const winner = demWon ? r.demShown ?? r.demCandidate : r.repShown ?? r.repCandidate;
  const loser = demWon ? r.repShown ?? r.repCandidate : r.demShown ?? r.demCandidate;
  if (!winner) return null;
  const demParty = r.demParty ?? "D", repParty = r.repParty ?? "R";
  const party = demWon ? demParty : repParty;
  // From the votes where they are on file: subtracting rounded shares can be a tenth off.
  const [a, b] = r.year === 2026 && counted && counted.total > 0 ? counted.candidates : [];
  const points = a && b && counted ? ((a.votes - b.votes) / counted.total) * 100
    : Math.abs(rowMargin(r));
  if (!loser && !b) return { year: r.year, special: /special/i.test(r.electionType ?? ""), winner, party, margin: "unopposed" };
  // Two finalists of one party: the points alone, since the winner is already named.
  return { year: r.year, special: /special/i.test(r.electionType ?? ""), winner, party, margin: `${demParty === repParty ? "" : party}+${points.toFixed(1)}` };
}

/** One seat in the switch: its number and party, with the chosen one's ink line on the shared rule. */
function SeatTab({ card, on }: { card: SeatCard; on: boolean }) {
  return (
    // The switch should feel in place: scroll position is kept, the other seat is prefetched, and
    // data-no-placeholder keeps AppShell's loading outline from covering the page.
    <Link
      href={card.href}
      prefetch={on ? false : null}
      scroll={false}
      data-no-placeholder
      aria-current={on ? "page" : undefined}
      className={`-mb-px flex items-baseline gap-2 whitespace-nowrap border-b-[3px] pb-2 ${on ? "border-[var(--app-text-primary)]" : "border-transparent hover:border-[var(--app-text-very-muted)]"}`}
    >
      <span className="text-[1.2rem]" style={{ ...SERIF, lineHeight: 1.2 }}>Seat {card.seat}</span>
      <span className="text-[13px] font-semibold" style={{ color: card.party ? PARTY_COLOR[card.party] : "var(--app-text-muted)" }}>{card.party ? PARTY_NAME[card.party] : "Vacant"}</span>
    </Link>
  );
}

/** Who holds the office, its latest winner and when it is next up. */
function SeatSummary({ card, state, className }: { card: SeatInfo; state: string; className: string }) {
  return (
    <div className={className}>
      <SeatHolder
        name={card.incumbent ? <CandidateLink name={card.incumbent} state={state} className="hover:underline">{card.incumbent}</CandidateLink> : "Vacant"}
        party={card.party}
        photo={card.photo}
      />
      <div className="mt-4 flex flex-wrap gap-x-10 gap-y-3">
        {card.last && (
          <SeatFact label={`${card.last.year}${card.last.special ? " special" : ""} winner`}>
            {card.last.winner} <span className="whitespace-nowrap" style={{ color: PARTY_COLOR[card.last.party] }}>{card.last.margin}</span>
          </SeatFact>
        )}
        {card.nextElection != null && <SeatFact label="Next election">{card.nextElection}</SeatFact>}
        {card.extra && <SeatFact label={card.extra.label}>{card.extra.value}</SeatFact>}
      </div>
    </div>
  );
}

const OFFICE_TITLE = {
  // emPerChar: the office's widest title's Georgia-bold width per character (see titleSize).
  senate: { name: "U.S. Senate", emPerChar: 0.58 },
  governor: { name: "Governor", emPerChar: 0.62 },
} as const;

export default function SeatHeader({ office, state, abbr, district, tint, rail, map, demographics, info, tabs }: {
  office: "house" | keyof typeof OFFICE_TITLE;
  state: string;
  abbr: string;
  /** House: the district's name ("NE-02"), which is the page's title. */
  district?: string;
  /** The color the header fades from. */
  tint: string;
  rail: ReactNode;
  /** House: the locator map, at the right end of the title line. */
  map?: ReactNode;
  demographics: ReactNode;
  info: SeatInfo | undefined;
  /** Senate: the state's two seats, and which one `info` is. */
  tabs?: { cards: SeatCard[]; current: 1 | 2 };
}) {
  const title = office === "house" ? district ?? state : `${state} ${OFFICE_TITLE[office].name}`;
  // A district's name is short enough for the full size; a statewide title is sized to fit one line.
  const fontSize = office === "house" ? titleSize() : titleSize({ chars: title.length, emPerChar: OFFICE_TITLE[office].emPerChar, reservePx: 0 });
  return (
    <div style={{ background: heroTint(tint) }}>
      <div className={`${PAGE_CONTAINER} pt-6 pb-7`}>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex items-center gap-2 flex-wrap">
            <StatePill name={state} abbr={abbr} />
            <OfficePill office={office} />
          </div>
          <div className="hidden sm:block">{rail}</div>
        </div>
        <div className="mt-2 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className={office === "house" ? "whitespace-nowrap" : undefined} style={{ fontFamily: "var(--font-serif)", fontSize, fontWeight: 700, lineHeight: 0.95, letterSpacing: "-0.02em", textWrap: office === "house" ? undefined : "balance", color: "var(--app-text-primary)" }}>
              {title}
            </h1>
            <div className="mt-3 sm:hidden">{rail}</div>
          </div>
          {map && <div className="mt-1.5 w-24 shrink-0 sm:-mb-6 sm:w-44">{map}</div>}
        </div>
        {demographics}
        {tabs && (
          <nav aria-label={`${state} Senate seats`} className="mt-7 flex gap-7" style={{ borderBottom: "1px solid var(--app-border)" }}>
            {tabs.cards.map((c) => <SeatTab key={c.seat} card={c} on={c.seat === tabs.current} />)}
          </nav>
        )}
        {info && <SeatSummary card={info} state={state} className={tabs ? "mt-5" : "mt-7"} />}
      </div>
    </div>
  );
}
