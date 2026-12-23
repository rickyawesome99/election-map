"use client";

import { Fragment } from "react";
import Link from "next/link";
import { LedgerSectionHead, LedgerSubhead } from "@/components/LedgerSectionHead";
import DemographicsStrip from "@/components/DemographicsStrip";
import AtlasOutlook from "./AtlasOutlook";
import StateLegTplSection from "@/components/tpl/StateLegTplSection";
import { AtlasCandidatesSection, AtlasFundraisingSection, AtlasResultSection, CandidateLink, PARTY_COLOR, leadMargin, result2026Meta } from "./AtlasCandidates";
import { AtlasOverlayMap } from "./AtlasEraMaps";
import ElectionResultSplit from "@/components/ElectionResultSplit";
import AtlasRedistrictingHistory from "./AtlasRedistrictingHistory";
import AtlasPrecinctMap from "./AtlasPrecinctMap";
import RaceTurnoutGraph from "@/components/RaceTurnoutGraph";
import { stateLegTurnout } from "@/lib/raceTurnoutTypes";
import type { Chamber } from "@/data/stateLegDistricts";
import type { AtlasDistrict, AtlasEra, AtlasMoney, AtlasPresVote, AtlasResult, AtlasSpecial } from "@/lib/stateLegAtlas";
import { resultMargin } from "@/lib/stateLegAtlas";
import { formatReceipts } from "@/components/FundraisingLedger";
import { projectedMarginColor, fmtLean, leanColor } from "@/lib/colorScale";
import { PILL } from "@/components/RaceHeroPills";
import { SeatFact, SeatHolder } from "@/components/SeatSummary";
import { StatLine } from "@/components/ForecastLine";
import { useRevealOnce } from "@/lib/useRevealOnce";

// The race pages' stagger: 55 ms a row, capped so a long list doesn't trail.
const enter = (i: number) => Math.min(i, 8) * 55;

/** A section that rises in once it scrolls into view; rows inside hold their own entrance until then. */
function Reveal({ children, as = "section" }: { children: React.ReactNode; as?: "section" | "div" }) {
  const { ref, vh } = useRevealOnce<HTMLElement>(0.02);
  return as === "section"
    ? <section ref={ref} data-vh={vh} className="vh-in">{children}</section>
    : <div ref={ref as React.RefObject<HTMLDivElement | null>} data-vh={vh} className="vh-in">{children}</div>;
}

/** Margin text in the site's standard party colors (not the Safe/Likely/Lean shade scale). */
const marginText = (m: number) => projectedMarginColor(m);

/** A vote or projected margin: names the leader ("R+0.0"), "Even" only at an exact tie. */
function fmtMargin(v: number | null | undefined): string {
  if (v == null) return "—";
  if (v === 0) return "Even";
  return `${v > 0 ? "R" : "D"}+${Math.abs(v).toFixed(1)}`;
}

function Pill({ children }: { children: React.ReactNode }) {
  return <span className={`inline-block ${PILL}`} style={{ background: "var(--app-tab-bg)", color: "var(--app-text-muted)" }}>{children}</span>;
}

/** The latest election, for the facts under the incumbent: each winner, with the margin where one seat was up.
 *  The 2026 count uses the 2026 Election section's own margin, so the two always agree. */
function latestElection(district: AtlasDistrict): { label: string; winners: { name: string; party: string; shown?: string }[]; margin: { label: string; color: string } | null } | null {
  const res = district.result2026;
  if (res) {
    const won = res.races.flatMap((r) => r.candidates.filter((c) => c.winner));
    // Not called yet: the leader of a single-seat race, named as such.
    const winners = won.length ? won : res.seats === 1 && res.races[0]?.total > 0 ? res.races[0].candidates.slice(0, 1) : [];
    if (winners.length) {
      const only = res.races.length === 1 && res.races[0].seats === 1 ? res.races[0] : null;
      const special = res.races.every((r) => r.special) ? " special" : "";
      const lead = only ? leadMargin(only) : null;
      const margin = !only ? null : only.candidates.length === 1 ? { label: "unopposed", color: PARTY_COLOR[winners[0].party] }
        // Two finalists of one party: leadMargin names the leader, who is already named here.
        : lead && only.candidates[0].party === only.candidates[1]?.party ? { ...lead, label: lead.label.replace(/^.*(?=\+)/, "") } : lead;
      return { label: `2026${special} ${won.length ? "winner" : "leader"}${winners.length > 1 ? "s" : ""}`, winners, margin };
    }
  }
  const r = [...district.results].filter((x) => x.year < 2026).sort((a, b) => b.year - a.year)[0];
  if (!r) return null;
  const ranked = [...(r.candidates ?? [])].sort((a, b) => (b.votes ?? 0) - (a.votes ?? 0));
  const winners = ranked.filter((c) => c.winner);
  if (!winners.length) return null;
  const [a, b] = ranked;
  const margin = winners.length > 1 ? null
    : r.uncontested || !b ? { label: "unopposed", color: PARTY_COLOR[winners[0].party] }
    : r.totalVotes && a.votes != null && b.votes != null ? { label: `${a.party === b.party ? "" : a.party === "O" ? "I" : a.party}+${(((a.votes - b.votes) / r.totalVotes) * 100).toFixed(1)}`, color: PARTY_COLOR[a.party] }
    : null;
  return { label: `${r.year} winner${winners.length > 1 ? "s" : ""}`, winners, margin };
}

