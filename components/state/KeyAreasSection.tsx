"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { geoMercator, geoPath } from "d3-geo";
import { feature, mesh } from "topojson-client";
import type { GeometryCollection, GeometryObject, Topology } from "topojson-specification";
import type { KeyArea, KeyAreasData } from "@/lib/keyAreas";
import { fitStateProjection, stateMercatorAspect } from "@/lib/mapProjection";
import { fmtLean, getRaceColor, leanColor } from "@/lib/colorScale";
import { countyHref } from "@/lib/countyHref";
import { useTopo } from "@/lib/useTopology";
import { useMapTooltip } from "@/lib/useMapTooltip";
import CountyTooltip from "@/components/CountyTooltip";

/**
 * A state's key areas (lib/keyAreas.ts): the counties grouped into the handful of places that
 * decide it, each with its combined County TPL and the net votes that lean is worth. The map
 * paints every county in its area's colour; a row or a county picks the area described under
 * the map.
 */

const KIND_LABEL: Record<KeyArea["kind"], string> = {
  "urban-core": "Urban core",
  suburbs: "Suburbs",
  exurbs: "Exurbs",
  metro: "Metro area",
  "small-metros": "Smaller cities",
  rural: "Rural",
  region: "Region",
  special: "Distinct region",
};

const COUNTY_LIST_MAX = 14;

/** What the state calls its counties: Louisiana has parishes, Alaska boroughs and census areas. */
function unitWord(abbr: string, n: number): string {
  if (abbr === "LA") return n === 1 ? "parish" : "parishes";
  if (abbr === "AK") return n === 1 ? "borough" : "boroughs";
  return n === 1 ? "county" : "counties";
}

/** "D +112,400": net votes name the side they favour. Rounded, since the figure is a lean times a turnout, not a count. */
function fmtNet(n: number | null): string {
  if (n == null) return "—";
  const abs = Math.abs(n);
  const rounded = abs >= 1000 ? Math.round(abs / 100) * 100 : Math.round(abs / 10) * 10;
  if (rounded === 0) return "Even";
  return `${n > 0 ? "R" : "D"} +${rounded.toLocaleString("en-US")}`;
}

function fmtShare(share: number): string {
  const pct = share * 100;
  return `${pct.toFixed(1)}%`;
}

type CountyGeom = GeometryObject<{ name?: string }>;
const fipsOf = (g: { id?: string | number }) => String(g.id ?? "").padStart(5, "0");

function AreaMap({ abbr, areas, active, selected, onHover, onSelect }: { abbr: string; areas: KeyArea[]; active: string | null; selected: string; onHover: (key: string | null) => void; onSelect: (key: string) => void }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hoverCounty, setHoverCounty] = useState<string | null>(null);
  const { onMouseMove, tooltipRef } = useMapTooltip(12, 8);
  const topo = useTopo(`/state-counties/${abbr}.json`) as Topology | null;

  const measure = useCallback(() => {
    const el = boxRef.current;
    if (el) setWidth(Math.round(el.getBoundingClientRect().width));
  }, []);
  useEffect(() => {
    measure();
    const ro = new ResizeObserver(measure);
    if (boxRef.current) ro.observe(boxRef.current);
    return () => ro.disconnect();
  }, [measure]);

  // The box takes the state's own shape, so a wide state is not letterboxed and a tall one is not squeezed.
  const aspect = stateMercatorAspect(abbr) ?? 0.7;
  const height = width > 0 ? Math.round(Math.min(Math.max(width * aspect, 220), 460)) : 320;

  const byFips = useMemo(() => {
    const m = new Map<string, { area: KeyArea; name: string; tpl: number | null }>();
    for (const area of areas) for (const c of area.counties) m.set(c.fips, { area, name: c.name, tpl: c.tpl });
    return m;
  }, [areas]);

  const shapes = useMemo(() => {
    if (!topo || width <= 0) return null;
    const object = Object.values(topo.objects)[0] as GeometryCollection<{ name?: string }>;
    const cfg = fitStateProjection(abbr, width, height, 0.03);
    if (!object || !cfg) return null;
    const path = geoPath(geoMercator().center(cfg.center).scale(cfg.scale).translate([width / 2, height / 2]));
    const areaKey = (g: CountyGeom) => byFips.get(fipsOf(g))?.area.key ?? "";
    const counties = feature(topo, object).features.map((f) => ({ fips: fipsOf(f), d: path(f) ?? "" }));
    return {
      counties,
      // Lines between counties of the same area stay faint; the lines where two areas meet carry the map.
      inner: path(mesh(topo, object, (a, b) => a !== b && areaKey(a as CountyGeom) === areaKey(b as CountyGeom))) ?? "",
      borders: path(mesh(topo, object, (a, b) => a !== b && areaKey(a as CountyGeom) !== areaKey(b as CountyGeom))) ?? "",
      // One area's outline: every edge with the area on one side only (the state line included).
      outlineOf: (key: string) => path(mesh(topo, object, (a, b) => {
        const ka = areaKey(a as CountyGeom), kb = areaKey(b as CountyGeom);
        return a === b ? ka === key : (ka === key) !== (kb === key);
      })) ?? "",
    };
  }, [topo, width, height, abbr, byFips]);

  // The outline follows the pointer and falls back to the selected area; nothing is dimmed.
  const outlined = active ?? selected;
  const outline = useMemo(() => (shapes ? shapes.outlineOf(outlined) : ""), [shapes, outlined]);

  const hovered = hoverCounty ? byFips.get(hoverCounty) : null;

  return (
    <div ref={boxRef} className="relative" style={{ height }} onMouseMove={onMouseMove} onMouseLeave={() => { setHoverCounty(null); onHover(null); }}>
      {hovered && (
        <CountyTooltip
          kind="figure"
          title={hovered.area.name}
          subtitle={hovered.name}
          value={fmtLean(hovered.area.tpl)}
          valueColor={leanColor(hovered.area.tpl)}
          label="Area TPL"
          note={`${hovered.area.counties.length} ${unitWord(abbr, hovered.area.counties.length)} · ${fmtShare(hovered.area.share)} of vote · ${fmtNet(hovered.area.netVotes)}`}
          boxRef={tooltipRef}
          className="absolute z-20 hidden md:block"
        />
      )}
      {shapes && (
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Map of the state's counties, coloured by key area" style={{ display: "block" }}>
          {shapes.counties.map((c) => {
            const hit = byFips.get(c.fips);
            const key = hit?.area.key ?? null;
            const tpl = hit?.area.tpl ?? null;
            return (
              <path
                key={c.fips}
                d={c.d}
                fill={tpl == null ? "var(--map-unfilled)" : getRaceColor(tpl)}
                style={{ cursor: key ? "pointer" : "default" }}
                onMouseEnter={() => { setHoverCounty(c.fips); onHover(key); }}
                onClick={() => key && onSelect(key)}
              />
            );
          })}
          <path d={shapes.inner} fill="none" stroke="var(--app-bg)" strokeWidth={0.4} strokeOpacity={0.45} pointerEvents="none" />
          <path d={shapes.borders} fill="none" stroke="var(--app-bg)" strokeWidth={1.8} strokeLinejoin="round" pointerEvents="none" />
          <path d={outline} fill="none" stroke="var(--app-bg)" strokeWidth={6.5} strokeLinejoin="round" pointerEvents="none" />
          <path d={outline} fill="none" stroke="var(--app-text-primary)" strokeWidth={3} strokeLinejoin="round" pointerEvents="none" />
        </svg>
      )}
    </div>
  );
}

