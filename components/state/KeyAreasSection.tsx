"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { geoMercator, geoPath } from "d3-geo";
import { feature, mesh } from "topojson-client";
import type { GeometryCollection, GeometryObject, Topology } from "topojson-specification";
import type { CountyTypeGroup, KeyArea, KeyAreasData } from "@/lib/keyAreas";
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
const shortCounty = (name: string) => name.replace(/ (County|Parish|Borough|Census Area|Municipality)$/, "");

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

/** What the map and the description need of a group of counties: a key area or a county type. */
type MapGroup = Pick<KeyArea, "key" | "name" | "counties" | "tpl" | "share" | "netVotes">;

type CountyGeom = GeometryObject<{ name?: string }>;
const fipsOf = (g: { id?: string | number }) => String(g.id ?? "").padStart(5, "0");

function AreaMap({ abbr, areas, active, selected, onHover, onSelect, highlight }: { abbr: string; areas: MapGroup[]; active: string | null; selected: string; onHover: (key: string | null) => void; onSelect: (key: string) => void; /** Counties to outline in place of the area (a county type under the pointer or pinned). */ highlight?: Set<string> | null }) {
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
    const m = new Map<string, { area: MapGroup; name: string; tpl: number | null }>();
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
      outlineOf: (inside: (g: CountyGeom) => boolean) => path(mesh(topo, object, (a, b) => {
        const ia = inside(a as CountyGeom), ib = inside(b as CountyGeom);
        return a === b ? ia : ia !== ib;
      })) ?? "",
      areaKey,
    };
  }, [topo, width, height, abbr, byFips]);

  // The outline follows the pointer and falls back to the selected area; nothing is dimmed.
  const outlined = active ?? selected;
  const outline = useMemo(() => {
    if (!shapes) return "";
    return highlight ? shapes.outlineOf((g) => highlight.has(fipsOf(g))) : shapes.outlineOf((g) => shapes.areaKey(g) === outlined);
  }, [shapes, outlined, highlight]);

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

