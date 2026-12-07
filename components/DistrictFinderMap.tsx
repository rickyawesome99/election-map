"use client";

// The District Finder's street map. One set of district lines shows at a time (the reader's choice
// in DistrictFinder.tsx): congressional districts for the whole country, state senate or state house
// districts for the states in view, or precincts. The district the looked-up address sits in is
// filled on whichever set is showing.
//
// Everything this component draws is (re)built by one idempotent effect each time the basemap style
// loads, so a light/dark swap or a slow style never leaves a layer missing.

import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { FilterSpecification, GeoJSONSource, Map as MapLibreMap, Marker as MapLibreMarker } from "maplibre-gl";
import { Protocol } from "pmtiles";
import { feature as topoFeature } from "topojson-client";
import type { Topology } from "topojson-specification";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Feature, FeatureCollection } from "geojson";
import { FIPS_TO_STATE } from "@/lib/fips";
import { precinctTilesUrl } from "@/lib/precinctLookup";
import { RDH_MAP_CREDIT } from "@/lib/precinctCredit";

export type FinderLayer = "cd" | "senate" | "house" | "precinct";
export type FinderView = { lat: number; lng: number; zoom: number; moved: boolean };
export type FinderHighlight = {
  /** GEOIDs as the boundary files carry them (the site's own for New Hampshire's House). */
  cd: string | null;
  senate: string[];
  house: string[];
  /** The precinct id within `stateAbbr`'s archive. */
  precinct: number | null;
};

/** State legislative lines load per state, so they wait until the map is on a handful of states. */
export const LEG_MIN_ZOOM = 5.2;
/** Precinct lines for the states in view (the looked-up state's show at any zoom). */
export const PRECINCT_MIN_ZOOM = 8;

const DEFAULT_CENTER: [number, number] = [39.5, -98.35];
const DEFAULT_ZOOM = 4;
// OpenFreeMap vector styles: free, no API key (CARTO's raster basemaps now watermark keyless requests).
const LIGHT_STYLE = "https://tiles.openfreemap.org/styles/positron";
const DARK_STYLE = "https://tiles.openfreemap.org/styles/dark";
const PRECINCT_LAYER = "precincts"; // source-layer name written by scripts/precincts/build_tiles.py
const SELECTED = "#3b82f6";
const EMPTY: FeatureCollection = { type: "FeatureCollection", features: [] };
const MAX_LEG_STATES = 8;
const MAX_PRECINCT_STATES = 2;

let protocolRegistered = false;
function registerPmtiles() {
  if (protocolRegistered) return;
  maplibregl.addProtocol("pmtiles", new Protocol().tile);
  protocolRegistered = true;
}

// One chamber's districts in one state (public/state-leg-districts/{chamber}/{ST}.json, TopoJSON).
// null = the state has no such file (Nebraska has no lower chamber).
const legCache = new Map<string, Promise<Feature[] | null>>();
function loadLeg(chamber: "senate" | "house", abbr: string): Promise<Feature[] | null> {
  const key = `${chamber}|${abbr}`;
  let hit = legCache.get(key);
  if (!hit) {
    hit = fetch(`/state-leg-districts/${chamber}/${abbr}.json`)
      .then((r) => (r.ok ? (r.json() as Promise<Topology>) : null))
      .then((topo) => (topo ? (topoFeature(topo, Object.values(topo.objects)[0]) as unknown as FeatureCollection).features : null))
      .catch(() => { legCache.delete(key); return null; });
    legCache.set(key, hit);
  }
  return hit;
}

type StateBox = { abbr: string; box: [number, number, number, number] };

/** Each state's bounding box (west, south, east, north), to tell which states the map is showing. */
function stateBoxes(states: FeatureCollection): StateBox[] {
  const out: StateBox[] = [];
  for (const f of states.features) {
    const abbr = FIPS_TO_STATE[String(f.id).padStart(2, "0")]?.abbr;
    if (!abbr) continue;
    // The Aleutians cross the antimeridian, which would stretch Alaska's box round the globe.
    if (abbr === "AK") { out.push({ abbr, box: [-180, 51, -129.9, 71.6] }); continue; }
    let w = 180, s = 90, e = -180, n = -90;
    const walk = (c: unknown): void => {
      if (typeof (c as number[])[0] === "number") {
        const [x, y] = c as number[];
        if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y;
      } else for (const part of c as unknown[]) walk(part);
    };
    if (f.geometry && "coordinates" in f.geometry) walk(f.geometry.coordinates);
    out.push({ abbr, box: [w, s, e, n] });
  }
  return out;
}

