"use client";

import { useEffect, useRef, useState } from "react";
import type { HouseDelegationEntry, StateLegEntry } from "@/data/forecastData";
import type { Chamber } from "@/data/stateLegDistricts";
import type { UpcomingChamber } from "@/lib/stateLegUpcoming";
import { MajorityPill, majorityStatus } from "./StateLegAboutSection";
import { FIG, HeadToHead, partyVar, ResultRowFrame, RowEyebrow, RowMargin, RowNet, RowYear, Side, type SeatGain } from "./ResultRowKit";

type CompositionEntry = StateLegEntry | HouseDelegationEntry;
/** Verified size of the chamber on screen, and the seats a veto override takes in it. */
type MajorityInfo = { totalSeats?: number; supermajoritySeats?: number };
/** The vote margin's size, from the votes where they are on file: the stored percentages are rounded to a
 *  tenth, and their difference can print a tenth off the chamber header's margin. */
function voteMargin(e: CompositionEntry): number | null {
  if ("totalVotes" in e && e.totalVotes && e.demVotes != null && e.repVotes != null) return (Math.abs(e.repVotes - e.demVotes) / e.totalVotes) * 100;
  return e.demPct != null && e.repPct != null ? Math.abs(e.demPct - e.repPct) : null;
}
type CompositionTab = "us-house" | "state-house" | "state-senate" | "state-legislature";

// The veto-override threshold is carried for the chamber's current size. A past cycle is held to
// the same share of whatever the chamber's size was that year — identical arithmetic whenever the
// size never moved, which is the usual case.
function supermajorityFor(totalSeats: number, info: MajorityInfo): number | null {
  if (info.supermajoritySeats == null) return null;
  if (info.totalSeats == null || info.totalSeats === totalSeats) return info.supermajoritySeats;
  return Math.ceil((info.supermajoritySeats / info.totalSeats) * totalSeats);
}

/**
 * Seats netted since the chamber last went to the polls — the change in composition against the
 * previous cycle on the card list, not against the last time this class of seats was up. A
 * chamber that neither party moved gets nothing at all.
 */
function netChange(entry: CompositionEntry, prev: CompositionEntry | undefined): { party: "D" | "R"; seats: number } | null {
  if (!prev) return null;
  if (entry.demSeats == null || entry.repSeats == null || prev.demSeats == null || prev.repSeats == null) return null;
  const demNet = entry.demSeats - prev.demSeats;
  const repNet = entry.repSeats - prev.repSeats;
  // Normally mirror images. They diverge only where the chamber changed size or an independent
  // seat flipped, and there the bigger gain is the one worth naming.
  if (demNet > repNet && demNet > 0) return { party: "D", seats: demNet };
  if (repNet > demNet && repNet > 0) return { party: "R", seats: repNet };
  return null;
}

/**
 * The rows' version of netChange, with independent and third-party seats as a third side: every
 * side that gained, biggest first. A move between the two parties reads "net seats" as before; one
 * to or from the independent group ("I") says where the seats came from ("from I", "from D"), so a
 * seat going independent is never a silent loss.
 */
function seatMoves(entry: CompositionEntry, prev: CompositionEntry | undefined): { gains: SeatGain[]; caption: string } | null {
  if (!prev) return null;
  if (entry.demSeats == null || entry.repSeats == null || prev.demSeats == null || prev.repSeats == null) return null;
  const oth = (e: CompositionEntry) => ("othSeats" in e ? e.othSeats ?? 0 : 0);
  const deltas: SeatGain[] = [
    { party: "D", seats: entry.demSeats - prev.demSeats },
    { party: "R", seats: entry.repSeats - prev.repSeats },
    { party: "O", seats: oth(entry) - oth(prev) },
  ];
  const gains = deltas.filter((d) => d.seats > 0).sort((a, b) => b.seats - a.seats);
  if (gains.length === 0) return null;
  const losers = deltas.filter((d) => d.seats < 0).map((d) => d.party);
  const involvesOther = gains.some((g) => g.party === "O") || losers.includes("O");
  // No loser at all is a chamber that grew; its new seats came from nowhere to name.
  const caption = involvesOther && losers.length > 0
    ? `from ${losers.map((p) => (p === "O" ? "I" : p)).join(" + ")}`
    : "net seats";
  return { gains, caption };
}

