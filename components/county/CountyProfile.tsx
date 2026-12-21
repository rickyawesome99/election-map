import type { ReactNode } from "react";
import { marginToRating, getRatingColors, fmtLean, leanColor } from "@/lib/colorScale";
import StateCountyMap from "@/components/StateCountyMap";
import { titleSize } from "@/components/RaceHero";
import CountyTplCard from "@/components/CountyTplCard";
import CountyCompareCard from "@/components/CountyCompareCard";
import CountyTurnoutGraph from "@/components/CountyTurnoutGraph";
import DemographicsStrip from "@/components/DemographicsStrip";
import VoteHistoryTabbedSection from "@/components/VoteHistoryTabbedSection";
import { AboutRaceCard, PastElectionResultsSection, type DetailPastResult } from "@/components/PastResultsSections";
import { LedgerSectionHead, LedgerSubhead } from "@/components/LedgerSectionHead";
import { PAGE_CONTAINER, heroTint } from "@/lib/pageLayout";
import { StatePill, PILL } from "@/components/RaceHeroPills";
import type { CountyPagePayload } from "@/lib/countyPagePayload";

// One county page, drawn from its precomputed payload (lib/countyPagePayload.ts). Two callers: the
// server route app/states/[id]/counties/[fips]/page.tsx (what preview bots and search engines get)
// and components/county/CountyShell.tsx, which people get: a page built at deploy that fetches the
// county's static file and draws this in the browser, so a first visit never waits on a server.
//
// EDITING COUNTY PAGES — two steps, as for candidate pages (user decision 2026-12-19):
//  1. Data. Anything new this shows must be computed in lib/countyPageBuild.ts and added to the
//     payload type, then `npm run county-pages` rewrites public/county-data/ (the server version
//     computes the payload per request from the same function).
//  2. Page. Change this component; both versions pick it up.
// And:
//  - No server-only or big data imports here (lib/tplCompute, lib/final2026, components/
//    RaceDetailSections, data/*.ts modules, fs): whatever this imports is downloaded by every visitor.
//  - Title, redirects and not-found are written twice: components/county/CountyShell.tsx (people)
//    AND app/states/[id]/counties/[fips]/page.tsx (bots). Change both.

export function CountyProfile({ page }: { page: CountyPagePayload }) {
  const { fips, stateAbbr, stateName, countyName, areaLabel, results, tpl, trendLast, facts, description, demographics, turnout, compare, tplSlice, stateOffices } = page;
  const rating = tpl != null ? marginToRating(tpl) : null;
  const ratingColors = rating ? getRatingColors(rating) : null;
  const heroIsD = tpl != null && tpl <= 0;

  const checks = (label: string, value: ReactNode, title?: string) => (
    <span className="whitespace-nowrap" title={title}>{label} {value}</span>
  );
  const bold = (color: string, text: string) => <b className="font-bold tabular-nums" style={{ color }}>{text}</b>;

  // Every race runs long, so each list scrolls in a fixed height like the House pages' vote history.
  const raceList = (rows: DetailPastResult[], state?: string) => (
    <div className="county-spread-fade" style={{ maxHeight: 560, overflowY: "auto", overflowX: "hidden", paddingRight: 6 }}>
      <PastElectionResultsSection
        results={rows}
        state={state}
        fallbackYears={[2024, 2020, 2016, 2012, 2008]}
        showElectionType
        showSpecialBadgeForSpecialElections
        cardStyle="ledger"
        bare
      />
    </div>
  );

  return (
    <div className="min-h-screen" style={{ background: "var(--app-bg)", color: "var(--app-text-primary)" }}>

      {/* Hero — laid out like the House pages' (components/RaceHero.tsx): pills,
          the title with the model's checks under it, the state's county map at the right; the lean's tint fades out downward into the page. */}
      <div
        style={{
          background: tpl != null
            ? heroTint(heroIsD ? "var(--party-dem)" : "var(--party-rep)")
            : "var(--app-bg)",
        }}
      >
        <div className={`${PAGE_CONTAINER} pt-6 pb-[21px]`}>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <StatePill name={stateName} abbr={stateAbbr} />
              <span className={PILL} style={{ background: "var(--app-tab-bg)", color: "var(--app-text-primary)" }}>{areaLabel}</span>
              {rating && ratingColors && (
                <span className={PILL} style={{ background: ratingColors.bg, color: ratingColors.text }}>
                  {rating}
                </span>
              )}
            </div>
          </div>

          {/* The map hangs at the right, out of the flow, so the header is only as tall as its text. */}
          <div className="mt-2 relative">
            <div className="min-w-0 pr-40 sm:pr-72">
              <h1
                className="min-w-0"
                style={{ fontFamily: "var(--font-serif)", fontSize: titleSize(), fontWeight: 700, lineHeight: 0.95, letterSpacing: "-0.02em", textWrap: "balance", color: "var(--app-text-primary)" }}
              >
                {countyName}
              </h1>
              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[13px]" style={{ color: "var(--app-text-muted)" }}>
                {checks("County TPL", tpl != null ? bold(leanColor(tpl), fmtLean(tpl)) : bold("var(--app-text-very-muted)", "—"))}
                {trendLast != null && checks(
                  "Trend 2020→24",
                  bold(leanColor(trendLast), fmtLean(trendLast)),
                  "The county's 2020 to 2024 presidential shift, minus the change in the national environment TPL removes (every state counting equally, not the popular vote). A companion to County TPL, not part of it.",
                )}
              </div>
            </div>
            {/* The state's counties with this one highlighted — zoomable, click a county for its card. */}
            <div className="absolute right-0 -top-8 sm:-top-10 w-36 sm:w-64">
              <StateCountyMap inset stateAbbr={stateAbbr} stateName={stateName} height="clamp(130px, 32vw, 210px)" highlightFips={fips} showLabel={false} />
            </div>
          </div>
        </div>
      </div>

      <main className={`${PAGE_CONTAINER} pb-10`}>
        <div className="flex flex-col gap-8">
          <section>
            <AboutRaceCard bare fitFacts title={`About this ${areaLabel}`} items={facts} description={description ?? undefined}>
              {demographics && (
                <>
                  <LedgerSubhead rule={false} label="Demographics" meta="ACS 2020–24 5-year estimates." />
                  <DemographicsStrip {...demographics} layout="grid" />
                </>
              )}
            </AboutRaceCard>
          </section>

          {compare && (
            <section>
              <LedgerSectionHead label={`How ${countyName} Compares`} />
              <CountyCompareCard
                fips={fips}
                data={compare}
                stateName={stateName}
                name={countyName}
                areaLabel={areaLabel}
              />
            </section>
          )}

          {turnout.length > 0 && (
            <section>
              <CountyTurnoutGraph data={turnout} name={`${countyName} ${areaLabel}`} />
            </section>
          )}

          <VoteHistoryTabbedSection
            variant="plain"
            title="Past Race Results"
            defaultTabKey="race-results"
            tabs={[
              {
                key: "race-results",
                label: "Race Results",
                content: results.length > 0 ? raceList(results) : (
                  <p className="text-sm" style={{ color: "var(--app-text-very-muted)" }}>
                    No historical election results available for this {areaLabel.toLowerCase()}.
                  </p>
                ),
              },
              ...(stateOffices.length > 0 ? [{
                key: "state-offices",
                label: "State Offices",
                content: raceList(stateOffices, stateAbbr),
              }] : []),
            ]}
          />

          <CountyTplCard data={tplSlice} countyLabel={`${countyName} ${areaLabel}`} />
        </div>
      </main>
    </div>
  );
}
