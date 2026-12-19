"use client";

import type { CSSProperties, ReactNode } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { geoMercator, geoPath } from "d3-geo";
import { feature, mesh } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import type { Feature, Geometry, MultiLineString } from "geojson";
import { useMapTooltip } from "@/lib/useMapTooltip";
import { useDesktopPointer } from "@/lib/useDesktopPointer";
import PinnedMapCard, { PinnedCardClose, PinnedCardLink, pinFromEvent, type MapPin } from "@/components/maps/PinnedMapCard";
import { useStaticJson } from "@/lib/useStaticJson";
import { usePanZoom } from "@/lib/usePanZoom";
import { BUBBLE_LAND, BUBBLE_LINE, bubbleColor, bubbleMaxNet, bubbleNetOf, bubbleMaxR, bubbleRadius, countyResultFill, PHONE_MAX_HEIGHT, PHONE_MIN_HEIGHT, countySides, countyStanding, type CountyMapEntry, type CountyMapResult } from "@/components/PastElectionCountyMap";
import { isRealName } from "@/lib/personName";
import CountyTooltip, { CountyCardClose, CountyCardLink, type CountyTooltipProps } from "@/components/CountyTooltip";
import { countyDisplayName } from "@/lib/countyName";
import { countyHref } from "@/lib/countyHref";
import { useRouter } from "next/navigation";
import { startPendingNav } from "@/lib/navPending";

// County map of ONE House district on the map in force that year. Counties the district shares
// with a neighbour are drawn split at the district line: the district's share is painted by its
// own margin, the rest of the county is hatched, and the county's outer border is kept so the
// split reads as one county in two colours. Geometry comes from
// public/house-county-pieces/{mapYear}/{ST}.json (scripts/build-house-county-pieces.py), results
// from the server page as props. With `stateContext`, the rest of the state is drawn too, in plain
// grey with the other districts' lines, so the reader can zoom out to see where the district sits;
// the opening view is still fitted to the district.

type PieceProps = { c: string; d: number; n: string };
type PiecesTopology = Topology<{ pieces: GeometryCollection<PieceProps>; districts: GeometryCollection<{ d: number }> }>;
type PieceFeature = Feature<Geometry, PieceProps>;
type Hovered = { fips: string; name: string; inDistrict: boolean; otherDistrict: number | null; sharesCounty: boolean; result: CountyMapResult | null };

const zoomBtn = "flex h-6 w-6 items-center justify-center rounded-md text-sm font-semibold leading-none";
const zoomBtnStyle = { background: "var(--app-panel)", border: "1px solid var(--app-border)", color: "var(--app-text-muted)", opacity: 0.92 };