/**
 * The cycle that hasn't happened yet. It sits at the top of the same list as the result cards and
 * toggles the map the same way, but there is nothing to report about it in the terms the other
 * cards use — no seat split, no margin, no votes — so it says what is actually known: how much of
 * the chamber is on the ballot, and which part of it.
 */
function UpcomingCard({
  upcoming,
  active = false,
  onSelect,
}: {
  upcoming: UpcomingChamber;
  active?: boolean;
  onSelect?: () => void;
}) {
  const { year, seatsUp, totalSeats, districtsUp, totalDistricts, wholeChamber, parity, termYears } = upcoming;
  const headline = wholeChamber
    ? `All ${totalSeats} seats up`
    : totalSeats != null
      ? `${seatsUp} of ${totalSeats} seats up`
      : `${seatsUp} seats up`;
  // In a one-seat-per-district chamber the district split restates the seat split verbatim, so it
  // earns a line only where the two actually differ.
  const districtsWorthSaying = !wholeChamber && !(districtsUp === seatsUp && totalDistricts === totalSeats);
  const detail = [
    termYears != null ? `${termYears}-year terms` : null,
    parity
      ? `${parity}-numbered districts`
      : // Every district voting but only some of its seats is WV Senate's within-district stagger:
        // each boundary has two senators on opposite cycles, so one of the two is always up.
        districtsUp === totalDistricts && !wholeChamber
        ? "one seat in every district"
        : districtsWorthSaying
          ? `${districtsUp} of ${totalDistricts} districts`
          : null,
  ].filter(Boolean).join(" · ");

  const Tag = onSelect ? "button" : "div";
  return (
    <Tag
      {...(onSelect ? { type: "button" as const, onClick: onSelect, "aria-current": active } : {})}
      className={`block w-full py-4 pl-2.5 pr-1 text-left${onSelect ? " stateleg-year" : ""}`}
      style={{
        borderBottom: "1px solid var(--app-border)",
        borderLeft: `2px solid ${active ? "var(--app-text-primary)" : "transparent"}`,
        background: active ? "var(--app-tab-bg)" : undefined,
      }}
    >
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <span className="shrink-0 tabular-nums" style={{ fontFamily: "var(--font-serif)", fontSize: "1.375rem", fontWeight: 700, color: "var(--app-text-primary)" }}>
          {year}
        </span>
        <span className="shrink-0 whitespace-nowrap text-[9px] font-bold uppercase tracking-wider" style={{ color: "var(--app-text-muted)" }}>
          Upcoming
        </span>
      </div>

      <div className="mb-1.5 flex items-baseline gap-1.5 whitespace-nowrap text-lg font-bold leading-none tabular-nums" style={{ color: "var(--app-text-primary)" }}>
        {headline}
        {active && (
          <span className="ml-1.5 text-[9px] font-bold uppercase tracking-wider" style={{ color: "var(--app-text-muted)" }}>
            On map
          </span>
        )}
      </div>

      {detail && (
        <div className="text-xs" style={{ color: "var(--app-text-very-muted)" }}>{detail}</div>
      )}
    </Tag>
  );
}

