import DistrictFinder from "@/components/DistrictFinder";
import { TPL_GLOBAL_CONSTANTS } from "@/data/tplModelData";

export const metadata = {
  title: "District Finder",
  description: "Enter any US address to see its congressional district, state legislative districts and precinct, who represents it, and how each seat last voted.",
};

export default function DistrictFinderPage() {
  return (
    <div style={{ background: "var(--app-bg)", color: "var(--app-text-primary)" }}>
      <main className="mx-auto max-w-7xl px-4 pb-6 pt-3 sm:px-6 lg:pb-3">
        {/* No title band: on a wide screen the search, the map and the result section fill one view. */}
        <h1 className="sr-only">District Finder</h1>
        {/* The precinct trend blends a year's races with TPL's race-type weights, as /precincts does. */}
        <DistrictFinder tplWeights={{ presidential: TPL_GLOBAL_CONSTANTS.RACE_TYPE_WEIGHTS, midterm: TPL_GLOBAL_CONSTANTS.RACE_TYPE_WEIGHTS_MIDTERM }} />
      </main>
    </div>
  );
}
