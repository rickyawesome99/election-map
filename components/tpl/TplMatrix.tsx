"use client";

import { fmt1, marginColor } from "./format";
import type { YearAggregation } from "./types";

// The year × office matrix as a scoreboard: years run across (oldest first), and each column
// opens with the year and its margin (the weighted office average, before the year's environment is
// removed: WRS + env; year weights are shown in each page's result section); the office rows beneath are a heat grid
// of neutralized margins, also before the environment (tint deepens with size, full at 20 points; the text turns white once the tint is dark), the breakdown of the
// number above. Shares and cell notes live in the tooltip. Clicking a cell, a column head or
// an office label selects which races the table beneath shows, and a chip above the grid
// names it (MatrixStatus, placed in the section heading); the selected cells get a faint outline. Clicking the same thing again shows all races. Years
// with no race are left out, so a state without off-year elections shows only its even cycles.
// Phones get short office names, 'YY years and bare numbers (the tint carries the party). A phone
// column is never narrower than PHONE_COL: past that the grid scrolls sideways with the office
// labels pinned (odd-year states carry up to fifteen columns, which squeezed figures into each other).

export type MatrixSelection = { year: number | "all"; type: string | "all" };
export type MatrixOffice = { key: string; label: string; short?: string };
export type MatrixCell = { nm: number; share: number; note?: string } | null;

const ALL: MatrixSelection = { year: "all", type: "all" };

export function heat(nm: number): string {
  if (nm === 0) return "var(--app-tab-bg)";
  return `color-mix(in srgb, ${nm > 0 ? "var(--party-rep)" : "var(--party-dem)"} ${heatPct(nm).toFixed(1)}%, transparent)`;
}

/** Tint strength of a cell: 7% at a tie, HEAT_MAX at 20 points and beyond. */
const HEAT_MAX = 85;
const heatPct = (nm: number) => 7 + (Math.min(Math.abs(nm), 20) / 20) * (HEAT_MAX - 7);
/** Past this tint the party color no longer reads on its own tint, so the cell's text turns white. */
const HEAT_WHITE_FROM = 55;
export const heatIsDark = (nm: number) => nm !== 0 && heatPct(nm) >= HEAT_WHITE_FROM;
/** Text color for a figure sitting on heat(nm). */
export const heatText = (nm: number) => (heatIsDark(nm) ? "#fff" : marginColor(nm));

/** R+28.0 on wider screens, the bare 28.0 on phones. */
export function Margin({ v, bareOnPhone = true }: { v: number; bareOnPhone?: boolean }) {
  if (!bareOnPhone) return <>{fmt1(v)}</>;
  return <><span className="sm:hidden">{v === 0 ? "0" : Math.abs(v).toFixed(1)}</span><span className="hidden sm:inline">{fmt1(v)}</span></>;
}

/** What the matrix has selected, for the section heading: "All races", or a chip naming the
 *  selection with an × back to all. Both are h-6, so the heading never changes height. */
export function MatrixStatus({ selection, offices, onSelect }: { selection: MatrixSelection; offices: MatrixOffice[]; onSelect: (s: MatrixSelection) => void }) {
  if (selection.year === "all" && selection.type === "all") return <span className="inline-flex h-6 items-center">All races</span>;
  const officeLabel = (key: string) => offices.find((o) => o.key === key)?.label ?? key;
  const chip = selection.year === "all" ? `All ${officeLabel(String(selection.type))} races` : selection.type === "all" ? `All ${selection.year} races` : `${selection.year} · ${officeLabel(selection.type)}`;
  return (
    <span className="inline-flex h-6 items-center gap-1.5 rounded-full pl-2.5 pr-1 text-xs font-semibold" style={{ background: "var(--app-tab-bg)", color: "var(--app-text-primary)" }}>
      {chip}
      <button type="button" onClick={() => onSelect(ALL)} aria-label="Show all races" className="grid h-5 w-5 place-items-center rounded-full text-sm leading-none hover:bg-[var(--app-border)]" style={{ color: "var(--app-text-muted)" }}>×</button>
    </span>
  );
}

const HIT = "block w-full rounded transition-colors hover:bg-[var(--app-tab-bg)]";
/** Narrowest phone column, border spacing included: room for a four-character figure like 60.3. */
const PHONE_COL = 36;
const PHONE_LABEL = 46;
/** Pinned office-label cell on phones: page background, and a 3px shadow over the gap beside it. */
const PIN = "sticky left-0 z-[1] bg-[var(--app-bg)] shadow-[3px_0_0_var(--app-bg)] sm:static sm:shadow-none";

