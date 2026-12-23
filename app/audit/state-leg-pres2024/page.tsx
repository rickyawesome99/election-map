import StateLegPres2024AuditTable from "@/components/StateLegPres2024AuditTable";
import { StandfirstHeader } from "@/components/StandfirstHeader";
import { presPastResults } from "@/lib/raceData";
import { stateLegPres2024, sumStateLegPres2024 } from "@/lib/stateLegPres2024";

export const metadata = {
  title: "State Leg 2024 President Audit",
  robots: { index: false, follow: false },
};

export default function StateLegPres2024AuditPage() {
  const official = Object.fromEntries(Object.entries(presPastResults).map(([abbr, list]) => [abbr, list.find((r) => r.year === 2024)]));
  const sums = Object.fromEntries(Object.entries(stateLegPres2024).map(([abbr, chambers]) => [abbr, { house: sumStateLegPres2024(chambers.house), senate: sumStateLegPres2024(chambers.senate) }]));
  return (
    <div className="min-h-screen" style={{ background: "var(--app-bg)", color: "var(--app-text-primary)" }}>
      <StandfirstHeader kicker="Audit" title="State Legislature 2024 President Audit">
        Sums the 2024 presidential vote across every state house and senate district (Nebraska&rsquo;s unicameral legislature
        counted once) and checks each chamber&rsquo;s total against the state&rsquo;s official result. A large difference points at a
        data gap or a crosswalk error.
      </StandfirstHeader>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-7 sm:pt-8 pb-6">
        <StateLegPres2024AuditTable official={official} sums={sums} />
      </main>
    </div>
  );
}
