import { getIndColor } from "@/lib/colorScale";
import Link from "next/link";
import { Fragment, type ReactNode, type Ref } from "react";
import { lastName } from "@/lib/personName";
import { inColor, inState } from "@/lib/resultsFormat";
import CandidateLink from "@/components/CandidateLink";

// The one county card for county maps: race-page and past-election county maps, House district
// county maps, the state page's County TPL layer and the national Counties map. Variants:
//   tooltip — the hover popup, sized to its content: the margin as a serif headline with the
//             vote total on its baseline, a share bar, then candidate rows by last name, each name, votes,
//             percent (the
//             Results page puts its counted margin, with the projection under it, top right
//             beside the name and % in bar; no share bar, larger candidate rows, and the net
//             vote lead under them)
//   pinned  — the tooltip itself, pinned where a phone's tap landed (components/maps/PinnedMapCard):
//             the same box at the pinned card's fixed width (the hover tooltip sizes to its content), with a close button (`aside`) and a button to the page (`footer`)
//   card    — the tooltip's layout with no box of its own, for a container the map supplies
//             (the national map's floating selected box)
//   panel   — the click/tap panel in the page under a map, built like the state page's selected
//             House district: name and close on one line (no rating pill: these are results,
//             not ratings), candidate names in serif
//             with their % and votes, and the margin large on the right with the vote total
//             under it (full names when wide, surnames when compact). `size` "compact" where the map shares its row with something else (past
//             election pages, the state page), "wide" where the map has the full width (the
//             2026 race pages)
// Three layouts:
//   result  — candidates, margin, total votes (plus Other when anyone else got votes)
//   tpl     — the County TPL figure and the county's 2024 vote total
//   message — an optional headline and sentence (no result on file, outside the district,
//             uncontested)
//   figure  — one labelled figure with a note (the turnout map's metric)
// Positioning belongs to the caller: pass the useMapTooltip ref and the absolute classes. Cards
// and panels can carry a close control (`aside`) and a link below (`footer`).

type Party = "D" | "R" | "I";
/** `name` is the full name; the tooltip shortens it to the surname. `link` makes it a link to
 *  the candidate page (off for party words like "Democrat"). */
export type CountyTooltipSide = { name: string; party: Party; pct: number; votes: number | null; link?: boolean; /** The race's state, for the candidate link (two candidates can share a name). */ state?: string; /** A short tag after the name, e.g. "Inc." (the forecast map's cards). */ note?: string; /** Marks the name with "*" (past results). */ incumbent?: boolean };

/** One candidate of a multi-candidate round: `tag` is the party letter as printed ("D", "R", "L"); `party` picks the colour. */
export type CountyTooltipFieldRow = { name: string; tag: string; party: Party; pct: number; votes: number };

type Base = {
  title: string; subtitle?: string; boxRef?: Ref<HTMLDivElement>; className?: string;
  variant?: "tooltip" | "pinned" | "card" | "panel"; size?: "compact" | "wide" | "small"; aside?: ReactNode; footer?: ReactNode;
};
export type CountyTooltipProps = Base & (
  | { kind: "result"; /** A first round with a field of candidates: these rows replace the two sides in the list (most votes first); the headline and bar stay the two sides, which are then party totals. */ field?: CountyTooltipFieldRow[]; dem: CountyTooltipSide; rep: CountyTooltipSide; /** R-positive. */ margin: number; totalVotes: number | null; /** How much of the county is counted, e.g. "50% in" (the Results page); upper right. */ reporting?: string; /** The Results page's projected final margin, R-positive: shown beside a smaller counted margin. */ projectedMargin?: number; /** The Results page's vote still to count: votes left, the net votes they carry and the net votes counted so far, both R-positive. */ remaining?: { votes: number; net: number; current: number }; /** Headline the lead in votes ("R+5,209") instead of the margin: a bubbles map, whose circles are that lead. */ voteLead?: boolean; /** A candidate outside the two sides who finished first or second here: gets a row of their own. */ third?: { name: string; tag: string; votes: number; pct: number }; /** With `third`: first place less second place, which the headline shows in place of `margin`. */ lead?: { party: Party; letter: string; size: number } }
  | { kind: "tpl"; /** R-positive; null when the county has none. */ tpl: number | null; votes: number | null; /** The line under the figure (default "County TPL · partisan lean"). */ tplLabel?: string }
  | { kind: "message"; /** A name headline gets its party letter after it, "(D)", so the party never rests on colour alone; `tag: false` for a headline that is not a person ("Uncontested"). */ headline?: { text: string; party: Party; tag?: boolean }; message?: string }
  /** One figure with its label (the turnout map, the TPL hub map): the value as the serif headline, the metric name under it, and an optional note with the numbers behind it. With no note the box shrinks to fit. */
  | { kind: "figure"; label: string; value: string | null; note?: string; /** The headline's color (default the primary text color). */ valueColor?: string; /** The county's vote total, in a Votes row under the label (the past pages' Swing view). */ votes?: number | null }
);