/** When a seat is next up. One on this year's ballot was filled in November: a regular race starts a full
 *  term, a special only finishes the one begun at the last regular election. Null where the term isn't known. */
function nextUp(last: number | null, next: number | null, special: boolean, electionYear: number, termYears: number | null, abbr: string, chamber: Chamber): number | null {
  if (next !== electionYear) return next;
  if (termYears == null) return null;
  // Illinois senators' terms run 2 or 4 years by a rotation the roster doesn't record.
  if (abbr.toUpperCase() === "IL" && chamber === "senate") return null;
  if (!special) return electionYear + termYears;
  return last != null && last + termYears > electionYear ? last + termYears : null;
}

// Chambers whose multi-member districts elect each seat as its own race (Washington's Position 1/2,
// Idaho's Seat A/B), so the label holds even when no 2026 ballot is loaded to show the posts.
const POST_CHAMBERS = new Set(["WA-house", "ID-house"]);

function eraLabel(eras: AtlasEra[], key: string): string {
  const e = eras.find((x) => x.key === key);
  if (!e) return key;
  return e.key === "current" ? "current map" : `${e.label} map`;
}

const SUBTLE: Record<string, string> = {
  D: "color-mix(in srgb, var(--party-dem) 14%, transparent)",
  R: "color-mix(in srgb, var(--party-rep) 14%, transparent)",
  O: "color-mix(in srgb, var(--party-ind) 14%, transparent)",
};

