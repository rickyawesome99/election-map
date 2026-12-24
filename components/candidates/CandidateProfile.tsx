import Link from "next/link";
import type { CandidateHistoryEntry } from "@/lib/candidateIndex";
import { candidatePhoto, candidatePhotosBySlug } from "@/lib/candidatePhotos";
import { getRatingColors, fmtLean, leanColor } from "@/lib/colorScale";
import Image from "next/image";
import ScrollToTop from "@/components/ScrollToTop";
import BackLink from "@/components/BackLink";
import { PAGE_CONTAINER, PAGE_TITLE_STYLE, heroTint } from "@/lib/pageLayout";
import { LedgerSectionHead } from "@/components/LedgerSectionHead";
import { WarByCycle } from "@/components/candidates/WarByCycle";
import { Reveal } from "@/components/candidates/Reveal";
import { ExpandableRace } from "@/components/candidates/ExpandableRace";
import { WarRaceBreakdown } from "@/components/tpl/WarRaceBreakdown";
import { WAR_BAD, WAR_GOOD, careerWar } from "@/components/tpl/format";
import type { StateLegRace } from "@/lib/stateLegCandidateIndex";
import { StateLegCurrentRow } from "@/components/candidates/StateLegRaceRow";
import { signedLead } from "@/lib/rowMargin";
import { CandidateRaceRow, RaceMetric, type Contestant } from "@/components/candidates/CandidateRaceRow";
import type { CandidatePagePayload, CandidateResult2026, CandidateWarRow, StandardRaceRow, StandardRecord, StatewideRecord } from "@/lib/candidatePagePayload";
import type { LegWarSlim } from "@/components/tpl/types";
import { statesData } from "@/data/statesData";

// One candidate profile, drawn from its precomputed payload (lib/candidatePagePayload.ts). Two callers:
// the server route app/candidates/[slug]/page.tsx (what preview bots and search engines get) and
// CandidateShell, which people get: a page built at deploy that fetches the payload from a static
// file and draws this in the browser, so a first visit never waits on a server (next.config.ts).
//
// EDITING CANDIDATE PAGES — the server version is kept on purpose (named link previews, search
// engines, real 404s; user decision 2026-12-19), so a change is a two-step job:
//  1. Data. This component runs in the browser and cannot look anything up. Anything new it shows
//     must be added to the payload (lib/candidatePagePayload.ts type, lib/candidatePageBuild.ts
//     computation), then `npm run candidate-pages` rewrites BOTH copies: the server shards
//     (data/generated/candidate-pages/) and the browser buckets (public/candidate-data/).
//  2. Page. Change this component; both versions pick it up.
// And:
//  - No server-only or big data imports here (lib/tplCompute, lib/forecast, data/*.ts modules,
//    fs): whatever this imports is downloaded by every visitor's browser.
//  - Anything around the profile is written twice and must be changed in both places: the tab
//    title, old-spelling redirects and not-found are in components/candidates/CandidateShell.tsx
//    (people) AND app/candidates/[slug]/page.tsx (bots: generateMetadata, permanentRedirect,
//    notFound). Same for any future share card / Open Graph tags (server version only reaches bots).
//  - Check both: tests/e2e/candidate-shell.spec.ts covers the bot side by sending a bot user agent.

const GENERAL_ELECTION = "November 3, 2026";

function partyLabel(party: "D" | "R" | "I") {
  return party === "D" ? "Democrat" : party === "R" ? "Republican" : "Independent";
}

function partyAccent(party: "D" | "R" | "I") {
  if (party === "R") return "var(--party-rep)";
  if (party === "I") return "var(--party-ind)";
  return "var(--party-dem)";
}

function partySubtle(party: "D" | "R" | "I") {
  if (party === "R") return "var(--party-rep-subtle)";
  if (party === "I") return "var(--party-ind-subtle)";
  return "var(--party-dem-subtle)";
}

// A 2026 result's candidates as the race row draws them, in the order counted (most votes first).
const resultContestants = (result: CandidateResult2026): Contestant[] => result.contestants.map((c) => ({
  name: c.name, party: c.party, partyTag: c.partyTag, self: c.self, incumbent: c.incumbent, won: c.winner,
  votes: c.votes, pct: c.pct, href: c.slug ? `/candidates/${c.slug}` : undefined,
}));
// Under the margin of a race that is still being counted.
const countCaption = (result: CandidateResult2026) => (result.called ? undefined : result.counted != null ? `${Math.round(result.counted * 100)}% counted` : "not called");

const WAR_OFFICE = { house: "H", senate: "S", governor: "G", president: "P" } as const;

// The WAR rows behind one history entry: the seat's single row (matched on office, year and the
// seat id that ends the race path), or every state's row for a presidential year.
function warRowsFor(war: CandidateWarRow[], entry: CandidateHistoryEntry): CandidateWarRow[] {
  if (entry.raceType === "president") return war.filter((r) => r.office === "P" && r.year === entry.year);
  const seatId = entry.racePath.split("/").pop();
  return war.filter((r) => r.office === WAR_OFFICE[entry.raceType] && r.year === entry.year && r.seatId === seatId);
}