const WIDTH = 214;
/** The content-sized tooltip's bounds: past MAX_FIT a long candidate name truncates. */
const MIN_FIT = 140, MAX_FIT = 300;

const partyText = (p: Party) => (p === "R" ? "var(--party-rep)" : p === "I" ? "var(--party-ind)" : "var(--party-dem)");
/** "(D)" after a candidate's name, so a colour-blind reader never depends on the colour; none for a party word standing in for a name ("Democrat"). */
const partyTag = (name: string, p: Party) => (/democrat|republican|independent/i.test(name) ? "" : `(${p})`);
const partyFill = (p: Party) => (p === "R" ? "var(--party-rep-fill)" : p === "I" ? "var(--party-ind-fill)" : "var(--party-dem-fill)");
const fmtInt = (n: number) => n.toLocaleString("en-US");
/** A third candidate's colour: their party's when the tag is D or R, else the independent's. */
const thirdParty = (tag: string): Party => (tag === "D" || tag === "R" ? tag : "I");

// "24% in" in its counted color (0% grey, partial amber, 100% green with a check); other text as is.
function ReportingText({ reporting }: { reporting: string }) {
  const m = reporting.match(/^(\d+(?:\.\d+)?)% in$/i);
  if (!m) return <span style={{ color: "var(--app-text-primary)" }}>{reporting}</span>;
  const st = inState(Number(m[1]));
  return <span style={{ color: inColor(st), fontWeight: st === "none" ? undefined : 600 }}>{st === "done" && "✓ "}{reporting}</span>;
}

// A vote or projected margin always names its leader (the exact sign decides, as formatProjectedMargin):
// "R+0.0", "EVEN" only at a true tie. A lean (TPL) reads "EVEN" inside ±0.05.
function signed(margin: number, demParty: Party, repParty: Party, lean = false): { text: string; color: string } {
  if (lean ? Math.abs(margin) < 0.05 : margin === 0) return { text: "EVEN", color: "var(--app-text-primary)" };
  const party = margin > 0 ? repParty : demParty;
  return { text: `${party}+${Math.abs(margin).toFixed(1)}`, color: partyText(party) };
}

/** The headline of a result card: the margin, or with `voteLead` and both counts the lead in votes, party-signed the same way. */
function resultFigure(p: { margin: number; voteLead?: boolean; dem: CountyTooltipSide; rep: CountyTooltipSide; lead?: { party: Party; letter: string; size: number } }): { text: string; color: string } {
  if (p.lead && !p.voteLead) return p.lead.size === 0 ? { text: "EVEN", color: "var(--app-text-primary)" } : { text: `${p.lead.letter}+${p.lead.size.toFixed(1)}`, color: partyText(p.lead.party) };
  if (!p.voteLead || p.dem.votes == null || p.rep.votes == null) return signed(p.margin, p.dem.party, p.rep.party);
  const lead = p.rep.votes - p.dem.votes;
  if (lead === 0) return { text: "EVEN", color: "var(--app-text-primary)" };
  const party = lead > 0 ? p.rep.party : p.dem.party;
  return { text: `${party}+${fmtInt(Math.abs(lead))}`, color: partyText(party) };
}

function otherShare(dem: CountyTooltipSide, rep: CountyTooltipSide, totalVotes: number | null, third?: { votes: number; pct: number }) {
  const pct = Math.max(0, 100 - dem.pct - rep.pct - (third?.pct ?? 0));
  const votes = totalVotes != null && dem.votes != null && rep.votes != null ? Math.max(0, totalVotes - dem.votes - rep.votes - (third?.votes ?? 0)) : null;
  return { pct, votes, show: pct >= 0.05 || (votes ?? 0) > 0 };
}

const label = "text-[10px] font-semibold uppercase tracking-[0.06em]";
const headlineStyle = { fontFamily: "var(--font-serif)", fontWeight: 700, fontSize: 30, lineHeight: 1.05 } as const;