function EntryCard({
  entry,
  selectable = false,
  active = false,
  onSelect,
  majorityInfo,
  net = null,
  seatsUp = null,
  newMap = false,
}: {
  entry: CompositionEntry;
  /** First election on a redrawn map — the point past which seat splits stop comparing cleanly. */
  newMap?: boolean;
  /** True where this year's district results exist, so the card can put them on the map. */
  selectable?: boolean;
  active?: boolean;
  onSelect?: () => void;
  majorityInfo?: MajorityInfo | null;
  /** Seats netted against the previous cycle, or null when nothing moved. */
  net?: { party: "D" | "R"; seats: number } | null;
  /** Seats that stood in this cycle, or null where the figure isn't trustworthy — see
   *  seatsUpByYear in StateLegSection. */
  seatsUp?: number | null;
}) {
  const hasSeats = entry.demSeats != null && entry.repSeats != null;
  const hasVoteData = entry.demPct != null && entry.repPct != null;
  // Only StateLegEntry carries the third-party bucket; HouseDelegationEntry does not.
  const othPct = "othPct" in entry ? entry.othPct : undefined;
  const othVotes = "othVotes" in entry ? entry.othVotes : undefined;
  const winner = hasVoteData ? (entry.demPct! > entry.repPct! ? "D" : "R") : null;
  const margin = hasVoteData ? voteMargin(entry)!.toFixed(1) : null;
  // Selecting a year is what puts it on the map — there is no separate year control — so a
  // selectable card is a real button, with a left rail and an "on map" tag when it's the
  // year being drawn.
  const Tag = selectable ? "button" : "div";

  // Each year's split labelled the way the chamber band up in the hero labels the current one.
  // Only a state chamber carries its size here, so US House delegation cards get no pill.
  const chamberSize = ("totalSeats" in entry ? entry.totalSeats : undefined) ?? majorityInfo?.totalSeats;
  const status = hasSeats && majorityInfo && chamberSize
    ? majorityStatus(entry.demSeats!, entry.repSeats!, Math.floor(chamberSize / 2) + 1, supermajorityFor(chamberSize, majorityInfo))
    : null;
  const body = (
    <>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <span className="flex min-w-0 items-baseline gap-1.5">
          <span className="shrink-0 tabular-nums" style={{ fontFamily: "var(--font-serif)", fontSize: "1.375rem", fontWeight: 700, color: "var(--app-text-primary)" }}>
            {entry.year}
          </span>
          {/* How much of the chamber stood that cycle — the thing a seat split alone can't tell you
              in a staggered chamber, where most of the seats behind it never went to the polls. */}
          {seatsUp != null && (
            <span className="truncate text-[11px] tabular-nums" style={{ color: "var(--app-text-primary)" }}>
              {chamberSize != null && seatsUp >= chamberSize ? `all ${seatsUp} up` : `${seatsUp}${chamberSize != null ? ` of ${chamberSize}` : ""} up`}
            </span>
          )}
          {newMap && (
            <span className="shrink-0 text-[9px] font-bold uppercase tracking-wider" style={{ color: "var(--redistrict-cd)" }}>
              New map
            </span>
          )}
        </span>
        {winner && margin ? (
          <span
            className="shrink-0 whitespace-nowrap text-sm font-bold tabular-nums"
            style={{ color: winner === "D" ? "var(--party-dem)" : "var(--party-rep)" }}
          >
            {winner}+{margin}
          </span>
        ) : (
          <span className="text-xs italic" style={{ color: "var(--app-text-very-muted)" }}>TBD</span>
        )}
      </div>

      {hasSeats && (
        <div className="mb-1.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-1 text-lg font-bold leading-none tabular-nums">
          <span style={{ color: "var(--party-dem)" }}>{entry.demSeats}D</span>
          <span style={{ color: "var(--app-text-very-muted)" }}>–</span>
          <span style={{ color: "var(--party-rep)" }}>{entry.repSeats}R</span>
          {net && (
            <>
              <span style={{ color: "var(--app-text-very-muted)" }}>·</span>
              <span style={{ color: net.party === "D" ? "var(--party-dem)" : "var(--party-rep)" }}>
                Net +{net.seats} {net.party}
              </span>
            </>
          )}
          {active && (
            <span className="ml-1.5 text-[9px] font-bold uppercase tracking-wider" style={{ color: "var(--app-text-muted)" }}>
              On map
            </span>
          )}
          {status && <MajorityPill status={status} className="ml-auto hidden md:inline-block" />}
        </div>
      )}

      {hasVoteData ? (
        <div className="flex flex-col gap-0.5">
          <div className="flex items-baseline gap-1.5 text-xs">
            <span className="font-bold" style={{ color: "var(--party-dem)" }}>D {entry.demPct!.toFixed(1)}%</span>
            <span className="tabular-nums" style={{ color: "var(--app-text-very-muted)" }}>
              {entry.demVotes != null ? entry.demVotes.toLocaleString() : "—"}
            </span>
          </div>
          <div className="flex items-baseline gap-1.5 text-xs">
            <span className="font-bold" style={{ color: "var(--party-rep)" }}>R {entry.repPct!.toFixed(1)}%</span>
            <span className="tabular-nums" style={{ color: "var(--app-text-very-muted)" }}>
              {entry.repVotes != null ? entry.repVotes.toLocaleString() : "—"}
            </span>
          </div>
          {/* Third-party/independent line — only sourced for state-leg rows rebuilt from the
              Klarner returns data (US House delegation entries have no such field), and only
              worth a row when it actually moved votes. */}
          {othPct != null && othPct >= 0.5 && (
            <div className="flex items-baseline gap-1.5 text-xs">
              <span className="font-bold" style={{ color: "var(--app-text-secondary)" }}>O {othPct.toFixed(1)}%</span>
              <span className="tabular-nums" style={{ color: "var(--app-text-very-muted)" }}>
                {othVotes != null ? othVotes.toLocaleString() : "—"}
              </span>
            </div>
          )}
        </div>
      ) : !hasSeats ? (
        <div className="text-xs italic" style={{ color: "var(--app-text-very-muted)" }}>Vote data unavailable</div>
      ) : null}
    </>
  );

  return (
    <Tag
      {...(selectable ? { type: "button" as const, onClick: onSelect, "aria-current": active } : {})}
      className={`block w-full py-4 pl-2.5 pr-1 text-left${selectable ? " stateleg-year" : ""}`}
      style={{
        borderBottom: "1px solid var(--app-border)",
        borderLeft: `2px solid ${active ? "var(--app-text-primary)" : "transparent"}`,
        background: active ? "var(--app-tab-bg)" : undefined,
      }}
    >
      {body}
    </Tag>
  );
}

