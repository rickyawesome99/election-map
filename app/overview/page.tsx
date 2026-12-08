import Link from "next/link";
import PostElectionAnalysis from "@/components/post-election/PostElectionAnalysis";
import PostElectionSources from "@/components/post-election/PostElectionSources";
import { ELECTION_YEAR } from "@/lib/electionYear";
import { PAGE_CONTAINER, PAGE_HERO_BG, PAGE_HERO_TOP, PAGE_TITLE_STYLE } from "@/lib/pageLayout";
import { PAST_POST_ELECTION_YEARS } from "@/lib/postElectionTypes";
import { fmtDateTime } from "@/lib/resultsFormat";
import { houseNationalPopularVote, houseStatePopularVote, readResultsSnapshot } from "@/lib/resultsSnapshot";
import { readStateLegSnapshot } from "@/lib/stateLegResultsSnapshot";

// Since the election the Overview is the 2026 results: this page is the title and the post-election
// analysis (formerly /analysis/post-election, moved here 2026-11-17 by the user; that URL redirects
// here); the election-night box below it is in app/overview/layout.tsx, so it stays
// put when the year switcher moves to /overview/[year]. The forecast's national outlook moved to the
// Forecast tab (lib/outlookData.ts, user 2026-11-17).
// It is also the home page (/ redirects here), so its title says what the site holds and the 2026
// results sit under a heading of their own (user, 2026-11-30). /results is the one "2026 Results" page.
export default function OverviewPage() {
  const { asOf, rows } = readResultsSnapshot();
  const legislature = readStateLegSnapshot();
  return (
    <>
      <section style={{ background: PAGE_HERO_BG }}>
        <div className={`${PAGE_CONTAINER} ${PAGE_HERO_TOP} pb-3 sm:pb-4`}>
          <h1 style={PAGE_TITLE_STYLE}>U.S. election results, state to precinct</h1>
          <p className="mt-3 max-w-3xl text-base leading-relaxed" style={{ color: "var(--app-text-muted)" }}>
            Results for president, Senate, governor, U.S. House and all 99 state legislative chambers since 2012, by state, county,
            district and precinct. Every place has a partisan lean and every candidate a record against it.
          </p>
        </div>
      </section>
      <main className={`${PAGE_CONTAINER} pb-10 pt-2 sm:pt-0`}>
        <div className="mb-4 flex flex-wrap items-baseline gap-x-4 gap-y-1 pb-2" style={{ borderBottom: "2px solid var(--app-text-primary)" }}>
          <h2 className="text-2xl font-bold leading-tight tracking-tight" style={{ fontFamily: "var(--font-serif)" }}>{ELECTION_YEAR} at a glance</h2>
          <p className="text-sm" style={{ color: "var(--app-text-muted)" }}>
            As of <span className="font-semibold tabular-nums" style={{ color: "var(--app-text-primary)" }}>{fmtDateTime(asOf)}</span>
          </p>
          <Link href="/results" prefetch={false} className="ml-auto text-sm font-semibold underline decoration-dotted underline-offset-2" style={{ color: "var(--app-text-primary)" }}>
            Full {ELECTION_YEAR} results
          </Link>
        </div>
        <PostElectionAnalysis rows={rows} legislature={legislature.byState} year={ELECTION_YEAR} years={[ELECTION_YEAR, ...PAST_POST_ELECTION_YEARS]} housePvPrev={houseStatePopularVote(ELECTION_YEAR - 2)} nationalPvPrev={houseNationalPopularVote(ELECTION_YEAR - 2)} />
        <PostElectionSources legislatureAsOf={legislature.asOf} />
      </main>
    </>
  );
}
