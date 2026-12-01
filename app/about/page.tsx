import type { Metadata } from "next";
import Link from "next/link";
import { electionYear } from "@/data/forecastData";
import { forecastsFor, getChamberSimulations } from "@/lib/final2026";
import { Section, Block, P, Defs } from "@/components/methodology/kit";
import { Margin } from "@/components/methodology-public/kit";
import { StandfirstHeader } from "@/components/StandfirstHeader";

export const metadata: Metadata = {
  title: "About",
  description: "What this site is, who runs it, and where its data comes from.",
};

const A = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <Link href={href} className="font-semibold underline decoration-dotted underline-offset-2" style={{ color: "var(--app-text-primary)" }}>{children}</Link>
);

const pct = (p: number) => `${Math.round(p * 100)}%`;

export default function AboutPage() {
  // The site is an archive of results first; the 2026 forecast is one section of it, in the past
  // tense (user, 2026-11-30). Examples for "Reading the forecast" come from the frozen final forecast:
  // the House control odds, and the Lean Senate race whose favorite had the best chance, to show
  // that a Lean rating can still come with long odds.
  const house = getChamberSimulations().house;
  const houseDem = house.pDemControl ?? 0.5;
  const houseFav = houseDem >= 0.5 ? { party: "Democrats", other: "Republicans", p: houseDem } : { party: "Republicans", other: "Democrats", p: 1 - houseDem };
  const lean = forecastsFor("senate")
    .filter((r) => r.contest === "contested" && r.rating.startsWith("Lean"))
    .map((r) => ({ r, fav: Math.max(r.probability, 1 - r.probability) }))
    .sort((a, b) => b.fav - a.fav)[0];

  return (
    <div className="min-h-screen" style={{ background: "var(--app-bg)", color: "var(--app-text-primary)" }}>
      <div className="mx-auto max-w-6xl px-4 pb-16 pt-6 sm:px-6 sm:pt-8">
        <StandfirstHeader title="About" size="large" bare>
          An atlas of U.S. election results from state down to precinct, with detailed history behind each seat, district, county
          and state. It also holds a forecast of the {electionYear} midterms, graded against the result. Built and run by CT Strategies.
        </StandfirstHeader>

        <Section id="whats-here" title="What's here">
          <div className="max-w-3xl space-y-7">
            <Defs items={[
              { term: <A href="/overview">Overview</A>, def: `The ${electionYear} results at a glance: the national vote, and every state's races and legislature in one grid. Earlier years are one step back.` },
              { term: "States", def: "A page for every state: its seats and who holds them, both legislative chambers, results since 2016, counties and demographics. Every county has a page under its state." },
              { term: "Chambers", def: <>The <A href="/house">House</A>, <A href="/senate">Senate</A>, <A href="/governor">governors</A> and <A href="/legislatures">state legislatures</A>: who won each chamber, the seats that changed hands, and a page for every seat and every past election.</> },
              { term: <A href="/years">Years</A>, def: `Each election year from 2016 to ${electionYear} as a whole: the national environment and the seats won and lost in every office.` },
              { term: <A href="/model">TPL</A>, def: "True Partisan Lean: each state's, district's and county's lean once candidates, incumbency and money are accounted for." },
              { term: <A href="/war">WAR</A>, def: "Wins Above Replacement: how far each candidate ran ahead of or behind what the seat and the year would predict, for every scored race since 2016." },
              { term: <A href="/precincts">Precincts</A>, def: "Results for every precinct in the country on one map: president, Senate, governor, U.S. House and both legislative chambers since 2016." },
              { term: <A href="/analysis">Analysis</A>, def: <>Turnout, the popular vote, pollster ratings, prediction markets and the election calendar, the <A href="/historical">Historical Results</A> map of past results by state, county and district, and the <A href="/forecast">{electionYear} forecast</A> with its <A href="/analysis/model-review">Model Review</A>.</> },
              { term: <A href="/district-finder">District Finder</A>, def: "Enter an address to see every seat it is represented in, who holds each, how its last election went, and the results in its precinct." },
              { term: <A href="/methodology">Methodology</A>, def: <>How every number is calculated, with backtests and a change log. The full list of sources is on the <A href="/sources">Sources</A> page.</> },
            ]} />
          </div>
        </Section>

        <Section id="data" title="Data and credits">
          <P>
            Election results, polls, fundraising, district boundaries and demographics come from public sources — among them state election
            offices, the U.S. Census Bureau, the Federal Election Commission, the MIT Election Data and Science Lab and Wikipedia. Every
            dataset, and
            what it is used for, is listed on the <A href="/sources">Sources</A> page.
          </P>
          <P>
            Precinct results and boundaries are built from files published by the Redistricting Data Hub, the Voting and Election
            Science Team (VEST) and the MIT Election Data and Science Lab, joined and checked against each state&rsquo;s official count.
          </P>
          <P>
            Candidate photos come from official government portraits, Wikimedia Commons and campaign materials, and belong to their
            respective owners. Maps use data © OpenStreetMap contributors.
          </P>
        </Section>

        <Section id="how-it-works" title={`The ${electionYear} forecast`}>
          <P>
            The site forecast every {electionYear} House, Senate and governor race and every state legislative chamber. Each race started from
            the seat&rsquo;s partisan lean, added the national environment from the generic ballot, and adjusted for incumbency, the
            candidates&rsquo; past performance and fundraising. Where a race had been polled, the result was blended with a polling average.
            Thousands of simulated elections, with shared national error, turned the races into chamber odds.
            The <A href="/methodology">Methodology</A> page shows each step, and how the model performed when run on the 2018–2024 elections.
          </P>
          <P>
            The forecast was locked on the morning of the election and has not changed since. The <A href="/forecast">Forecast</A> page
            shows it as it stood, and the <A href="/analysis/model-review">Model Review</A> grades every call against the result.
          </P>
        </Section>

        <Section id="reading-the-forecast" title="Reading the forecast"
          lede="Every forecast race came with the same three numbers: a margin, a chance of winning and a rating. Here is what each one means.">
          <div className="max-w-3xl space-y-7">
            <Defs items={[
              { term: "Margin", def: <>How far ahead the leading candidate was expected to finish, in percentage points. <Margin v={-3} /> means the Democrat was expected to win by 3 points, for example 51% to 48%. <Margin v={3} /> means the same for the Republican.</> },
              { term: "Chance of winning", def: <>How often a candidate wins when we run the election thousands of times with realistic polling errors. A candidate at 80% loses about 1 time in 5. So some 80% favorites should lose on election night. If none of them had, the numbers would have been too cautious.</> },
              { term: "Rating", def: <>A label for the margin: <strong>Tilt</strong> under 1 point, <strong>Lean</strong> 1 to 5, <strong>Likely</strong> 5 to 15, <strong>Safe</strong> 15 or more. On the House and Senate pages, Tilt races are grouped together as toss-ups.</> },
              { term: "80% range", def: "Where the result should land 8 times out of 10. It is shown for a race's margin and for each chamber's seat count." },
            ]} />
            <Block label="Why the rating follows the margin">
              <P>
                The margin is the forecast itself. The chance of winning also depends on how sure we are, so a well-polled race gets longer
                odds than an unpolled race with the same margin. Tying the rating to the margin keeps a &ldquo;Lean&rdquo; the same size of lead in
                every race.
                {lean && <> For example, <A href={`/senate/${lean.r.id.toLowerCase().replace(/-2$/, "2")}`}>{lean.r.state}&rsquo;s Senate race</A> was
                  rated {lean.r.rating} at <Margin v={lean.r.margin} />, but its favorite still won {pct(lean.fav)} of the simulations.</>}
              </P>
            </Block>
            <Block label="A seat page">
              <P>
                Each House, Senate and governor seat page now opens with the {electionYear} result. The forecast is still there beneath it:
                the rating, the projected margin and the chance of winning, with the polling average and the betting markets&rsquo; odds;
                fundraising; the polls, with how much of the forecast they made up; <strong>Forecast calculation</strong>, which shows each
                step from the seat&rsquo;s usual lean to the final margin; how the forecast moved over the year; and past results for the seat.
              </P>
            </Block>
            <Block label="The House and Senate">
              <P>
                The <A href="/forecast?chamber=house">House</A> and <A href="/forecast?chamber=senate">Senate</A> views of the Forecast page show the projected seat count, the number needed for control,
                the chance of control, a map colored by rating, and every race grouped from toss-up to safe. The final forecast
                gave {houseFav.party} a {pct(houseFav.p)} chance of winning the House. That means the {houseFav.other} won
                it in about {Math.max(1, Math.round((1 - houseFav.p) * 10))} of every 10 simulated elections, which is a real chance, not a long
                shot. The seat chart shows how many seats each party won across all of those simulations.
              </P>
            </Block>
            <Block label="State legislatures">
              <P>
                The <A href="/legislatures">Legislatures</A> page lists every state chamber that was on the ballot with its result. Each
                chamber&rsquo;s own page shows the seats before and after the election next to the final projection, the chance of control
                and 80% range of seats the forecast gave, and a table and map of every district. Click a district to see its results and
                candidates.
              </P>
            </Block>
            <P>
              How each of these numbers is calculated is on the <A href="/methodology">Methodology</A> page.
            </P>
          </div>
        </Section>

      </div>
    </div>
  );
}