// "rows": one cycle per head-to-head row (ResultRowKit): year and the cycle's details on the left,
// each party's seats over its vote with a seat-split bar (majority line) between, vote margin right.
// A row that drives the map (the legislature page) gets a full-row button under its figures, tinted
// while its year is the one drawn, with "On map" under the year.
function RowSelect({ label, active, onSelect }: { label: string; active: boolean; onSelect?: () => void }) {
  if (!onSelect) return undefined;
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={active}
      aria-label={label}
      className="absolute inset-y-0 -inset-x-2 rounded-[10px]"
      style={{ background: active ? "var(--app-tab-bg)" : undefined }}
    />
  );
}

function OnMapTag() {
  return <span className="text-[9px] font-bold uppercase tracking-wider" style={{ color: "var(--app-text-primary)" }}>On map</span>;
}

function UpcomingRow({ upcoming, delay, active = false, onSelect, withAdjusted = false }: { upcoming: UpcomingChamber; delay: number; active?: boolean; onSelect?: () => void; withAdjusted?: boolean }) {
  const { year, seatsUp, totalSeats, wholeChamber, parity, termYears } = upcoming;
  const headline = wholeChamber ? `All ${totalSeats} seats up` : totalSeats != null ? `${seatsUp} of ${totalSeats} seats up` : `${seatsUp} seats up`;
  const detail = [termYears != null ? `${termYears}-year terms` : null, parity ? `${parity}-numbered districts` : null].filter(Boolean).join(" · ");
  return (
    <ResultRowFrame
      delay={delay}
      link={RowSelect({ label: `Show the ${year} seats up on the map`, active, onSelect })}
      left={<RowYear year={year}><RowEyebrow>Upcoming</RowEyebrow>{active && <OnMapTag />}</RowYear>}
      middle={
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-base font-bold tabular-nums" style={{ color: "var(--app-text-primary)" }}>{headline}</span>
          {detail && <span className="text-xs" style={{ color: "var(--app-text-very-muted)" }}>{detail}</span>}
        </div>
      }
      net={null}
      margin={null}
      adjusted={withAdjusted ? null : undefined}
    />
  );
}