export default function CountyTooltip(props: CountyTooltipProps) {
  if (props.variant === "panel") return <CountyPanel {...props} />;
  const { title, subtitle, boxRef, className = "", variant = "tooltip", aside, footer } = props;
  // The card (the national map's floating selected box) is a step smaller than the hover tooltip.
  const isCard = variant === "card";
  const headline = isCard ? { ...headlineStyle, fontSize: 24 } : headlineStyle;
  // The tooltip takes its content's width, no more: on a result the margin and vote total set the
  // floor and a long candidate row pushes it wider (to MAX_FIT); a sentence (message, note) wraps
  // at WIDTH. The county name wraps to whatever width that gives (contain: inline-size keeps it
  // from widening the box). The Results page's layouts (projected, remaining) keep WIDTH: their
  // reporting bar has no width of its own.
  const fit = variant === "tooltip" && !(props.kind === "result" && (props.projectedMargin != null || props.remaining));
  const fitMax = props.kind === "result" || props.kind === "tpl" ? MAX_FIT : WIDTH;

  const nameText = <div className="min-w-0 flex-1 text-[10.5px] font-bold uppercase tracking-[0.07em]" style={{ color: "var(--app-text-primary)", textWrap: "balance", ...(fit ? { contain: "inline-size" } : {}) }}>{title}</div>;
  const name = aside ? <div className="flex items-start justify-between gap-2">{nameText}<div className="shrink-0">{aside}</div></div> : nameText;
  const sub = subtitle ? <div className="mt-px text-[10px]" style={{ color: "var(--app-text-very-muted)" }}>{subtitle}</div> : null;
  const votesFigure = (n: number) => <div className="text-[13px] font-bold tabular-nums" style={{ color: "var(--app-text-primary)" }}>{fmtInt(n)}</div>;
  const votesLabel = <div className={label} style={{ color: "var(--app-text-muted)" }}>Votes</div>;

  let body;
  if (props.kind === "tpl") {
    const fig = props.tpl == null ? null : signed(props.tpl, "D", "R", true);
    // As on a result: the vote total on the figure's baseline, its label lifted above it.
    body = (
      <>
        {name}
        {sub}
        <div className="mt-0.5 flex items-baseline justify-between gap-5">
          {fig
            ? <div className="tabular-nums" style={{ ...headlineStyle, color: fig.color }}>{fig.text}</div>
            : <div className="text-[12px]" style={{ color: "var(--app-text-very-muted)" }}>TPL unavailable</div>}
          {props.votes != null && <div className="relative text-right"><div className="absolute bottom-full right-0">{votesLabel}</div>{votesFigure(props.votes)}</div>}
        </div>
        <div className={`mt-0.5 ${label}`} style={{ color: "var(--app-text-muted)" }}>{props.tplLabel ?? "County TPL · partisan lean"}</div>
      </>
    );
  } else if (props.kind === "figure") {
    body = (
      <>
        {name}
        {sub}
        {props.value != null
          ? <div className="mt-1 tabular-nums" style={{ ...headline, color: props.valueColor ?? "var(--app-text-primary)" }}>{props.value}</div>
          : <div className="mt-1 text-[12px]" style={{ color: "var(--app-text-very-muted)" }}>No count</div>}
        <div className={`mt-0.5 ${label}`} style={{ color: "var(--app-text-muted)" }}>{props.label}</div>
        {props.votes != null && <div className="mt-1 flex items-baseline gap-2 tabular-nums">{votesLabel}{votesFigure(props.votes)}</div>}
        {props.note && <div className="mt-1.5 text-[11.5px] leading-snug tabular-nums" style={{ color: "var(--app-text-muted)" }}>{props.note}</div>}
      </>
    );
  } else if (props.kind === "message") {
    body = (
      <>
        {name}
        {sub}
        {props.headline && (
          <div className="mt-1" style={{ ...headlineStyle, fontSize: 22, color: partyText(props.headline.party) }}>{props.headline.text}{props.headline.tag !== false && partyTag(props.headline.text, props.headline.party) && <span className="ml-1.5 text-[13px] font-semibold" style={{ fontFamily: "var(--font-sans)", color: "var(--app-text-very-muted)" }}>{partyTag(props.headline.text, props.headline.party)}</span>}</div>
        )}
        {props.message && <div className="mt-1.5 text-[11.5px] leading-snug" style={{ color: "var(--app-text-muted)" }}>{props.message}</div>}
      </>
    );
  } else {
    const { dem, rep, totalVotes } = props;
    const fig = resultFigure(props);
    const other = otherShare(dem, rep, totalVotes, props.third);
    // Projections (the forecast map) carry no vote counts, so the votes column drops out.
    const showVotes = dem.votes != null || rep.votes != null || totalVotes != null;
    const projected = props.projectedMargin != null ? signed(props.projectedMargin, dem.party, rep.party) : null;
    // "24% in" (the Results page) gets its own row under the name: the figure with a counted bar.
    const inMatch = props.reporting?.match(/^(\d+(?:\.\d+)?)% in$/i);
    const inPct = inMatch ? Math.min(100, Number(inMatch[1])) : null;
    // 0% grey, partial amber, 100% green (the Results page's counted states); no check here, so the bar keeps its width.
    const inSt = inPct == null ? null : inState(inPct);
    const reportingStrip = inPct != null && (
      <div className="mt-1.5 flex items-center gap-2 tabular-nums">
        <span className="shrink-0 text-[14px] font-bold leading-none" style={{ color: inColor(inSt!) }}>{props.reporting!.replace(/ in$/i, "")}<span className={`ml-1 ${label}`} style={{ color: "var(--app-text-muted)" }}>in</span></span>
        <div className="h-1.5 flex-1 overflow-hidden rounded-full" style={{ background: "var(--app-tab-bg)" }}>
          <div className="h-full rounded-full" style={{ width: `${inPct}%`, background: inColor(inSt!) }} />
        </div>
      </div>
    );
    const row = (who: string, pct: number, votes: number | null, color: string, muted = false, note?: string, incumbent?: boolean, tag?: string) => (
      <div className={`grid items-baseline ${isCard ? "gap-x-2" : "gap-x-2.5"}`} style={{ gridTemplateColumns: showVotes ? "minmax(0,1fr) auto auto" : "minmax(0,1fr) auto" }}>
        <span className="flex min-w-0 items-baseline" style={{ color, fontWeight: muted ? 500 : 600 }}>
          <span className="truncate">{who}{incumbent && "*"}</span>
          {tag && <span className="ml-1 shrink-0 text-[10px] font-semibold" style={{ color: "var(--app-text-very-muted)" }}>{tag}</span>}
          {note && <span className="ml-1 shrink-0 text-[10px] font-medium" style={{ color: "var(--app-text-very-muted)" }}>{note}</span>}
        </span>
        {showVotes && <span className={`text-right ${projected ? "text-[12.5px]" : isCard ? "text-[10px]" : "text-[11px]"}`} style={{ color: projected && !muted ? "var(--app-text-primary)" : "var(--app-text-very-muted)" }}>{votes != null ? fmtInt(votes) : "—"}</span>}
        {/* Each row is its own grid, so the percent takes a fixed width ("100.0%") to keep the votes column aligned. */}
        <span className="min-w-[3.7em] text-right" style={{ color, fontWeight: muted ? 500 : 700 }}>{pct.toFixed(1)}%</span>
      </div>
    );
    body = (
      <>
        {projected ? (
          // The Results page: the margin sits in the top right beside the name and the % in bar
          // (counted large, projected under it), so the candidate rows below can run larger.
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              {nameText}
              {sub}
              {inPct != null ? reportingStrip : props.reporting && <div className={`mt-1 ${label}`} style={{ color: "var(--app-text-primary)" }}>{props.reporting}</div>}
            </div>
            <div className="shrink-0 text-right tabular-nums">
              <div style={{ ...headline, fontSize: 26, lineHeight: 1, color: fig.color }}>{fig.text}</div>
              <div className={`mt-1 ${label}`} style={{ color: "var(--app-text-muted)" }}>Proj. <b style={{ color: projected.color }}>{projected.text}</b></div>
            </div>
          </div>
        ) : (
          <>
            {props.reporting && inPct == null ? <div className="flex items-start justify-between gap-2">{nameText}<div className={`shrink-0 ${label}`} style={{ color: "var(--app-text-primary)" }}>{props.reporting}</div></div> : name}
            {sub}
            {inPct != null && reportingStrip}
            {/* The margin with the vote total beside it. The total sits on the margin's baseline,
                its label lifted above it out of the flow. */}
            <div className="mt-0.5 flex items-baseline justify-between gap-5">
              <div className="tabular-nums" style={{ ...headline, color: fig.color }}>{fig.text}</div>
              {/* A vote-lead headline is long (D+286,123): the bubbles maps' total is a row under the candidates instead. */}
              {totalVotes != null && !props.voteLead && <div className="relative text-right">{<div className="absolute bottom-full right-0">{votesLabel}</div>}{votesFigure(totalVotes)}</div>}
            </div>
            {/* The share bar, under the margin. */}
            <div className={`${isCard ? "mt-1 h-1" : "mt-1.5 h-1.5"} flex overflow-hidden rounded-full`} style={{ background: "var(--app-tab-bg)" }}>
              <i style={{ width: `${dem.pct}%`, background: partyFill(dem.party) }} />
              {props.third && <i style={{ width: `${props.third.pct}%`, background: thirdParty(props.third.tag) === "I" ? getIndColor(20) : partyFill(thirdParty(props.third.tag)), opacity: thirdParty(props.third.tag) === "I" ? 1 : 0.6 }} />}
              <i style={{ width: `${other.pct}%`, background: "var(--app-text-very-muted)", opacity: 0.45 }} />
              <i style={{ width: `${rep.pct}%`, background: partyFill(rep.party) }} />
            </div>
          </>
        )}
        <div className={`grid tabular-nums ${projected ? "mt-2.5 gap-1 text-[15px]" : isCard ? "mt-[3px] gap-px text-[11px]" : "mt-1 gap-[2px] text-[12px]"}`}>
          {props.field ? (
            <>
              {props.field.map((c) => <div key={c.name}>{row(lastName(c.name), c.pct, c.votes, partyText(c.party), false, undefined, false, `(${c.tag})`)}</div>)}
              {(() => { const pct = Math.max(0, 100 - props.field.reduce((a, c) => a + c.pct, 0)), votes = totalVotes != null ? Math.max(0, totalVotes - props.field.reduce((a, c) => a + c.votes, 0)) : null; return (pct >= 0.05 || (votes ?? 0) > 0) && row("Other", pct, votes, "var(--app-text-very-muted)", true); })()}
            </>
          ) : (
            <>
              {row(lastName(dem.name), dem.pct, dem.votes, partyText(dem.party), false, dem.note, dem.incumbent, partyTag(dem.name, dem.party))}
              {row(lastName(rep.name), rep.pct, rep.votes, partyText(rep.party), false, rep.note, rep.incumbent, partyTag(rep.name, rep.party))}
              {props.third && row(lastName(props.third.name), props.third.pct, props.third.votes, partyText(thirdParty(props.third.tag)), false, undefined, false, `(${props.third.tag})`)}
              {other.show && row("Other", other.pct, other.votes, "var(--app-text-very-muted)", true)}
            </>
          )}
          {/* The bubbles maps: the vote total, which the vote-lead headline has no room beside. It sits in
              the candidates' votes column: the rows' grid with an empty percent cell. */}
          {props.voteLead && totalVotes != null && !projected && (
            <div className={`grid items-baseline ${isCard ? "gap-x-2" : "gap-x-2.5"}`} style={{ gridTemplateColumns: "minmax(0,1fr) auto auto" }}>
              {votesLabel}{votesFigure(totalVotes)}<span className="min-w-[3.7em]" aria-hidden="true" />
            </div>
          )}
          {projected && dem.votes != null && rep.votes != null && (() => {
            // The lead in raw votes, party-signed like the margin.
            const lead = rep.votes - dem.votes;
            const party = lead > 0 ? rep.party : dem.party;
            return (
              <div className="mt-0.5 grid items-baseline gap-x-2.5 border-t pt-1" style={{ gridTemplateColumns: "minmax(0,1fr) auto", borderColor: "var(--app-border)" }}>
                <span className={label} style={{ color: "var(--app-text-muted)" }}>Net votes</span>
                <span className="text-right text-[13px] font-bold" style={{ color: lead === 0 ? "var(--app-text-muted)" : partyText(party) }}>{lead === 0 ? "Tied" : `${party}+${fmtInt(Math.abs(lead))}`}</span>
              </div>
            );
          })()}
        </div>
      </>
    );
    // The Remaining map: the county, how much is in, then three figures: the projected net votes
    // still to come (the circle), the net votes counted so far, and the votes left to count.
    if (props.remaining) {
      const { votes, net, current } = props.remaining;
      // "Booker (D) +2,710", in the gaining candidate's colour; "Even" at a true zero.
      const lead = (n: number) => {
        const v = Math.round(Math.abs(n)), s = n > 0 ? rep : dem;
        return { text: v === 0 ? "Even" : `${[lastName(s.name), partyTag(s.name, s.party)].filter(Boolean).join(" ")} +${fmtInt(v)}`, color: v === 0 ? "var(--app-text-muted)" : partyText(s.party) };
      };
      const left = votes > 0 ? lead(net) : { text: "None", color: "var(--app-text-muted)" };
      // The counted lead by party letter ("R+1,922") so a long name never pushes it to a second line.
      const nowVotes = Math.round(Math.abs(current)), nowParty = current > 0 ? rep.party : dem.party;
      const now = { text: nowVotes === 0 ? "Even" : `${nowParty}+${fmtInt(nowVotes)}`, color: nowVotes === 0 ? "var(--app-text-muted)" : partyText(nowParty) };
      const line = (k: string, v: ReactNode, color: string) => (
        // The figure sits beside its label, dropping to its own line (right-aligned) if it ever can't fit.
        <div className="flex flex-wrap items-baseline justify-between gap-x-2.5">
          <span className={`${label} whitespace-nowrap`} style={{ color: "var(--app-text-muted)" }}>{k}</span>
          <span className="ml-auto whitespace-nowrap text-right text-[12.5px] font-bold" style={{ color }}>{v}</span>
        </div>
      );
      body = (
        <>
          {name}
          {sub}
          {inPct != null ? reportingStrip : props.reporting && <div className={`mt-1 ${label}`} style={{ color: "var(--app-text-primary)" }}>{props.reporting}</div>}
          {/* One line: a long name ("Miller-Meeks +346") steps the type down rather than wrapping. */}
          <div className="mt-2.5 whitespace-nowrap tabular-nums" style={{ ...headline, fontSize: left.text.length > 15 ? 18 : left.text.length > 13 ? 21 : 24, lineHeight: 1, color: left.color }}>{left.text}</div>
          <div className={`mt-1 ${label}`} style={{ color: "var(--app-text-muted)" }}>Projected remaining net votes</div>
          <div className="mt-2 grid gap-1 border-t pt-1.5 tabular-nums" style={{ borderColor: "var(--app-border)" }}>
            {line("Current net votes", now.text, now.color)}
            {line("Votes left to count", votes > 0 ? `~${fmtInt(Math.round(votes))}` : "0", "var(--app-text-primary)")}
          </div>
        </>
      );
    }
  }

  if (variant === "card") {
    return (
      <div ref={boxRef} className={className} data-county-card="card" style={{ color: "var(--app-text-primary)" }}>
        {body}
        {footer && <div className="mt-1.5">{footer}</div>}
      </div>
    );
  }
  // Pinned: the tooltip's own box, at full width, taking presses for its close button and link.
  const pinned = variant === "pinned";
  return (
    <div
      ref={boxRef}
      className={`${pinned ? "" : "pointer-events-none "}rounded-lg ${className}`}
      style={{ ...(pinned ? { width: "100%" } : fit ? { width: "max-content", minWidth: MIN_FIT, maxWidth: fitMax } : { width: WIDTH }), padding: "9px 11px", background: "var(--app-panel)", border: "1px solid var(--app-border)", boxShadow: "0 4px 16px rgba(0,0,0,0.18)", color: "var(--app-text-primary)" }}
    >
      {body}
      {pinned && footer && <div className="mt-2">{footer}</div>}
    </div>
  );
}

