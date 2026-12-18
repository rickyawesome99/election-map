import type { ReactNode, Ref } from "react";

// The state-leg map and seat-box hover cards, dressed as the site's county card (CountyTooltip's
// tooltip variant): the same box, padding and shadow, the name as a small uppercase title, 12px
// rows with the figure right-aligned, and ruled footer lines. Content is the caller's.

export const HOVER_LABEL = "text-[10px] font-semibold uppercase tracking-[0.06em]";

/** `pinned`: the same card pinned by a tap (inside PinnedMapCard, which positions it), so shown at
 *  every width and taking presses, rather than following the pointer on desktop only. */
export function HoverBox({ boxRef, width = 228, pinned = false, children }: { boxRef?: Ref<HTMLDivElement>; width?: number; pinned?: boolean; children: ReactNode }) {
  return (
    <div
      ref={boxRef}
      className={pinned ? "rounded-lg" : "hidden md:block absolute z-20 pointer-events-none rounded-lg"}
      // Hover: the content's width, no more, with `width` as the most (a sentence wraps there).
      // Pinned: the pinned card's fixed width.
      style={{ ...(pinned ? { width } : { width: "max-content", minWidth: 140, maxWidth: width }), padding: "9px 11px", background: "var(--app-panel)", border: "1px solid var(--app-border)", boxShadow: "0 4px 16px rgba(0,0,0,0.18)", color: "var(--app-text-primary)" }}
    >
      {children}
    </div>
  );
}

/** The card's name; `aside` (a margin) sits in the top right, as on the Results page's county card. */
export function HoverTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  // contain: the name wraps to the width the rows give the card rather than widening it.
  const name = <div className="min-w-0 flex-1 text-[10.5px] font-bold uppercase tracking-[0.07em]" style={{ textWrap: "balance", contain: "inline-size" }}>{children}</div>;
  return aside
    ? <div className="mb-1.5 flex items-start justify-between gap-2">{name}<div className="shrink-0">{aside}</div></div>
    : <div className="mb-1.5">{name}</div>;
}

/** A margin as the card's top-right figure: the site serif, in the leader's colour. */
export function HoverFigure({ value, color }: { value: string; color?: string }) {
  return <span className="whitespace-nowrap tabular-nums" style={{ fontFamily: "var(--font-serif)", fontWeight: 700, fontSize: 17, lineHeight: 1, letterSpacing: "-0.01em", color: color ?? "var(--app-text-primary)" }}>{value}</span>;
}

export function HoverRows({ children }: { children: ReactNode }) {
  return <div className="grid gap-[3px] text-[12px] tabular-nums">{children}</div>;
}

/** "(D)" for a candidate row's `party`, so the party never rests on colour alone; none for a party
 *  outside D/R/I, which is drawn grey, not in a party colour. */
export const hoverPartyTag = (party: string | undefined) => (party === "D" || party === "R" || party === "I" ? `(${party})` : undefined);

/** A label and its figure; a coloured row (a party, a candidate) is set heavier, as on the county card.
 *  `party` puts the candidate's letter after the name, "(D)". */
export function HoverRow({ label, value, color, labelColor, valueColor, sub, aside, party }: { label: ReactNode; value?: ReactNode; color?: string; labelColor?: string; valueColor?: string; sub?: ReactNode; aside?: ReactNode; party?: string }) {
  const tag = hoverPartyTag(party);
  return (
    <div className="grid items-baseline gap-x-2.5" style={{ gridTemplateColumns: "minmax(0,1fr) auto" }}>
      {/* Wraps rather than truncates: a long label beside a long figure ("No Democrat on the
          ballot" · "Republican hold/gain") was cut to "No Democ…". */}
      <span className="min-w-0 break-words" style={{ color: labelColor ?? color ?? "var(--app-text-muted)", fontWeight: color ? 600 : 500 }}>
        {label}
        {tag && <span className="ml-1 text-[10px] font-semibold" style={{ color: "var(--app-text-very-muted)" }}>{tag}</span>}
        {sub && <span className="ml-1 text-[10px] font-medium" style={{ color: "var(--app-text-very-muted)" }}>{sub}</span>}
      </span>
      <span className="flex items-baseline gap-1.5 text-right">
        {aside}
        {value != null && value !== "" && <span className="whitespace-nowrap font-bold" style={{ color: valueColor ?? color ?? "var(--app-text-primary)" }}>{value}</span>}
      </span>
    </div>
  );
}

/** The bottom line under a rule: a figure on the left (the margin), a note or second figure right. */
export function HoverTotal({ left, right }: { left: ReactNode; right?: ReactNode }) {
  return (
    <div className="mt-1.5 grid items-baseline gap-x-2.5 border-t pt-1.5 tabular-nums" style={{ gridTemplateColumns: "minmax(0,1fr) auto", borderColor: "var(--app-border)" }}>
      <span className="min-w-0">{left}</span>
      {right != null && <span className="text-right">{right}</span>}
    </div>
  );
}

/** A sentence in place of figures (vacant, no result on file). */
export function HoverNote({ children }: { children: ReactNode }) {
  return <div className="text-[11.5px] leading-snug" style={{ color: "var(--app-text-muted)" }}>{children}</div>;
}

/** Fine print under a rule (when the seat was last elected, whether it is up). */
export function HoverFoot({ children }: { children: ReactNode }) {
  return <div className="mt-1.5 border-t pt-1.5 text-[11px]" style={{ borderColor: "var(--app-border)", color: "var(--app-text-very-muted)" }}>{children}</div>;
}