interface Props {
  darkMode: boolean;
  pinPosition: [number, number] | null;
  /** Where to fly; a new nonce re-flies to the same place. */
  flyTarget: { lat: number; lng: number; zoom: number; nonce: number } | null;
  statesGeoJSON: FeatureCollection | null;
  districtsGeoJSON: FeatureCollection | null;
  layer: FinderLayer;
  /** The looked-up address's state: its legislative and precinct lines show at any zoom. */
  stateAbbr: string | null;
  highlight: FinderHighlight;
  resetTrigger: number;
  onView: (view: FinderView) => void;
  onMapClick: (lat: number, lng: number) => void;
}

export default function DistrictFinderMap({ darkMode, pinPosition, flyTarget, statesGeoJSON, districtsGeoJSON, layer, stateAbbr, highlight, resetTrigger, onView, onMapClick }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerRef = useRef<MapLibreMarker | null>(null);
  const lastResetTrigger = useRef(resetTrigger);
  const onViewRef = useRef(onView);
  const onMapClickRef = useRef(onMapClick);
  useEffect(() => { onViewRef.current = onView; }, [onView]);
  useEffect(() => { onMapClickRef.current = onMapClick; }, [onMapClick]);

  // Counts basemap style loads: 0 until the first, then one more per light/dark swap. Every source
  // and layer below is rebuilt against the style of the current count.
  const [styleEpoch, setStyleEpoch] = useState(0);
  /** A light/dark swap is under way: the old style is gone and the new one has not loaded. */
  const swapping = useRef(false);
  // The states on screen, nearest the centre first, and the zoom (rounded, to limit re-renders).
  const [inView, setInView] = useState<{ states: string; zoom: number }>({ states: "", zoom: DEFAULT_ZOOM });
  const boxesRef = useRef<StateBox[]>([]);
  useEffect(() => { boxesRef.current = statesGeoJSON ? stateBoxes(statesGeoJSON) : []; }, [statesGeoJSON]);

  useEffect(() => {
    if (!containerRef.current) return;
    registerPmtiles();
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: darkMode ? DARK_STYLE : LIGHT_STYLE,
      center: [DEFAULT_CENTER[1], DEFAULT_CENTER[0]],
      zoom: DEFAULT_ZOOM,
      attributionControl: { compact: true },
      dragRotate: false,
      pitchWithRotate: false,
      maxPitch: 0,
      // Double-click / double-tap zoom off, as on every other map on the site.
      doubleClickZoom: false,
    });
    mapRef.current = map;
    map.touchZoomRotate.disableRotation();
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
    map.getCanvas().style.cursor = "crosshair";

    const report = () => {
      const c = map.getCenter();
      const zoom = map.getZoom();
      const home = new maplibregl.LngLat(DEFAULT_CENTER[1], DEFAULT_CENTER[0]);
      onViewRef.current({ lat: c.lat, lng: c.lng, zoom, moved: c.distanceTo(home) > 80_000 || Math.abs(zoom - DEFAULT_ZOOM) > 0.6 });
      const b = map.getBounds();
      const [w, s, e, n] = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
      const states = boxesRef.current
        .filter(({ box }) => box[0] <= e && box[2] >= w && box[1] <= n && box[3] >= s)
        .map(({ abbr, box }) => ({ abbr, d: Math.hypot((box[0] + box[2]) / 2 - c.lng, (box[1] + box[3]) / 2 - c.lat) }))
        .sort((a, b2) => a.d - b2.d)
        .map((x) => x.abbr)
        .join(",");
      const z = Math.round(zoom * 2) / 2;
      setInView((prev) => (prev.states === states && prev.zoom === z ? prev : { states, zoom: z }));
    };
    map.on("click", (event) => onMapClickRef.current(event.lngLat.lat, event.lngLat.lng));
    map.on("moveend", report);
    map.on("style.load", () => { swapping.current = false; setStyleEpoch((n) => n + 1); report(); });

    return () => {
      markerRef.current?.remove();
      markerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // The map instance must be created only once; later prop changes are applied below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A light/dark swap replaces the whole style; "style.load" then rebuilds the layers.
  const firstStyle = useRef(true);
  useEffect(() => {
    if (firstStyle.current) { firstStyle.current = false; return; }
    if (!mapRef.current) return;
    // Until the new style has loaded there is no style to add layers to: the layer effect below waits.
    swapping.current = true;
    mapRef.current.setStyle(darkMode ? DARK_STYLE : LIGHT_STYLE, { diff: false });
  }, [darkMode]);

  // ── State legislative lines: the looked-up state's, plus the states on screen once zoomed in ──
  const chamber = layer === "senate" || layer === "house" ? layer : null;
  const [leg, setLeg] = useState<{ key: string; data: FeatureCollection }>({ key: "", data: EMPTY });
  useEffect(() => {
    if (!chamber) return;
    const wanted = new Set<string>(stateAbbr ? [stateAbbr] : []);
    if (inView.zoom >= LEG_MIN_ZOOM) for (const abbr of inView.states.split(",").filter(Boolean)) { if (wanted.size < MAX_LEG_STATES) wanted.add(abbr); }
    const abbrs = [...wanted].sort();
    const key = `${chamber}|${abbrs.join(",")}`;
    let stale = false;
    Promise.all(abbrs.map((abbr) => loadLeg(chamber, abbr))).then((parts) => {
      if (!stale) setLeg((prev) => (prev.key === key ? prev : { key, data: { type: "FeatureCollection", features: parts.flatMap((p) => p ?? []) } }));
    });
    return () => { stale = true; };
  }, [chamber, stateAbbr, inView]);

  // Precinct archives to draw: the looked-up state's, plus the nearest states once zoomed well in.
  const precinctStates = layer !== "precinct" ? "" : [...new Set([
    ...(stateAbbr ? [stateAbbr] : []),
    ...(inView.zoom >= PRECINCT_MIN_ZOOM ? inView.states.split(",").filter(Boolean).slice(0, MAX_PRECINCT_STATES) : []),
  ])].join(",");

  // ── Sources, layers, filters, colours: all of it, every time anything they depend on changes ──
  const applied = useRef<{ epoch: number; data: Map<string, FeatureCollection> }>({ epoch: 0, data: new Map() });
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleEpoch === 0 || swapping.current) return;
    if (applied.current.epoch !== styleEpoch) applied.current = { epoch: styleEpoch, data: new Map() };
    const labels = map.getStyle().layers.find((l) => l.type === "symbol")?.id;
    const line = darkMode ? "#9ca3af" : "#475569";
    const stateLine = darkMode ? "#4b5563" : "#94a3b8";
    const show = (on: boolean) => (on ? "visible" : "none");

    // Created empty in a fixed order, so the stacking never depends on which file arrives first.
    for (const id of ["df-cd", "df-leg", "df-states"]) if (!map.getSource(id)) map.addSource(id, { type: "geojson", data: EMPTY });
    const ensure = (spec: maplibregl.LayerSpecification, before = labels) => { if (!map.getLayer(spec.id)) map.addLayer(spec, before); };
    const districtWidth: maplibregl.ExpressionSpecification = ["interpolate", ["linear"], ["zoom"], 3, 0.8, 7, 1.15, 12, 1.75];
    for (const src of ["df-cd", "df-leg"]) ensure({ id: `${src}-fill`, type: "fill", source: src, filter: ["==", ["get", "GEOID"], ""], paint: { "fill-color": SELECTED, "fill-opacity": 0.2 } });
    for (const src of ["df-cd", "df-leg"]) ensure({ id: `${src}-line`, type: "line", source: src, paint: { "line-color": line, "line-opacity": 0.9, "line-width": districtWidth } });
    for (const src of ["df-cd", "df-leg"]) ensure({ id: `${src}-sel`, type: "line", source: src, filter: ["==", ["get", "GEOID"], ""], paint: { "line-color": SELECTED, "line-width": 2.5 } });
    ensure({ id: "df-states-line", type: "line", source: "df-states", paint: { "line-color": stateLine, "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.6, 8, 1.4] } });

    const setData = (id: string, data: FeatureCollection | null) => {
      if (!data || applied.current.data.get(id) === data) return;
      (map.getSource(id) as GeoJSONSource).setData(data);
      applied.current.data.set(id, data);
    };
    setData("df-states", statesGeoJSON);
    setData("df-cd", districtsGeoJSON);
    // The other chamber's lines are dropped the moment the reader switches, not when the new ones land.
    setData("df-leg", chamber && leg.key.startsWith(`${chamber}|`) ? leg.data : EMPTY);

    const one = (geoid: string | null): FilterSpecification => ["==", ["get", "GEOID"], geoid ?? ""];
    const any = (geoids: string[]): FilterSpecification => ["in", ["get", "GEOID"], ["literal", geoids]];
    const legFilter = any(chamber ? highlight[chamber] : []);
    for (const id of ["df-cd-fill", "df-cd-sel"]) map.setFilter(id, one(highlight.cd));
    for (const id of ["df-leg-fill", "df-leg-sel"]) map.setFilter(id, legFilter);
    for (const id of ["df-cd-fill", "df-cd-line", "df-cd-sel"]) map.setLayoutProperty(id, "visibility", show(layer === "cd"));
    for (const id of ["df-leg-fill", "df-leg-line", "df-leg-sel"]) map.setLayoutProperty(id, "visibility", show(!!chamber));
    for (const id of ["df-cd-line", "df-leg-line"]) map.setPaintProperty(id, "line-color", line);
    map.setPaintProperty("df-states-line", "line-color", stateLine);

    // Precincts: one vector source per state, added when first wanted and kept.
    const wanted = new Set(precinctStates.split(",").filter(Boolean));
    for (const abbr of wanted) {
      const src = `df-pct-${abbr}`;
      if (!map.getSource(src)) map.addSource(src, { type: "vector", url: `pmtiles://${precinctTilesUrl(abbr)}`, attribution: RDH_MAP_CREDIT });
      const base = { source: src, "source-layer": PRECINCT_LAYER } as const;
      ensure({ id: `${src}-fill`, type: "fill", ...base, filter: ["==", ["id"], -1], paint: { "fill-color": SELECTED, "fill-opacity": 0.22 } }, "df-states-line");
      ensure({ id: `${src}-line`, type: "line", ...base, minzoom: 7, paint: { "line-color": line, "line-opacity": 0.85, "line-width": ["interpolate", ["linear"], ["zoom"], 7, 0.15, 10, 0.5, 14, 1.2] } }, "df-states-line");
      ensure({ id: `${src}-sel`, type: "line", ...base, filter: ["==", ["id"], -1], paint: { "line-color": SELECTED, "line-width": 2.5 } }, "df-states-line");
    }
    for (const l of map.getStyle().layers) {
      const m = /^df-pct-([A-Z]{2})-(fill|line|sel)$/.exec(l.id);
      if (!m) continue;
      map.setLayoutProperty(l.id, "visibility", show(wanted.has(m[1])));
      if (m[2] === "line") map.setPaintProperty(l.id, "line-color", line);
      else map.setFilter(l.id, ["==", ["id"], m[1] === stateAbbr && highlight.precinct != null ? highlight.precinct : -1]);
    }
  }, [styleEpoch, darkMode, statesGeoJSON, districtsGeoJSON, leg, chamber, layer, highlight, stateAbbr, precinctStates]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyTarget) return;
    // The page lays the map out narrower once there is a result to show beside it: take the new
    // size before flying, so the address lands in the middle of the box as it now is.
    map.resize();
    map.flyTo({ center: [flyTarget.lng, flyTarget.lat], zoom: flyTarget.zoom, duration: 1000 });
    // Keyed on the nonce: the same place searched twice flies twice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flyTarget?.nonce]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || resetTrigger === lastResetTrigger.current) return;
    lastResetTrigger.current = resetTrigger;
    map.resize();
    map.flyTo({ center: [DEFAULT_CENTER[1], DEFAULT_CENTER[0]], zoom: DEFAULT_ZOOM, duration: 800 });
  }, [resetTrigger]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!pinPosition) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }
    if (!markerRef.current) {
      const element = document.createElement("div");
      element.style.cssText = "width:14px;height:14px;background:#ef4444;border:2.5px solid white;border-radius:50%;box-shadow:0 2px 8px rgba(0,0,0,0.4)";
      markerRef.current = new maplibregl.Marker({ element }).setLngLat([pinPosition[1], pinPosition[0]]).addTo(map);
    } else {
      markerRef.current.setLngLat([pinPosition[1], pinPosition[0]]);
    }
  }, [pinPosition]);

  return <div ref={containerRef} style={{ width: "100%", height: "100%" }} />;
}