function AreaDetail({ area, abbr }: { area: KeyArea; abbr: string }) {
  const shown = area.counties.slice(0, COUNTY_LIST_MAX);
  const rest = area.counties.length - shown.length;
  return (
    <div className="mt-3 pt-3" style={{ borderTop: "1px solid var(--app-border)" }}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h3 style={{ fontFamily: "var(--font-serif)", fontSize: "1.15rem", fontWeight: 700, color: "var(--app-text-primary)" }}>{area.name}</h3>
        <span className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: "var(--app-text-very-muted)" }}>{KIND_LABEL[area.kind] ?? "Region"}</span>
      </div>
      <p className="mt-1.5 text-sm leading-relaxed" style={{ color: "var(--app-text-primary)" }}>{area.why}</p>
      <p className="mt-2 text-xs leading-relaxed" style={{ color: "var(--app-text-muted)" }}>
        {shown.map((c, i) => (
          <span key={c.fips}>
            {i > 0 && " · "}
            <Link href={countyHref(c.fips)} prefetch={false} className="underline-offset-2 hover:underline" style={{ color: "var(--app-text-primary)" }}>
              {c.name.replace(/ (County|Parish|Borough|Census Area|Municipality)$/, "")}
            </Link>
          </span>
        ))}
        {rest > 0 && <span style={{ color: "var(--app-text-very-muted)" }}> · and {rest} smaller {unitWord(abbr, rest)}</span>}
      </p>
    </div>
  );
}

const ROW_GRID = "grid grid-cols-[minmax(0,1fr)_4.25rem_6.5rem] sm:grid-cols-[minmax(0,1fr)_4.5rem_4.75rem_6.5rem] items-center gap-x-2.5";

/** The 2024–26 TPL shift: the side the area moved toward and by how much ("R+3.2" = 3.2 points toward Republicans). */
function Swing({ value, bold }: { value: number | null; bold?: boolean }) {
  return (
    <span className={`hidden text-right text-[13px] tabular-nums sm:block ${bold ? "font-bold" : "font-semibold"}`} style={{ color: leanColor(value) }}>
      {fmtLean(value)}
    </span>
  );
}