const fmtWar = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(1)}`;
const warColor = (v: number) => (v > 0 ? WAR_GOOD : v < 0 ? WAR_BAD : "var(--app-text-muted)");
/** A WAR figure on its tinted chip, as on the WAR tab. */
function WarFigure({ v }: { v: number }) {
  return <span className="rounded-full px-2 py-0.5" style={{ color: warColor(v), background: warBg(v) }}>{fmtWar(v)}</span>;
}
const warBg = (v: number) => `color-mix(in srgb, ${warColor(v)} 14%, transparent)`;

// Major parties by letter, anyone else by their own label ("Libertarian").
const legPartyTag = (party: string, label?: string) => (party === "D" || party === "R" ? party : label ? label.replace(/ Party$/, "") : "I");
// Biggest vote first; candidates without a count go last.
const byVotes = (a: Contestant, b: Contestant) =>
  a.votes != null || b.votes != null ? (b.votes ?? -1) - (a.votes ?? -1) : (b.pct ?? -1) - (a.pct ?? -1);

function raceTypeLabel(raceType: "house" | "senate" | "governor" | "president") {
  if (raceType === "house") return "U.S. House";
  if (raceType === "senate") return "U.S. Senate";
  if (raceType === "president") return "President";
  return "Governor";
}

// Fall back to vote counts when percentages are tied (e.g. IA-02 2020, 6-vote margin)
function wonEntry(entry: CandidateHistoryEntry): boolean {
  // Presidential elections are decided by the Electoral College, not the national
  // popular vote (e.g. 2016: Clinton led the popular vote but lost the election).
  if (entry.raceType === "president" && entry.demEV != null && entry.repEV != null) {
    return entry.side === "dem" ? entry.demEV > entry.repEV : entry.repEV > entry.demEV;
  }
  const wonByPct = entry.side === "dem" ? entry.demPct > entry.repPct : entry.repPct > entry.demPct;
  const tiedByPct = entry.demPct === entry.repPct;
  const wonByVotes = tiedByPct && entry.demVotes != null && entry.repVotes != null
    ? (entry.side === "dem" ? entry.demVotes > entry.repVotes : entry.repVotes > entry.demVotes)
    : null;
  return wonByVotes ?? wonByPct;
}


export function CandidateProfile({ page }: { page: CandidatePagePayload }) {
  const { federal, leg } = page;
  // Down-ballot statewide races (attorney general, secretary of state…); a person with no federal or
  // legislative record has a page from these alone.
  const sw: StatewideRecord | null = page.statewide ?? null;
  const swRaces = sw?.races ?? [];
  // Races read straight from the standard that none of the three records shows (special elections, districts no
  // longer on the map, a first round lost); a person none of the three knows has a page from these alone.
  const other: StandardRecord | null = page.other ?? null;
  const otherRaces = other?.races ?? [];

  // The federal record leads the profile where there is one; the state legislative record fills in,
  // then the statewide one.
  const legParty: "D" | "R" | "I" = leg?.party === "D" || leg?.party === "R" ? leg.party : "I";
  const candidate = federal ?? (leg ? {
    name: leg.name, slug: leg.slug, party: legParty, tab: "house" as const, state: leg.stateName,
    currentPosition: leg.position, currentRace: undefined, history: [],
  } : sw ? {
    name: sw.name, slug: sw.slug, party: sw.party, tab: "house" as const, state: sw.stateName,
    currentPosition: sw.position, currentRace: undefined, history: [],
  } : {
    name: other!.name, slug: other!.id, party: other!.party, tab: "house" as const, state: other!.stateName,
    currentPosition: undefined, currentRace: undefined, history: [],
  });
  // The photo registry is keyed by name and holds federal and governor candidates only, so a
  // legislator with no federal record who shares a name ("elizabeth-warren-ca") is someone else.
  const photo = federal ? candidatePhoto(federal.photoName ?? candidate.name, candidate.state) : candidatePhotosBySlug[leg?.slug ?? sw?.slug ?? other!.id] ?? null;
  const accent = partyAccent(candidate.party);
  const subtle = partySubtle(candidate.party);

  const legCurrent = (leg?.races ?? []).filter((r) => r.isCurrent);
  const legPast = (leg?.races ?? []).filter((r) => !r.isCurrent);
  const legPositionHref = leg?.positionHref ?? legCurrent[0]?.href ?? legPast[0]?.href;
  // Precomputed per race, aligned with leg.races (lib/candidatePageBuild.ts).
  const legRace = (race: StateLegRace) => page.legRaces[leg!.races.indexOf(race)];
  const legMoney = (race: StateLegRace) => legRace(race)?.money ?? null;
  // State legislative races are scored by lib/stateLegWar.ts; WAR is one statistic whatever the office.
  const legWarRows: LegWarSlim[] = (leg?.races ?? []).map((r) => legRace(r)?.war).filter((w): w is LegWarSlim => !!w).sort((a, b) => a.year - b.year);
  // A past Senate or Governor row opens that election's own page; everything else opens the seat page.
  const historyHref = (entry: CandidateHistoryEntry) => page.historyHrefs[candidate.history.indexOf(entry)] ?? entry.racePath;

  const backHref = candidate.currentRace?.racePath ?? (federal ? (candidate.tab === "president" ? "/analysis/popular-vote" : `/${candidate.tab}`) : leg ? legPositionHref ?? "/legislatures" : swRaces[0]?.href ?? otherRaces[0]?.href ?? "/");
  const raceTypeSuffix = candidate.tab === "house" ? " House" : candidate.tab === "senate" ? " Senate" : candidate.tab === "governor" ? " Governor" : " President";
  const backLabel =
    candidate.currentRace
      ? candidate.currentRace.raceName + raceTypeSuffix
      : federal
        ? candidate.tab === "house" ? "House Races" : candidate.tab === "senate" ? "Senate Races" : candidate.tab === "governor" ? "Governor Races" : "Popular Vote"
        : (legCurrent[0] ?? legPast[0]) ? `${leg!.stateName} ${(legCurrent[0] ?? legPast[0]).chamberLabel}`
        : !leg && swRaces[0] ? `${swRaces[0].stateName} ${swRaces[0].office}`
        : !leg && otherRaces[0] ? otherRaces[0].title.replace(/ · .*$/, "") : "State Legislatures";

  const currentEntries = candidate.history.filter(h => h.isCurrent);
  const pastEntries = candidate.history.filter(h => !h.isCurrent);
  // A current race with a 2026 result on file is a row of the electoral history; only a race
  // still without a count stays in the "2026 Race" section with its projection.
  const fedResult = (entry: CandidateHistoryEntry) => (federal ? page.historyResults2026?.[candidate.history.indexOf(entry)] ?? null : null);
  const legResult = (race: StateLegRace) => legRace(race)?.result2026 ?? null;
  const decidedEntries = currentEntries.filter((e) => fedResult(e));
  const legDecided = legCurrent.filter((r) => legResult(r));
  const legPending = legCurrent.filter((r) => !legResult(r));
  const currentRacePending = candidate.currentRace && !decidedEntries.some((e) => e.raceId === candidate.currentRace!.id) ? candidate.currentRace : undefined;
  const otherCurrentEntries = currentEntries.filter(e => e.raceId !== candidate.currentRace?.id && !fedResult(e));
  const results2026 = [...decidedEntries.map((e) => fedResult(e)!), ...legDecided.map((r) => legResult(r)!)];

  // The record counts every decided race, 2026 included once it is called.
  const swWins = swRaces.filter((r) => r.won).length;
  const wins = pastEntries.filter(wonEntry).length + (leg?.wins ?? 0) + results2026.filter((r) => r.won === true).length + swWins + otherRaces.filter((r) => r.won === true).length;
  const losses = (pastEntries.length - pastEntries.filter(wonEntry).length) + (leg?.losses ?? 0) + results2026.filter((r) => r.won === false).length + (swRaces.length - swWins) + otherRaces.filter((r) => r.won === false).length;

  // A statewide office held today names the position ahead of a legislative seat won no later.
  const swHeldYear = sw?.position ? swRaces.find((r) => r.href === sw.positionHref)?.year ?? 0 : 0;
  const legLastYear = Math.max(0, ...(leg?.races ?? []).map((r) => r.year));
  const swPosition = !federal?.currentPosition && sw?.position && (!leg?.position || swHeldYear >= legLastYear) ? sw.position : null;
  const positionLabel = federal?.currentPosition ? federal.currentPosition.split(" · ")[0] : swPosition ? swPosition.split(" · ")[0] : leg?.position ? leg.position.split(" · ")[0] : null;
  // A state legislator's seat is named next to the title and links to the district.
  const positionDetail = !federal?.currentPosition && !swPosition && leg?.position ? leg.position.split(" · ")[1] : null;

  // One timeline: federal and state legislative races interleaved, newest first.
  type Item = { year: number; order: number; node: React.ReactNode };
  const legProjections = new Map(legPending.map((r) => [r, legRace(r)?.projection ?? null]));
  const hasCurrent = !!currentRacePending || otherCurrentEntries.length > 0 || legPending.length > 0;
  const totalPast = pastEntries.length + legPast.length + results2026.length + swRaces.length + otherRaces.length;
  const onFile = `${totalPast} ${results2026.length > 0 || swRaces.some((r) => r.year === 2026) || otherRaces.some((r) => r.year === 2026) ? "" : "prior "}race${totalPast === 1 ? "" : "s"} on file`;

  // Wins Above Replacement, the same numbers as the WAR tab's candidate record (/war).
  const war: CandidateWarRow[] = page.war;
  // Every scored race of the career on one footing: federal, statewide and state legislative.
  const allWar = [...war, ...legWarRows].sort((a, b) => a.year - b.year);
  const career = careerWar(allWar);
  const isPresidential = war.some((r) => r.office === "P");
  const lastWar = allWar[allWar.length - 1];

  const stat = "tabular-nums leading-none";
  const statStyle = { fontFamily: "var(--font-serif)", fontSize: "clamp(1.6rem, 3.4vw, 2.1rem)", fontWeight: 700 } as const;
  const statLabel = "text-[11px] font-bold uppercase tracking-wider";

  return (
    <div className="min-h-screen" style={{ background: "var(--app-bg)", color: "var(--app-text-primary)" }}>
      <ScrollToTop />

      {/* Header: the portrait, the name in the site's serif, office and party, and the record
          figures, across the full column on the party's tint. */}
      <div style={{ background: heroTint(accent) }}>
        <header className={`${PAGE_CONTAINER} pb-6 pt-4`}>
          <BackLink fallbackHref={backHref} label={backLabel} />

          <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-end sm:gap-7">
            <div
              className="vh-in w-[112px] shrink-0 overflow-hidden flex items-center justify-center sm:w-[148px]"
              style={{ aspectRatio: "4 / 5", borderRadius: "10px", border: `2px solid ${accent}`, background: "var(--app-tab-bg)" }}
            >
              {photo ? (
                <Image src={photo} alt={candidate.name} width={148} height={185} className="w-full h-full object-cover object-top" />
              ) : (
                <svg viewBox="0 0 64 80" className="w-full h-full" fill="none">
                  <rect width="64" height="80" fill="var(--app-tab-bg)" />
                  <circle cx="32" cy="28" r="14" fill="var(--app-border)" />
                  <ellipse cx="32" cy="76" rx="25" ry="18" fill="var(--app-border)" />
                </svg>
              )}
            </div>

            <div className="vh-in min-w-0 flex-1" style={{ animationDelay: "70ms" }}>
              <h1 style={{ ...PAGE_TITLE_STYLE, textWrap: "balance" }}>{candidate.name}</h1>

              {positionLabel && (
                <p className="mt-2 text-[15px]" style={{ fontFamily: "var(--font-serif)", color: "var(--app-text-muted)" }}>
                  {positionDetail && legPositionHref ? <Link prefetch={false} href={legPositionHref} className="hover:underline">{positionLabel} &middot; {positionDetail}</Link>
                    : swPosition && sw?.positionHref ? <Link prefetch={false} href={sw.positionHref} className="hover:underline">{positionLabel}</Link>
                    : positionLabel}
                </p>
              )}

              <div className="flex items-center gap-1.5 flex-wrap mt-3">
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full" style={{ background: subtle, color: accent }}>
                  {leg && !federal && leg.party === "O" && legCurrent[0]?.partyLabel ? legCurrent[0].partyLabel.replace(/ Party$/, "")
                    : !leg && !federal && sw?.party === "I" && sw.partyLabel ? sw.partyLabel
                    : !leg && !federal && !sw && other?.partyLabel ? other.partyLabel.replace(/ Party$/, "") : partyLabel(candidate.party)}
                </span>
                {candidate.state && (() => {
                  const st = statesData.find((s) => s.name === candidate.state);
                  const cls = "text-xs font-semibold px-2.5 py-0.5 rounded-full";
                  const style = { background: "var(--app-tab-bg)", color: "var(--app-text-primary)", border: "1px solid var(--app-border)" };
                  return st
                    ? <Link prefetch={false} href={`/states/${st.id}`} aria-label={`View ${st.name} state page`} className={`${cls} ix-lift`} style={style}>{candidate.state}</Link>
                    : <span className={cls} style={{ ...style, color: "var(--app-text-muted)" }}>{candidate.state}</span>;
                })()}
              </div>

              {leg?.outgoing2026 && (
                <p className="text-[12px] mt-2" style={{ color: "var(--app-text-muted)" }}>
                  Not seeking re-election to <Link prefetch={false} href={leg.outgoing2026.href} className="hover:underline font-semibold">{leg.stateName} {leg.outgoing2026.districtShort}</Link> in 2026: {leg.outgoing2026.reason || leg.outgoing2026.category}.
                </p>
              )}
            </div>
          </div>

          {/* The record figures, closing the header above a rule. */}
          <div className="mt-6 flex flex-wrap items-end gap-x-10 gap-y-4 pb-5" style={{ borderBottom: "1px solid var(--app-border)" }}>
            <div className="vh-in" style={{ animationDelay: "140ms" }}>
              <div className={statLabel} style={{ color: "var(--app-text-muted)" }}>Race record</div>
              <div className={`${stat} mt-1.5`} style={statStyle}>
                <span style={{ color: wins ? WAR_GOOD : "var(--app-text-muted)" }}>{wins}W</span>
                <span style={{ color: "var(--app-text-very-muted)" }}>&ndash;</span>
                <span style={{ color: WAR_BAD }}>{losses}L</span>
              </div>
              <div className="mt-1.5 text-[11px]" style={{ color: "var(--app-text-very-muted)" }}>
                {leg && legPast.length > 0 && totalPast === legPast.length
                  ? <>{legPast.length} state legislative general{legPast.length === 1 ? "" : "s"} on file{legPast.some((r) => r.winner == null) ? ", some without a marked winner" : ""}</>
                  : onFile}
              </div>
            </div>
            {lastWar && (
              <>
                <div className="vh-in" style={{ animationDelay: "200ms" }} title={isPresidential ? "Average WAR per state per election: presidential WAR is scored state by state" : "Sum of WAR over every scored race: points of margin above a generic candidate of the same party against this opponent"}>
                  <div className={statLabel} style={{ color: "var(--app-text-muted)" }}>Career WAR</div>
                  <div className={`${stat} mt-1.5`} style={{ ...statStyle, color: warColor(career) }}>{fmtWar(career)}</div>
                  <div className="mt-1.5 text-[11px]" style={{ color: "var(--app-text-very-muted)" }}>
                    {isPresidential ? <>avg of {war.filter((r) => r.office === "P").length} state results{allWar.some((r) => r.office !== "P") ? " plus other races" : ""}</> : <>{allWar.length} scored race{allWar.length === 1 ? "" : "s"}</>}
                  </div>
                </div>
                <div className="vh-in" style={{ animationDelay: "260ms" }} title="The candidate's own effect as of their latest race: past residuals faded 0.8 per year">
                  <div className={statLabel} style={{ color: "var(--app-text-muted)" }}>Effect</div>
                  <div className={`${stat} mt-1.5`} style={{ ...statStyle, color: warColor(lastWar.effect) }}>{fmtWar(lastWar.effect)}</div>
                  <div className="mt-1.5 text-[11px]" style={{ color: "var(--app-text-very-muted)" }}>as of {lastWar.year}</div>
                </div>
              </>
            )}
          </div>
        </header>
      </div>

      <main className={`${PAGE_CONTAINER} flex flex-col gap-10 pb-14 pt-2`}>

          {allWar.length > 0 && (
            <Reveal>
              <LedgerSectionHead label="WAR by cycle" meta={isPresidential ? "average across the states, per election" : `${allWar.length} scored race${allWar.length === 1 ? "" : "s"}`}
                right={war.length > 0 ? <Link prefetch={false} href={`/war?c=${candidate.slug}`} className="text-xs hover:underline" style={{ color: "var(--app-text-muted)" }}>WAR breakdown &rsaquo;</Link> : undefined} />
              <WarByCycle rows={allWar} />
              <p className="mt-2 max-w-3xl text-[11px] leading-relaxed" style={{ color: "var(--app-text-very-muted)" }}>
                Wins Above Replacement: how many points better or worse the candidate ran than a replacement-level nominee of their party would have against the same opponent.
              </p>
            </Reveal>
          )}

          {hasCurrent && (() => {
            const { bg, text } = currentRacePending ? getRatingColors(currentRacePending.rating) : { bg: "", text: "" };
            const opponent = currentRacePending?.opponent;
            const nCurrent = (currentRacePending ? 1 : 0) + otherCurrentEntries.length + legPending.length;
            return (
              <Reveal>
                <div className="flex flex-col sm:flex-row sm:items-baseline gap-1.5 sm:gap-3 pb-3 mb-1" style={{ borderBottom: "2px solid var(--app-text-primary)" }}>
                  <h2 className="text-[11px] uppercase tracking-wider font-bold" style={{ color: "var(--app-text-muted)" }}>
                    {nCurrent > 1 ? "2026 Races" : "2026 Race"}
                  </h2>
                  <span className="text-xs" style={{ color: "var(--app-text-very-muted)" }}>
                    General &middot; {GENERAL_ELECTION}
                  </span>
                </div>

                {currentRacePending && (() => {
                  const r = currentRacePending;
                  // Projected two-party vote share per side, from the R-positive forecast margin.
                  const mine = r.side === "dem" ? 50 - r.margin / 2 : 50 + r.margin / 2;
                  const rows: Contestant[] = [
                    { name: candidate.name, party: candidate.party, partyTag: candidate.party, self: true, incumbent: r.incumbent, pct: mine, won: mine > 50 },
                    ...(opponent ? [{ name: opponent.name, party: opponent.party, partyTag: opponent.party, href: `/candidates/${opponent.slug}`, pct: 100 - mine, won: mine < 50 }] : []),
                  ].sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0));
                  return (
                    <div className="vh-in" style={{ borderBottom: otherCurrentEntries.length > 0 || legPending.length > 0 ? "1px solid var(--app-border)" : "none" }}>
                      <CandidateRaceRow year={2026} title={`${r.raceName} · ${raceTypeLabel(r.raceType)}`} href={r.racePath}
                        status={<span className="text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0" style={{ background: bg, color: text }}>{r.rating}</span>}
                        contestants={rows} demShare={50 - r.margin / 2} margin={r.margin} marginCaption="forecast" />
                    </div>
                  );
                })()}

                {otherCurrentEntries.map((entry, i) => (
                  <Link prefetch={false}
                    key={i}
                    href={entry.racePath}
                    className="flex items-center justify-between gap-3 py-3.5"
                    style={{ borderBottom: i < otherCurrentEntries.length - 1 || legPending.length > 0 ? "1px solid var(--app-border)" : "none" }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-sm font-semibold hover:underline truncate" style={{ color: "var(--app-text-primary)" }}>
                        {entry.raceName}
                      </span>
                      {entry.incumbent && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0" style={{ background: partySubtle(entry.party), color: partyAccent(entry.party) }}>
                          Inc.
                        </span>
                      )}
                    </div>
                    <span className="text-xs shrink-0" style={{ color: "var(--app-text-muted)" }}>
                      {raceTypeLabel(entry.raceType)}
                    </span>
                  </Link>
                ))}
                {legPending.map((race, i) => (
                  <StateLegCurrentRow key={`${race.chamber}-${race.district}-${i}`} race={race} projection={legProjections.get(race) ?? null} money={legMoney(race)} last={i === legPending.length - 1} />
                ))}
              </Reveal>
            );
          })()}

          <Reveal>
            <div className="flex flex-col sm:flex-row sm:items-baseline gap-1.5 sm:gap-3 pb-3 mb-1" style={{ borderBottom: "2px solid var(--app-text-primary)" }}>
              <h2 className="text-[11px] uppercase tracking-wider font-bold" style={{ color: "var(--app-text-muted)" }}>
                Electoral History
              </h2>
              <span className="text-xs" style={{ color: "var(--app-text-very-muted)" }}>
                {onFile}
              </span>
            </div>

            {totalPast === 0 ? (
              <div className="text-sm italic py-5" style={{ color: "var(--app-text-muted)" }}>
                No Recent Electoral History
              </div>
            ) : (
              ([
                ...decidedEntries.map((entry, i): Item => ({ year: entry.year, order: 0, node: renderFederal(entry, i, fedResult(entry)) })),
                ...legDecided.map((race, i): Item => ({ year: race.year, order: 1, node: renderLeg(race, i, legResult(race)) })),
                ...pastEntries.map((entry, i): Item => ({ year: entry.year, order: 0, node: renderFederal(entry, i) })),
                ...legPast.map((race, i): Item => ({ year: race.year, order: 1, node: renderLeg(race, i) })),
                ...swRaces.map((race, i): Item => ({ year: race.year, order: 2, node: renderStatewide(race, i) })),
                ...otherRaces.map((race, i): Item => ({ year: race.year, order: 3, node: renderOther(race, i) })),
              ] as Item[]).sort((a, b) => b.year - a.year || a.order - b.order).map((item, i, all) => (
                <div key={i} className="vh-in" style={{ animationDelay: `${Math.min(i, 8) * 60}ms`, borderBottom: i < all.length - 1 ? "1px solid var(--app-border)" : "none" }}>{item.node}</div>
              ))
            )}
          </Reveal>

      </main>
    </div>
  );

  // A race from the standard: everyone on the ballot of the round shown, the margin first place over second.
  function renderOther(race: StandardRaceRow, i: number) {
    const contestants: Contestant[] = race.contestants.map((c) => ({
      name: c.name, party: c.party, partyTag: c.partyTag, self: c.self, incumbent: c.incumbent, won: c.won, votes: c.votes, pct: c.pct,
      href: c.id && !c.self ? `/candidates/${c.id}` : undefined,
    }));
    const badge = "text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0";
    const muted = { background: "var(--app-tab-bg)", color: "var(--app-text-muted)" };
    return (
      <CandidateRaceRow key={`std-${i}`} year={race.year} won={race.won} href={race.href} title={race.title}
        badges={<>
          {race.special && <span className={badge} style={muted}>Special election</span>}
          {race.roundLabel && <span className={badge} style={muted}>{race.roundLabel}</span>}
          {race.unopposed && <span className={badge} style={muted}>Unopposed</span>}
          {race.seats && <span className={badge} style={muted}>{race.seats} seats</span>}
        </>}
        contestants={contestants} demShare={race.barShare} barParties={race.barParties} margin={race.margin} marginLabel={race.marginLabel}>
        {race.noCount && <div className="mt-2 text-xs italic" style={{ color: "var(--app-text-muted)" }}>No vote count on file for this race.</div>}
        {race.eliminated && <div className="mt-2 text-xs italic" style={{ color: "var(--app-text-muted)" }}>The race went on to a later round without this candidate.</div>}
      </CandidateRaceRow>
    );
  }

  // A down-ballot statewide race (attorney general, secretary of state…): the two candidates on file.
  function renderStatewide(race: StatewideRecord["races"][number], i: number) {
    const contestants: Contestant[] = [
      { name: candidate.name, party: race.party, partyTag: race.party === "I" ? race.partyLabel ?? "I" : race.party, self: true, incumbent: race.incumbent, won: race.won, votes: race.votes, pct: race.pct },
    ];
    const o = race.opponent;
    if (o) contestants.push({
      name: o.name, party: o.party, partyTag: o.party === "I" ? o.partyLabel ?? "I" : o.party, href: race.oppSlug ? `/candidates/${race.oppSlug}` : undefined,
      incumbent: o.incumbent, won: o.won, votes: o.votes, pct: o.pct,
    });
    const badge = "text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0";
    return (
      <CandidateRaceRow key={`sw-${i}`} year={race.year} won={race.won} href={race.href}
        title={`${race.stateName} ${race.office}${race.seat && !/^Seat \d/.test(race.seat) ? ` · ${race.seat}` : ""}`}
        badges={<>
          {race.special && <span className={badge} style={{ background: "var(--app-tab-bg)", color: "var(--app-text-muted)" }}>Special election</span>}
          {race.unopposed && <span className={badge} style={{ background: "var(--app-tab-bg)", color: "var(--app-text-muted)" }}>Unopposed</span>}
        </>}
        contestants={contestants.sort(byVotes)} demShare={race.demShare} margin={race.margin}>
        {race.noCount && <div className="mt-2 text-xs italic" style={{ color: "var(--app-text-muted)" }}>Declared elected without a vote: the state printed no count for this race.</div>}
      </CandidateRaceRow>
    );
  }

  // `result` = the 2026 count for a race decided this cycle, in place of the entry's own figures.
  function renderFederal(entry: CandidateHistoryEntry, i: number, result: CandidateResult2026 | null = null) {
    const won = result ? result.won : wonEntry(entry);
    const mine = entry.side === "dem";
    const ev = mine ? entry.demEV : entry.repEV;
    const oppEv = mine ? entry.repEV : entry.demEV;
    const evNote = (n: number | undefined) => (entry.raceType === "president" && n != null ? `${n} EV` : undefined);
    const contestants: Contestant[] = [
      { name: candidate.name, party: entry.party, partyTag: entry.party, self: true, incumbent: entry.incumbent, won,
        votes: mine ? entry.demVotes : entry.repVotes, pct: mine ? entry.demPct : entry.repPct, note: evNote(ev) },
    ];
    if (entry.oppName) contestants.push({
      name: entry.oppName, party: entry.oppParty, partyTag: entry.oppParty, href: entry.oppSlug ? `/candidates/${entry.oppSlug}` : undefined, won: !won,
      votes: mine ? entry.repVotes : entry.demVotes, pct: mine ? entry.repPct : entry.demPct, note: evNote(oppEv),
    });
    // Second place went to neither nominee on file: that candidate gets a line, and the bar and the margin are first against second.
    const second = entry.runnerUp;
    if (second) contestants.push({ name: second.name, party: second.party, partyTag: second.partyLabel ?? second.party, won: false, votes: second.votes, pct: second.pct });
    const demWon = entry.demPct > entry.repPct;
    const leftPct = second && !demWon ? second.pct : entry.demPct, rightPct = second && demWon ? second.pct : entry.repPct;
    const two = leftPct + rightPct;
    const pastBar: [string, string] | undefined = second && (demWon ? ["D", second.party] : [second.party, "R"]);
    const entryWar = warRowsFor(war, entry);
    const title = `${entry.raceName} · ${raceTypeLabel(entry.raceType)}`;
    // A single-seat race opens its step-by-step WAR calculation, the WAR tab's, when the row is clicked.
    const calc = entryWar.length === 1 ? entryWar[0] : null;
    // A race decided this cycle names its opponent on the current-race record, not on the entry.
    const current = entry.raceId === candidate.currentRace?.id ? candidate.currentRace?.opponent : undefined;
    const oppName = entry.oppName ?? current?.name, oppParty = entry.oppName ? entry.oppParty : current?.party ?? entry.oppParty;
    const row = (
      <CandidateRaceRow key={`${result ? "now" : "past"}-${i}`} expandable={!!calc} year={entry.year} title={title} href={historyHref(entry)} won={won}
        marginCaption={result ? countCaption(result) : undefined}
        contestants={result ? resultContestants(result) : contestants.sort(byVotes)}
        demShare={result ? result.demShare : two > 0 ? (leftPct / two) * 100 : null} barParties={result ? result.barParties : pastBar}
        margin={result ? result.margin : second ? signedLead({ ...entry, totalVotes: (second.votes / second.pct) * 100 }) : entry.repPct - entry.demPct}>
        {entryWar.length === 1 && (() => {
          const w = entryWar[0];
          return (
            <dl className="mt-3.5 flex flex-wrap gap-x-7 gap-y-2.5">
              <RaceMetric label="Expected" title="Generic vs generic: how the place voted on the rest of its ballot that year, plus incumbency and structural money"><span style={{ color: leanColor(w.expected) }}>{fmtLean(w.expected)}</span></RaceMetric>
              <RaceMetric label="vs opponent" title="What a replacement-level, non-incumbent nominee would be expected to get against this specific opponent"><span style={{ color: leanColor(w.vsOpp) }}>{fmtLean(w.vsOpp)}</span></RaceMetric>
              <RaceMetric label="Residual" title="Actual minus Expected, naming the party the result favored over the generic expectation, before it is divided between the two candidates"><span style={{ color: leanColor(w.actual - w.expected) }}>{fmtLean(w.actual - w.expected)}</span></RaceMetric>
              <RaceMetric label="WAR" title="Wins Above Replacement: actual margin minus vs-opponent, signed toward this candidate"><WarFigure v={w.war} /></RaceMetric>
              {w.oppWar != null && <RaceMetric label="Opp WAR" title={`The opponent's own Wins Above Replacement in this race${entry.oppName ? ` (${entry.oppName})` : ""}`}><WarFigure v={w.oppWar} /></RaceMetric>}
            </dl>
          );
        })()}
        {entryWar.length > 1 && (() => {
          const avg = entryWar.reduce((t, r) => t + r.war, 0) / entryWar.length;
          const best = entryWar.reduce((b, r) => (r.war > b.war ? r : b));
          const worst = entryWar.reduce((b, r) => (r.war < b.war ? r : b));
          const opp = entryWar.filter((r) => r.oppWar != null);
          const oppAvg = opp.length ? opp.reduce((t, r) => t + (r.oppWar ?? 0), 0) / opp.length : null;
          return (
            <dl className="mt-3.5 flex flex-wrap gap-x-7 gap-y-2.5">
              <RaceMetric label={`WAR · avg of ${entryWar.length} states`} title="Presidential WAR is scored state by state; this is the average over the states"><WarFigure v={avg} /></RaceMetric>
              <RaceMetric label={`Best · ${best.state}`}><span style={{ color: warColor(best.war) }}>{fmtWar(best.war)}</span></RaceMetric>
              <RaceMetric label={`Worst · ${worst.state}`}><span style={{ color: warColor(worst.war) }}>{fmtWar(worst.war)}</span></RaceMetric>
              {oppAvg != null && <RaceMetric label="Opp WAR · avg" title="The opponent's WAR, averaged over the same states"><WarFigure v={oppAvg} /></RaceMetric>}
            </dl>
          );
        })()}
      </CandidateRaceRow>
    );
    return calc
      ? <ExpandableRace key={`x-${result ? "now" : "past"}-${i}`} label={`${entry.year} ${title}`} panel={<WarRaceBreakdown row={calc} ownPage opp={oppName && calc.oppWar != null ? { candidate: oppName, party: oppParty, war: calc.oppWar } : null} />}>{row}</ExpandableRace>
      : row;
  }

  // A state legislative general, in the same layout minus the fundraising line. A scored race (one
  // seat, one Democrat against one Republican) carries its legislative WAR figures and opens the
  // same step-by-step calculation the federal rows do.
  function legWarMetrics(w: LegWarSlim) {
    return (
      <dl className="mt-3.5 flex flex-wrap gap-x-7 gap-y-2.5">
        <RaceMetric label="Expected" title="Generic vs generic: how the seat voted on the rest of its ballot that year, plus the chamber's other races and incumbency"><span style={{ color: leanColor(w.expected) }}>{fmtLean(w.expected)}</span></RaceMetric>
        <RaceMetric label="vs opponent" title="What a replacement-level, non-incumbent nominee would be expected to get against this specific opponent"><span style={{ color: leanColor(w.vsOpp) }}>{fmtLean(w.vsOpp)}</span></RaceMetric>
        <RaceMetric label="Residual" title="Actual minus Expected, naming the party the result favored over the generic expectation, before it is divided between the two candidates"><span style={{ color: leanColor(w.actual - w.expected) }}>{fmtLean(w.actual - w.expected)}</span></RaceMetric>
        <RaceMetric label="WAR" title="Legislative Wins Above Replacement: actual margin minus vs-opponent, signed toward this candidate"><WarFigure v={w.war} /></RaceMetric>
        {w.opp && <RaceMetric label="Opp WAR" title={`${w.opp.candidate}'s own WAR in this race`}><WarFigure v={w.opp.war} /></RaceMetric>}
      </dl>
    );
  }
  function withLegWar(race: StateLegRace, w: LegWarSlim | undefined, key: string, row: React.ReactElement) {
    return w
      ? <ExpandableRace key={`x-${key}`} label={`${race.year} ${race.stateName} ${race.chamberLabel} ${race.districtShort}`} panel={<WarRaceBreakdown row={w} ownPage opp={w.opp} />}>{row}</ExpandableRace>
      : row;
  }
  function renderLeg(race: StateLegRace, i: number, result: CandidateResult2026 | null = null) {
    const w = legRace(race)?.war;
    if (result) {
      return withLegWar(race, w, `leg-now-${i}`,
        <CandidateRaceRow key={`leg-now-${i}`} expandable={!!w} year={race.year} won={result.won} href={race.href} marginCaption={countCaption(result)}
          title={`${race.stateName} ${race.chamberLabel} · ${race.districtShort}${race.post ? ` (${race.post})` : ""}`}
          badges={<>
            {race.special && <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0" style={{ background: "var(--app-tab-bg)", color: "var(--app-text-muted)" }}>Special election</span>}
            {race.seats != null && race.seats > 1 && !race.special && <span className="text-[10px] shrink-0" style={{ color: "var(--app-text-very-muted)" }}>{race.seats} seats</span>}
          </>}
          contestants={resultContestants(result)} demShare={result.demShare} margin={result.margin}>
          {w && legWarMetrics(w)}
        </CandidateRaceRow>
      );
    }
    const pctOf = (v: number | null) => (race.totalVotes && v != null ? (v / race.totalVotes) * 100 : null);
    const contestants: Contestant[] = [
      { name: candidate.name, party: race.party, partyTag: legPartyTag(race.party, race.partyLabel), self: true, incumbent: race.incumbent, won: race.winner,
        votes: race.votes, pct: race.share ?? pctOf(race.votes), note: race.writeIn ? "write-in" : undefined },
      ...race.others.map((o): Contestant => ({
        name: o.name, party: o.party, partyTag: legPartyTag(o.party, o.partyLabel), href: `/candidates/${o.slug}`, incumbent: o.incumbent, won: o.winner,
        votes: o.votes, pct: pctOf(o.votes), note: o.writeIn ? "write-in" : undefined,
      })),
    ];
    const two = (race.demVotes ?? 0) + (race.repVotes ?? 0);
    return withLegWar(race, w, `leg-${i}`,
      <CandidateRaceRow key={`leg-${i}`} expandable={!!w} year={race.year} won={race.winner} href={race.href}
        title={`${race.stateName} ${race.chamberLabel} · ${race.districtShort}${race.post ? ` (${race.post})` : ""}`}
        badges={<>
          {race.uncontested && <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0" style={{ background: "var(--app-tab-bg)", color: "var(--app-text-muted)" }}>Unopposed</span>}
          {race.seats != null && race.seats > 1 && <span className="text-[10px] shrink-0" style={{ color: "var(--app-text-very-muted)" }}>{race.seats} seats</span>}
          {race.era !== "current" && <span className="text-[10px] shrink-0" style={{ color: "var(--app-text-very-muted)" }}>{race.eraLabel}</span>}
        </>}
        contestants={contestants.sort(byVotes)} demShare={two > 0 ? ((race.demVotes ?? 0) / two) * 100 : null} margin={race.noCount ? null : race.margin}>
        {race.noCount && <div className="mt-2 text-xs italic" style={{ color: "var(--app-text-muted)" }}>Declared elected without a vote: the state printed no count for this race.</div>}
        {w && legWarMetrics(w)}
      </CandidateRaceRow>
    );
  }
}