function AreaDetail({ name, eyebrow, why, counties, abbr }: { name: string; eyebrow: string; why: string; counties: KeyArea["counties"]; abbr: string }) {
  const shown = counties.slice(0, COUNTY_LIST_MAX);
  const rest = counties.length - shown.length;
  return (
    <div className="mt-3 pt-3" style={{ borderTop: "1px solid var(--app-border)" }}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h3 style={{ fontFamily: "var(--font-serif)", fontSize: "1.15rem", fontWeight: 700, color: "var(--app-text-primary)" }}>{name}</h3>
        <span className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: "var(--app-text-very-muted)" }}>{eyebrow}</span>
      </div>
      <p className="mt-1.5 text-sm leading-relaxed" style={{ color: "var(--app-text-primary)" }}>{why}</p>
      <p className="mt-2 text-xs leading-relaxed" style={{ color: "var(--app-text-muted)" }}>
        {shown.map((c, i) => (
          <span key={c.fips}>
            {i > 0 && " · "}
            <Link href={countyHref(c.fips)} prefetch={false} className="underline-offset-2 hover:underline" style={{ color: "var(--app-text-primary)" }}>
              {shortCounty(c.name)}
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

/** One row of either table: the group, its TPL, its 2024–26 shift and its net votes. Shades under the pointer; pressing it selects the group. */
function GroupRow({ abbr, group, swing, selected, onSelect, onHover }: { abbr: string; group: MapGroup; swing: number | null; selected: boolean; onSelect: () => void; onHover: (on: boolean) => void; }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      onFocus={() => onHover(true)}
      onBlur={() => onHover(false)}
      aria-pressed={selected}
      className={`${ROW_GRID} py-2 w-full text-left transition-colors hover:bg-[color-mix(in_srgb,var(--app-text-primary)_5%,transparent)] active:bg-[color-mix(in_srgb,var(--app-text-primary)_9%,transparent)]`}
      style={{
        borderBottom: "1px solid var(--app-border)",
        boxShadow: selected ? "inset 2px 0 0 var(--app-text-primary)" : undefined,
        background: selected ? "color-mix(in srgb, var(--app-text-primary) 4%, transparent)" : undefined,
        paddingLeft: 8,
      }}
    >
      <span className="min-w-0">
        <span className="block text-sm font-semibold leading-snug" style={{ color: "var(--app-text-primary)" }}>{group.name}</span>
        <span className="block whitespace-nowrap text-[11px] tabular-nums" style={{ color: "var(--app-text-very-muted)" }}>
          {group.counties.length} {unitWord(abbr, group.counties.length)} · {fmtShare(group.share)} of vote
        </span>
      </span>
      <span className="text-right tabular-nums" style={{ fontFamily: "var(--font-serif)", fontSize: "1.05rem", fontWeight: 700, color: leanColor(group.tpl) }}>{fmtLean(group.tpl)}</span>
      <Swing value={swing} />
      <span className="text-right text-[13px] font-semibold tabular-nums" style={{ color: leanColor(group.netVotes) }}>{fmtNet(group.netVotes)}</span>
    </button>
  );
}

/** Type, counties, share of vote, TPL, 24–26 shift, net votes; a phone drops the count and the shift. */
const TYPE_GRID = "grid grid-cols-[minmax(0,1fr)_4.25rem_4.25rem_6.5rem] sm:grid-cols-[minmax(0,1fr)_5rem_5.5rem_5rem_5.5rem_7rem] items-center gap-x-2.5";

/**
 * The same counties summed by type instead of by place: its own short table above the map, one row per
 * type. A row under the pointer outlines its counties on the map; pressing it keeps them outlined.
 */
function CountyTypeStrip({ abbr, types, pinned, onPin, onHover }: { abbr: string; types: CountyTypeGroup[]; pinned: string | null; onPin: (label: string | null) => void; onHover: (label: string | null) => void }) {
  return (
    <div className="pt-2">
      <div className={`${TYPE_GRID} pt-2 pb-1.5 text-[10px] font-semibold uppercase tracking-wider`} style={{ color: "var(--app-text-very-muted)", borderBottom: "1px solid var(--app-border)", paddingLeft: 8 }}>
        <span>Type</span>
        <span className="hidden text-right sm:block">{unitWord(abbr, 2)}</span>
        <span className="whitespace-nowrap text-right">% of vote</span>
        <span className="text-right">TPL</span>
        <span className="hidden whitespace-nowrap text-right sm:block">TPL 24&ndash;26</span>
        <span className="text-right">Net votes</span>
      </div>
      {types.map((t) => {
        const isPinned = pinned === t.label;
        return (
          <button
            key={t.label}
            type="button"
            onClick={() => onPin(isPinned ? null : t.label)}
            onMouseEnter={() => onHover(t.label)}
            onMouseLeave={() => onHover(null)}
            onFocus={() => onHover(t.label)}
            onBlur={() => onHover(null)}
            aria-pressed={isPinned}
            className={`${TYPE_GRID} w-full py-1.5 text-left transition-colors hover:bg-[color-mix(in_srgb,var(--app-text-primary)_5%,transparent)] active:bg-[color-mix(in_srgb,var(--app-text-primary)_9%,transparent)]`}
            style={{
              borderBottom: "1px solid var(--app-border)",
              boxShadow: isPinned ? "inset 2px 0 0 var(--app-text-primary)" : undefined,
              background: isPinned ? "color-mix(in srgb, var(--app-text-primary) 4%, transparent)" : undefined,
              paddingLeft: 8,
            }}
          >
            <span className="text-sm font-semibold" style={{ color: "var(--app-text-primary)" }}>{t.label}</span>
            <span className="hidden text-right text-[13px] tabular-nums sm:block" style={{ color: "var(--app-text-muted)" }}>{t.counties.length.toLocaleString("en-US")}</span>
            <span className="text-right text-[13px] tabular-nums" style={{ color: "var(--app-text-muted)" }}>{fmtShare(t.share)}</span>
            <span className="text-right tabular-nums" style={{ fontFamily: "var(--font-serif)", fontSize: "1.05rem", fontWeight: 700, color: leanColor(t.tpl) }}>{fmtLean(t.tpl)}</span>
            <Swing value={t.swing} />
            <span className="text-right text-[13px] font-semibold tabular-nums" style={{ color: leanColor(t.netVotes) }}>{fmtNet(t.netVotes)}</span>
          </button>
        );
      })}
    </div>
  );
}

export default function KeyAreasSection({ abbr, name, stateTpl, data }: { abbr: string; name: string; stateTpl: number | null; data: KeyAreasData | null }) {
  const [selected, setSelected] = useState<string>(data?.areas[0]?.key ?? "");
  const [hover, setHover] = useState<string | null>(null);
  const [typeHover, setTypeHover] = useState<string | null>(null);
  const [typePinned, setTypePinned] = useState<string | null>(null);
  // The county type to outline on the map: the row under the pointer, else the pinned one.
  const shownType = typeHover ?? typePinned;
  const highlight = useMemo(() => {
    const t = shownType ? data?.types.find((x) => x.label === shownType) : null;
    return t ? new Set(t.counties.map((c) => c.fips)) : null;
  }, [data, shownType]);
  if (!data || data.areas.length === 0) return null;
  const pickArea = (key: string) => { setSelected(key); setTypePinned(null); };

  const { areas } = data;
  const selectedArea = areas.find((a) => a.key === selected) ?? areas[0];

  return (
    <section id="key-areas" className="mt-10 scroll-mt-20">
      <div className="flex flex-col sm:flex-row sm:items-baseline gap-1.5 sm:gap-3 pb-3 mb-1" style={{ borderBottom: "2px solid var(--app-text-primary)" }}>
        <h2 className="text-[11px] uppercase tracking-wider font-bold" style={{ color: "var(--app-text-muted)" }}>Key areas</h2>
      </div>

      {data.types.length > 1 && <CountyTypeStrip abbr={abbr} types={data.types} pinned={typePinned} onPin={setTypePinned} onHover={setTypeHover} />}

      <div className="grid grid-cols-1 gap-x-8 gap-y-5 pt-5 md:grid-cols-[minmax(0,4fr)_minmax(0,5fr)]">
        <div className="min-w-0">
          <AreaMap abbr={abbr} areas={areas} active={hover} selected={selectedArea.key} onHover={setHover} onSelect={pickArea} highlight={hover ? null : highlight} />
          <AreaDetail name={selectedArea.name} eyebrow={KIND_LABEL[selectedArea.kind] ?? "Region"} why={selectedArea.why} counties={selectedArea.counties} abbr={abbr} />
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
              <GroupRow
                key={a.key}
                abbr={abbr}
                group={a}
                swing={a.swing}
                selected={isSelected}
                onSelect={() => pickArea(a.key)}
                onHover={(on) => setHover(on ? a.key : null)}
              />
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
            TPL is County TPL weighted by 2024 presidential ballots, and net votes are that lean at the same turnout. TPL 24&ndash;26 is the movement since 2024, beyond the national shift. Urban {unitWord(abbr, 2)} hold a metro&rsquo;s dense core, suburban ones lie mostly inside a metro area, exurban ones within commuting distance; press a type to outline it on the map.
            {stateTpl != null && data.impliedTpl != null && Math.abs(stateTpl - data.impliedTpl) >= 0.05 && (
              <> The {unitWord(abbr, 2)} add up to {fmtLean(data.impliedTpl)}; the state&rsquo;s own TPL is {fmtLean(stateTpl)}.</>
            )}
          </p>
        </div>
      </div>
    </section>
  );
}
