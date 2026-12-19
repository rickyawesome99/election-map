"use client";

import type { ReactNode } from "react";
import { fmtMarginWhole, marginColor } from "@/lib/colorScale";

/**
 * The Redistricting History pieces shared by the House district page and the state-legislative
 * district page, so the two read the same: a tab per redraw labelled with the presidential margin
 * on the old lines → the new lines, the selected map's label, and the footnote that states the rule.
 *
 * The rule (both pages): the last presidential election before the new map was first used, counted
 * on the old lines and on the new ones. Same votes on both sides, so the change is the redraw alone.
 */

export const REDRAW_ACCENT = "#b45309";

export type RedrawTab = {
  /** The first election held on the new map; also the tab's key. */
  year: number;
  /** Margins, R-positive. `old` is null for a district number the old map did not have. */
  old: number | null;
  new: number | null;
};

export function RedrawYearTabs({ tabs, selected, onSelect }: { tabs: RedrawTab[]; selected: number; onSelect: (year: number) => void }) {
  return (
    <div className="flex flex-wrap gap-x-10" role="tablist" aria-label="Redistricting by year">
      {tabs.map((t) => {
        const isSel = t.year === selected;
        return (
          <button key={t.year} type="button" role="tab" aria-selected={isSel}
            onClick={() => onSelect(t.year)}
            className="ix-press relative flex flex-col items-start gap-1 pt-0.5 pb-3 text-left cursor-pointer">
            <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: isSel ? "var(--app-text-primary)" : "var(--app-text-muted)" }}>
              {t.year}
            </span>
            <span className="flex items-baseline gap-1.5 whitespace-nowrap font-bold leading-tight tabular-nums" style={{ fontFamily: "var(--font-serif)" }}>
              {t.old != null && (
                <>
                  <span className="text-lg" style={{ color: marginColor(t.old), opacity: 0.75 }}>{fmtMarginWhole(t.old)}</span>
                  <span className="text-sm" style={{ color: "var(--app-text-very-muted)" }}>→</span>
                </>
              )}
              <span className="text-2xl" style={{ color: marginColor(t.new) }}>{fmtMarginWhole(t.new)}</span>
            </span>
            {/* The selected year: a short rounded bar under its own text, so it does not read as a
                second copy of the section heading's full-width rule. */}
            {isSel && <span aria-hidden className="absolute bottom-0 left-0 right-0 h-[3px] rounded-full" style={{ background: "var(--app-text-primary)" }} />}
          </button>
        );
      })}
    </div>
  );
}

/** "2022 MAP", in the redraw accent, with an optional note after it. */
export function RedrawMapLabel({ year, muted = false, note }: { year: number; muted?: boolean; note?: ReactNode }) {
  return (
    <div className="mb-2 flex flex-wrap items-baseline gap-x-3">
      <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: muted ? "var(--app-text-muted)" : REDRAW_ACCENT }}>{year} map</span>
      {note && <span className="text-xs" style={{ color: "var(--app-text-very-muted)" }}>{note}</span>}
    </div>
  );
}

/** The rule, under the section. `presYear` is the selected map's election, when it has a pair. */
export function RedrawFootnote({ year, presYear, several, extra }: { year: number; presYear: number | null; several: boolean; extra?: ReactNode }) {
  return (
    <p className="mt-4 text-[11px]" style={{ color: "var(--app-text-very-muted)" }}>
      {several && "Pick a year to see that map. "}
      {presYear != null
        ? <>Each pair is the presidential margin on the old lines → the new lines, using the last presidential election before that map: the {year} map is shown with the {presYear} result. The votes are the same on both sides, so the change is what the redraw did.</>
        : <>Each pair is the margin of the last presidential election before that map, on the old lines → the new lines.</>}
      {extra && <> {extra}</>}
    </p>
  );
}
