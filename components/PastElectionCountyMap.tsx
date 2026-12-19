"use client";

import type { CSSProperties, ReactNode } from "react";
import { filterMapZoomEvent } from "@/lib/mapZoom";
import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { ComposableMap, Geographies, Geography, ZoomableGroup } from "react-simple-maps";
import { fitStateProjection, stateAspect, type ProjectionConfig } from "@/lib/mapProjection";
import { getRaceColor, getIndColor, getLeaderColor } from "@/lib/colorScale";
import { useMapTooltip } from "@/lib/useMapTooltip";
import { useDesktopPointer } from "@/lib/useDesktopPointer";
import PinnedMapCard, { PinnedCardClose, PinnedCardLink, pinFromEvent, type MapPin } from "@/components/maps/PinnedMapCard";
import { useStaticJson } from "@/lib/useStaticJson";
import { countyDisplayName } from "@/lib/countyName";
import { isRealName } from "@/lib/personName";
import CountyTooltip, { CountyCardClose, CountyCardLink, type CountyTooltipFieldRow, type CountyTooltipProps } from "@/components/CountyTooltip";
import { countyHref } from "@/lib/countyHref";
import { useRouter } from "next/navigation";
import { startPendingNav } from "@/lib/navPending";

// County choropleth of ONE past statewide election. Results arrive as props from the server
// page (never imported here — the county data files are server-only), the geometry is the
// same per-state TopoJSON StateCountyMap uses, so a visitor coming from the seat page already
// has it cached.

export type CountyMapResult = {
  demVotes: number;
  repVotes: number;
  totalVotes: number;
  demPct: number;
  repPct: number;
  /** R-positive. */
  margin: number;
  /** Shown in the county card's upper right, e.g. "50% in" (the Results page's live counts). */
  reporting?: string;
  /** The Results page's projected final margin, R-positive, shown beside the counted one. */
  projectedMargin?: number;
  /** The Results page's vote still to count: projected votes left and the net votes they carry (R-positive). */
  remaining?: { votes: number; net: number; current: number };
  /** A bubbles map with no `remaining`: the net votes the county's circle stands for (R-positive), e.g. a past result's R − D votes. */
  net?: number;
  /** The county card shows this one figure in place of the result (the Results page's Swing view): `margin` then holds the figure, for the fill. */
  figure?: { label: string; value: string; color: string };
  /** This county's own pair in place of the map's demName/repName (a jungle round's top two):
   *  `margin` is rep less dem, and the county takes its leader's colour. */
  sides?: { dem: CountySide; rep: CountySide };
  /** The best-placed candidate outside the two sides, carried only where they finished first or
   *  second in the county. The fill and the card's margin are then first place less second place,
   *  in the leader's colour; `margin` stays rep less dem (the swing and bubbles views read it). */
  third?: CountyThird;
  /** A first round with many candidates: the county card lists these (most votes first) in place of
   *  the two sides, which are then party totals and still decide the fill and the margin. */
  field?: CountyTooltipFieldRow[];
};
/** `tag` is the candidate's party letter as printed ("L", "G", "I"), drawn on the independent scale; "D" or "R" (a jungle round's second nominee) draws in that party's colour. */
export type CountyThird = { name: string; tag: string; votes: number; pct: number };

/** First place less second place among the county's two sides and its third candidate: who leads, by how many points of all votes. */
export function countyStanding(r: CountyMapResult, demParty: "D" | "R" | "I", repParty: "D" | "R" | "I"): { party: "D" | "R" | "I"; letter: string; size: number } {
  const d = r.sides?.dem.party ?? demParty, p = r.sides?.rep.party ?? repParty;
  const field = [{ party: d, letter: d as string, pct: r.demPct }, { party: p, letter: p as string, pct: r.repPct }];
  // A second Democrat or Republican (Louisiana's jungle round) keeps the party's colour; anyone else is on the independent scale.
  if (r.third) field.push({ party: r.third.tag === "D" || r.third.tag === "R" ? r.third.tag : "I", letter: r.third.tag, pct: r.third.pct });
  field.sort((a, b) => b.pct - a.pct);
  return { party: field[0].party, letter: field[0].letter, size: field[0].pct - field[1].pct };
}
export type CountySide = { name: string; party: "D" | "R" | "I" };

