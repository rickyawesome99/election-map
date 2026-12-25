import { notFound } from "next/navigation";
import { StandfirstHeader } from "@/components/StandfirstHeader";
import RaceAudit from "@/components/audit/RaceAudit";

export const metadata = {
  title: "Race Audit",
  robots: { index: false, follow: false },
};

// One race at every level of the standard, as `npm run standard:lookup` prints it. Local only (see
// app/api/audit-race/route.ts): the deployed site has no such page.
export default function RaceAuditPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <div className="min-h-screen" style={{ background: "var(--app-bg)", color: "var(--app-text-primary)" }}>
      <StandfirstHeader kicker="Audit" title="Race Audit">
        One race at every level of the data standard: the race&rsquo;s own lines, then what its counties, districts and precincts
        add up to, the gap to the race total, the source of each, and every correction and check that names the race.
        Runs on this machine only.
      </StandfirstHeader>
      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-7 sm:pt-8 pb-10">
        <RaceAudit />
      </main>
    </div>
  );
}
