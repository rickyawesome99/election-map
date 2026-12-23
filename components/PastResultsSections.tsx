import Link from "next/link";
import type { ReactNode } from "react";
import CandidateLink from "@/components/CandidateLink";
import { partyAccent } from "@/components/FundraisingLedger";
import { rowLead, swingMargin, type RowRunnerUp } from "@/lib/rowMargin";

// The race and county pages' "About" box and Past Race Results list, apart from
// components/RaceDetailSections.tsx (which re-exports them) because that file also holds the
// forecast sections and imports lib/final2026: anything importing it carries the frozen 2026
// forecast files (27.5 MB) into its server function, and could not run in the browser. These run
// on either side: the county page draws them in the browser (components/county/CountyProfile.tsx).

type DetailDensity = "default" | "compact";

function partySubtle(party: "D" | "R" | "I") {
  if (party === "R") return "var(--party-rep-subtle)";
  if (party === "I") return "var(--party-ind-subtle)";
  return "var(--party-dem-subtle)";
}

export type DetailPastResult = {
  year: number;
  demPct: number;
  repPct: number;
  demCandidate?: string;
  repCandidate?: string;
  /** The standard name to print where the source spelling above differs (lib/standard/names.ts). */
  demShown?: string;
  repShown?: string;
  demParty?: "D" | "R" | "I";
  repParty?: "D" | "R" | "I";
  demVotes?: number;
  repVotes?: number;
  totalVotes?: number;
  margin?: number;
  /** Who finished second, where that is neither candidate above: the margin is the lead over them, and they get a line. */
  runnerUp?: RowRunnerUp;
  demIncumbent?: boolean;
  repIncumbent?: boolean;
  electionType?: string;
  electionHref?: string;
  nationalDiff?: number | null;
  swing?: number | null;
  note?: string;
  districtLabel?: string;
  /** The map an election on superseded lines was held on ("2012 map"); set only for those rows. */
  mapLabel?: string;
  placeholder?: boolean;
};

export type DetailInfoItem = {
  label: string;
  value: string;
  // Optional link (e.g. the incumbent's candidate page) and text color (e.g. the party's).
  href?: string | null;
  color?: string;
  /** In a `fit` row: a long value may break onto further lines instead of running off the page (a county's list of districts). */
  wrap?: boolean;
};

function DetailInfoValue({ value, href, color }: DetailInfoItem) {
  return href
    ? <Link prefetch={false} href={href} className="hover:underline underline-offset-2" style={{ color: color ?? "var(--app-text-primary)" }}>{value}</Link>
    : <span style={{ color: color ?? "var(--app-text-primary)" }}>{value}</span>;
}

/** An "Incumbent" fact: "Kevin Hern (R)", in the party's color, linked to their page when there is one. */
export function incumbentFact(name: string | null | undefined, party: string | null | undefined, href?: string | null): DetailInfoItem {
  if (!name) return { label: "Incumbent", value: "Vacant" };
  const color = party === "D" ? "var(--party-dem)" : party === "R" ? "var(--party-rep)" : party ? "var(--party-ind)" : undefined;
  return { label: "Incumbent", value: party ? `${name} (${party})` : name, href, color };
}

// Label-over-value facts: the same figure style as the Projected Result's
// footer blocks. Used by the About sections and their Demographics subsection.
export function LedgerFacts({ items, className, fit = false }: { items: DetailInfoItem[]; className?: string; /** Each fact exactly as wide as its own label or value, with one even gap between them (no shared minimum width). */ fit?: boolean }) {
  return (
    // Each fact as wide as its value (a long incumbent name stays on one line), wrapping only at the row's end.
    <dl className={`flex flex-wrap ${fit ? "gap-x-12" : "gap-x-6"} gap-y-3 ${className ?? ""}`}>
      {items.map((item) => (
        <div key={item.label} className={fit ? (item.wrap ? "min-w-0 max-w-full" : "shrink-0") : "min-w-[10.5rem]"}>
          <dt className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: "var(--app-text-muted)" }}>{item.label}</dt>
          <dd className="tabular-nums" style={{ fontFamily: "var(--font-serif)", fontSize: "1.15rem", fontWeight: 700 }}><DetailInfoValue {...item} /></dd>
        </div>
      ))}
    </dl>
  );
}

