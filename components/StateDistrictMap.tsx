"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { filterMapZoomEvent } from "@/lib/mapZoom";
import { fitStateProjection, type ProjectionConfig } from "@/lib/mapProjection";
import { ComposableMap, Geographies, Geography, ZoomableGroup } from "react-simple-maps";
import { getRaceColor } from "@/lib/colorScale";
import type { ForecastedRace } from "@/lib/forecast";
import type { HouseMapEntry, HouseMapSide } from "@/lib/statePage";
import CountyTooltip, { type CountyTooltipProps } from "@/components/CountyTooltip";
import { useDarkMode, usePageBg } from "@/lib/useDarkMode";
import { useMapTooltip } from "@/lib/useMapTooltip";
import PinnedMapCard, { PinnedCardClose, PinnedCardLink, pinFromEvent, type MapPin } from "@/components/maps/PinnedMapCard";

// Per-state TopoJSON, clipped to the shoreline and split from public/congressional-districts-2026.json
// by scripts/build-display-district-maps.mjs.
const districtsUrl = (stateAbbr: string) => `/state-congressional-districts-2026/${stateAbbr}.json`;

type DistrictGeometry = {
  rsmKey: string;
  properties?: {
    GEOID?: string;
  };
};

// [center_lon, center_lat, mercator_scale] per state abbreviation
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

const TIP_WIDTH = 228;

export type StateDistrictMapMode = "results" | "tpl";

/** The district's fill: the 2026 count's margin (the leader over the runner-up) or its District TPL. */
function districtFill(entry: HouseMapEntry | undefined, mode: StateDistrictMapMode): string {
  if (mode === "tpl") return entry?.tpl != null ? getRaceColor(entry.tpl) : "var(--app-tab-bg)";
  const r = entry?.result;
  if (!r) return "var(--app-tab-bg)";
  if (r.kind === "unopposed") return r.party === "I" ? "var(--party-ind-fill)" : getRaceColor(r.party === "R" ? 100 : -100);
  return getRaceColor(r.lead ?? r.margin);
}

/** A district as the site's map card (components/CountyTooltip.tsx, as on the Counties layer). */
function districtCard(race: ForecastedRace, entry: HouseMapEntry | undefined, mode: StateDistrictMapMode): CountyTooltipProps {
  const title = race.name;
  const r = entry?.result;
  if (mode === "tpl") return { kind: "tpl", title, tpl: entry?.tpl ?? null, votes: r?.kind === "count" ? r.total : null, tplLabel: "District TPL · partisan lean" };
  if (!r) return { kind: "message", title, message: "No 2026 count on file" };
  if (r.kind === "unopposed") return { kind: "message", title, headline: { text: r.name, party: r.party }, message: "Unopposed" };
  const side = (x: HouseMapSide) => ({ name: x.name, party: x.party, pct: x.pct, votes: x.votes, note: x.incumbent ? "Inc." : undefined });
  const leader = r.lead != null ? (r.lead > 0 ? r.rep.party : r.dem.party) : null;
  return {
    kind: "result", title, margin: r.margin, totalVotes: r.total, dem: side(r.dem), rep: side(r.rep),
    ...(r.third && r.lead != null && leader ? { third: r.third, lead: { party: leader, letter: leader, size: Math.abs(r.lead) } } : {}),
  };
}

