import TopStatewideExplorer from "@/components/TopStatewideExplorer";
import { Fig, StandfirstHeader } from "@/components/StandfirstHeader";
import { fmtMargin } from "@/lib/colorScale";
import { topStatewideStates } from "@/lib/topStatewide";

export const metadata = {
  title: "Top Statewide Performance",
  description: "Each state's widest statewide win for a Democrat and for a Republican since 2012, across president, U.S. Senate, governor and statewide offices, mapped by county.",
};

export default function TopPerformancePage() {
  const states = topStatewideStates();
  const races = states.reduce((n, s) => n + s.races, 0);
  const setAside = states.reduce((n, s) => n + s.setAside, 0);
  const bestD = states.reduce((a, b) => (b.dem.margin < a.dem.margin ? b : a));
  const bestR = states.reduce((a, b) => (b.rep.margin > a.rep.margin ? b : a));
  const firstYear = Math.min(...states.flatMap((s) => [s.dem.year, s.rep.year]));
  const lastYear = Math.max(...states.flatMap((s) => [s.dem.year, s.rep.year]));

  return (
    <div className="min-h-screen" style={{ background: "var(--app-bg)", color: "var(--app-text-primary)" }}>
      <StandfirstHeader kicker="Reference" title="Top Statewide Performance">
        Each state&rsquo;s widest statewide margin for a Democrat and for a Republican, out of <Fig>{races.toLocaleString()}</Fig> elections
        from {firstYear} to {lastYear}. The widest of all: {bestR.rep.rep.name}&rsquo;s{" "}
        <Fig><span style={{ color: "var(--party-rep)" }}>{fmtMargin(bestR.rep.margin)}</span></Fig> in {bestR.name} in {bestR.rep.year} and{" "}
        {bestD.dem.dem.name}&rsquo;s <Fig><span style={{ color: "var(--party-dem)" }}>{fmtMargin(bestD.dem.margin)}</span></Fig> in {bestD.name} in {bestD.dem.year}.
      </StandfirstHeader>

      <main className="mx-auto max-w-7xl px-4 pb-14 pt-7 sm:px-6 sm:pt-8">
        <TopStatewideExplorer states={states} />
        <div className="mt-8 max-w-3xl space-y-1.5 text-xs leading-relaxed" style={{ color: "var(--app-text-very-muted)" }}>
          <p>
            <strong>Eligible races:</strong> president, U.S. Senate, governor and the tracked statewide offices (attorney general,
            secretary of state, treasurer and the like), {firstYear}&ndash;{lastYear}, special elections included. A race decided in a
            runoff counts on its runoff.
          </p>
          <p>
            <strong>Set aside:</strong> {setAside.toLocaleString()} races with no Democrat or no Republican on the ballot, or with an
            independent or a second candidate of the same party as the main opponent, or where the Democrat and the Republican
            did not finish first and second.
          </p>
          <p>
            <strong>Margin:</strong> the gap between the Democrat and the Republican, in points of all votes. Where a party never
            won, its best race is its narrowest loss.
          </p>
        </div>
      </main>
    </div>
  );
}