/** A county's fill: by margin on the D–R scale, or for a same-party contest (CA 2016/2018 Senate:
 *  two Democrats) or a county with its own pair, in the leader's colour by margin size, so the
 *  map never shows a win for a party that did not have it. */
export function countyResultFill(r: CountyMapResult, demParty: "D" | "R" | "I", repParty: "D" | "R" | "I"): string {
  const d = r.sides?.dem.party ?? demParty, p = r.sides?.rep.party ?? repParty;
  // A third candidate in the county's top two: first place less second, in the leader's colour.
  if (r.third && !r.figure) { const s = countyStanding(r, demParty, repParty); return getLeaderColor(s.party, s.size); }
  const size = Math.abs(r.margin), leader = r.margin > 0 ? p : d;
  // An independent's county takes the grey independent scale, never the slot's red or blue.
  if (leader === "I") return getIndColor(size);
  if (!r.sides && d !== p) return getRaceColor(r.margin);
  return getRaceColor(leader === "R" ? size : -size);
}

/** The county card's two sides: the county's own pair where it has one, else the map's. */
export function countySides(r: CountyMapResult, dem: CountySide, rep: CountySide): { dem: CountySide; rep: CountySide } {
  return r.sides ?? { dem, rep };
}

export type CountyMapEntry = { fips: string; name: string; result: CountyMapResult };

// The Results page's Remaining view: a circle per county, its area the net votes left to count,
// red or blue for the party projected to gain them, over plain land (as DDHQ / NYT draw it).
export const BUBBLE_LAND = "var(--app-tab-bg)";
export const BUBBLE_LINE = "var(--app-border)";
/** The net votes a county's circle stands for: what is left to count where the map has that, else `net`. */
export const bubbleNetOf = (r: CountyMapResult | null | undefined) => r?.remaining?.net ?? r?.net ?? 0;
export const bubbleMaxNet = (counties: CountyMapEntry[]) => Math.max(0, ...counties.map((c) => Math.abs(bubbleNetOf(c.result))));
/** Largest circle's radius for a map of this size. */
/** The shortest a phone map gets, however wide the state. */
export const PHONE_MIN_HEIGHT = 100;
/** The tallest a phone map gets. */
export const PHONE_MAX_HEIGHT = 300;
/** The past pages' map height on desktop, fixed so it doesn't change with the left column. */
export const DESKTOP_MAP_HEIGHT = 341;

export const bubbleMaxR = (width: number, height: number) => Math.max(12, Math.min(30, Math.min(width, height) * 0.085));
export function bubbleRadius(net: number, maxNet: number, maxR: number): number {
  if (maxNet <= 0 || net === 0) return 0;
  return Math.max(1.5, maxR * Math.sqrt(Math.abs(net) / maxNet));
}
export const bubbleColor = (net: number, demParty: "D" | "R" | "I", repParty: "D" | "R" | "I") => {
  const p = net > 0 ? repParty : demParty;
  return p === "R" ? "var(--party-rep-fill)" : p === "I" ? "var(--party-ind-fill)" : "var(--party-dem-fill)";
};

const countiesUrl = (stateAbbr: string) => `/state-counties/${stateAbbr}.json`;

