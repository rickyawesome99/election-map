"use client";

// The state view of /precincts: ONE state's precincts on a clean background, nothing else on the map.
// MapLibre draws the state's PMTiles archive from /public. Tiles carry only the precinct id: results
// are joined in the browser through feature-state, so one geometry serves every year and office and a
// data fix never re-tiles. Roads and place names stay hidden until the reader zooms in far enough to
// need them. Loaded on demand (dynamic import, no SSR); the parent remounts it per state and per theme.

import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { ExpressionSpecification, Map as MapLibreMap } from "maplibre-gl";
import { Protocol } from "pmtiles";
import "maplibre-gl/dist/maplibre-gl.css";
import CountyTooltip, { type CountyTooltipProps } from "@/components/CountyTooltip";
import { useMapTooltip } from "@/lib/useMapTooltip";
import { RDH_MAP_CREDIT } from "@/lib/precinctCredit";
import { resultCard } from "./cards";
import { MARGIN_STEPS, marginOf, type MapView, type Office, type StateIndex, type StateResults, type StateShell } from "./types";

const LIGHT_STYLE = "https://tiles.openfreemap.org/styles/positron";
const DARK_STYLE = "https://tiles.openfreemap.org/styles/dark";
const LAYER = "precincts"; // source-layer name written by scripts/precincts/build_tiles.py
const SRC = "state";
const STREETS_ZOOM = 9; // roads and place names appear from here in
const BUBBLES = "bubbles"; // the Bubbles view's point source and circle layer
// Circles grow by this factor per zoom level, under the map's own 2: zooming in pulls a city's pile
// of circles apart, while each still gains size.
const BUBBLE_GROWTH = 1.35;
// At the whole-state view the circles' areas add up to this multiple of the state's bounding box,
// however many precincts it has. Most of that area piles up over the cities, where the big leads
// are, so the countryside stays open.
const BUBBLE_COVER = 1;
const BUBBLE_MIN_R = 0.7; // px at the whole-state view
const BUBBLE_OPACITY = 0.72;
const cssVar = (name: string, fallback: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

let protocolRegistered = false;
function registerPmtiles() {
  if (protocolRegistered) return;
  maplibregl.addProtocol("pmtiles", new Protocol().tile);
  protocolRegistered = true;
}

const ratingColor = (input: ExpressionSpecification): ExpressionSpecification => ["step", input, ...MARGIN_STEPS] as unknown as ExpressionSpecification;
/** The Results fill: a precinct's rating colour once its margin is joined, the neutral grey until then. */
const resultFill = (neutral: string): ExpressionSpecification => ["case", ["boolean", ["feature-state", "has"], false], ratingColor(["number", ["feature-state", "m"], 0]), neutral];

export interface PrecinctMapProps {
  shell: StateShell;
  year: number;
  office: Office;
  /** Results: each precinct filled by its margin. Bubbles: a circle per precinct over plain land, its area the net vote lead. */
  view?: MapView;
  /** Bubbles: where each precinct's circle sits, [lng, lat, …] × 1e5 by pid order (public/precincts/points). */
  points?: number[] | null;
  darkMode: boolean;
  results: StateResults | null;
  index: StateIndex | null;
  selectedPid: number | null;
  onSelect: (pid: number | null) => void;
  onMoved: (moved: boolean) => void;
  resetNonce: number;
  /** A searched place: the map flies there and drops a pin. A new nonce re-flies to the same place.
   *  `pin: false` for a searched precinct, which is marked by its selection outline instead. */
  target?: { lat: number; lng: number; zoom: number; nonce: number; pin?: boolean } | null;
  /** Zoom from which roads and place names show (default STREETS_ZOOM). A small place such as DC
   *  fits past the default, so its embed sets this above its fitted zoom. */
  streetsZoom?: number;
}

export default function PrecinctMap(props: PrecinctMapProps) {
  const { shell, darkMode } = props;
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const live = useRef(props);
  useEffect(() => { live.current = props; });
  const [ready, setReady] = useState(false);
  // The hover box is the site's shared county card, placed by useMapTooltip (no re-render per mouse move).
  const [card, setCard] = useState<CountyTooltipProps | null>(null);
  const tip = useMapTooltip(14, 8);

  useEffect(() => {
    if (!containerRef.current) return;
    registerPmtiles();
    const bounds: [[number, number], [number, number]] = [[shell.bbox[0], shell.bbox[1]], [shell.bbox[2], shell.bbox[3]]];
    const padX = (shell.bbox[2] - shell.bbox[0]) * 0.6 + 0.5, padY = (shell.bbox[3] - shell.bbox[1]) * 0.6 + 0.5;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: darkMode ? DARK_STYLE : LIGHT_STYLE,
      bounds,
      fitBoundsOptions: { padding: 24 },
      // The map is this state only: panning stops a little way past its edges.
      maxBounds: [[shell.bbox[0] - padX, Math.max(-85, shell.bbox[1] - padY)], [shell.bbox[2] + padX, Math.min(85, shell.bbox[3] + padY)]],
      attributionControl: { compact: true },
      dragRotate: false,
      pitchWithRotate: false,
      maxPitch: 0,
      maxZoom: 15,
    });
    mapRef.current = map;
    // The whole-state view is as far out as the map goes: readers can zoom in, never out past it.
    // (Re-fitted on resize, so rotating a phone or widening the window keeps the state in frame.)
    // Never below the archive's own min zoom either: MapLibre draws nothing there, so a state too big
    // for the window (Alaska, or Texas on a phone) would go blank instead of staying in view, cropped.
    let tileMin = 0;
    const lockOut = () => {
      const cam = map.cameraForBounds(bounds, { padding: 24 });
      if (cam?.zoom === undefined) return;
      const min = Math.max(0, cam.zoom - 0.01, tileMin);
      map.setMinZoom(min);
      if (map.getZoom() < min) map.setZoom(min);
    };
    lockOut();
    map.on("resize", lockOut);
    const onSource = (e: maplibregl.MapSourceDataEvent) => {
      if (e.sourceId !== SRC || !e.isSourceLoaded) return;
      tileMin = (map.getSource(SRC) as maplibregl.VectorTileSource | undefined)?.minzoom ?? 0;
      map.off("sourcedata", onSource);
      lockOut();
    };
    map.on("sourcedata", onSource);
    map.touchZoomRotate.disableRotation();
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-left");

    const neutral = darkMode ? "#39424f" : "#c9ced6";
    const outline = darkMode ? "#0d1117" : "#faf9f6";

    map.on("load", () => {
      // Clean background: the basemap's land, water, roads and labels stay hidden until the reader is
      // close enough to need them for orientation, then show through the precincts.
      const pageBg = getComputedStyle(document.documentElement).getPropertyValue("--app-bg").trim() || (darkMode ? "#0d1117" : "#faf9f6");
      for (const l of map.getStyle().layers) {
        if (l.type === "background") map.setPaintProperty(l.id, "background-color", pageBg);
        else map.setLayerZoomRange(l.id, Math.max(l.minzoom ?? 0, props.streetsZoom ?? STREETS_ZOOM), l.maxzoom ?? 24);
      }
      const before = map.getStyle().layers.find((l) => l.type === "symbol")?.id;
      map.addSource(SRC, { type: "vector", url: `pmtiles://${window.location.origin}/precincts/tiles/${shell.abbr}.pmtiles`, attribution: RDH_MAP_CREDIT });
      map.addLayer({
        id: "precinct-fill", type: "fill", source: SRC, "source-layer": LAYER,
        paint: {
          "fill-color": live.current.view === "bubbles" ? cssVar("--app-tab-bg", neutral) : resultFill(neutral),
          "fill-opacity": ["interpolate", ["linear"], ["zoom"], 8, 1, 10, 0.85, 13, 0.62],
          "fill-antialias": false,
        },
      }, before);
      map.addLayer({
        id: "precinct-line", type: "line", source: SRC, "source-layer": LAYER, minzoom: 7,
        // Softer once zoomed in: the fills thin out there to show the streets, and a bold border would dominate.
        paint: { "line-color": live.current.view === "bubbles" ? cssVar("--app-border", outline) : outline, "line-width": ["interpolate", ["linear"], ["zoom"], 7, 0.15, 10, 0.5, 13, 0.7], "line-opacity": ["interpolate", ["linear"], ["zoom"], 10, 0.8, 13, 0.45] },
      }, before);
      // Bubbles: one circle per precinct, the biggest leads drawn first so small ones stay on top.
      // Each point carries its radius at zoom 0 (r0); the hover and click still read the precinct fill.
      map.addSource(BUBBLES, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({
        id: BUBBLES, type: "circle", source: BUBBLES,
        layout: { "circle-sort-key": ["-", 0, ["get", "a"]], visibility: live.current.view === "bubbles" ? "visible" : "none" },
        paint: {
          "circle-radius": ["interpolate", ["exponential", BUBBLE_GROWTH], ["zoom"], 0, ["get", "r0"], 20, ["*", ["get", "r0"], BUBBLE_GROWTH ** 20]],
          "circle-color": ["case", [">", ["get", "net"], 0], cssVar("--party-rep-fill", "#be1c29"), cssVar("--party-dem-fill", "#1b408c")],
          "circle-opacity": BUBBLE_OPACITY,
          "circle-stroke-color": pageBg,
          // Hairline at the whole-state view, where a city's circles are a few pixels wide and a full outline would wash them out.
          "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 6, 0.2, 10, 0.75],
          "circle-stroke-opacity": BUBBLE_OPACITY,
        },
      }, before);
      map.addLayer({
        id: "precinct-highlight", type: "line", source: SRC, "source-layer": LAYER,
        paint: {
          "line-color": darkMode ? "#ffffff" : "#111111",
          "line-width": ["case", ["boolean", ["feature-state", "sel"], false], 2.6, 1.8],
          "line-opacity": ["case", ["any", ["boolean", ["feature-state", "hover"], false], ["boolean", ["feature-state", "sel"], false]], 1, 0],
        },
      }, before);
      setReady(true);
    });

    let hoverId: number | null = null;
    const setHover = (id: number | null) => {
      if (hoverId !== null) map.setFeatureState({ source: SRC, sourceLayer: LAYER, id: hoverId }, { hover: false });
      hoverId = id;
      if (id !== null) map.setFeatureState({ source: SRC, sourceLayer: LAYER, id }, { hover: true });
    };
    map.on("mousemove", "precinct-fill", (e) => {
      const f = e.features?.[0];
      if (!f || f.id === undefined) return;
      const pid = Number(f.id);
      if (pid !== hoverId) {
        setHover(pid);
        const { index, results, office } = live.current;
        const i = pid - shell.first;
        const county = index ? index.counties[index.county[i]]?.[1] : "";
        const c = resultCard(index?.names[i] || `Precinct ${pid}`, county ? `${county}, ${shell.abbr}` : shell.name, results?.offices[office]?.[i], office);
        // Bubbles leads with the votes the circle stands for.
        setCard(live.current.view === "bubbles" && c.kind === "result" ? { ...c, voteLead: true } : c);
      }
      map.getCanvas().style.cursor = "pointer";
    });
    map.on("mouseleave", "precinct-fill", () => { setHover(null); setCard(null); map.getCanvas().style.cursor = ""; });
    map.on("click", (e) => {
      const f = map.getLayer("precinct-fill") ? map.queryRenderedFeatures(e.point, { layers: ["precinct-fill"] })[0] : undefined;
      live.current.onSelect(f && f.id !== undefined ? Number(f.id) : null);
    });
    // Only reader gestures (they carry an originalEvent) count as moving away from the fitted view.
    map.on("moveend", (e) => { if ((e as { originalEvent?: Event }).originalEvent) live.current.onMoved(true); });

    return () => { setReady(false); map.remove(); mapRef.current = null; };
    // One map per state and theme (the parent keys on both); everything else arrives through `live`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Colour the precincts: on first data, and whenever the office (or the year's results) changes.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    map.removeFeatureState({ source: SRC, sourceLayer: LAYER });
    const rows = props.results?.offices[props.office];
    if (rows) {
      for (let i = 0; i < rows.length; i++) {
        const m = marginOf(rows[i]);
        if (m !== null) map.setFeatureState({ source: SRC, sourceLayer: LAYER, id: shell.first + i }, { m, has: true });
      }
    }
    if (props.selectedPid !== null) map.setFeatureState({ source: SRC, sourceLayer: LAYER, id: props.selectedPid }, { sel: true });
    // selectedPid is re-applied here after a repaint; its own changes are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, props.results, props.office, shell.first]);

  // Results or Bubbles: the fills turn to plain land under the circles, and back.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const bubbles = props.view === "bubbles";
    const neutral = darkMode ? "#39424f" : "#c9ced6";
    map.setPaintProperty("precinct-fill", "fill-color", bubbles ? cssVar("--app-tab-bg", neutral) : resultFill(neutral));
    map.setPaintProperty("precinct-line", "line-color", bubbles ? cssVar("--app-border", neutral) : darkMode ? "#0d1117" : "#faf9f6");
    map.setLayoutProperty(BUBBLES, "visibility", bubbles ? "visible" : "none");
    setCard(null);
  }, [ready, props.view, darkMode]);

  // The circles: rebuilt when the race on the map changes. Area is proportional to the net lead, scaled
  // so that at the whole-state view their areas add up to BUBBLE_COVER times the state's box.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const src = map.getSource(BUBBLES) as maplibregl.GeoJSONSource | undefined;
    if (!src) return;
    const rows = props.results?.offices[props.office];
    const pts = props.points;
    const features: GeoJSON.Feature<GeoJSON.Point>[] = [];
    if (props.view === "bubbles" && rows && pts) {
      let sum = 0;
      for (const row of rows) if (row) sum += Math.abs(row[1] - row[0]);
      const fit = map.cameraForBounds([[shell.bbox[0], shell.bbox[1]], [shell.bbox[2], shell.bbox[3]]], { padding: 24 })?.zoom ?? map.getMinZoom();
      const sw = maplibregl.MercatorCoordinate.fromLngLat([shell.bbox[0], shell.bbox[1]]), ne = maplibregl.MercatorCoordinate.fromLngLat([shell.bbox[2], shell.bbox[3]]);
      const world = 512 * 2 ** fit; // px across the whole world at the fitted zoom
      const boxPx = Math.abs(ne.x - sw.x) * Math.abs(sw.y - ne.y) * world * world;
      const perVote = sum > 0 ? Math.sqrt((BUBBLE_COVER * boxPx) / (Math.PI * sum)) : 0; // radius of a one-vote lead, px at the fitted zoom
      const toZoom0 = 1 / BUBBLE_GROWTH ** fit;
      for (let i = 0; i < rows.length; i++) {
        const net = rows[i] ? rows[i][1] - rows[i][0] : 0;
        if (net === 0 || pts[2 * i] === undefined) continue;
        const a = Math.abs(net);
        features.push({ type: "Feature", geometry: { type: "Point", coordinates: [pts[2 * i] / 1e5, pts[2 * i + 1] / 1e5] }, properties: { net, a, r0: Math.max(BUBBLE_MIN_R, perVote * Math.sqrt(a)) * toZoom0 } });
      }
    }
    src.setData({ type: "FeatureCollection", features });
  }, [ready, props.view, props.results, props.office, props.points, shell.bbox]);

  // Selection outline.
  const prevSel = useRef<number | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    if (prevSel.current !== null) map.setFeatureState({ source: SRC, sourceLayer: LAYER, id: prevSel.current }, { sel: false });
    if (props.selectedPid !== null) map.setFeatureState({ source: SRC, sourceLayer: LAYER, id: props.selectedPid }, { sel: true });
    prevSel.current = props.selectedPid;
  }, [ready, props.selectedPid]);

  // A searched place: fly there and mark it. The pin stays until the next search or the state closes.
  const pin = useRef<maplibregl.Marker | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    const t = props.target;
    if (!map || !ready || !t) return;
    pin.current?.remove();
    pin.current = t.pin === false ? null : new maplibregl.Marker({ color: darkMode ? "#e6e8eb" : "#1f2328", scale: 0.8 }).setLngLat([t.lng, t.lat]).addTo(map);
    map.flyTo({ center: [t.lng, t.lat], zoom: Math.min(t.zoom, map.getMaxZoom()), duration: 1200 });
    live.current.onMoved(true);
  }, [props.target, ready, darkMode]);
  useEffect(() => () => { pin.current?.remove(); }, []);

  // "Reset view".
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || props.resetNonce === 0) return;
    map.fitBounds([[shell.bbox[0], shell.bbox[1]], [shell.bbox[2], shell.bbox[3]]], { padding: 24, duration: 400 });
    live.current.onMoved(false);
  }, [props.resetNonce, ready, shell.bbox]);

  return (
    <div className="relative h-full w-full" onMouseMove={tip.onMouseMove} onMouseLeave={() => setCard(null)}>
      {card && <CountyTooltip {...card} boxRef={tip.tooltipRef} className="absolute z-20 hidden md:block" />}
      <div ref={containerRef} style={{ height: "100%", width: "100%" }} />
    </div>
  );
}