export function TplMatrix({ years: allYears, offices, cellFor, selection, onSelect }: {
  years: YearAggregation[];
  offices: MatrixOffice[];
  cellFor: (year: YearAggregation, key: string) => MatrixCell;
  selection: MatrixSelection;
  onSelect: (s: MatrixSelection) => void;
}) {
  const years = allYears.filter((y) => y.racesPresent.length > 0).sort((a, b) => a.year - b.year);
  const isAll = selection.year === "all" && selection.type === "all";
  // Cells inside the selection get a faint outline around the cell, in the 3px gap between
  // cells, in the text color (dark on light, light on dark).
  const picked = (year: number, key: string) => !isAll && (selection.year === "all" || selection.year === year) && (selection.type === "all" || selection.type === key);
  const RING = "1.5px solid color-mix(in srgb, var(--app-text-primary) 55%, transparent)";
  const pick = (s: MatrixSelection) => onSelect(s.year === selection.year && s.type === selection.type ? ALL : s);
  // More than five columns: phones drop the R+/D+ on the WRS too.
  const crowded = years.length > 5;
  // Odd-year states (NJ, VA…) carry up to ten columns; the serif year totals step down so they don't collide.
  const dense = years.length > 7;

  return (
    <div className="overflow-x-auto sm:overflow-visible">
      <table className="w-full min-w-[var(--mx-min)] table-fixed tabular-nums sm:min-w-0" style={{ borderCollapse: "separate", borderSpacing: 3, "--mx-min": `${PHONE_LABEL + 3 + years.length * PHONE_COL}px` } as React.CSSProperties}>
        <colgroup>
          <col className="w-[46px] sm:w-[104px]" />
          {years.map((y) => <col key={y.year} />)}
        </colgroup>
        <tbody>
          <tr>
            <td className={PIN} />
            {years.map((y) => { const total = y.WRS + (y.env ?? 0); return (
                <td key={y.year} className="pb-1.5 text-center align-bottom">
                  <button type="button" onClick={() => pick({ year: y.year, type: "all" })} title={`${y.year}: every race that year. Margin ${fmt1(total)} before the year's environment is removed`}
                    className={`${HIT} rounded-b-none pb-2 pt-1.5`} style={{ borderBottom: `2px solid ${marginColor(total)}` }}>
                    <span className="block text-[11px] font-bold sm:text-xs" style={{ color: "var(--app-text-muted)" }}>
                      <span className="sm:hidden">&rsquo;{String(y.year).slice(2)}</span><span className="hidden sm:inline">{y.year}</span>
                    </span>
                    <span className={`block whitespace-nowrap text-[13px] font-bold leading-tight ${dense ? "sm:text-[0.95rem] lg:text-[1.1rem]" : "sm:text-[1.35rem]"}`} style={{ fontFamily: "var(--font-serif)", color: marginColor(total) }}>
                      <Margin v={total} bareOnPhone={crowded} />
                    </span>
                  </button>
                </td>
            ); })}
          </tr>
          {offices.map((o) => (
            <tr key={o.key}>
              <td className={`h-[30px] text-left sm:h-[48px] lg:h-[60px] ${PIN}`}>
                <button type="button" onClick={() => pick({ year: "all", type: o.key })} title={`All ${o.label} races`}
                  className={`${HIT} h-full px-1 text-left text-[11.5px] font-semibold sm:px-1.5 sm:text-[12.5px]`} style={{ color: "var(--app-text-primary)" }}>
                  <span className="sm:hidden">{o.short ?? o.label}</span><span className="hidden sm:inline">{o.label}</span>
                </button>
              </td>
              {years.map((y) => {
                const cell = cellFor(y, o.key);
                if (!cell) return <td key={y.year} />;
                const share = `${Math.round(cell.share * 1000) / 10}% of ${y.year}'s margin`;
                return (
                  <td key={y.year} className="relative h-[30px] rounded-sm p-0 text-center sm:h-[48px] lg:h-[60px]"
                    style={{ background: heat(cell.nm), outline: picked(y.year, o.key) ? RING : undefined, outlineOffset: 1 }}>
                    <button type="button" onClick={() => pick({ year: y.year, type: o.key })}
                      className={`absolute inset-0 whitespace-nowrap rounded-sm text-[11.5px] font-bold ${picked(y.year, o.key) ? "" : "hover:shadow-[inset_0_0_0_1px_var(--app-text-muted)]"} focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--app-text-primary)] sm:text-[12.5px] lg:text-sm`}
                      style={{ color: heatText(cell.nm) }}
                      title={`${o.label} ${y.year}: ${fmt1(cell.nm)} · ${share}${cell.note ? ` · ${cell.note}` : ""}. Click for its races.`}>
                      <Margin v={cell.nm} />
                      <span className="hidden text-[11px] font-normal leading-tight sm:block" style={heatIsDark(cell.nm) ? { color: "#fff", opacity: 0.85 } : { color: "var(--app-text-primary)", opacity: 0.6 }}>{Math.round(cell.share * 100)}%</span>
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
