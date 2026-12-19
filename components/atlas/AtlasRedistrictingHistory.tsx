"use client";

import { useState } from "react";
import type { Chamber } from "@/data/stateLegDistricts";
import type { StateLegRedistrictingEntry } from "@/data/stateLegRedistricting";
import type { AtlasEra } from "@/lib/stateLegAtlas";
import { RedrawFootnote, RedrawMapLabel, RedrawYearTabs } from "@/components/RedrawYearTabs";
import { AtlasTransitionMaps } from "./AtlasEraMaps";

/**
 * A legislative district's Redistricting History, in the House district page's format: a tab per
 * map that moved its lines, labelled by the map's first election and the presidential margin on the
 * old lines → the new lines (the last presidential election before that map), then the selected
 * map's description and before/after maps. A new map that left the district's lines alone (nothing
 * added, nothing given up) gets no tab.
 */
export default function AtlasRedistrictingHistory({ abbr, chamber, districtKey, entries, eras }: {
  abbr: string;
  chamber: Chamber;
  districtKey: string;
  /** Oldest first. */
  entries: StateLegRedistrictingEntry[];
  eras: AtlasEra[];
}) {
  const redraws = entries.filter((e) => !e.unchanged && e.firstYear != null);
  const [selected, setSelected] = useState<number | null>(() => redraws.at(-1)?.firstYear ?? null);
  if (redraws.length === 0) {
    return <p className="text-sm" style={{ color: "var(--app-text-muted)" }}>Lines unchanged across the maps on file.</p>;
  }
  const e = redraws.find((r) => r.firstYear === selected) ?? redraws.at(-1)!;
  const year = e.firstYear!;
  return (
    <div>
      <RedrawYearTabs tabs={redraws.map((r) => ({ year: r.firstYear!, old: r.presOld, new: r.presNew }))} selected={year} onSelect={setSelected} />
      <div className="mt-4">
        <RedrawMapLabel year={year} />
        <p className="text-sm mb-3" style={{ lineHeight: 1.55, color: "var(--app-text-primary)", textWrap: "pretty" }}>{e.text}</p>
        <AtlasTransitionMaps key={e.toEra} abbr={abbr} chamber={chamber} districtKey={districtKey} entry={e} eras={eras} />
      </div>
      <RedrawFootnote year={year} presYear={e.presYear} several={redraws.length > 1} />
    </div>
  );
}