function CountyPanel(props: CountyTooltipProps) {
  const { title, subtitle, boxRef, className = "", size = "compact", aside, footer } = props;
  const wide = size === "wide";
  // "small": compact with smaller type and no state/FIPS line, for past election pages, where
  // the panel has to fit in the space beside the left column without lengthening the page.
  const small = size === "small";
  const nameSize = wide ? "1.1rem" : small ? "0.9rem" : "1rem";
  // Close to the county name (1rem) so the margin reads as part of the header, not a headline.
  const figSize = small ? "1.1rem" : "1.25rem";


  let left: ReactNode = null;
  let right: ReactNode = null;
  if (props.kind === "result" && props.remaining) {
    // The Remaining map: the hover box's figures. The projected net votes still to come (the
    // circle) as the headline, then the net votes counted so far and the votes left to count.
    const { dem, rep } = props, { votes, net, current } = props.remaining;
    const v = Math.round(Math.abs(net)), s = net > 0 ? rep : dem;
    const leftFig = votes <= 0 ? { text: "None", color: "var(--app-text-muted)" } : { text: v === 0 ? "Even" : `${[lastName(s.name), partyTag(s.name, s.party)].filter(Boolean).join(" ")} +${fmtInt(v)}`, color: v === 0 ? "var(--app-text-muted)" : partyText(s.party) };
    const nowVotes = Math.round(Math.abs(current)), nowParty = current > 0 ? rep.party : dem.party;
    const line = (k: string, val: ReactNode, color: string) => (
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm" style={{ color: "var(--app-text-muted)" }}>{k}</span>
        <span className="text-sm font-bold tabular-nums" style={{ color }}>{val}</span>
      </div>
    );
    right = (
      <div className="text-right">
        <div className="font-extrabold tabular-nums" style={{ fontSize: figSize, lineHeight: 1, color: leftFig.color }}>{leftFig.text}</div>
        <div className="mt-1 text-xs" style={{ color: "var(--app-text-muted)" }}>projected remaining net votes</div>
      </div>
    );
    left = (
      <div className={`grid w-full ${small ? "gap-y-0" : "mt-1 gap-y-0.5"}`}>
        {line("Current net votes", nowVotes === 0 ? "Even" : `${nowParty}+${fmtInt(nowVotes)}`, nowVotes === 0 ? "var(--app-text-muted)" : partyText(nowParty))}
        {line("Votes left to count", votes > 0 ? `~${fmtInt(Math.round(votes))}` : "0", "var(--app-text-primary)")}
        {(footer || props.reporting) && (
          <div className={`flex items-baseline justify-between gap-3 ${small ? "mt-0.5" : "mt-1"}`}>
            <span>{footer}</span>
            {props.reporting && <span className="text-xs tabular-nums"><ReportingText reporting={props.reporting} /></span>}
          </div>
        )}
      </div>
    );
  } else if (props.kind === "result") {
    const { dem, rep, totalVotes } = props;
    const fig = resultFigure(props);
    const other = otherShare(dem, rep, totalVotes, props.third);
    // Projections (the forecast map) carry no vote counts, so the votes column drops out.
    const showVotes = dem.votes != null || rep.votes != null || totalVotes != null;
    const side = (s: CountyTooltipSide, tag: string = s.party) => {
      const style = { fontFamily: "var(--font-serif)", fontSize: nameSize, fontWeight: 700, color: partyText(s.party) };
      // Compact panels sit beside other content, so they use the surname, like the tooltip.
      const shown = wide ? s.name : lastName(s.name);
      return (
        <>
          <span className="flex min-w-0 items-baseline gap-2">
            {s.link
              ? <CandidateLink name={s.name} state={s.state} className="truncate hover:underline" style={style}>{shown}{s.incumbent && "*"}</CandidateLink>
              : <span className="truncate" style={style}>{shown}{s.incumbent && "*"}</span>}
            <span className="shrink-0 text-xs font-semibold" style={{ color: "var(--app-text-very-muted)" }}>({tag}){s.note ? ` · ${s.note}` : ""}</span>
          </span>
          <span className={`text-right font-bold tabular-nums ${small ? "text-xs" : "text-sm"}`} style={{ color: partyText(s.party) }}>{s.pct.toFixed(1)}%</span>
          {showVotes && <span className="text-right text-xs tabular-nums" style={{ color: "var(--app-text-very-muted)" }}>{s.votes != null ? fmtInt(s.votes) : "—"}</span>}
        </>
      );
    };
    left = (
      <div
        className={`grid w-full items-baseline gap-x-3 ${wide ? "mt-1 gap-y-0.5" : small ? "gap-y-0 leading-tight" : "mt-1 gap-y-0.5 leading-tight"}`}
        style={{ gridTemplateColumns: showVotes ? "minmax(0,1fr) auto minmax(3.5rem,auto)" : "minmax(0,1fr) auto" }}
      >
        {props.field ? props.field.map((c) => <Fragment key={c.name}>{side({ name: c.name, party: c.party, pct: c.pct, votes: c.votes }, c.tag)}</Fragment>) : <>{side(dem)}{side(rep)}</>}
        {!props.field && props.third && side({ name: props.third.name, party: thirdParty(props.third.tag), pct: props.third.pct, votes: props.third.votes }, props.third.tag)}
        {!props.field && other.show && (
          <>
            <span className="text-sm" style={{ color: "var(--app-text-very-muted)" }}>Other</span>
            <span className="text-right text-sm tabular-nums" style={{ color: "var(--app-text-very-muted)" }}>{other.pct.toFixed(1)}%</span>
            <span className="text-right text-xs tabular-nums" style={{ color: "var(--app-text-very-muted)" }}>{other.votes != null ? fmtInt(other.votes) : "—"}</span>
          </>
        )}
        {/* The link and the total close the table rather than sitting in the header, so the header
            is one line and the candidate rows follow the county name with no gap. */}
        {(footer || totalVotes != null) && (
          <div className={`flex items-baseline justify-between gap-3 ${small ? "mt-0.5" : "mt-1"}`} style={{ gridColumn: "1 / -1" }}>
            <span>{footer}</span>
            {totalVotes != null && <span className="text-xs tabular-nums" style={{ color: "var(--app-text-muted)" }}>{fmtInt(totalVotes)} votes{props.reporting && <> · <ReportingText reporting={props.reporting} /></>}</span>}
          </div>
        )}
      </div>
    );
    const projFig = props.projectedMargin != null ? signed(props.projectedMargin, dem.party, rep.party) : null;
    right = (
      <div className="text-right">
        <div className="font-extrabold tabular-nums" style={{ fontSize: figSize, lineHeight: 1, color: fig.color }}>{fig.text}</div>
        {projFig && <div className="mt-1 text-xs tabular-nums" style={{ color: "var(--app-text-muted)" }}>proj. <b style={{ color: projFig.color }}>{projFig.text}</b></div>}
      </div>
    );
  } else if (props.kind === "tpl") {
    const fig = props.tpl == null ? null : signed(props.tpl, "D", "R", true);
    right = (
      <>
        {fig
          ? (
            <div className="flex items-baseline justify-end gap-1.5">
              <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--app-text-muted)" }}>TPL</span>
              <span className="font-extrabold tabular-nums" style={{ fontSize: figSize, lineHeight: 1, color: fig.color }}>{fig.text}</span>
            </div>
          )
          : <div className="text-sm" style={{ color: "var(--app-text-very-muted)" }}>TPL unavailable</div>}
        {props.votes != null && <div className="mt-1.5 text-xs tabular-nums" style={{ color: "var(--app-text-muted)" }}>{fmtInt(props.votes)} votes in 2024</div>}
      </>
    );
  } else if (props.kind === "figure") {
    // Phones (the turnout map): everything runs full width under the name — the metric label
    // with the figure on one line, the note beneath, the link last — so a long label never
    // squeezes the place name into a sliver beside it.
    left = (
      <>
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--app-text-muted)" }}>{props.label}</span>
          <span className="shrink-0 font-extrabold tabular-nums" style={{ fontSize: figSize, lineHeight: 1, color: props.value != null ? props.valueColor ?? "var(--app-text-primary)" : "var(--app-text-very-muted)" }}>{props.value ?? "No count"}</span>
        </div>
        {props.note && <div className="mt-1.5 text-sm leading-snug tabular-nums" style={{ color: "var(--app-text-muted)" }}>{props.note}</div>}
        {footer && <div className="mt-2">{footer}</div>}
      </>
    );
  } else {
    left = (
      <>
        {props.headline && <div className="text-sm font-bold" style={{ color: partyText(props.headline.party) }}>{props.headline.text}{props.headline.tag !== false && partyTag(props.headline.text, props.headline.party) && <span className="ml-1 text-xs font-semibold" style={{ color: "var(--app-text-very-muted)" }}>{partyTag(props.headline.text, props.headline.party)}</span>}</div>}
        {props.message && <div className="text-sm" style={{ color: "var(--app-text-muted)" }}>{props.message}</div>}
      </>
    );
  }

  // Results: the rows run the full width under the header, so % and votes line up on the right
  // edge beneath the margin.
  const rowsBelow = props.kind === "result" || props.kind === "figure";

  return (
    <div ref={boxRef} className={className} data-county-card="panel" style={{ color: "var(--app-text-primary)" }}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className={`flex flex-wrap items-center gap-2 ${small ? "mb-0.5" : "mb-1.5"}`}>
            <span className={`font-bold ${small ? "text-sm" : "text-base"}`} style={{ color: "var(--app-text-primary)" }}>{title}</span>
            {aside}
          </div>
          {subtitle && !small && <div className={`-mt-1 text-xs ${rowsBelow ? "mb-1" : "mb-1.5"}`} style={{ color: "var(--app-text-very-muted)" }}>{subtitle}</div>}
          {!rowsBelow && left}
          {!rowsBelow && footer && <div className="mt-3">{footer}</div>}
        </div>
        {right && <div className="shrink-0 text-right">{right}</div>}
      </div>
      {rowsBelow && left}
    </div>
  );
}

/** The close control, for `aside`: a 28px target with a large ×, pulled into the header line
 *  by negative margins so it doesn't make the line taller. */
export function CountyCardClose({ onClick, label = "Close county details", small = false }: { onClick: () => void; label?: string; small?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`-my-1 flex items-center justify-center rounded leading-none hover:bg-[var(--app-tab-bg)] ${small ? "-mr-1 h-6 w-6 text-[18px]" : "h-7 w-7 text-[22px]"}`}
      style={{ color: "var(--app-text-muted)" }}
    >
      ×
    </button>
  );
}

/** The link out, for `footer`. */
export function CountyCardLink({ href, children = "Go to county page →" }: { href: string; children?: ReactNode }) {
  return <Link prefetch={false} href={href} className="inline-block text-xs font-bold hover:underline" style={{ color: "var(--app-text-primary)" }}>{children}</Link>;
}