export default function StateDistrictMap({
  houseRaces,
  stateAbbr,
  stateName,
  selected,
  onSelect,
  pinTaps = false,
  cards,
  mode,
}: {
  /** Race id -> the district's 2026 count and District TPL. */
  cards: Record<string, HouseMapEntry>;
  mode: StateDistrictMapMode;
  /** True on a phone: a tap pins the hover card where it landed, with a close button and a link to the race. */
  pinTaps?: boolean;
  houseRaces: ForecastedRace[];
  stateAbbr: string;
  stateName: string;
  selected: ForecastedRace | null;
  onSelect: (race: ForecastedRace | null) => void;
}) {
  const [hovered, setHovered] = useState<ForecastedRace | null>(null);
  const [pin, setPin] = useState<{ id: string; at: MapPin } | null>(null);
  const tip = useMapTooltip(16, 8);
  const [mapKey, setMapKey] = useState(0);
  const [viewChanged, setViewChanged] = useState(false);
  const darkMode = useDarkMode();
  const containerRef = useRef<HTMLDivElement>(null);
  const [mapViewport, setMapViewport] = useState({ width: 800, height: 600 });
  const [autoProj, setAutoProj] = useState<ProjectionConfig | null>(null);
  const measure = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const nextViewport = {
      width: Math.max(1, Math.round(width)),
      height: Math.max(1, Math.round(height)),
    };
    setMapViewport(nextViewport);
    const cfg = fitStateProjection(stateAbbr, nextViewport.width, nextViewport.height);
    if (cfg) setAutoProj(cfg);
  }, [stateAbbr]);
  useEffect(() => {
    measure();
    const ro = new ResizeObserver(measure);
    if (containerRef.current) ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, [measure]);

  const mapStroke = usePageBg();
  const hoverStroke = darkMode ? "#ffffff" : "#333333";

  // Build lookup by race id; also alias Census at-large GEOIDs (end in "00") → our new "01" ids
  const raceById = new Map(houseRaces.map((r) => [r.id, r]));
  for (const r of houseRaces) {
    if (r.id.endsWith("01")) raceById.set(r.id.slice(0, -2) + "00", r);
  }
  const proj = STATE_PROJ[stateAbbr] ?? [-96, 38, 800];

  if (houseRaces.length === 0) {
    return (
      <div className="flex items-center justify-center" style={{ height: 360, background: "var(--app-bg)" }}>
        <p className="text-sm" style={{ color: "var(--app-text-very-muted)" }}>
          No House districts found for {stateName}.
        </p>
      </div>
    );
  }

  return (
    <div>
      {/* Map area */}
      <div
        ref={containerRef}
        className="relative"
        data-map-pin=""
        style={{ height: 360, background: "var(--app-bg)" }}
        onMouseMove={tip.onMouseMove}
      >
        {/* Hover tooltip */}
        {hovered && <CountyTooltip {...districtCard(hovered, cards[hovered.id], mode)} boxRef={tip.tooltipRef} className="absolute z-20 hidden md:block" />}
        {/* Phones: the same card, pinned where the tap landed */}
        {pinTaps && selected && pin?.id === selected.id && (
          <PinnedMapCard pin={pin.at} width={TIP_WIDTH} label={selected.name}>
            <CountyTooltip {...districtCard(selected, cards[selected.id], mode)} variant="pinned" aside={<PinnedCardClose onClick={() => onSelect(null)} />}
              footer={<PinnedCardLink href={`/house/${selected.name.toLowerCase()}`}>Go to {selected.name}</PinnedCardLink>} />
          </PinnedMapCard>
        )}

        <ComposableMap
          width={mapViewport.width}
          height={mapViewport.height}
          projection="geoMercator"
          projectionConfig={autoProj ?? { scale: proj[2], center: [proj[0], proj[1]] }}
          style={{ width: "100%", height: "100%" }}
        >
          <ZoomableGroup key={mapKey} filterZoomEvent={filterMapZoomEvent} onMoveEnd={() => setViewChanged(true)}>
          <Geographies geography={districtsUrl(stateAbbr)}>
            {({ geographies }: { geographies: DistrictGeometry[] }) =>
              geographies.map((geo) => {
                const geoId = geo.properties?.GEOID as string | undefined;
                const race = geoId ? raceById.get(geoId) : undefined;
                if (!race) return null;
                const fill = districtFill(cards[race.id], mode);
                const isSelected = selected?.id === race.id;
                return (
                  <Geography
                    key={geo.rsmKey}
                    geography={geo}
                    onMouseEnter={() => setHovered(race)}
                    onMouseLeave={() => setHovered(null)}
                    onClick={(e: React.MouseEvent) => {
                      const at = pinFromEvent(e);
                      setPin(isSelected || !at ? null : { id: race.id, at });
                      onSelect(isSelected ? null : race);
                    }}
                    style={{
                      default: {
                        fill,
                        stroke: isSelected ? hoverStroke : mapStroke,
                        strokeWidth: isSelected ? 1.5 : 0.5,
                        outline: "none",
                      },
                      hover: {
                        fill,
                        stroke: hoverStroke,
                        strokeWidth: 1,
                        outline: "none",
                        cursor: "pointer",
                      },
                      pressed: {
                        fill,
                        stroke: hoverStroke,
                        strokeWidth: 1.5,
                        outline: "none",
                      },
                    }}
                  />
                );
              })
            }
          </Geographies>
          </ZoomableGroup>
        </ComposableMap>

        {/* Reset zoom button */}
        {viewChanged && (
          <button
            onClick={() => { setMapKey(k => k + 1); setViewChanged(false); }}
            className="absolute top-2 right-2 z-10 text-[10px] font-semibold px-2 py-1 rounded-md"
            style={{ background: "var(--app-panel)", border: "1px solid var(--app-border)", color: "var(--app-text-muted)", opacity: 0.92 }}
          >
            Reset
          </button>
        )}
      </div>
    </div>
  );
}