function EntryRow({ entry, majorityInfo, net = null, seatsUp = null, newMap = false, delay, active = false, onSelect, adjusted }: { entry: CompositionEntry; majorityInfo?: MajorityInfo | null; net?: { gains: SeatGain[]; caption: string } | null; seatsUp?: number | null; newMap?: boolean; delay: number; active?: boolean; onSelect?: () => void; adjusted?: number | null }) {
  const hasSeats = entry.demSeats != null && entry.repSeats != null;
  const hasVoteData = entry.demPct != null && entry.repPct != null;
  const winner = hasVoteData ? (entry.demPct! > entry.repPct! ? "D" : "R") : null;
  const margin = hasVoteData ? voteMargin(entry)!.toFixed(1) : null;
  const chamberSize = ("totalSeats" in entry ? entry.totalSeats : undefined) ?? majorityInfo?.totalSeats;
  const status = hasSeats && majorityInfo && chamberSize
    ? majorityStatus(entry.demSeats!, entry.repSeats!, Math.floor(chamberSize / 2) + 1, supermajorityFor(chamberSize, majorityInfo))
    : null;
  // Seats up rides under the margin (in place of its "vote" caption) to keep the year column short.
  const upText = seatsUp != null ? (chamberSize != null && seatsUp >= chamberSize ? `all ${seatsUp} up` : `${seatsUp}${chamberSize != null ? ` of ${chamberSize}` : ""} up`) : null;
  // Independent and third-party seats, all in one grey group between the two sides.
  const othSeats = hasSeats && "othSeats" in entry ? entry.othSeats ?? 0 : 0;
  // The bar is the seat split; a state chamber's bar marks the seats a majority takes.
  const seatTotal = hasSeats ? (chamberSize ?? entry.demSeats! + entry.repSeats! + othSeats) : 0;
  const side = (party: "D" | "R") => {
    const dem = party === "D";
    const seats = dem ? entry.demSeats : entry.repSeats;
    const pct = dem ? entry.demPct : entry.repPct;
    const votes = dem ? entry.demVotes : entry.repVotes;
    return (
      <Side
        party={party}
        align={dem ? "left" : "right"}
        headline={seats != null ? `${seats}${party}` : `${party}`}
        detail={hasVoteData ? (
          <>
            <span className="font-semibold" style={{ color: partyVar(party) }}>{pct!.toFixed(1)}%</span>
            <span style={{ color: "var(--app-text-very-muted)" }}> · </span>
            {votes != null ? votes.toLocaleString() : "—"}
          </>
        ) : <span style={{ color: "var(--app-text-very-muted)" }}>votes unavailable</span>}
      />
    );
  };
  return (
    <ResultRowFrame
      delay={delay}
      link={RowSelect({ label: `Show ${entry.year} results on the map`, active, onSelect })}
      left={
        <RowYear year={entry.year}>
          {active && <OnMapTag />}
          {newMap && <span className="text-[9px] font-bold uppercase tracking-wider" style={{ color: "var(--redistrict-cd)" }}>New map</span>}
          {status && <MajorityPill status={status} className="justify-self-start" />}
        </RowYear>
      }
      middle={
        <HeadToHead
          dem={side("D")}
          rep={side("R")}
          mid={othSeats > 0 ? (
            <span className="tabular-nums" style={{ ...FIG, fontSize: "1.15rem", color: "var(--party-ind)" }}>{othSeats}I</span>
          ) : undefined}
          split={hasSeats && seatTotal > 0 ? (entry.demSeats! / seatTotal) * 100 : null}
          other={seatTotal > 0 ? (othSeats / seatTotal) * 100 : 0}
          tick={hasSeats && majorityInfo && seatTotal > 1 ? ((Math.floor(seatTotal / 2) + 1) / seatTotal) * 100 : null}
        />
      }
      net={<RowNet net={net} />}
      margin={<RowMargin party={winner} value={winner && margin ? `${winner}+${margin}` : "—"} caption={upText ?? "vote"} />}
      adjusted={adjusted === undefined ? undefined : (
        // R-positive; never "Even" (<= 0 reads D).
        <RowMargin
          party={adjusted == null ? null : adjusted > 0 ? "R" : "D"}
          value={adjusted == null ? "—" : `${adjusted > 0 ? "R" : "D"}+${Math.abs(adjusted).toFixed(1)}`}
          caption="Adjusted"
        />
      )}
    />
  );
}