const DEFAULT_PROJ: [number, number, number] = [-96, 38, 800];
const STATE_PROJ: Record<string, [number, number, number]> = {
  AL: [-86.8, 32.8, 4800],  AK: [-153.0, 64.0, 900],   AZ: [-111.7, 34.3, 3600],
  AR: [-92.4, 34.9, 5500],  CA: [-119.5, 37.2, 2200],  CO: [-105.5, 39.0, 4200],
  CT: [-72.7, 41.6, 16000], DE: [-75.5, 39.0, 22000],  FL: [-81.5, 27.8, 3400],
  GA: [-83.4, 32.7, 4000],  HI: [-156.3, 20.3, 5500],  ID: [-114.5, 44.5, 3200],
  IL: [-89.2, 40.0, 3600],  IN: [-86.1, 40.2, 5500],   IA: [-93.5, 42.0, 5500],
  KS: [-98.4, 38.5, 4800],  KY: [-85.3, 37.5, 4400],   LA: [-92.4, 31.2, 5000],
  ME: [-69.3, 45.4, 4800],  MD: [-77.0, 38.8, 10000],  MA: [-71.5, 42.1, 11000],
  MI: [-85.6, 44.2, 3200],  MN: [-94.3, 46.4, 3600],   MS: [-89.7, 32.7, 4800],
  MO: [-92.5, 38.5, 4200],  MT: [-110.3, 46.9, 3000],  NE: [-99.9, 41.5, 4800],
  NV: [-116.5, 38.8, 3200], NH: [-71.6, 43.7, 9000],   NJ: [-74.5, 40.1, 11000],
  NM: [-106.1, 34.5, 3800], NY: [-75.5, 42.8, 3800],   NC: [-79.4, 35.5, 4400],
  ND: [-100.5, 47.5, 5200], OH: [-82.8, 40.4, 5000],   OK: [-97.5, 35.5, 4500],
  OR: [-120.5, 43.9, 3600], PA: [-77.2, 40.9, 5000],   RI: [-71.5, 41.7, 26000],
  SC: [-80.9, 33.8, 5800],  SD: [-100.2, 44.4, 5200],  TN: [-86.7, 35.9, 4600],
  TX: [-99.5, 31.5, 1700],  UT: [-111.5, 39.5, 4400],  VT: [-72.7, 44.0, 11000],
  VA: [-79.4, 37.5, 4400],  WA: [-120.5, 47.5, 4200],  WV: [-80.5, 38.9, 6000],
  WI: [-89.8, 44.6, 4200],  WY: [-107.5, 43.0, 4800],
};

type CountyGeometry = { rsmKey: string; id?: string | number; properties?: { name?: string } };
type Hovered = { fips: string; name: string; result: CountyMapResult | null };

