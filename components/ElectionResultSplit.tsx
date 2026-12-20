import type { ReactNode } from "react";

/** The 2026 section's layout, as on the past-election pages: the candidate rows on the left and the
 *  county map beside them on desktop; stacked on narrower screens. */
export default function ElectionResultSplit({ rows, map }: { rows: ReactNode; map: ReactNode }) {
  return (
    <div className="grid gap-x-8 gap-y-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <div className="min-w-0">{rows}</div>
      <div className="min-w-0">{map}</div>
    </div>
  );
}
