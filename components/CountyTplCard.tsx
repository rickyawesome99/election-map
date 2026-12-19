import { LedgerSectionHead } from "@/components/LedgerSectionHead";
import { CountySection } from "@/components/tpl/CountySection";
import type { CountyPageData } from "@/components/tpl/types";

// The TPL calculation on a county page: the model's rows are built ahead of time
// (lib/modelSlices.ts countyModelSlice, via lib/countyPageBuild.ts) and laid out by the client
// section like a State TPL page (matrix, races behind the cell, result).
export default function CountyTplCard({ data, countyLabel }: { data: CountyPageData | null; countyLabel: string }) {
  // Kalawao County, HI and the District of Columbia have no county-level rows the model can
  // rest on: say so instead of showing a fabricated EVEN.
  if (!data) {
    return (
      <section>
        <LedgerSectionHead label="County TPL" />
        <p className="text-sm" style={{ color: "var(--app-text-very-muted)" }}>
          Not enough countywide election history to compute a True Partisan Lean for {countyLabel}.
        </p>
      </section>
    );
  }
  return <CountySection data={data} />;
}