export function AboutRaceCard({
  title,
  description,
  items,
  compact = false,
  bare = false,
  children,
  fitFacts = false,
}: {
  title: string;
  // Optional: a race whose lead paragraph has nothing to say yet renders the label/value row on
  // its own rather than a placeholder line (see the House district page, which leads with the
  // district's demographics instead).
  description?: string;
  items: DetailInfoItem[];
  compact?: boolean;
  // Renders as a plain paragraph + a row of ruled facts, no card chrome or boxed tiles —
  // the caller supplies its own section header (see LedgerSectionHead).
  bare?: boolean;
  /** Subsections under the facts (bare only), e.g. the House page's demographics. */
  children?: ReactNode;
  /** Bare only: facts sized to their content with an even gap (see LedgerFacts). */
  fitFacts?: boolean;
}) {
  if (bare) {
    return (
      <div>
        {items.length > 0 && <LedgerFacts items={items} fit={fitFacts} />}
        {description && (
          <p className={`text-[15px] leading-relaxed ${items.length > 0 ? "mt-4" : ""}`} style={{ color: "var(--app-text-primary)", textWrap: "pretty" }}>
            {description}
          </p>
        )}
        {children}
      </div>
    );
  }

  const gridClass =
    items.length >= 4 ? "grid-cols-2 md:grid-cols-4" :
    items.length === 3 ? "grid-cols-3" :
    "grid-cols-2";

  return (
    <section
      className="rounded-xl p-3 mb-0"
      style={{ background: "var(--app-panel)", border: "1px solid var(--app-border)" }}
    >
      <h2 className="text-[10px] uppercase tracking-wider font-semibold mb-1.5" style={{ color: "var(--app-text-muted)" }}>
        {title}
      </h2>
      {!compact && description && (
        <p className="text-sm leading-relaxed mb-2.5" style={{ color: "var(--app-text-primary)" }}>
          {description}
        </p>
      )}
      <div className={compact ? "flex flex-col gap-1.5" : `grid gap-2 ${gridClass}`}>
        {items.map((item) => (
          <div key={item.label} className={compact ? "rounded-lg px-2.5 py-1.5 flex items-center justify-between" : "rounded-lg p-2.5 flex flex-col"} style={{ background: "var(--app-bg)" }}>
            <div className="text-[10px] uppercase tracking-wider font-semibold" style={{ color: "var(--app-text-muted)" }}>
              {item.label}
            </div>
            <div className={`text-xs font-semibold ${compact ? "" : "mt-auto"}`}>
              <DetailInfoValue {...item} />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function PastElectionResultsSection({
  results,
  state,
  fallbackYears,
  showElectionType = true,
  showSpecialBadgeForSpecialElections = false,
  layoutClassName = "md:col-span-2",
  density = "default",
  scrollable = false,
  maxHeight,
  bare = false,
  swingCycleYears = 2,
  cardStyle = "boxed",
}: {
  results?: DetailPastResult[];
  /** The race's state, for the candidate links (two candidates can share a name). */
  state?: string;
  fallbackYears: number[];
  showElectionType?: boolean;
  showSpecialBadgeForSpecialElections?: boolean;
  layoutClassName?: string;
  density?: DetailDensity;
  scrollable?: boolean;
  maxHeight?: string;
  bare?: boolean;
  swingCycleYears?: number;
  // "ledger" mirrors the states page's ResultCard row — serif year, plain-text margin,
  // border-bottom divider instead of a boxed background. Used by the states-page-style
  // race pages; "boxed" (default) keeps the existing look for House/Counties pages.
  cardStyle?: "boxed" | "ledger";
}) {
  const isCompact = density === "compact";
  const isLedger = cardStyle === "ledger";
  const rows: DetailPastResult[] =
    results && results.length > 0
      ? results
      : fallbackYears.map((year) => ({ year, demPct: 0, repPct: 0, placeholder: true }));

  const cards = (
    <div className={`flex flex-col ${isLedger ? "" : (isCompact ? "gap-2.5" : "gap-3")}`}>
        {rows.map((res, idx) => {
          const isPlaceholder = !!res.placeholder;
          const isSpecial = res.electionType?.toLowerCase().includes("special") ?? false;
          const demParty = res.demParty ?? "D";
          const repParty = res.repParty ?? "R";
          const demAccent = partyAccent(demParty);
          const repAccent = partyAccent(repParty);
          const winnerParty = res.demPct > res.repPct ? demParty : repParty;
          const margin = rowLead(res).toFixed(1);
          const total = res.demPct + res.repPct;
          const dWidth = total > 0 ? (res.demPct / total) * 100 : 50;
          const demName = res.demShown ?? res.demCandidate ?? "Democratic Candidate";
          const repName = res.repShown ?? res.repCandidate ?? "Republican Candidate";
          const swingVal: number | null = !isPlaceholder
            ? (res.swing !== undefined
              ? res.swing
              : (!isSpecial
                  ? (() => {
                      const prevRow = rows.find(r => r.year === res.year - swingCycleYears && !r.placeholder && !r.electionType?.toLowerCase().includes("special"));
                      return prevRow != null
                        ? parseFloat((swingMargin(res) - swingMargin(prevRow)).toFixed(1))
                        : null;
                    })()
                  : null))
            : null;

          const isLastRow = idx === rows.length - 1;
          // Staggered entrance (globals.css .vh-row); placeholders keep their dimmed opacity.
          const enterMs = Math.min(idx, 8) * 55;

          if (isLedger) {
            const electionLabel = showElectionType && res.electionType
              ? (showSpecialBadgeForSpecialElections ? res.electionType.replace(/\s+special/i, "") : res.electionType)
              : null;
            const tag = (label: string, value: string, color: string, title: string) => (
              <span className="text-xs font-semibold whitespace-nowrap shrink-0" style={{ color: "var(--app-text-muted)" }} title={title}>
                {label} <span style={{ color }}>{value}</span>
              </span>
            );
            const line = (side: "dem" | "rep") => {
              const party = side === "dem" ? demParty : repParty;
              const accent = side === "dem" ? demAccent : repAccent;
              const cand = side === "dem" ? res.demCandidate : res.repCandidate;
              const name = side === "dem" ? demName : repName;
              const votes = side === "dem" ? res.demVotes : res.repVotes;
              const pct = side === "dem" ? res.demPct : res.repPct;
              const inc = side === "dem" ? res.demIncumbent : res.repIncumbent;
              const won = !isPlaceholder && pct > (side === "dem" ? res.repPct : res.demPct);
              return (
                <div className="flex items-baseline gap-2 py-[3px]">
                  <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                    {isPlaceholder ? (
                      <span className="text-sm font-semibold" style={{ color: "var(--app-text-muted)" }}>TBD</span>
                    ) : (
                      <span className="text-sm font-semibold min-w-0" style={{ color: accent }}>
                        {cand ? <CandidateLink name={cand} state={state} className="hover:underline">{name}</CandidateLink> : name}
                        {" "}({party})
                      </span>
                    )}
                    {!isPlaceholder && inc && (
                      <span className="text-[10px] font-semibold shrink-0 px-1 py-0.5 rounded" style={{ background: partySubtle(party), color: accent }}>Inc.</span>
                    )}
                    {won && (
                      <svg viewBox="0 0 16 16" width="13" height="13" className="shrink-0 self-center" role="img" aria-label="Won">
                        <title>Won</title>
                        <circle cx="8" cy="8" r="8" fill={accent} />
                        <path d="M4.5 8.3l2.3 2.3 4.7-5" fill="none" stroke="var(--app-bg)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                  </div>
                  <span className="text-xs tabular-nums w-16 text-right shrink-0" style={{ color: "var(--app-text-primary)" }}>
                    {!isPlaceholder && (votes != null ? votes.toLocaleString("en-US") : "—")}
                  </span>
                  <span className="text-sm font-bold tabular-nums w-14 text-right shrink-0" style={{ color: accent }}>
                    {isPlaceholder ? "—" : `${pct.toFixed(1)}%`}
                  </span>
                </div>
              );
            };
            // Winner on top, as the legislature pages' Electoral History lists them.
            const demFirst = isPlaceholder || res.demPct >= res.repPct;
            return (
              <div
                key={`${res.year}-${res.electionType ?? ""}-${res.demCandidate ?? ""}-${res.repCandidate ?? ""}`}
                className={isPlaceholder ? "" : "vh-row"}
                style={{ opacity: isPlaceholder ? 0.45 : 1, padding: idx === 0 ? "0.15rem 0 0.5rem" : "0.5rem 0", borderBottom: isLastRow ? "none" : "1px solid var(--app-border)", animationDelay: `${enterMs}ms` }}
              >
                <div className="flex items-baseline justify-between gap-2 mb-0.5">
                  <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="tabular-nums shrink-0" style={{ fontFamily: "var(--font-serif)", fontSize: "1.375rem", fontWeight: 700, color: "var(--app-text-primary)" }}>{res.year}</span>
                    {electionLabel && <span className="truncate text-sm font-semibold" style={{ color: "var(--app-text-muted)" }}>{electionLabel}</span>}
                    {showElectionType && showSpecialBadgeForSpecialElections && res.electionType?.toLowerCase().includes("special") && (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap shrink-0" style={{ background: "var(--app-tab-bg)", color: "var(--app-text-primary)", border: "1px solid var(--app-border)" }}>Special</span>
                    )}
                    {!isPlaceholder && res.districtLabel && (
                      <span className="min-w-0 max-w-full whitespace-normal break-words rounded px-1.5 py-0.5 text-[11px] font-semibold" style={{ background: "var(--app-tab-bg)", color: "var(--app-text-muted)" }}>{res.districtLabel}</span>
                    )}
                    {!isPlaceholder && swingVal != null && tag("Swing", swingVal === 0 ? "Even" : `${swingVal > 0 ? "R" : "D"}+${Math.abs(swingVal).toFixed(1)}`, swingVal === 0 ? "var(--app-text-muted)" : swingVal > 0 ? "var(--party-rep)" : "var(--party-dem)", res.runnerUp ? "Change in the Democrat–Republican margin from the previous election" : "Change in margin from the previous election")}
                    {!isPlaceholder && res.mapLabel && (
                      <span className="text-[11px] font-semibold whitespace-nowrap shrink-0 rounded px-1.5 py-0.5" style={{ background: "var(--app-tab-bg)", color: "var(--app-text-muted)" }} title="Held on superseded lines: see Redistricting history">{res.mapLabel}</span>
                    )}
                    {!isPlaceholder && res.electionHref && (
                      <Link prefetch={false} href={res.electionHref} className="shrink-0 text-[11px] font-semibold hover:underline" style={{ color: "var(--app-text-muted)" }} aria-label={`${res.year} election details`}>
                        Details <span className="vh-lean" data-dir="r">→</span>
                      </Link>
                    )}
                  </div>
                  {isPlaceholder ? (
                    <span className="text-xs italic shrink-0" style={{ color: "var(--app-text-very-muted)" }}>Data TBD</span>
                  ) : (
                    <span className="vh-margin tabular-nums whitespace-nowrap shrink-0" style={{ fontFamily: "var(--font-serif)", fontSize: "1.375rem", fontWeight: 700, color: partyAccent(winnerParty) }}>{winnerParty}+{margin}</span>
                  )}
                </div>
                {line(demFirst ? "dem" : "rep")}
                {res.runnerUp && (
                  <div className="flex items-baseline gap-2 py-[3px]">
                    <span className="min-w-0 flex-1 text-sm font-semibold" style={{ color: partyAccent(res.runnerUp.party) }}>
                      <CandidateLink name={res.runnerUp.name} state={state} className="hover:underline">{res.runnerUp.name}</CandidateLink> ({res.runnerUp.party})
                    </span>
                    <span className="text-xs tabular-nums w-16 text-right shrink-0" style={{ color: "var(--app-text-primary)" }}>{res.runnerUp.votes.toLocaleString("en-US")}</span>
                    <span className="text-sm font-bold tabular-nums w-14 text-right shrink-0" style={{ color: partyAccent(res.runnerUp.party) }}>{res.runnerUp.pct.toFixed(1)}%</span>
                  </div>
                )}
                {(!res.runnerUp || (demFirst ? res.repCandidate : res.demCandidate)) && line(demFirst ? "rep" : "dem")}
                {!isPlaceholder && res.note && (
                  <div className="mt-1.5 text-[11px] leading-snug rounded px-2 py-1" style={{ background: "var(--app-tab-bg)", color: "var(--app-text-muted)" }}>{res.note}</div>
                )}
              </div>
            );
          }

          return (
            <div
              key={`${res.year}-${res.electionType ?? ""}-${res.demCandidate ?? ""}-${res.repCandidate ?? ""}`}
              className={`${isLedger ? "" : "rounded-lg p-2.5"} ${isPlaceholder ? "" : isLedger ? "vh-row" : "vh-row vh-row-boxed"}`}
              style={
                isLedger
                  ? { opacity: isPlaceholder ? 0.45 : 1, padding: "1rem 0", borderBottom: isLastRow ? "none" : "1px solid var(--app-border)", animationDelay: `${enterMs}ms` }
                  : { opacity: isPlaceholder ? 0.45 : 1, background: "var(--app-bg)", animationDelay: `${enterMs}ms` }
              }
            >
              {/* Row 1: year + election type | result margin */}
              <div className="flex items-baseline justify-between gap-2 mb-1.5">
                <div className="flex min-w-0 flex-wrap items-baseline gap-2">
                  {isLedger ? (
                    <span className="tabular-nums shrink-0" style={{ fontFamily: "var(--font-serif)", fontSize: "1.375rem", fontWeight: 700, color: "var(--app-text-primary)" }}>{res.year}</span>
                  ) : (
                    <span className="text-sm font-bold tabular-nums shrink-0" style={{ color: "var(--app-text-primary)" }}>{res.year}</span>
                  )}
                  {showElectionType && res.electionType && (() => {
                    const electionLabel = showSpecialBadgeForSpecialElections
                      ? res.electionType.replace(/\s+special/i, "")
                      : res.electionType;
                    const electionTypeLabel = (
                      <span className="truncate text-sm font-semibold" style={{ color: "var(--app-text-muted)" }}>{electionLabel}</span>
                    );
                    return electionTypeLabel;
                  })()}
                  {!isPlaceholder && res.electionHref && (
                    <Link prefetch={false}
                      href={res.electionHref}
                      className="shrink-0 text-[11px] font-semibold hover:underline"
                      style={{ color: "var(--app-text-muted)" }}
                      aria-label={`${res.year} election details`}
                    >
                      Details <span className="vh-lean" data-dir="r">→</span>
                    </Link>
                  )}
                  {!isPlaceholder && res.districtLabel && (
                    // A county can span many districts (e.g. Cook County, IL spans 10) -
                    // no nowrap/shrink-0 here, so a long list wraps within the pill
                    // instead of overflowing past the card.
                    <span
                      className="min-w-0 max-w-full whitespace-normal break-words rounded px-1.5 py-0.5 text-[11px] font-semibold"
                      style={{ background: "var(--app-tab-bg)", color: "var(--app-text-muted)" }}
                    >
                      {res.districtLabel}
                    </span>
                  )}
                  {showElectionType && res.electionType && showSpecialBadgeForSpecialElections && res.electionType.toLowerCase().includes("special") && (
                    <span
                      className="text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap shrink-0"
                      style={{ background: "var(--app-tab-bg)", color: "var(--app-text-primary)", border: "1px solid var(--app-border)" }}
                    >
                      Special
                    </span>
                  )}
                </div>
                {isPlaceholder ? (
                  <span className="text-xs italic shrink-0" style={{ color: "var(--app-text-very-muted)" }}>Data TBD</span>
                ) : isLedger ? (
                  <span className="vh-margin text-sm font-bold whitespace-nowrap shrink-0" style={{ color: partyAccent(winnerParty) }}>
                    {winnerParty}+{margin}
                  </span>
                ) : (
                  <span
                    className="text-[11px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap shrink-0"
                    style={{ background: partySubtle(winnerParty), color: partyAccent(winnerParty) }}
                  >
                    {winnerParty}+{margin}
                  </span>
                )}
              </div>

              {/* Dem row */}
              <div className="flex items-baseline gap-2 mb-1">
                <div className="flex min-w-0 flex-1 items-baseline gap-1.5">
                  {isPlaceholder ? (
                    <span className="text-sm font-semibold min-w-0 truncate" style={{ color: "var(--app-text-muted)" }}>TBD</span>
                  ) : (
                    <span className="text-sm font-semibold min-w-0 truncate" style={{ color: demAccent }}>
                      {res.demCandidate ? (
                        <CandidateLink name={res.demCandidate} state={state} className="hover:underline">{demName}</CandidateLink>
                      ) : demName}
                      {" "}({demParty})
                    </span>
                  )}
                  {!isPlaceholder && res.demIncumbent && (
                    <span className="text-[10px] font-semibold shrink-0 px-1 py-0.5 rounded" style={{ background: partySubtle(demParty), color: demAccent }}>Inc.</span>
                  )}
                </div>
                <div className="flex items-baseline gap-2 shrink-0">
                  <span className="text-xs tabular-nums w-16 text-right" style={{ color: "var(--app-text-very-muted)" }}>
                    {!isPlaceholder && (res.demVotes != null ? res.demVotes.toLocaleString() : "—")}
                  </span>
                  <span className="text-sm font-bold tabular-nums w-12 text-right" style={{ color: demAccent }}>
                    {isPlaceholder ? "—" : `${res.demPct.toFixed(1)}%`}
                  </span>
                </div>
              </div>

              {/* Rep row */}
              <div className="flex items-baseline gap-2 mb-1.5">
                <div className="flex min-w-0 flex-1 items-baseline gap-1.5">
                  {isPlaceholder ? (
                    <span className="text-sm font-semibold min-w-0 truncate" style={{ color: "var(--app-text-muted)" }}>TBD</span>
                  ) : (
                    <span className="text-sm font-semibold min-w-0 truncate" style={{ color: repAccent }}>
                      {res.repCandidate ? (
                        <CandidateLink name={res.repCandidate} state={state} className="hover:underline">{repName}</CandidateLink>
                      ) : repName}
                      {" "}({repParty})
                    </span>
                  )}
                  {!isPlaceholder && res.repIncumbent && (
                    <span className="text-[10px] font-semibold shrink-0 px-1 py-0.5 rounded" style={{ background: partySubtle(repParty), color: repAccent }}>Inc.</span>
                  )}
                </div>
                <div className="flex items-baseline gap-2 shrink-0">
                  <span className="text-xs tabular-nums w-16 text-right" style={{ color: "var(--app-text-very-muted)" }}>
                    {!isPlaceholder && (res.repVotes != null ? res.repVotes.toLocaleString() : "—")}
                  </span>
                  <span className="text-sm font-bold tabular-nums w-12 text-right" style={{ color: repAccent }}>
                    {isPlaceholder ? "—" : `${res.repPct.toFixed(1)}%`}
                  </span>
                </div>
              </div>

              {/* Bottom row: national diff + swing + progress bar */}
              <div className="flex items-center gap-2">
                {!isPlaceholder && res.nationalDiff != null && (() => {
                  const diffIsD = res.nationalDiff <= 0;
                  const diffAbs = Math.abs(res.nationalDiff).toFixed(1);
                  return (
                    <span
                      className="text-[11px] font-bold whitespace-nowrap shrink-0"
                      style={{ color: diffIsD ? "var(--party-dem)" : "var(--party-rep)" }}
                      title="National Differential: national popular vote minus district result"
                    >
                      N<span className="vh-lean" data-dir={diffIsD ? "d" : "u"}>{diffIsD ? "↓" : "↑"}</span>{diffIsD ? "D" : "R"}+{diffAbs}
                    </span>
                  );
                })()}
                {!isPlaceholder && swingVal != null && (() => {
                  const swingIsR = swingVal > 0;
                  const swingAbs = Math.abs(swingVal).toFixed(1);
                  return (
                    <span
                      className="text-[11px] font-bold whitespace-nowrap shrink-0"
                      style={{ color: swingVal === 0 ? "var(--app-text-muted)" : swingIsR ? "var(--party-rep)" : "var(--party-dem)" }}
                      title="Swing: change in margin vs previous election"
                    >
                      {swingVal === 0 ? `=${swingAbs}` : swingIsR ? <><span className="vh-lean" data-dir="r">→</span>R+{swingAbs}</> : <><span className="vh-lean" data-dir="l">←</span>D+{swingAbs}</>}
                    </span>
                  );
                })()}
                <div
                  className="ml-auto h-2 rounded-full overflow-hidden shrink-0"
                  style={{ width: "calc(3rem + 0.25rem + 4rem)", background: "var(--app-tab-bg)" }}
                >
                  {!isPlaceholder && (
                    <>
                      <div className="vh-bar-d h-full float-left" style={{ width: `${dWidth}%`, background: "#1b408c", animationDelay: `${enterMs + 140}ms` }} />
                      <div className="vh-bar-r h-full float-left" style={{ width: `${100 - dWidth}%`, background: "#be1c29", animationDelay: `${enterMs + 140}ms` }} />
                    </>
                  )}
                </div>
              </div>

              {!isPlaceholder && res.note && (
                <div
                  className="mt-1.5 text-[11px] leading-snug rounded px-2 py-1"
                  style={{ background: "var(--app-tab-bg)", color: "var(--app-text-muted)" }}
                >
                  {res.note}
                </div>
              )}
            </div>
          );
        })}
    </div>
  );

  if (bare) {
    return (scrollable || maxHeight) ? (
      <div className="overflow-y-auto pr-1" style={maxHeight ? { maxHeight } : undefined}>
        {cards}
      </div>
    ) : (
      <div>
        {cards}
      </div>
    );
  }

  return (
    <section
      className={`rounded-xl p-3 mb-0 ${(scrollable || maxHeight) ? "flex flex-col" : ""} ${layoutClassName}`}
      style={{ background: "var(--app-panel)", border: "1px solid var(--app-border)", ...(maxHeight ? { maxHeight } : {}) }}
    >
      <h2 className="text-[10px] uppercase tracking-wider font-semibold mb-2" style={{ color: "var(--app-text-muted)" }}>
        Past Race Results
      </h2>
      <div className={`flex flex-col ${isCompact ? "gap-2.5" : "gap-3"} ${(scrollable || maxHeight) ? "min-h-0 flex-1 overflow-y-auto pr-1" : ""}`}>
        {cards}
      </div>
    </section>
  );
}