function WinnerCheck({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" className="shrink-0 self-center" role="img" aria-label="Won">
      <title>Won</title>
      <circle cx="8" cy="8" r="8" fill={color} />
      <path d="M4.5 8.3l2.3 2.3 4.7-5" fill="none" stroke="var(--app-bg)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** One line of a result block: name (party), Inc./post/won marks, money raised, then share and votes at right. */
function ResultLine({ name, party, color, pct, votes, incumbent, winner, post, raised, abbr }: {
  name: React.ReactNode; party: string; color: string; pct: string; votes: number | null | undefined;
  incumbent?: boolean; winner?: boolean; post?: string; raised?: React.ReactNode; abbr?: string;
}) {
  return (
    <div className="flex items-baseline gap-2 py-[3px]">
      <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
        <span className="text-sm font-semibold min-w-0" style={{ color }}>
          {typeof name === "string" && abbr ? <CandidateLink name={name} abbr={abbr} color={color} weight={600} /> : name}
          {party && <> ({party === "O" ? "I" : party})</>}
        </span>
        {incumbent && <span className="text-[10px] font-semibold shrink-0 px-1 py-0.5 rounded" style={{ background: SUBTLE[party] ?? SUBTLE.O, color }}>Inc.</span>}
        {post && <span className="text-[10px] font-semibold uppercase tracking-wider shrink-0" style={{ color: "var(--app-text-very-muted)" }}>{post}</span>}
        {winner && <WinnerCheck color={color} />}
        {raised}
      </div>
      <span className="text-xs tabular-nums w-16 text-right shrink-0" style={{ color: "var(--app-text-primary)" }}>{votes === undefined ? "" : votes == null ? "—" : votes.toLocaleString("en-US")}</span>
      <span className="text-sm font-bold tabular-nums w-14 text-right shrink-0" style={{ color }}>{pct}</span>
    </div>
  );
}

/**
 * A district's past general elections in the race pages' Vote History ledger: one block per year
 * with the serif year, an Unopposed pill, the money gap and any old map beside it, and the margin, then a line per candidate
 * (votes descending, as the source lists them) with share, votes and the cycle's money, and a foot
 * with the money gap and, for an election on superseded lines, the map it was held on.
 */
const winnerVotes = (r: AtlasResult) => (r.candidates ?? []).find((c) => c.winner)?.votes ?? null;
/** The regular rows without an Election Day special's own votes: the chamber's results count that race too
 *  (user rule 2026-12-21), and the special's row already shows it. */
function withoutSpecialCopies(results: AtlasResult[], specials: AtlasSpecial[] = []): AtlasResult[] {
  return results.filter((r) => {
    const v = winnerVotes(r);
    return v == null || !specials.some((sp) => sp.year === r.year && winnerVotes(sp) === v);
  });
}

function ElectoralHistory({ results: regular, specials = [], eras, abbr, chamber, money }: { results: AtlasResult[]; specials?: AtlasSpecial[]; eras: AtlasEra[]; abbr: string; chamber: Chamber; money: AtlasMoney[] }) {
  // Special elections sit among the regular ones by date; a special on a general-election day follows that year's regular row.
  const results: (AtlasResult & Partial<Pick<AtlasSpecial, "special">>)[] = [
    ...regular.map((r) => ({ r, k: `${r.year}-11-99` })),
    ...specials.map((r) => ({ r, k: r.special.date })),
  ].sort((a, b) => b.k.localeCompare(a.k)).map((x) => x.r);
  return (
    <div>
      {results.map((r, i) => {
        const m = resultMargin(r);
        const total = r.totalVotes ?? 0;
        const pct = (v: number | null | undefined) => (total > 0 && v != null ? `${((v / total) * 100).toFixed(1)}%` : "—");
        const cands = (r.candidates ?? []).filter((c) => c.votes == null || c.votes > 0);
        const yearMoney = r.special ? undefined : money.find((x) => x.year === r.year);
        const specialDay = r.special ? new Date(`${r.special.date}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : null;
        const byName = new Map((yearMoney?.candidates ?? []).map((c) => [c.name, c]));
        const oldMap = r.era !== "current";
        const enterMs = enter(i);
        return (
          <div key={r.special ? r.special.id : r.year} className="vh-row" style={{ padding: i === 0 ? "0.15rem 0 0.5rem" : "0.5rem 0", borderBottom: i === results.length - 1 ? "none" : "1px solid var(--app-border)", animationDelay: `${enterMs}ms` }}>
            <div className="flex items-baseline justify-between gap-2 mb-0.5">
              <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="tabular-nums shrink-0" style={{ fontFamily: "var(--font-serif)", fontSize: "1.375rem", fontWeight: 700, color: "var(--app-text-primary)" }}>{r.year}</span>
                {r.special && (
                  <Link prefetch={false} href={`/specials/${encodeURIComponent(r.special.id)}`} className="shrink-0 hover:underline underline-offset-2">
                    <Pill>Special, {specialDay}{r.special.round === "runoff" ? " runoff" : ""}</Pill>
                  </Link>
                )}
                {r.uncontested && <Pill>Unopposed</Pill>}
                {yearMoney?.gapPct != null && cands.length > 1 && (
                  <span className="text-xs font-semibold whitespace-nowrap shrink-0" style={{ color: "var(--app-text-muted)" }} title="Gap in the two parties' shares of the money raised">
                    Raised <span style={{ color: yearMoney.gapPct > 0 ? "var(--party-rep)" : "var(--party-dem)" }}>{yearMoney.gapPct > 0 ? "R" : "D"}+{Math.abs(yearMoney.gapPct).toFixed(0)}%</span>
                  </span>
                )}
                {oldMap && (
                  <span className="text-[11px] font-semibold whitespace-nowrap shrink-0 rounded px-1.5 py-0.5" style={{ background: "var(--app-tab-bg)", color: "var(--app-text-muted)" }} title="Held on superseded lines: see Redistricting history">
                    {eraLabel(eras, r.era).replace(/^./, (c) => c.toUpperCase())}
                  </span>
                )}
              </div>
              {r.noCount
                ? <span className="text-xs whitespace-nowrap shrink-0" style={{ color: "var(--app-text-very-muted)" }}>No count printed</span>
                : <span className="vh-margin tabular-nums whitespace-nowrap shrink-0" style={{ fontFamily: "var(--font-serif)", fontSize: "1.375rem", fontWeight: 700, color: m == null ? "var(--app-text-very-muted)" : marginText(m) }}>{fmtMargin(m)}</span>}
            </div>

            {cands.length > 0 ? cands.map((c, j) => {
              const color = PARTY_COLOR[c.party] ?? "var(--app-text-primary)";
              const mm = byName.get(c.name);
              const raised = yearMoney && c.party !== "O" ? (
                <span className="text-[11px] tabular-nums shrink-0" style={{ color: "var(--app-text-very-muted)" }}>
                  {mm?.matched ? `${formatReceipts(mm.contributions ?? 0)} raised` : "no filing"}
                </span>
              ) : null;
              const post = c.post ? (abbr.toUpperCase() === "ID" ? `Seat ${c.post}` : POST_CHAMBERS.has(`${abbr.toUpperCase()}-${chamber}`) ? `Pos. ${c.post}` : `Post ${c.post}`) : undefined;
              return <ResultLine key={`${c.name}-${j}`} name={c.shown ?? c.name} abbr={abbr} party={c.party} color={color} pct={r.noCount ? "" : pct(c.votes)} votes={r.noCount ? undefined : c.votes} incumbent={c.incumbent} winner={c.winner} post={post} raised={raised} />;
            }) : r.noCount ? (
              <p className="text-sm py-[3px]" style={{ color: "var(--app-text-muted)" }}>Candidates not on file</p>
            ) : (
              // Party totals only: the source printed the parties' votes, not the people.
              <>
                {r.demVotes != null && r.demVotes > 0 && <ResultLine name="Democrats" party="" color={PARTY_COLOR.D} pct={pct(r.demVotes)} votes={r.demVotes} />}
                {r.repVotes != null && r.repVotes > 0 && <ResultLine name="Republicans" party="" color={PARTY_COLOR.R} pct={pct(r.repVotes)} votes={r.repVotes} />}
                {r.othVotes != null && r.othVotes > 0 && <ResultLine name="Others" party="" color="var(--app-text-muted)" pct={pct(r.othVotes)} votes={r.othVotes} />}
              </>
            )}

          </div>
        );
      })}
    </div>
  );
}

type PresRow = { year: "2016" | "2020" | "2024"; thenEra: string | null; then: AtlasPresVote | null; now: AtlasPresVote | null };

/** Each presidential race on the lines in use that year and on today's lines, set like the
 *  Electoral history rows: the year and both margins in the serif, the map named small. */
function PresByBoundary({ rows, eras }: { rows: PresRow[]; eras: AtlasEra[] }) {
  const serif = { fontFamily: "var(--font-serif)", fontSize: "1.375rem", fontWeight: 700, lineHeight: 1.2 } as const;
  const muted = "var(--app-text-very-muted)";
  const head = "pb-1.5 text-[10.5px] font-bold uppercase tracking-wider";
  return (
    <div className="overflow-x-auto">
      <table className="w-full" style={{ borderCollapse: "collapse", fontVariantNumeric: "tabular-nums" }}>
        <thead>
          <tr style={{ borderBottom: "1px solid var(--app-border)", color: "var(--app-text-muted)" }}>
            <th className={`${head} pr-4 text-left`}>Election</th>
            <th className={`${head} pr-4 text-right`}>Lines then</th>
            <th className={`${head} pr-4 text-left`}>Map</th>
            <th className={`${head} text-right`}>Today&rsquo;s lines</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={row.year} className="vh-tr vh-hover" style={{ borderBottom: i === rows.length - 1 ? "none" : "1px solid var(--app-border)", animationDelay: `${enter(i)}ms` }}>
              <td className="py-2 pr-4" style={{ ...serif, color: "var(--app-text-primary)" }}>{row.year}</td>
              <td className="py-2 pr-4 text-right whitespace-nowrap" style={{ ...serif, color: row.then ? marginText(row.then.margin) : muted }}>{fmtMargin(row.then?.margin)}</td>
              <td className="py-2 pr-4 text-left text-xs whitespace-nowrap" style={{ color: "var(--app-text-muted)" }}>{row.thenEra ? eraLabel(eras, row.thenEra).replace(/^./, (c) => c.toUpperCase()) : ""}</td>
              <td className="py-2 text-right whitespace-nowrap">
                {row.now?.estimated && <span className="mr-1.5 text-[11px]" style={{ color: muted }}>est.</span>}
                <span className="vh-margin inline-block" style={{ ...serif, color: row.now ? marginText(row.now.margin) : muted }}>{fmtMargin(row.now?.margin)}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Which filings the "raised" figures come from, by cycle: sources differ by state and year, and some undercount. */
function MoneySources({ money }: { money: AtlasMoney[] }) {
  const bySource = new Map<string, number[]>();
  for (const m of money) bySource.set(m.source, [...(bySource.get(m.source) ?? []), m.year]);
  return (
    <p className="mt-1 text-xs" style={{ color: "var(--app-text-very-muted)" }}>
      Raised: each candidate&rsquo;s contributions for the cycle, per{" "}
      {[...bySource].map(([source, years], i) => (
        <span key={source}>{i > 0 && "; "}{source} ({[...years].sort((a, b) => a - b).join(", ")})</span>
      ))}
      . &ldquo;No filing&rdquo; is a candidate with none on record.
    </p>
  );
}

export default function AtlasDistrictDetail({
  abbr,
  chamber,
  district,
  eras,
  electionYear,
  selector,
  locatorMap,
  chamberLabel,
  onBack,
  stateName,
  precinctResults = false,
  termYears = null,
}: {
  abbr: string;
  chamber: Chamber;
  district: AtlasDistrict;
  eras: AtlasEra[];
  electionYear: number;
  /** The district selector, at the end of the pill row (under the title on a phone). */
  selector?: React.ReactNode;
  /** The chamber's locator map, at the right of the title line. */
  locatorMap?: React.ReactNode;
  /** "State House": the first pill reads "MN State House" and returns to the chamber's district explorer. */
  chamberLabel?: string;
  onBack?: () => void;
  stateName?: string;
  /** An election-year precinct return is on file for this chamber (colours the district map). */
  precinctResults?: boolean;
  /** The chamber's regular term length. */
  termYears?: number | null;
}) {
  const hasMoney = (district.money ?? []).some((m) => m.year !== electionYear);
  const regularRaces = withoutSpecialCopies(district.results, district.specials);
  const up = district.nextElection === electionYear || district.incumbents.some((i) => (i.nextElection ?? district.nextElection) === electionYear);
  const currentEra = eras.find((e) => e.key === "current");
  const latestRedraw = district.redistricting.at(-1);
  const redrawCount = district.redistricting.filter((e) => !e.unchanged).length;
  const counties = latestRedraw?.counties ?? [];
  const presRows = (["2016", "2020", "2024"] as const).map((y) => {
    const thenEra = district.presByEra.find((e) => e.years.includes(Number(y))) ?? (Number(y) >= 2024 ? district.presByEra.find((e) => e.era === "current") : undefined);
    return { year: y, thenEra: thenEra?.era ?? null, then: thenEra?.pres[y] ?? null, now: district.presCurrent[y] ?? null };
  });

  const pr = district.projection;
  const rating = pr?.contest === "contested" ? pr.rating ?? null : null;
  const headline = !pr || pr.contest === "not-up" ? null
    : pr.contest === "uncontested-D" ? { label: "Projected", value: "Safe D", color: "var(--party-dem)" }
    : pr.contest === "uncontested-R" ? { label: "Projected", value: "Safe R", color: "var(--party-rep)" }
    : pr.contest === "contested" && pr.margin != null ? { label: "Projected Margin", value: fmtMargin(pr.margin), color: marginText(pr.margin) }
    : pr.contest === "independent" && pr.indep ? (() => {
      const opp = pr.indep.slot === "D" ? "R" : "D", a = pr.indep.advantage;
      return { label: `Projected · ${pr.indep.name} vs ${opp}`, value: a === 0 ? "Even" : `${a > 0 ? "I" : opp}+${Math.abs(a).toFixed(1)}`, color: a > 0 ? "var(--party-ind)" : opp === "D" ? "var(--party-dem)" : "var(--party-rep)" };
    })()
    : pr.contest === "other" && pr.pI === 1 ? { label: "Projected", value: "Independent", color: "var(--party-ind)" }
    : pr.contest === "split" && pr.guaranteed ? { label: "Projected · decided by the field", value: `${pr.guaranteed.dem} D · ${pr.guaranteed.rep} R`, color: "var(--app-text-primary)" }
    : null;
  const pres24 = district.presCurrent["2024"]?.margin ?? null;
  const muted = "var(--app-text-very-muted)";
  const incs = district.incumbents;
  const joinNodes = (nodes: React.ReactNode[]) => nodes.map((n, i) => <span key={i}>{i > 0 && ", "}{n}</span>);
  const uniq = (xs: (number | null | undefined)[]) => [...new Set(xs.filter((x): x is number => x != null))];
  const special = !!district.candidates2026?.special;
  const nextElections = uniq((incs.length ? incs : [{ lastElection: null, nextElection: null }])
    .map((i) => nextUp(i.lastElection ?? district.lastElection, i.nextElection ?? district.nextElection, special, electionYear, termYears, abbr, chamber))).sort((a, b) => a - b);
  const latest = latestElection(district);
  // How many members the district elects: the sourced count where there is one (NH House), else the
  // most seen among today's incumbents and the 2026 ballot (a vacancy can hide one in either).
  const posts = new Set((district.candidates2026?.candidates ?? []).map((c) => c.post).filter((x): x is string => !!x && x !== "Special"));
  const members = district.seats ?? Math.max(incs.length, district.candidates2026?.seats ?? 0, posts.size, 1);
  const staggered = members > 1 && uniq(incs.map((i) => i.nextElection ?? district.nextElection)).length > 1;
  const byPost = members > 1 && (posts.size > 1 || POST_CHAMBERS.has(`${abbr.toUpperCase()}-${chamber}`));
  const districtType = members > 1
    ? `${members}-member district${byPost ? ", separate posts" : staggered ? ", staggered terms" : ""}${district.overlay ? " (floterial)" : ""}`
    : district.overlay ? "Floterial district" : null;
  // How many votes each voter casts. One race for all the seats is block voting: vote for up to
  // as many candidates as there are seats (a voter may stop at one). Posts are separate races,
  // one vote in each; a staggered district puts one seat on the ballot at a time.
  const votingRule = members <= 1 ? null
    : byPost ? `One vote in each of the ${Math.max(posts.size, members)} post races`
    : staggered ? "One vote; one seat is up at a time"
    : `Vote for up to ${members}; the top ${members} win`;
  // What doesn't fit a large figure: how the seat elects, who is leaving, the counties.
  const aboutItems: { label: string; value: React.ReactNode }[] = [
    ...(districtType ? [{ label: "Type", value: districtType }] : []),
    ...(votingRule ? [{ label: "Voting", value: votingRule }] : []),
    ...(district.outgoing2026?.length ? [{ label: "Incumbent not running", value: joinNodes(district.outgoing2026.map((o) => (
      <Fragment key={o.name}>
        {(incs.length !== 1 || incs[0].name !== o.name) && <><CandidateLink name={o.name} abbr={abbr} color={PARTY_COLOR[o.party] ?? "var(--app-text-primary)"} weight={700} />{o.party === "D" || o.party === "R" ? ` (${o.party})` : ""}{o.post ? ` (seat ${o.post})` : ""}{o.reason ? " · " : ""}</>}
        {o.reason && o.reason[0].toUpperCase() + o.reason.slice(1)}
      </Fragment>
    ))) }] : []),
    ...(counties.length ? [{ label: counties.length === 1 ? "County" : "Counties", value: counties.map((c) => `${c.county}${counties.length > 1 && c.popPct < 99 ? ` (${c.popPct.toFixed(0)}%)` : ""}`).join(", ") }] : []),
  ];
  // The line above the election, like a House page's: the frozen 2026 projection where the seat was up, then its lean.
  const stats = [
    ...(headline ? [{ label: "Proj.", value: headline.value, color: headline.color }] : []),
    // The district's TPL (the District TPL section below, lib/stateLegTpl.ts).
    ...(district.tpl != null ? [{ label: "TPL", value: fmtLean(district.tpl), color: leanColor(district.tpl) }] : []),
    { label: "2024 Pres.", value: fmtMargin(pres24), color: pres24 == null ? muted : marginText(pres24) },
  ];

  // The district on the precinct layer, below the race like a House page's county map: inside the
  // counted election, else inside the projected vote, else a section of its own.
  // The last time this seat was up before this year: the map's Swing baseline.
  // Both races need both parties on the ballot for a swing (an unopposed seat's precincts are all ±100,
  // or near it with write-ins); with no 2026 count yet, the precinct file decides.
  const prevElection = [...district.results].filter((r) => r.year < electionYear).sort((x, y) => y.year - x.year)[0] ?? null;
  const twoParty = (d: number | null | undefined, r: number | null | undefined) => (d ?? 0) > 0 && (r ?? 0) > 0;
  const swingBase = prevElection && !prevElection.uncontested && twoParty(prevElection.demVotes, prevElection.repVotes)
    && (!district.result2026 || twoParty(district.result2026.dem, district.result2026.rep)) ? prevElection : null;
  const districtMap = (
    <AtlasPrecinctMap
      abbr={abbr}
      stateName={stateName ?? abbr}
      chamber={chamber}
      districtKey={district.key}
      districtLabel={district.label}
      components={district.overlay ? district.components : undefined}
      year={electionYear}
      precinctResults={precinctResults}
      up={up}
      hasResult={!!district.result2026}
      chamberLabel={chamberLabel ?? (chamber === "house" ? "State House" : "State Senate")}
      previous={swingBase ? { year: swingBase.year, oldLines: swingBase.era !== "current" } : null}
    />
  );
  const turnout = stateLegTurnout(district, abbr, chamber, eras, electionYear);
  const mapInRace = !!district.result2026 || !!district.candidates2026;

  return (
    <div className="flex flex-col gap-8">
      {/* Header — set like the House race pages: the chamber pill with the district selector at the row's
          end, the title with the locator map at its right, demographics, who holds the seat and its facts. */}
      <div>
        <div className="vh-in flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex items-center gap-2 flex-wrap">
            {onBack && chamberLabel && (
              <button type="button" onClick={onBack} aria-label={`All ${chamberLabel} districts`} className={`${PILL} ix-lift hover:underline`} style={{ background: "var(--app-tab-bg)", color: "var(--app-text-primary)" }}>
                {abbr} {chamberLabel}
              </button>
            )}
          </div>
          {selector && <div className="hidden w-full max-w-sm sm:block">{selector}</div>}
        </div>
        <div className="mt-2 flex items-start justify-between gap-4">
          <div className="vh-in min-w-0" style={{ animationDelay: "60ms" }}>
            <h2 style={{ fontFamily: "var(--font-serif)", fontSize: "clamp(2rem, 5.5vw, 3.25rem)", fontWeight: 700, lineHeight: 0.95, letterSpacing: "-0.02em", textWrap: "balance" }}>
              {district.label}
            </h2>
            {selector && <div className="mt-3 sm:hidden">{selector}</div>}
          </div>
          {locatorMap && <div className="vh-in w-24 shrink-0 sm:-mb-6 sm:w-44 [&_svg]:max-h-20 sm:[&_svg]:max-h-28" style={{ animationDelay: "110ms" }}>{locatorMap}</div>}
        </div>

        <div className="vh-in" style={{ animationDelay: "110ms" }}>
          <LedgerSubhead rule={false} label="Demographics" meta={district.demographics ? "ACS 2020–24 5-year estimates." : undefined} />
          {district.demographics ? (
            <DemographicsStrip {...district.demographics} layout="grid" />
          ) : (
            <p className="text-sm" style={{ color: "var(--app-text-muted)" }}>No demographic data.</p>
          )}
        </div>

        <div className="vh-in mt-7" style={{ animationDelay: "160ms" }}>
          {incs.length === 0 ? <SeatHolder name="Vacant" party={null} /> : (
            <div className="flex flex-wrap gap-x-9 gap-y-3">
              {incs.map((inc) => (
                <SeatHolder key={inc.name} small={incs.length > 1} party={inc.party === "O" ? "I" : inc.party} name={<CandidateLink name={inc.name} abbr={abbr} color="var(--app-text-primary)" weight={700} />} />
              ))}
            </div>
          )}
          <div className="mt-4 flex flex-wrap gap-x-10 gap-y-3">
            {latest && (
              <SeatFact label={latest.label}>
                {latest.winners.map((w, i) => (
                  <Fragment key={w.name}>{i > 0 && ", "}<span style={latest.winners.length > 1 ? { color: PARTY_COLOR[w.party] } : undefined}>{w.shown ?? w.name}</span></Fragment>
                ))}
                {latest.margin && <> <span className="whitespace-nowrap" style={{ color: latest.margin.color }}>{latest.margin.label}</span></>}
              </SeatFact>
            )}
            {nextElections.length > 0 && <SeatFact label="Next election">{nextElections.join(", ")}</SeatFact>}
            {/* The year the current map was first used; the commission, enactment date and prior maps are left out. */}
            {currentEra?.years.length ? <SeatFact label="Map since">{currentEra.years[0]}</SeatFact> : null}
          </div>
          {aboutItems.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1.5">
              {aboutItems.map((it) => (
                <div key={it.label} className="text-[13px]" style={{ color: "var(--app-text-muted)" }}>
                  {it.label} <span className="font-semibold" style={{ color: "var(--app-text-primary)" }}>{it.value}</span>
                </div>
              ))}
            </div>
          )}
          <StatLine label={headline ? `${electionYear} forecast` : "District lean"} rating={rating} stats={stats} />
        </div>
      </div>

      {/* The counted election takes the place of the projected vote; a district with no result on file keeps the projection. */}
      {district.result2026 && (
        <Reveal>
          <LedgerSectionHead label={`${electionYear} Election`} meta={result2026Meta(district.result2026)} />
          <ElectionResultSplit rows={<AtlasResultSection district={district} abbr={abbr} />} map={districtMap} />
        </Reveal>
      )}
      {district.candidates2026 && (
        <>
          {!district.result2026 && <Reveal>
            <LedgerSectionHead label={district.projection?.votes ? `${electionYear} Projected Vote` : `${electionYear} Candidates`} meta={`${district.projection?.votes ? `${district.projection.votes.total.toLocaleString("en-US")} estimated votes · ` : ""}Ballotpedia list${district.candidates2026.seats && district.candidates2026.seats > 1 ? ` · ${district.candidates2026.seats} seats` : ""}`} />
            <AtlasCandidatesSection district={district} abbr={abbr} />
            <div className="mt-4">{districtMap}</div>
          </Reveal>}
        </>
      )}

      {!mapInRace && (
        <Reveal>
          <LedgerSectionHead label="District Map" meta="2024 precincts" />
          {districtMap}
        </Reveal>
      )}

      {district.projection && <Reveal as="div"><AtlasOutlook district={district} electionYear={electionYear} /></Reveal>}

      {/* Fundraising sits under the Forecast Calculation (user, 2026-11-27); shown where there is a 2026 field. */}
      {district.candidates2026 && (
        <Reveal>
          <LedgerSectionHead label="Fundraising" />
          <AtlasFundraisingSection district={district} electionYear={electionYear} />
        </Reveal>
      )}

      {/* President by boundary */}
      <Reveal>
        <LedgerSectionHead label="Presidential results by boundary" />
        <PresByBoundary rows={[...presRows].reverse()} eras={eras} />
      </Reveal>

      {/* Turnout: every regular election under this district number, 2026 included. */}
      {turnout.some((t) => t.votes != null) && (
        <Reveal>
          <RaceTurnoutGraph data={turnout} name={district.label} />
        </Reveal>
      )}

      {/* Electoral history */}
      <Reveal>
        {/* The /specials list links a legislative special here. */}
        <div id="electoral-history" style={{ scrollMarginTop: 72 }} />
        <LedgerSectionHead label="Electoral history" meta={`${regularRaces.length} general election${regularRaces.length === 1 ? "" : "s"}${district.specials?.length ? ` and ${district.specials.length} special election${district.specials.length === 1 ? "" : "s"}` : ""} for this district number`} />
        {district.results.length + (district.specials?.length ?? 0) === 0 ? (
          <p className="text-sm" style={{ color: "var(--app-text-muted)" }}>No results on file.</p>
        ) : (
          <div>
            <ElectoralHistory results={regularRaces} specials={district.specials} eras={eras} abbr={abbr} chamber={chamber} money={hasMoney ? district.money ?? [] : []} />
            {district.results.some((r) => r.era !== "current") && (
              <p className="mt-2 text-xs" style={{ color: "var(--app-text-very-muted)" }}>
                Rows on a superseded map are the race held under this district number on those lines, which may cover different ground than today&rsquo;s district. See Redistricting history.
              </p>
            )}
            {hasMoney && <MoneySources money={district.money ?? []} />}
          </div>
        )}
      </Reveal>

      {/* The legislative-district TPL (lib/stateLegTpl.ts): separate from the frozen 2026 lean above. */}
      {district.tpl != null && <Reveal as="div"><StateLegTplSection abbr={abbr} chamber={chamber} districtKey={district.key} label={district.label} /></Reveal>}

      {/* Redistricting */}
      <Reveal>
        <LedgerSectionHead label="Redistricting history" meta={redrawCount ? `${redrawCount} map change${redrawCount === 1 ? "" : "s"} since 2016` : undefined} />
        {district.overlay && district.components?.length ? (
          <div className="mb-5">
            <p className="text-sm mb-3" style={{ color: "var(--app-text-primary)", maxWidth: "72ch" }}>
              {district.label} is a floterial: an overlay district with no lines of its own, whose voters elect its member{district.seats != null && district.seats > 1 ? "s" : ""} in addition to those of the base districts it covers.
            </p>
            <AtlasOverlayMap abbr={abbr} chamber={chamber} districtKey={district.key} components={district.components} seats={district.seats} />
          </div>
        ) : null}
        {district.redistricting.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--app-text-muted)" }}>{district.overlay ? "No redistricting record: overlay districts have no polygon in the boundary files." : "Lines unchanged across the years on file."}</p>
        ) : (
          <AtlasRedistrictingHistory abbr={abbr} chamber={chamber} districtKey={district.key} entries={district.redistricting} eras={eras} />
        )}
      </Reveal>
      <p className="text-xs" style={{ color: "var(--app-text-very-muted)" }}>
        {abbr} {chamber === "house" ? "House" : "Senate"} district {district.key}. Presidential figures on superseded lines are area-apportioned from VTD returns; see the methodology for the measured error.
      </p>
    </div>
  );
}