export default function KeyAreasSection({ abbr, name, stateTpl, data }: { abbr: string; name: string; stateTpl: number | null; data: KeyAreasData | null }) {
  const [selected, setSelected] = useState<string>(data?.areas[0]?.key ?? "");
  const [hover, setHover] = useState<string | null>(null);
  if (!data || data.areas.length === 0) return null;

  const { areas } = data;
  const selectedArea = areas.find((a) => a.key === selected) ?? areas[0];

  return (
    <section id="key-areas" className="mt-10 scroll-mt-20">
      <div className="flex flex-col sm:flex-row sm:items-baseline gap-1.5 sm:gap-3 pb-3 mb-1" style={{ borderBottom: "2px solid var(--app-text-primary)" }}>
        <h2 className="text-[11px] uppercase tracking-wider font-bold" style={{ color: "var(--app-text-muted)" }}>Key areas</h2>
        <span className="text-xs" style={{ color: "var(--app-text-very-muted)" }}>
          {areas.length} groups of {unitWord(abbr, 2)} · County TPL · net votes at 2024 presidential turnout
        </span>
      </div>

      <div className="grid grid-cols-1 gap-x-8 gap-y-5 pt-4 md:grid-cols-[minmax(0,4fr)_minmax(0,5fr)]">
        <div className="min-w-0">
          <AreaMap abbr={abbr} areas={areas} active={hover} selected={selectedArea.key} onHover={setHover} onSelect={setSelected} />
          <AreaDetail area={selectedArea} abbr={abbr} />
        </div>

        <div className="min-w-0" onMouseLeave={() => setHover(null)}>
          <div className={`${ROW_GRID} pb-1.5 text-[10px] font-semibold uppercase tracking-wider`} style={{ color: "var(--app-text-very-muted)", borderBottom: "1px solid var(--app-border)" }}>
            <span>Area</span>
            <span className="text-right">TPL</span>
            <span className="hidden whitespace-nowrap text-right sm:block">TPL 24&ndash;26</span>
            <span className="text-right">Net votes</span>
          </div>
          {areas.map((a) => {
            const isSelected = a.key === selectedArea.key;
            return (
              <button
                key={a.key}
                type="button"
                onClick={() => setSelected(a.key)}
                onMouseEnter={() => setHover(a.key)}
                onFocus={() => setHover(a.key)}
                onBlur={() => setHover(null)}
                aria-pressed={isSelected}
                className={`${ROW_GRID} w-full py-2 text-left transition-colors hover:bg-[color-mix(in_srgb,var(--app-text-primary)_5%,transparent)]`}
                style={{
                  borderBottom: "1px solid var(--app-border)",
                  boxShadow: isSelected ? "inset 2px 0 0 var(--app-text-primary)" : undefined,
                  background: isSelected ? "color-mix(in srgb, var(--app-text-primary) 4%, transparent)" : undefined,
                  paddingLeft: 8,
                }}
              >
                <span className="min-w-0">
                  <span className="block text-sm font-semibold leading-snug" style={{ color: "var(--app-text-primary)" }}>{a.name}</span>
                  <span className="block text-[11px] tabular-nums" style={{ color: "var(--app-text-very-muted)" }}>
                    {a.counties.length} {unitWord(abbr, a.counties.length)} · {fmtShare(a.share)} of vote
                  </span>
                </span>
                <span className="text-right tabular-nums" style={{ fontFamily: "var(--font-serif)", fontSize: "1.05rem", fontWeight: 700, color: leanColor(a.tpl) }}>{fmtLean(a.tpl)}</span>
                <Swing value={a.swing} />
                <span className="text-right text-[13px] font-semibold tabular-nums" style={{ color: leanColor(a.netVotes) }}>{fmtNet(a.netVotes)}</span>
              </button>
            );
          })}
          <div className={`${ROW_GRID} py-2.5`} style={{ borderBottom: "2px solid var(--app-text-primary)", paddingLeft: 8 }}>
            <span className="min-w-0">
              <span className="block text-sm font-bold" style={{ color: "var(--app-text-primary)" }}>All of {name}</span>
              <span className="block text-[11px] tabular-nums" style={{ color: "var(--app-text-very-muted)" }}>{data.totalVotes.toLocaleString("en-US")} ballots in 2024</span>
            </span>
            <span className="text-right tabular-nums" style={{ fontFamily: "var(--font-serif)", fontSize: "1.05rem", fontWeight: 700, color: leanColor(data.impliedTpl) }}>{fmtLean(data.impliedTpl)}</span>
            <Swing value={data.swing} bold />
            <span className="text-right text-[13px] font-bold tabular-nums" style={{ color: leanColor(data.netVotes) }}>{fmtNet(data.netVotes)}</span>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed" style={{ color: "var(--app-text-very-muted)" }}>
            An area&rsquo;s TPL is its counties&rsquo; TPL weighted by their 2024 presidential ballots; net votes are that lean at the same turnout. TPL 24&ndash;26 is how far that TPL moved with the 2025 and 2026 elections, beyond the national shift.
            {stateTpl != null && data.impliedTpl != null && Math.abs(stateTpl - data.impliedTpl) >= 0.05 && (
              <> The counties add up to {fmtLean(data.impliedTpl)}; the state&rsquo;s own TPL, graded on statewide races, is {fmtLean(stateTpl)}.</>
            )}
          </p>
        </div>
      </div>
    </section>
  );
}