export default function HouseDistrictCountyMap({
  piecesUrl,
  district,
  districtLabel,
  stateAbbr,
  counties,
  demName,
  repName,
  demParty = "D",
  repParty = "R",
  height = 300,
  caption,
  panelSize = "compact",
  fill = false,
  bubbles = false,
  panel = true,
  pinTaps: pinTapsProp = false,
  focus = null,
  onSelectedChange,
  stateContext = false,
  onOpen,
}: {
  piecesUrl: string;
  district: number;
  districtLabel: string;
  stateAbbr: string;
  counties: CountyMapEntry[];
  demName: string;
  repName: string;
  demParty?: "D" | "R" | "I";
  repParty?: "D" | "R" | "I";
  height?: number;
  /** Rendered between the map and the selected-county panel. */
  caption?: ReactNode;
  /** The click panel's layout: "wide" where the map has the page's full width (race pages). */
  panelSize?: "compact" | "wide" | "small";
  /** The past pages' map: `height` on desktop whatever the page beside it holds; on phones only
   *  as tall as the district's counties need at the width, up to PHONE_MAX_HEIGHT. */
  fill?: boolean;
  /** Draw each county's remaining net votes as a circle over plain land (the Results page). */
  bubbles?: boolean;
  /** False: no selected-county panel under the map (the page shows the selection itself, via onSelectedChange). */
  panel?: boolean;
  /** A tap pins the hover card where it landed, with a close button and a link to the county, in place of the panel under the map. true = always (the caller knows it is a phone); "phone" = the map checks for itself, for pages rendered on the server (the race pages). */
  pinTaps?: boolean | "phone";
  /** Each new `n` selects `fips` in the district (null clears), as PastElectionCountyMap's focus. */
  focus?: { fips: string | null; n: number } | null;
  /** Called with the selected in-district county's FIPS (null when cleared or outside the district). */
  onSelectedChange?: (fips: string | null) => void;
  /** Also draw the rest of the state (zoom out to see it); the opening view stays on the district. */
  stateContext?: boolean;
  /** Desktop: open the county's page on click instead of selecting it. */
  onOpen?: (href: string) => void;
}) {
  const { data: topo, failed } = useStaticJson<PiecesTopology>(piecesUrl);
  const byFips = useMemo(() => new Map(counties.map((c) => [c.fips, c.result])), [counties]);
  const maxNet = useMemo(() => (bubbles ? bubbleMaxNet(counties) : 0), [bubbles, counties]);
  const fillFor = (r: CountyMapResult | null): string => {
    if (bubbles) return BUBBLE_LAND;
    if (!r) return "var(--map-unfilled)";
    return countyResultFill(r, demParty, repParty);
  };

  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 600, height });
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setSize({ width: Math.max(1, Math.round(r.width)), height: Math.max(1, Math.round(r.height)) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Phones, `fill` maps (the past pages): only as tall as the district's counties need at this
  // width, up to PHONE_MAX_HEIGHT, so a wide district leaves no blank band. Desktop keeps `height`.
  const aspect = useMemo(() => {
    if (!fill || !topo) return null;
    const pieces = feature(topo, topo.objects.pieces).features as PieceFeature[];
    const touched = new Set(pieces.filter((p) => p.properties.d === district).map((p) => p.properties.c));
    const shown = pieces.filter((p) => touched.has(p.properties.c));
    if (shown.length === 0) return null;
    const fc = { type: "FeatureCollection" as const, features: shown };
    const [[x0, y0], [x1, y1]] = geoPath(geoMercator().rotate(stateAbbr === "AK" ? [154, 0] : [0, 0]).fitSize([1000, 1000], fc)).bounds(fc);
    return (y1 - y0) / Math.max(1e-9, x1 - x0);
  }, [fill, topo, district, stateAbbr]);
  const phoneHeight = aspect ? Math.min(height, PHONE_MAX_HEIGHT, Math.max(PHONE_MIN_HEIGHT, Math.ceil((size.width - 12) * aspect + 12))) : null;

  const scene = useMemo(() => {
    if (!topo) return null;
    const pieces = feature(topo, topo.objects.pieces).features as PieceFeature[];
    const mine = pieces.filter((p) => p.properties.d === district);
    const touched = new Set(mine.map((p) => p.properties.c));
    const context = pieces.filter((p) => p.properties.d !== district && touched.has(p.properties.c));
    const shown = [...mine, ...context];
    if (shown.length === 0) return null;
    // Alaska's Aleutians cross the antimeridian: unrotated, the fit spans the whole globe and the
    // state shrinks into one corner. Centre the projection on the state instead.
    const projection = geoMercator().rotate(stateAbbr === "AK" ? [154, 0] : [0, 0]).fitExtent([[6, 6], [size.width - 6, size.height - 6]], { type: "FeatureCollection", features: shown });
    // One decimal place is sub-pixel at any zoom we allow and halves the path text.
    const path = geoPath(projection).digits(1);
    // County outer borders: edges between pieces of different counties, or on the outside.
    const countyBorders = mesh(topo, topo.objects.pieces, (a, b) => {
      const pa = (a as unknown as { properties: PieceProps }).properties, pb = (b as unknown as { properties: PieceProps }).properties;
      if (!touched.has(pa.c) && !touched.has(pb.c)) return false;
      return a === b || pa.c !== pb.c;
    }) as MultiLineString;
    const districtOutline = mesh(topo, topo.objects.districts, (a, b) => {
      const da = (a as unknown as { properties: { d: number } }).properties.d, db = (b as unknown as { properties: { d: number } }).properties.d;
      return da === district || db === district;
    }) as MultiLineString;
    // Path strings are built once per frame size: zoom and pan move the <g>, never the paths.
    const d = (g: Geometry | Feature | null) => (g ? path(g as Feature) ?? undefined : undefined);
    const drawn = (ps: PieceFeature[]) => ps.map((p) => ({ p, d: d(p) }));
    if (!stateContext) return { mine: drawn(mine), context: drawn(context), touched, path, countyBordersD: d(countyBorders), districtOutlineD: d(districtOutline), rest: [] as { p: PieceFeature; d: string | undefined }[], restBordersD: undefined, otherDistrictsD: undefined, stateBounds: null, minZoom: 1 };
    const rest = pieces.filter((p) => !touched.has(p.properties.c));
    const restBorders = mesh(topo, topo.objects.pieces, (a, b) => {
      const pa = (a as unknown as { properties: PieceProps }).properties, pb = (b as unknown as { properties: PieceProps }).properties;
      if (touched.has(pa.c) && touched.has(pb.c)) return false;
      return a === b || pa.c !== pb.c;
    }) as MultiLineString;
    const otherDistricts = mesh(topo, topo.objects.districts, (a, b) => {
      const da = (a as unknown as { properties: { d: number } }).properties.d, db = (b as unknown as { properties: { d: number } }).properties.d;
      return a !== b && da !== district && db !== district;
    }) as MultiLineString;
    const stateBounds = path.bounds({ type: "FeatureCollection", features: pieces });
    const [[x0, y0], [x1, y1]] = stateBounds;
    // Zooming out stops once the whole state fits, with a little margin.
    const minZoom = Math.min(1, 0.92 * Math.min(size.width / Math.max(1, x1 - x0), size.height / Math.max(1, y1 - y0)));
    return { mine: drawn(mine), context: drawn(context), touched, path, countyBordersD: d(countyBorders), districtOutlineD: d(districtOutline), rest: drawn(rest), restBordersD: d(restBorders), otherDistrictsD: d(otherDistricts), stateBounds, minZoom };
  }, [topo, district, size, stateAbbr, stateContext]);

  const zoom = usePanZoom(size.width, size.height, 12, scene?.stateBounds ? { minZoom: scene.minZoom, bounds: scene.stateBounds } : undefined);
  const [hovered, setHovered] = useState<Hovered | null>(null);
  const [selected, setSelectedState] = useState<Hovered | null>(null);
  const setSelected = setSelectedState;
  // Where the press that selected a county piece landed, for the phone's pinned card.
  const [pin, setPin] = useState<MapPin | null>(null);
  // Resolved here so a server page can ask for it: no mouse to hover with means a tap pins the card.
  const desktopPointer = useDesktopPointer();
  const pinTaps = pinTapsProp === "phone" ? !desktopPointer : pinTapsProp;
  // Every change, by click or from outside, is reported as the in-district county's FIPS (or null).
  const selectedFips = selected?.inDistrict ? selected.fips : null;
  const reportRef = useRef(onSelectedChange);
  useEffect(() => { reportRef.current = onSelectedChange; });
  // Read through a ref so the memoized pieces below need not redraw when the callback changes.
  // "phone" maps (the race pages) follow the site rule on desktop: a click opens the county's page.
  const router = useRouter();
  const open = onOpen ?? (pinTapsProp === "phone" && desktopPointer ? (href: string) => { startPendingNav(href); router.push(href); } : undefined);
  const openRef = useRef(open);
  useEffect(() => { openRef.current = open; });
  useEffect(() => { reportRef.current?.(selectedFips); }, [selectedFips]);
  // A new focus request selects that county's district piece (set during render, as PastElectionCountyMap does).
  const [focusN, setFocusN] = useState<number | undefined>(undefined);
  if (focus && focus.n !== focusN) {
    setFocusN(focus.n);
    const c = focus.fips ? counties.find((x) => x.fips === focus.fips) : null;
    setSelectedState(c ? { fips: c.fips, name: c.name, inDistrict: true, otherDistrict: null, sharesCounty: false, result: c.result } : null);
  }
  const { onMouseMove, tooltipRef } = useMapTooltip(12, 8);

  // One description of a county piece, drawn as the hover popup and as the click panel.
  const card = (h: Hovered): CountyTooltipProps => {
    const title = countyDisplayName(h.fips, h.name);
    if (!h.inDistrict) {
      const other = `${stateAbbr}-${String(h.otherDistrict).padStart(2, "0")}`;
      return { kind: "message", title, message: h.sharesCounty ? `Part of this county is in ${other}, not ${districtLabel}.` : `${h.otherDistrict === 0 ? "Outside" : `In ${other}, outside`} ${districtLabel}.` };
    }
    // The current figures, not those saved when the piece was clicked: the map's layer may have changed since.
    const r = byFips.get(h.fips) ?? null;
    if (!r) return { kind: "message", title, message: "No result on file for this county's share of the district." };
    if (r.figure) return { kind: "figure", title, label: r.figure.label, value: r.figure.value, valueColor: r.figure.color, votes: r.totalVotes };
    const sd = countySides(r, { name: demName, party: demParty }, { name: repName, party: repParty });
    return {
      kind: "result", title,
      dem: { name: sd.dem.name, link: isRealName(sd.dem.name), state: stateAbbr, party: sd.dem.party, pct: r.demPct, votes: r.demVotes },
      rep: { name: sd.rep.name, link: isRealName(sd.rep.name), state: stateAbbr, party: sd.rep.party, pct: r.repPct, votes: r.repVotes },
      ...(r.third ? { third: r.third, lead: countyStanding(r, demParty, repParty) } : {}),
      ...(r.field ? { field: r.field } : {}),
      margin: r.margin, totalVotes: r.totalVotes, reporting: r.reporting, projectedMargin: r.projectedMargin, remaining: r.remaining, voteLead: r.net != null,
    };
  };

  const patternId = `hatch-${stateAbbr}-${district}`;

  // The pieces and lines, memoized apart from hover, selection and zoom: on Texas they are ~300
  // paths, and re-rendering them on every mouseenter or wheel tick is what made the map lag.
  const lowerLayer = useMemo(() => {
    if (!scene) return null;
    const describe = (p: PieceFeature): Hovered => ({
      fips: p.properties.c, name: p.properties.n,
      inDistrict: p.properties.d === district,
      otherDistrict: p.properties.d === district ? null : p.properties.d,
      sharesCounty: scene.touched.has(p.properties.c),
      result: p.properties.d === district ? byFips.get(p.properties.c) ?? null : null,
    });
    const outside = (p: PieceFeature, d: string | undefined, key: string, fill: string, fillOpacity?: number) => (
      <path key={key} d={d} fill={fill} fillOpacity={fillOpacity} stroke="none"
        onMouseEnter={() => setHovered(describe(p))} onMouseLeave={() => setHovered(null)}
        onClick={(e) => { if (openRef.current) { openRef.current(countyHref(p.properties.c)); return; } setPin(pinFromEvent(e)); setSelected((s) => (s?.fips === p.properties.c && !s.inDistrict ? null : describe(p))); }} />
    );
    return (
      <>
        {scene.rest.map(({ p, d }) => outside(p, d, `rest-${p.properties.c}-${p.properties.d}`, "var(--map-unfilled)", 0.6))}
        {scene.restBordersD && <path d={scene.restBordersD} fill="none" stroke="var(--app-bg)" strokeWidth={0.6} pointerEvents="none" vectorEffect="non-scaling-stroke" />}
        {scene.otherDistrictsD && <path d={scene.otherDistrictsD} fill="none" stroke="var(--app-text-very-muted)" strokeWidth={1} strokeLinejoin="round" pointerEvents="none" vectorEffect="non-scaling-stroke" />}
        {scene.context.map(({ p, d }) => outside(p, d, `ctx-${p.properties.c}-${p.properties.d}`, `url(#${patternId})`))}
        {scene.mine.map(({ p, d }) => {
          const h = describe(p);
          return (
            <path key={`in-${p.properties.c}`} d={d} fill={fillFor(h.result)} style={{ cursor: "pointer" }}
              onMouseEnter={() => setHovered(h)} onMouseLeave={() => setHovered(null)}
              onClick={(e) => { if (openRef.current) { openRef.current(countyHref(p.properties.c)); return; } setPin(pinFromEvent(e)); setSelected((s) => (s?.fips === p.properties.c && s.inDistrict ? null : h)); }} />
          );
        })}
      </>
    );
    // fillFor reads only bubbles, demParty and repParty.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, district, byFips, bubbles, demParty, repParty, patternId]);

  const upperLayer = useMemo(() => {
    if (!scene) return null;
    return (
      <>
        <path d={scene.countyBordersD} fill="none" stroke={bubbles ? BUBBLE_LINE : "var(--app-bg)"} strokeWidth={0.8} pointerEvents="none" vectorEffect="non-scaling-stroke" />
        <path d={scene.districtOutlineD} fill="none" stroke="var(--app-text-primary)" strokeWidth={1.4} strokeLinejoin="round" pointerEvents="none" vectorEffect="non-scaling-stroke" />
        {/* Remaining view: a circle on the district's share of each county, largest first. */}
        {bubbles && scene.mine
          .map(({ p }) => ({ p, net: bubbleNetOf(byFips.get(p.properties.c)) }))
          .filter((b) => b.net !== 0)
          .sort((a, b) => Math.abs(b.net) - Math.abs(a.net))
          .map(({ p, net }) => {
            const [cx, cy] = scene.path.centroid(p);
            if (!Number.isFinite(cx) || !Number.isFinite(cy)) return null;
            return <circle key={`b-${p.properties.c}`} cx={cx} cy={cy} r={bubbleRadius(net, maxNet, bubbleMaxR(size.width, size.height))} fill={bubbleColor(net, demParty, repParty)} fillOpacity={0.72} stroke="var(--app-bg)" strokeWidth={0.75} pointerEvents="none" />;
          })}
      </>
    );
  }, [scene, bubbles, byFips, maxNet, size, demParty, repParty]);

  // The selected in-district county's outline, drawn over its fill (under the county borders, as before).
  const selectedD = selected?.inDistrict ? scene?.mine.find(({ p }) => p.properties.c === selected.fips)?.d : undefined;

  return (
    <div>
      <div ref={containerRef} data-map-pin="" className={`relative${fill ? " h-[var(--map-h-sm)] md:h-[var(--map-h)]" : ""}`} style={fill ? { "--map-h": `${height}px`, "--map-h-sm": `${phoneHeight ?? Math.min(height, PHONE_MAX_HEIGHT)}px`, background: "var(--app-bg)" } as CSSProperties : { height, background: "var(--app-bg)" }} onMouseMove={onMouseMove}>
        {hovered && <CountyTooltip {...card(hovered)} boxRef={tooltipRef} className="absolute z-20 hidden md:block" />}
        {pinTaps && selected && pin && (
          <PinnedMapCard pin={pin} label={selected.name}>
            <CountyTooltip {...card(selected)} variant="pinned" aside={<PinnedCardClose onClick={() => setSelected(null)} />}
              footer={<PinnedCardLink href={countyHref(selected.fips)}>Go to {card(selected).title}</PinnedCardLink>} />
          </PinnedMapCard>
        )}
        {failed && <div className="absolute inset-0 flex items-center justify-center text-xs" style={{ color: "var(--app-text-very-muted)" }}>Map unavailable.</div>}
        {scene && (
          <svg width={size.width} height={size.height} viewBox={`0 0 ${size.width} ${size.height}`} role="img" aria-label={`${districtLabel} results by county`} {...zoom.svgProps}>
            <defs>
              <pattern id={patternId} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="6" height="6" fill="var(--map-unfilled)" />
                <line x1="0" y1="0" x2="0" y2="6" stroke="var(--app-text-very-muted)" strokeWidth="1.5" />
              </pattern>
            </defs>
            <g transform={zoom.transform}>
            {lowerLayer}
            {selectedD && <path d={selectedD} fill="none" stroke="var(--app-text-primary)" strokeWidth={1.5} pointerEvents="none" vectorEffect="non-scaling-stroke" />}
            {upperLayer}
            </g>
          </svg>
        )}
        {scene && (
          <div className="absolute top-2 right-2 z-10 flex flex-col gap-1">
            <button onClick={() => zoom.zoomBy(1.6)} aria-label="Zoom in" className={zoomBtn} style={zoomBtnStyle}>+</button>
            <button onClick={() => zoom.zoomBy(1 / 1.6)} aria-label="Zoom out" className={zoomBtn} style={zoomBtnStyle}>−</button>
            {zoom.zoomed && (
              <button onClick={zoom.reset} className="rounded-md px-1 py-0.5 text-[10px] font-semibold" style={zoomBtnStyle}>Reset</button>
            )}
          </div>
        )}
      </div>
      {caption}
      {panel && !pinTaps && selected && (
        <div className={`px-1 ${panelSize === "small" ? "mt-1 pt-2" : "mt-2 py-3"}`} style={{ borderTop: "1px solid var(--app-border)" }}>
          <CountyTooltip
            {...card(selected)}
            variant="panel"
            size={panelSize}
            aside={<CountyCardClose onClick={() => setSelected(null)} />}
            footer={<CountyCardLink href={countyHref(selected.fips)} />}
          />
        </div>
      )}
    </div>
  );
}
