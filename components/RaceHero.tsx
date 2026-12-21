// Helpers for the race pages' headers (components/SeatHeader.tsx, ForecastLine.tsx). Kept free of
// heavier imports: the county page's client component uses titleSize too.

/** The leader's win chance, rounded the way the Forecast Calculation card rounds it (">99%" from 99.5%). */
export function winChanceLabel(probabilityD: number): { text: string; party: "D" | "R" } {
  const d = probabilityD >= 0.5;
  const p = d ? probabilityD : 1 - probabilityD;
  return { text: `${p >= 0.995 ? ">99" : Math.round(p * 100)}% ${d ? "D" : "R"}`, party: d ? "D" : "R" };
}

// The title's size: House titles ("OK-05") get the full size. A statewide title ("New Hampshire
// U.S. Senate") is sized to its length so it fills at most the content column on one line —
// short ones stay near the full size, long ones shrink, and only on a phone (2rem floor) does
// one wrap. emPerChar is the office's widest title's Georgia-bold width per character, with a
// little slack (Senate titles measure ≤ 0.56, "New Hampshire Governor" 0.60). The column is the
// page container's 896px less its 24px side padding, minus any seat arrows.
const TITLE_MAX = "clamp(2.25rem, 6.5vw, 4.75rem)";
export function titleSize(fit?: { chars: number; emPerChar: number; reservePx: number }): string {
  if (!fit) return TITLE_MAX;
  return `clamp(2rem, min(6.5vw, calc((min(100vw, 896px) - ${48 + fit.reservePx}px) / ${(fit.chars * fit.emPerChar).toFixed(1)})), 4.75rem)`;
}