export default function PastElectionCountyMap({
  stateAbbr,
  stateName,
  counties,
  demName,
  repName,
  demParty = "D",
  repParty = "R",
  height = 300,
  caption,
  reservePanel = false,
  panelSize = "compact",
  fill = false,
  bubbles = false,
  panel = true,
  pinTaps: pinTapsProp = false,
  focus = null,
  onSelectedChange,
  onOpen,
}: {
  stateAbbr: string;
  stateName: string;
  counties: CountyMapEntry[];
  demName: string;
  repName: string;
  demParty?: "D" | "R" | "I";
  repParty?: "D" | "R" | "I";
  height?: number;
  /** Rendered between the map and the selected-county panel. */
  caption?: ReactNode;
  /** Keep the selected-county panel's space even when nothing is selected (an invisible stand-in). */
  reservePanel?: boolean;
  /** The click panel's layout: "wide" where the map has the page's full width (race pages). */
  panelSize?: "compact" | "wide" | "small";
  /** The past pages' map: `height` on desktop whatever the page beside it holds; on phones only
   *  as tall as the shape needs at the width, up to PHONE_MAX_HEIGHT. */
  fill?: boolean;
  /** Draw each county's remaining net votes as a circle over plain land (the Results page). */
  bubbles?: boolean;
  /** False: no selected-county panel under the map (the page shows the selection itself, via onSelectedChange). */
  panel?: boolean;
  /** A tap pins the hover card where it landed, with a close button and a link to the county, in place of the panel under the map. true = always (the caller knows it is a phone); "phone" = the map checks for itself, for pages rendered on the server (the race pages). */
  pinTaps?: boolean | "phone";
  /** Select a county from outside (a table row): each new `n` selects `fips`, opening its panel; a null `fips` clears it. */
  focus?: { fips: string | null; name: string; n: number } | null;
  /** Called when the selected county changes, from a click on the map or the panel's close. */
  onSelectedChange?: (fips: string | null) => void;
  /** Desktop: open the county's page on click instead of selecting it. */
  onOpen?: (href: string) => void;
}) {
  const byFips = useMemo(() => new Map(counties.map((c) => [c.fips, c.result])), [counties]);
  const maxNet = useMemo(() => (bubbles ? bubbleMaxNet(counties) : 0), [bubbles, counties]);
  const fillFor = useCallback((r: CountyMapResult | null): string => {
    if (bubbles) return BUBBLE_LAND;
    if (!r) return "var(--map-unfilled)";
    return countyResultFill(r, demParty, repParty);
  }, [demParty, repParty, bubbles]);

  const [hovered, setHovered] = useState<Hovered | null>(null);
  const [selected, setSelectedState] = useState<Hovered | null>(null);
  const setSelected = useCallback((c: Hovered | null) => { setSelectedState(c); onSelectedChange?.(c?.fips ?? null); }, [onSelectedChange]);
  const [pin, setPin] = useState<{ fips: string; at: MapPin } | null>(null);
  // Resolved here so a server page can ask for it: no mouse to hover with means a tap pins the card.
  const desktopPointer = useDesktopPointer();
  const pinTaps = pinTapsProp === "phone" ? !desktopPointer : pinTapsProp;
  // "phone" maps (the race pages) follow the site rule on desktop: a click opens the county's page.
  const router = useRouter();
  const open = useMemo(() => onOpen ?? (pinTapsProp === "phone" && desktopPointer ? (href: string) => { startPendingNav(href); router.push(href); } : undefined), [onOpen, pinTapsProp, desktopPointer, router]);
  // A new focus request from outside selects that county (set during render, not in an effect).
  // Starts unset, so a map remounted for another layer picks up the county already selected.
  const [focusN, setFocusN] = useState<number | undefined>(undefined);
  if (focus && focus.n !== focusN) {
    setFocusN(focus.n);
    setSelectedState(focus.fips ? { fips: focus.fips, name: focus.name, result: byFips.get(focus.fips) ?? null } : null);
  }
  // With reservePanel the panel's space is held open by an invisible stand-in stacked in the
  // same grid cell as the real panel, so opening a county can grow the space but never shrink
  // it (the state page sizes its counties table to this column). The stand-in is the tallest
  // shape there is: a county with an Other row.
  const standIn: Hovered | null = reservePanel
    ? counties.find((c) => c.result.totalVotes - c.result.demVotes - c.result.repVotes > 0) ?? counties[0] ?? null
    : null;
  const { onMouseMove: onTooltipMove, tooltipRef } = useMapTooltip(12, 8);
  const [mapKey, setMapKey] = useState(0);
  const [viewChanged, setViewChanged] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  // Null until measured: the map isn't drawn at a guessed size first, since the remount at the
  // real size threw that whole render away.
  const [mapViewport, setMapViewport] = useState<{ width: number; height: number } | null>(null);
  // Fetched once per tab through the shared cache and handed to react-simple-maps parsed: given
  // the URL, it refetched the file on every mount (the remount at the measured size, Reset).
  const { data: topo } = useStaticJson<object>(countiesUrl(stateAbbr));

  const measure = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const next = { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) };
    setMapViewport((cur) => (cur && cur.width === next.width && cur.height === next.height ? cur : next));
  }, []);
  useEffect(() => {
    measure();
    const ro = new ResizeObserver(measure);
    if (containerRef.current) ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, [measure]);

  // Phones, `fill` maps (the past pages): only as tall as the state needs at this width, up to
  // PHONE_MAX_HEIGHT, so a wide state leaves no blank band above and below. Desktop keeps `height`.
  const aspect = fill ? stateAspect(stateAbbr) : null;
  const phoneHeight = aspect && mapViewport ? Math.min(height, PHONE_MAX_HEIGHT, Math.max(PHONE_MIN_HEIGHT, Math.ceil(mapViewport.width * aspect))) : null;
  const autoProj = useMemo<ProjectionConfig | null>(() => (mapViewport ? fitStateProjection(stateAbbr, mapViewport.width, mapViewport.height) : null), [stateAbbr, mapViewport]);
  const proj = STATE_PROJ[stateAbbr] ?? DEFAULT_PROJ;
  const mapStroke = bubbles ? BUBBLE_LINE : "var(--app-bg)";
  const hoverStroke = "var(--app-text-primary)";

  // The map, memoized apart from hover: every mouseenter otherwise rebuilt all of the state's
  // counties with fresh style objects.
  const mapSvg = useMemo(() => {
    const vp = mapViewport;
    if (!vp || !topo) return null;
    return (
      <ComposableMap
        width={vp.width}
        height={vp.height}
        projection="geoMercator"
        projectionConfig={autoProj ?? { scale: proj[2], center: [proj[0], proj[1]] }}
        style={{ width: "100%", height: "100%" }}
      >
        {/* Keyed on the viewport too: when the map resizes (a panel opening under a `fill` map,
            a window resize) the zoom layer keeps its old transform and the state lands off-screen,
            so it starts fresh at the new size instead. Only a move the reader made (a d3 event
            with a sourceEvent) offers Reset; the remount's own move does not. */}
        <ZoomableGroup
          key={`${mapKey}:${vp.width}x${vp.height}`}
          filterZoomEvent={filterMapZoomEvent}
          onMoveEnd={(_: unknown, e?: { sourceEvent?: unknown }) => { if (e?.sourceEvent) setViewChanged(true); }}
        >
          <Geographies geography={topo}>
            {({ geographies, path }: { geographies: CountyGeometry[]; path: { centroid: (g: CountyGeometry) => [number, number] } }) => <>
              {geographies.map((geo) => {
                const fips = String(geo.id);
                const result = byFips.get(fips) ?? null;
                const county: Hovered = { fips, name: geo.properties?.name ?? "", result };
                const isSelected = selected?.fips === fips;
                const fill = fillFor(result);
                return (
                  <Geography
                    key={geo.rsmKey}
                    geography={geo}
                    onMouseEnter={() => setHovered(county)}
                    onMouseLeave={() => setHovered(null)}
                    onClick={(e: React.MouseEvent) => {
                      if (open) { open(countyHref(county.fips)); return; }
                      const at = pinFromEvent(e);
                      setPin(isSelected || !at ? null : { fips, at });
                      setSelected(isSelected ? null : county);
                    }}
                    style={{
                      default: { fill, stroke: isSelected ? hoverStroke : mapStroke, strokeWidth: isSelected ? 1.5 : 0.5, outline: "none" },
                      hover: { fill, stroke: hoverStroke, strokeWidth: 1, outline: "none", cursor: "pointer" },
                      pressed: { fill, stroke: hoverStroke, strokeWidth: 1.5, outline: "none" },
                    }}
                  />
                );
              })}
              {/* Circles over the land, largest first so small ones stay on top; they let the
                  pointer through to the county under them. */}
              {bubbles && geographies
                .map((geo) => ({ geo, net: bubbleNetOf(byFips.get(String(geo.id))) }))
                .filter((b) => b.net !== 0)
                .sort((a, b) => Math.abs(b.net) - Math.abs(a.net))
                .map(({ geo, net }) => {
                  const [cx, cy] = path.centroid(geo);
                  if (!Number.isFinite(cx) || !Number.isFinite(cy)) return null;
                  return <circle key={`b-${geo.rsmKey}`} cx={cx} cy={cy} r={bubbleRadius(net, maxNet, bubbleMaxR(vp.width, vp.height))} fill={bubbleColor(net, demParty, repParty)} fillOpacity={0.72} stroke="var(--app-bg)" strokeWidth={0.75} pointerEvents="none" />;
                })}
            </>}
          </Geographies>
        </ZoomableGroup>
      </ComposableMap>
    );
  }, [mapViewport, topo, autoProj, proj, mapKey, byFips, selected, fillFor, setSelected, mapStroke, bubbles, maxNet, demParty, repParty, open]);

  // One description of a county, drawn as the hover popup and as the click panel.
  const card = (c: Hovered): CountyTooltipProps => {
    const title = countyDisplayName(c.fips, c.name);
    // The current figures, not those saved when the county was clicked: the map's layer may have changed since.
    const result = byFips.get(c.fips) ?? null;
    if (!result) return { kind: "message", title, message: "No county result on file." };
    if (result.figure) return { kind: "figure", title, label: result.figure.label, value: result.figure.value, valueColor: result.figure.color, votes: result.totalVotes };
    const sd = countySides(result, { name: demName, party: demParty }, { name: repName, party: repParty });
    return {
      kind: "result", title,
      dem: { name: sd.dem.name, link: isRealName(sd.dem.name), state: stateAbbr, party: sd.dem.party, pct: result.demPct, votes: result.demVotes },
      rep: { name: sd.rep.name, link: isRealName(sd.rep.name), state: stateAbbr, party: sd.rep.party, pct: result.repPct, votes: result.repVotes },
      ...(result.third ? { third: result.third, lead: countyStanding(result, demParty, repParty) } : {}),
      ...(result.field ? { field: result.field } : {}),
      margin: result.margin, totalVotes: result.totalVotes, reporting: result.reporting, projectedMargin: result.projectedMargin, remaining: result.remaining, voteLead: result.net != null,
    };
  };

  return (
    <div>
      <div ref={containerRef} data-map-pin="" className={`relative${fill ? " h-[var(--map-h-sm)] md:h-[var(--map-h)]" : ""}`} style={fill ? { "--map-h": `${height}px`, "--map-h-sm": `${phoneHeight ?? Math.min(height, PHONE_MAX_HEIGHT)}px`, background: "var(--app-bg)" } as CSSProperties : { height, background: "var(--app-bg)" }} onMouseMove={onTooltipMove}>
        {hovered && <CountyTooltip {...card(hovered)} boxRef={tooltipRef} className="absolute z-20 hidden md:block" />}
        {pinTaps && selected && pin?.fips === selected.fips && (
          <PinnedMapCard pin={pin.at} label={selected.name}>
            <CountyTooltip {...card(selected)} variant="pinned" aside={<PinnedCardClose onClick={() => setSelected(null)} />}
              footer={<PinnedCardLink href={countyHref(selected.fips)}>Go to {countyDisplayName(selected.fips, selected.name)}</PinnedCardLink>} />
          </PinnedMapCard>
        )}

        {mapSvg}

        {viewChanged && (
          <button
            onClick={() => { setMapKey((k) => k + 1); setViewChanged(false); }}
            className="absolute top-2 right-2 z-10 text-[10px] font-semibold px-2 py-1 rounded-md"
            style={{ background: "var(--app-panel)", border: "1px solid var(--app-border)", color: "var(--app-text-muted)", opacity: 0.92 }}
          >
            Reset
          </button>
        )}
      </div>

      {caption}
      {panel && !pinTaps && (selected || standIn) && (
        <div className={`grid px-1 ${panelSize === "small" ? "mt-1 pt-2" : "mt-2 py-3"}`} style={{ borderTop: "1px solid var(--app-border)", visibility: selected ? undefined : "hidden" }} aria-hidden={!selected}>
          {[standIn, selected].map((c, i) => c && (
            <div key={i} className={`col-start-1 row-start-1${i === 0 ? " invisible" : ""}`} aria-hidden={i === 0 || undefined}>
              <CountyTooltip
                {...card(c)}
                variant="panel"
                size={panelSize}
                subtitle={`${stateName} · FIPS ${c.fips}`}
                aside={<CountyCardClose onClick={() => setSelected(null)} />}
                footer={<CountyCardLink href={countyHref(c.fips)} />}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