export default function StateLegCompositionBox({
  federalEntries = [],
  houseEntries,
  senateEntries,
  isUnicameral = false,
  chamber,
  activeYear = null,
  selectableYears,
  onSelectYear,
  majorityInfo = null,
  visibleCards,
  upcoming = null,
  upcomingActive = false,
  onSelectUpcoming,
  seatsUpByYear = null,
  title,
  titleRight,
  newMapYears,
  adjustedMargins = null,
  layout = "column",
}: {
  /** "grid": the cards flow in a responsive grid with no heading, tabs or scrollbox. "rows": the
   *  same, one cycle per full-width row (the state page's office tabs and the legislature page's
   *  chamber history, where the page scrolls). */
  layout?: "column" | "grid" | "rows";
  /** Replaces the default "Legislative Composition · Since 2016" heading. */
  title?: React.ReactNode;
  /** Fine print on the heading's right, e.g. the chamber's size. */
  titleRight?: React.ReactNode;
  /** Years whose card gets a "New map" tag. */
  newMapYears?: number[];
  federalEntries?: HouseDelegationEntry[];
  houseEntries: StateLegEntry[];
  senateEntries: StateLegEntry[];
  isUnicameral?: boolean;
  /** Set on the legislature page, where the chamber is driven by the map's own toggle, so the
   *  box drops its chamber tabs and is simply that chamber's history. */
  chamber?: Chamber;
  /** The year currently drawn on the map, or null when the map is showing something else. */
  activeYear?: number | null;
  /** Years with district results to draw — only those cards become controls. */
  selectableYears?: number[];
  onSelectYear?: (year: number) => void;
  /** Chamber size and override threshold, which turn each year's seat split into a majority
   *  label on its card. Supplied only where one chamber is on screen, i.e. with `chamber`. */
  majorityInfo?: MajorityInfo | null;
  /** Caps the scrollbox at this many cards. Left unset where the box is sized by its column
   *  instead, as on the legislature page, where it matches the map beside it. */
  visibleCards?: number;
  /** The cycle still to come, for the card above the results. Only meaningful with `chamber` set,
   *  since without it the box is a tabbed view of several chambers at once and this describes one.
   *  Null where the chamber has nothing on this year's ballot. */
  upcoming?: UpcomingChamber | null;
  upcomingActive?: boolean;
  onSelectUpcoming?: () => void;
  /** Seats contested per past cycle. Like `upcoming`, describes one chamber, so it is only used
   *  with `chamber` set — a year absent from it simply gets no figure. */
  seatsUpByYear?: Record<number, number> | null;
  /** Year → the chamber's corrected margin (R-positive), shown beside the raw vote margin in the
   *  "rows" layout. Set on the legislature page only, with `chamber`. */
  adjustedMargins?: Record<number, number> | null;
}) {
  const hasFederal = federalEntries.length > 0;
  const hasHouse = houseEntries.length > 0;
  const hasSenate = senateEntries.length > 0;
  const [tab, setTab] = useState<CompositionTab>(hasFederal ? "us-house" : isUnicameral ? "state-legislature" : hasHouse ? "state-house" : "state-senate");

  // A capped box is measured rather than given a hardcoded height: a card is a row taller when
  // the chamber had a third-party vote worth listing, so the same card count is a different
  // number of pixels per tab. Until the measurement lands (SSR, first paint) the fallback below
  // holds it near the tallest shape so hydration barely moves it.
  const listRef = useRef<HTMLDivElement>(null);
  const [capHeight, setCapHeight] = useState<number | null>(null);
  useEffect(() => {
    const list = listRef.current;
    if (!visibleCards || !list) return;
    const measure = () => {
      const cards = Array.from(list.children) as HTMLElement[];
      if (cards.length === 0) return;
      const tallest = Math.max(...cards.map((card) => card.offsetHeight));
      if (tallest > 0) setCapHeight(tallest * Math.min(visibleCards, cards.length));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    return () => observer.disconnect();
  }, [visibleCards, tab, chamber]);

  // Nebraska's one chamber is keyed "senate" in the boundary data but its composition history is
  // filed under House — the same convention StateLegSection follows.
  const entries: CompositionEntry[] = chamber
    ? (!isUnicameral && chamber === "senate" ? senateEntries : houseEntries)
    : tab === "us-house" ? federalEntries : tab === "state-senate" ? senateEntries : houseEntries;

  if (entries.length === 0) return null;

  const chamberTabs: { key: CompositionTab; label: string }[] = [
    ...(hasFederal ? [{ key: "us-house" as const, label: "US House" }] : []),
    ...(hasHouse ? [{ key: (isUnicameral ? "state-legislature" : "state-house") as CompositionTab, label: isUnicameral ? "State Legislature" : "State House" }] : []),
    ...(!isUnicameral && hasSenate ? [{ key: "state-senate" as const, label: "State Senate" }] : []),
  ];

  const cards = (
    <>
      {upcoming && chamber && (
        <UpcomingCard upcoming={upcoming} active={upcomingActive} onSelect={onSelectUpcoming} />
      )}
      {entries.map((entry) => {
        const selectable = !!onSelectYear && !!selectableYears?.includes(entry.year);
        // The nearest earlier cycle on this list, found by year rather than by position so
        // the comparison holds however the entries happen to be ordered. The oldest card
        // has nothing behind it and so carries no net.
        const prev = entries.reduce<CompositionEntry | undefined>(
          (best, other) =>
            other.year < entry.year && (!best || other.year > best.year) ? other : best,
          undefined,
        );
        return (
          <EntryCard
            key={`${entry.year}-${"type" in entry ? entry.type : "US House"}`}
            entry={entry}
            selectable={selectable}
            active={selectable && entry.year === activeYear}
            onSelect={selectable ? () => onSelectYear?.(entry.year) : undefined}
            majorityInfo={chamber ? majorityInfo : null}
            net={netChange(entry, prev)}
            seatsUp={chamber ? seatsUpByYear?.[entry.year] ?? null : null}
            newMap={newMapYears?.includes(entry.year) ?? false}
          />
        );
      })}
    </>
  );

  if (layout === "rows") {
    const withAdjusted = !!chamber && adjustedMargins != null;
    return (
      <div className="flex flex-col">
        {/* Every row as tall as the tallest, the upcoming cycle's too (a New map tag or third-party
            line adds height). */}
        <div className="grid auto-rows-fr">
        {upcoming && chamber && <UpcomingRow upcoming={upcoming} delay={0} active={upcomingActive} onSelect={onSelectUpcoming} withAdjusted={withAdjusted} />}
        {entries.map((entry, i) => {
          const prev = entries.reduce<CompositionEntry | undefined>((best, other) => (other.year < entry.year && (!best || other.year > best.year) ? other : best), undefined);
          const selectable = !!onSelectYear && !!selectableYears?.includes(entry.year);
          return (
            <EntryRow
              key={`${entry.year}-${"type" in entry ? entry.type : "US House"}`}
              entry={entry}
              majorityInfo={chamber ? majorityInfo : null}
              net={seatMoves(entry, prev)}
              seatsUp={chamber ? seatsUpByYear?.[entry.year] ?? null : null}
              newMap={newMapYears?.includes(entry.year) ?? false}
              delay={Math.min(i + (upcoming && chamber ? 1 : 0), 8) * 55}
              active={selectable && entry.year === activeYear}
              onSelect={selectable ? () => onSelectYear?.(entry.year) : undefined}
              adjusted={withAdjusted ? adjustedMargins![entry.year] ?? null : undefined}
            />
          );
        })}
        </div>
      </div>
    );
  }

  if (layout === "grid") {
    return <div className="grid grid-cols-1 gap-x-8 sm:grid-cols-2 lg:grid-cols-3">{cards}</div>;
  }

  return (
    <section className={`flex min-w-0 flex-col${visibleCards ? "" : " h-[25rem] md:h-full"}`}>
      <div className="mb-3 flex shrink-0 flex-col items-start gap-3">
        <div className="flex w-full items-baseline justify-between gap-2">
          <h2
            className="text-[11px] uppercase tracking-wider font-bold"
            style={{ color: "var(--app-text-muted)" }}
          >
            {title ?? "Legislative Composition · Since 2016"}
          </h2>
          {titleRight && (
            <span className="shrink-0 text-xs tabular-nums" style={{ color: "var(--app-text-very-muted)" }}>{titleRight}</span>
          )}
        </div>

        {chamberTabs.length > 1 && !chamber ? (
          <div className="flex items-end gap-4 w-full" style={{ borderBottom: "1px solid var(--app-border)" }}>
            {chamberTabs.map((item) => (
              <button
                key={item.key}
                onClick={() => setTab(item.key)}
                className="whitespace-nowrap pb-2 text-xs font-semibold transition-colors"
                style={tab === item.key
                  ? { color: "var(--app-text-primary)", borderBottom: "2px solid var(--app-text-primary)", marginBottom: "-1px" }
                  : { color: "var(--app-text-muted)", borderBottom: "2px solid transparent", marginBottom: "-1px" }}
              >
                {item.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className={`relative min-h-0 min-w-0${visibleCards ? "" : " flex-1"}`}>
        <div
          className="stateleg-scroll overflow-x-hidden overflow-y-auto pr-1"
          style={visibleCards ? { height: capHeight ?? visibleCards * 152 } : { height: "100%" }}
        >
          <div ref={listRef} className="flex flex-col">{cards}</div>
        </div>
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-8"
          style={{ background: "linear-gradient(to top, var(--app-bg), transparent)" }}
        />
      </div>
    </section>
  );
}
