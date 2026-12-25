"use client";

import { useMapTooltip } from "@/lib/useMapTooltip";
import { countyDisplayName } from "@/lib/countyName";
import PinnedMapCard, { PinnedCardClose, PinnedCardLink, pinFromEvent, type MapPin } from "@/components/maps/PinnedMapCard";
import CountyTooltip, { CountyCardClose, CountyCardLink, type CountyTooltipProps } from "@/components/CountyTooltip";
import { memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ComposableMap, Geography, ZoomableGroup } from "react-simple-maps";
import Geographies from "@/components/maps/Geographies";
import type { Theme } from "./ForecastMap";
import { filterMapZoomEvent } from "@/lib/mapZoom";
import { electionCalendar, senateSpecialCalendar } from "@/data/electionCalendar";
import { FlipPatternDefs, FlipSwatch, flipFill } from "@/components/FlipStripes";
import {
  MAP_LEVELS, MAP_OFFICES, controlLevelFor, mapSliceUrl, yearsForLevel,
  type MapLevel, type MapOffice, type MapSlice, type NormalizedResult,
} from "@/lib/mapSliceTypes";
import { useStaticJson } from "@/lib/useStaticJson";
import { getRaceColor } from "@/lib/colorScale";
import { FIPS_TO_STATE } from "@/lib/fips";
import { getCongressionalDistrictsGeoUrl, isCongressionalDistrictGeoid } from "@/lib/congressionalDistricts";
import { normalizeGeographyWinding, type WindableGeography } from "@/lib/geoWinding";
import { popVoteData } from "@/data/popVoteData";
import Segmented from "@/components/MarketSegmented";
import PastRaceTable from "@/components/PastRaceTable";
import { PAGE_CONTAINER, PAGE_HERO_TOP, PAGE_TITLE_STYLE, PAGE_HERO_BG } from "@/lib/pageLayout";
import { countyHref } from "@/lib/countyHref";

type RaceType = MapOffice;
type GeoLevel = MapLevel;
type MapView = { center: [number, number]; zoom: number };

const DEFAULT_MAP_CENTER: [number, number] = [-96.6, 38.7];

/** Every senate year where at least one state held BOTH a regular and a special
 * election (per senate_past_results.csv's type="Special" rows — see
 * data/electionCalendar.ts's senateSpecialCalendar). Drives whether the "special
 * elections only" toggle button appears at all for the currently-selected year. */
const SENATE_DOUBLE_YEARS = new Set(Object.values(senateSpecialCalendar).flat());

// Results arrive per (level, office, year) as a static JSON slice built by lib/mapSlices.ts —
// the county / district / state datasets behind them (≈9 MB of literals) never enter this
// bundle. NormalizedResult, the same-party flags and the special-election rules are documented
// there.
/** What's shown in the hover tooltip / selected panel, unified across geoLevels. */
type Selection = {
  key: string;
  title: string;
  subtitle: string;
  hasElection: boolean;
  result: NormalizedResult | null;
  moreInfoHref: string | null;
  /** This area's race in MapSlice.names; null where it has no single race. */
  nameKey: string | null;
  /** Who finished second, where that is not one of the result's two sides. */
  runnerUp?: MapSlice["entries"][string]["runnerUp"];
  /** Control view: the shown race changed party hands / its winner was never seated. */
  flipped?: boolean;
  notSeated?: boolean;
};

function hasElectionInState(raceType: RaceType, year: number, stateAbbr: string, specialOnly = false): boolean {
  if (raceType === "president") return true;
  if (raceType === "senate") {
    if (specialOnly) return senateSpecialCalendar[stateAbbr]?.includes(year) ?? false;
    return (electionCalendar.senate[stateAbbr]?.includes(year) ?? false) || (senateSpecialCalendar[stateAbbr]?.includes(year) ?? false);
  }
  return electionCalendar[raceType][stateAbbr]?.includes(year) ?? false;
}

const RACE_TYPE_LABEL: Record<RaceType, string> = { president: "President", governor: "Governor", senate: "Senate", house: "House" };
const RACE_TYPES: { key: RaceType; label: string }[] = MAP_OFFICES.map((key) => ({ key, label: RACE_TYPE_LABEL[key] }));

const getYearsForLevel = yearsForLevel;

const GEO_LEVEL_LABEL: Record<GeoLevel, string> = { state: "State", district: "District", county: "County" };
const GEO_LEVELS: { key: GeoLevel; label: string }[] = [...MAP_LEVELS].reverse().map((key) => ({ key, label: GEO_LEVEL_LABEL[key] }));

const MAP_LEGEND = [
  { color: "#1a4480", label: "Safe D" },
  { color: "#4275b5", label: "Likely D" },
  { color: "#82b4f0", label: "Lean D" },
  { color: "#aecef5", label: "Tilt D" },
  { color: "#f5aeae", label: "Tilt R" },
  { color: "#f08282", label: "Lean R" },
  { color: "#c04040", label: "Likely R" },
  { color: "#8b1a1a", label: "Safe R" },
];

// The Control view paints every race in its winner's Safe colour, striped where the seat flipped.
const CONTROL_D = getRaceColor(-100);
const CONTROL_R = getRaceColor(100);
const CONTROL_LEGEND = [
  { color: CONTROL_D, label: "Democratic" },
  { color: CONTROL_R, label: "Republican" },
];

const STAT_LABEL = "mb-1 text-[10px] font-bold uppercase tracking-wide";
// Drawn by hand (no native chrome) so the dropdowns match the 28px geography toggle in every
// browser: Chrome's native select ran 31px tall, Safari's 20px.
// Phones: tighter padding (the chevron sits 6px from the edge) so the whole control row fits one line.
const SELECT_CLASS_TIGHT = "h-7 appearance-none rounded-md pl-2 pr-6 text-xs font-semibold leading-none sm:pl-2.5 sm:pr-7";
const SELECT_STYLE_TIGHT = { backgroundPosition: "right 6px center" };
const SELECT_STYLE = {
  backgroundColor: "var(--app-tab-bg)",
  backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Cpath d='M3 4.5l3 3 3-3' fill='none' stroke='%238a8f98' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E\")",
  backgroundRepeat: "no-repeat",
  backgroundPosition: "right 8px center",
  backgroundSize: "12px 12px",
  color: "var(--app-text-primary)",
  border: "1px solid var(--app-border)",
};

const UNIT_LABEL: Record<GeoLevel, string> = {
  county: "Counties",
  district: "Districts",
  state: "States",
};

const COUNTIES_URL = "/us-counties.json";
const EMPTY_ENTRIES: MapSlice["entries"] = {};
const STATES_URL = "https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json";

type GeoFeature = {
  rsmKey: string;
  id?: string | number;
  properties?: Record<string, string | undefined>;
};

type DistrictGeoFeature = WindableGeography & {
  rsmKey: string;
  properties?: { GEOID?: string };
};

// Hoisted so its identity is stable: react-simple-maps re-fetches, re-parses and re-projects the
// whole boundary file whenever `parseGeographies` changes identity — an inline arrow did that on
// every render, i.e. on every hover.
const parseDistrictGeographies = (geographies: DistrictGeoFeature[]) => geographies.map(normalizeGeographyWinding);

function marginLabel(margin: number): string {
  return margin <= 0 ? `D+${Math.abs(margin).toFixed(1)}` : `R+${margin.toFixed(1)}`;
}

/** Bold state-line overlay, non-interactive, shared across all three geoLevels for a
 * consistent look — county/district fills sit below the actual state boundaries. */
const StateOutlines = memo(function StateOutlines({ t }: { t: Theme }) {
  return (
    <Geographies geography={STATES_URL}>
      {({ geographies }: { geographies: GeoFeature[] }) =>
        geographies.map((geo) => (
          <Geography
            key={geo.rsmKey}
            geography={geo}
            style={{
              default: { fill: "none", stroke: t.mapStroke, strokeWidth: 1.5, outline: "none", pointerEvents: "none" },
              hover:   { fill: "none", stroke: t.mapStroke, strokeWidth: 1.5, outline: "none", pointerEvents: "none" },
              pressed: { fill: "none", stroke: t.mapStroke, strokeWidth: 1.5, outline: "none", pointerEvents: "none" },
            }}
          />
        ))
      }
    </Geographies>
  );
});

// ── Memoized geography layer ─────────────────────────────────────────────────
// One <Geography> per feature, rendered through React.memo so that the parent's hover /
// selection / pan state changes do not re-render 3,100 county paths: the layer only redraws
// when the slice, the toggle, the selected key or the theme changes. Handlers are stable
// callbacks from the parent; the touch bookkeeping lives here so the layer owns its refs.
type LayerLevel = GeoLevel;

const GeoLayer = memo(function GeoLayer({
  level, geographies, entries, specialOnly, control, raceType, year, isPresident, selectedKey, t, onHover, onSelect,
}: {
  level: LayerLevel;
  geographies: (GeoFeature | DistrictGeoFeature)[];
  entries: MapSlice["entries"];
  specialOnly: boolean;
  /** Party control instead of margin (only passed on the level controlLevelFor names). */
  control: boolean;
  raceType: RaceType;
  year: number;
  isPresident: boolean;
  selectedKey: string | null;
  t: Theme;
  onHover: (sel: Selection | null) => void;
  onSelect: (sel: Selection, at: MapPin | null) => void;
}) {
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const ignoreClickUntilRef = useRef(0);
  const resultOf = (key: string): NormalizedResult | null => {
    const e = entries[key];
    if (!e) return null;
    return specialOnly ? (e.special ?? null) : e.result;
  };
  const handlers = (sel: Selection | null, clickable: boolean) => ({
    onClick: (e: React.MouseEvent) => {
      if (!clickable || !sel) return;
      if (Date.now() < ignoreClickUntilRef.current) return;
      onSelect(sel, pinFromEvent(e));
    },
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType !== "touch") { touchStartRef.current = null; return; }
      touchStartRef.current = { x: e.clientX, y: e.clientY };
    },
    onPointerUp: (e: React.PointerEvent) => {
      if (!clickable || !sel) return;
      if (e.pointerType !== "touch") return;
      const start = touchStartRef.current;
      touchStartRef.current = null;
      if (!start || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) return;
      ignoreClickUntilRef.current = Date.now() + 500;
      onSelect(sel, pinFromEvent(e));
    },
  });
  const strokeW = level === "county" ? { base: 0.3, hover: 0.5, sel: 1.75 } : level === "district" ? { base: 0.4, hover: 0.8, sel: 1.75 } : { base: 0.5, hover: 1, sel: 2 };

  return (
    <>
      {geographies.map((geo) => {
        let key: string;
        let sel: Selection | null = null;
        let result: NormalizedResult | null = null;
        let hasElection = false;
        if (level === "county") {
          key = String((geo as GeoFeature).id ?? "");
          const stateInfo = FIPS_TO_STATE[key.slice(0, 2)];
          result = resultOf(key);
          hasElection = hasElectionInState(raceType, year, stateInfo?.abbr ?? "", specialOnly);
          sel = {
            key,
            title: countyDisplayName(key, (geo as GeoFeature).properties?.name ?? ""),
            subtitle: `${stateInfo?.name ?? ""} · FIPS ${key}`,
            hasElection,
            result,
            moreInfoHref: countyHref(key),
            // Statewide offices: the county's state race. House: its one district, if it has one.
            nameKey: raceType === "house" ? (entries[key]?.nameKey ?? null) : (stateInfo?.abbr ?? null),
          };
        } else if (level === "district") {
          const geoId = (geo as DistrictGeoFeature).properties?.GEOID;
          if (!isCongressionalDistrictGeoid(geoId)) return null;
          key = geoId;
          const gr = entries[key];
          result = gr ? resultOf(key) : null;
          hasElection = gr ? hasElectionInState(raceType, year, gr.stateAbbr ?? "", specialOnly) : false;
          sel = gr ? { key, title: gr.label ?? key, subtitle: gr.stateName ?? "", hasElection, result, moreInfoHref: gr.moreInfoHref ?? null, nameKey: gr.nameKey ?? null, runnerUp: gr.runnerUp, flipped: !!gr.flipped, notSeated: !!gr.notSeated } : null;
        } else {
          key = String((geo as GeoFeature).id ?? "").padStart(2, "0");
          const gr = entries[key];
          result = gr ? resultOf(key) : null;
          hasElection = gr ? hasElectionInState(raceType, year, gr.stateAbbr ?? "", specialOnly) : false;
          const href = specialOnly ? (gr?.specialMoreInfoHref ?? gr?.moreInfoHref) : gr?.moreInfoHref;
          sel = gr ? { key, title: gr.stateName ?? key, subtitle: "", hasElection, result, moreInfoHref: href ?? null, nameKey: gr.nameKey ?? null, runnerUp: specialOnly ? undefined : gr.runnerUp, flipped: !!(specialOnly ? gr.specialFlipped : gr.flipped) } : null;
        }
        const isSelected = selectedKey === key;
        const clickable = result !== null;
        const controlColor = result && (result.margin > 0 ? CONTROL_R : CONTROL_D);
        const fill = !result ? (hasElection ? t.mapUnfilled : t.noElection)
          : !control ? getRaceColor(sel?.runnerUp?.lead ?? result.margin)
          : sel?.notSeated ? t.mapUnfilled
          : sel?.flipped ? flipFill(controlColor!) : controlColor!;
        return (
          <Geography
            key={geo.rsmKey}
            geography={geo}
            onMouseEnter={() => sel && onHover(sel)}
            onMouseLeave={() => onHover(null)}
            {...handlers(sel, clickable)}
            style={{
              default: { fill, stroke: isSelected ? t.hoverStroke : t.mapStroke, strokeWidth: isSelected ? strokeW.sel : strokeW.base, outline: "none" },
              hover: {
                // hoverUnfilled is a subtle "selectable but empty" highlight, only meaningful
                // where every county is normally clickable (president); other race types have
                // plenty of non-clickable units by design and shouldn't flash on hover.
                fill: level === "county" && isPresident && !result ? t.hoverUnfilled : fill,
                stroke: t.hoverStroke, strokeWidth: strokeW.hover, outline: "none", cursor: clickable ? "pointer" : "default",
              },
              pressed: { fill, stroke: t.hoverStroke, strokeWidth: strokeW.sel, outline: "none" },
            }}
          />
        );
      })}
    </>
  );
});

const DEFAULT_OPEN: { office: RaceType; level: GeoLevel; year: number } = (() => {
  const years = getYearsForLevel("president", "state");
  return { office: "president", level: "state", year: years.includes(2024) ? 2024 : years[0] };
})();

/** Reads /historical's query once and hands the view it asks for to the map. Its own component under
 *  Suspense, so the page keeps its server-rendered default view (a production build otherwise sends an
 *  empty shell). */
function OpenParamSync({ onOpen }: { onOpen: (open: { office: RaceType; level: GeoLevel; year: number }) => void }) {
  const params = useSearchParams();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    if (!params.get("office") && !params.get("view") && !params.get("year")) return;
    const office = MAP_OFFICES.find((o) => o === params.get("office")) ?? "president";
    const level = MAP_LEVELS.find((l) => l === params.get("view")) ?? "state";
    const years = getYearsForLevel(office, level);
    const asked = Number(params.get("year"));
    onOpen({ office, level, year: years.includes(asked) ? asked : years.includes(2024) ? 2024 : years[0] });
  }, [params, onOpen]);
  return null;
}

export default function NationalCountyMap({ theme: t }: { theme: Theme }) {
  // State view by default: it is the lightest layer (no county TopoJSON until asked for), so
  // switching to and from the tab stays quick.
  // A link can open the map on an office, year and view: /historical?office=senate&year=2022&view=state
  // (the Years page's "Historical results map" links). Anything missing or not on offer falls back
  // to the defaults. The server renders the defaults; OpenParamSync below applies the link's view
  // once in the browser, so reading the query does not leave the whole page to be drawn there.
  const initial = DEFAULT_OPEN;
  const [geoLevel, setGeoLevel] = useState<GeoLevel>(initial.level);
  const [hovered, setHovered] = useState<Selection | null>(null);
  const [selected, setSelected] = useState<Selection | null>(null);
  const tip = useMapTooltip(14, 8);
  const [mapView, setMapView] = useState<MapView>({ center: DEFAULT_MAP_CENTER, zoom: 1 });
  const [viewChanged, setViewChanged] = useState(false);
  const [raceType, setRaceType] = useState<RaceType>(initial.office);
  const [year, setYear] = useState<number>(initial.year);
  // "Special elections only" toggle — only meaningful for senate on a year where at
  // least one state held both a regular and a special race (SENATE_DOUBLE_YEARS).
  // The special-only toggle is tagged with the office and year it was set for, so it reads as
  // off whenever it wouldn't apply (wrong office, or a senate year with no double election) and
  // doesn't come back silently pre-toggled if the user navigates back to a double year later.
  const [specialOnlyFor, setSpecialOnlyFor] = useState<string | null>(null);
  // Party control instead of margin. It applies (and its button shows) only on the level that
  // office's seats are counted at; it survives a move between two such views and switches off on
  // any move to a view without it.
  const [controlView, setControlView] = useState(false);
  // Last intentionally-settled pan/zoom (as opposed to whatever react-simple-maps'
  // internal d3-zoom transform currently is, which can drift by a pixel or two from a
  // plain click — see gestureRef below).
  const settledViewRef = useRef<MapView>({ center: DEFAULT_MAP_CENTER, zoom: 1 });
  // Tracks pixel translate + zoom across a single zoom/pan gesture (mousedown..mouseup),
  // populated via onMove. d3-zoom has no click/drag distance tolerance of its own — any
  // pointer movement during a click, even 1-2px of natural hand jitter, gets committed as
  // a real pan and never snaps back. We detect that case in onMoveEnd and revert it.
  const gestureRef = useRef<{ startX: number; startY: number; startK: number; lastX: number; lastY: number; lastK: number } | null>(null);

  function selectRaceType(rt: RaceType) {
    setRaceType(rt);
    if (geoLevel !== controlLevelFor(rt)) setControlView(false);
    const years = getYearsForLevel(rt, geoLevel);
    if (!years.includes(year)) setYear(years[0]);
    setSelected(null);
  }

  function selectGeoLevel(level: GeoLevel) {
    setGeoLevel(level);
    if (level !== controlLevelFor(raceType)) setControlView(false);
    const years = getYearsForLevel(raceType, level);
    if (!years.includes(year)) setYear(years[0]);
    setSelected(null);
    setHovered(null);
  }

  function selectYear(y: number) {
    setYear(y);
    setSelected(null);
  }

  function resetView() {
    const reset = { center: DEFAULT_MAP_CENTER, zoom: 1 };
    settledViewRef.current = reset;
    setMapView(reset);
    setViewChanged(false);
  }

  // Years run newest first; the stepper's ‹ goes to the previous (older) election, › to the next.
  const yearOptions = getYearsForLevel(raceType, geoLevel);
  const yearIndex = yearOptions.indexOf(year);
  const olderYear = yearIndex >= 0 ? yearOptions[yearIndex + 1] ?? null : null;
  const newerYear = yearIndex > 0 ? yearOptions[yearIndex - 1] : null;

  const isPresident = raceType === "president";
  const raceLabel = RACE_TYPES.find((r) => r.key === raceType)!.label;
  const unitLabel = UNIT_LABEL[geoLevel];
  const hasSpecialThisYear = raceType === "senate" && SENATE_DOUBLE_YEARS.has(year);
  const specialOnly = hasSpecialThisYear && specialOnlyFor === `${raceType}:${year}`;
  const setSpecialOnly = (on: boolean) => setSpecialOnlyFor(on ? `${raceType}:${year}` : null);
  const canControl = geoLevel === controlLevelFor(raceType);
  const control = controlView && canControl;
  const seatCount = popVoteData.find(
    (row) => row.year === year && row.type.toLowerCase() === raceType,
  );
  const seatLabel = raceType === "president" ? "Electoral votes" : `${raceLabel} seats`;

  // One static slice per (level, office, year); the browser caches each once fetched, so
  // flipping back to a previous selection is instant. Until it arrives every unit paints as
  // unfilled and the aggregate reads as pending.
  const { data: slice, loading: sliceLoading } = useStaticJson<MapSlice>(mapSliceUrl(geoLevel, raceType, year));
  const entries = slice?.entries ?? EMPTY_ENTRIES;

  // The National Results aggregate ALWAYS sums every Senate race held that year (regular
  // + special where a state had both) regardless of the toggle above, which only controls
  // per-unit MAP COLORING — see getAllCountyResults/collectDistrictAggregateResults/
  // collectStateAggregateResults's own docs. demPct/repPct are each a share of the summed
  // totalVotes (D+R+Other all sum to 100), not a two-party share, so Other/third-party
  // votes nationally reduce both rather than being silently folded into D or R. A
  // same-party result (r.repIsDem/r.demIsRep — see SAME_PARTY_STATEWIDE_RACES for
  // Senate/Governor/President, applyHouseSamePartyResult for House) folds its "wrong slot"
  // votes into the true-party total here, unlike the per-unit tooltip (ResultDetails),
  // which keeps that candidate's own count on a separate row — this is the ONE place the
  // two get combined, since the national total should count every vote by its candidate's
  // real party regardless of which data slot it's recorded in; an ordinary Dem-vs-Rep race
  // is untouched (neither flag is set, so dem stays dem and rep stays rep as always).
  const stats = useMemo(() => {
    const { demVotes, repVotes, totalVotes, demUnits, repUnits } = slice?.aggregate ?? { demVotes: 0, repVotes: 0, totalVotes: 0, demUnits: 0, repUnits: 0 };
    const demPct = totalVotes > 0 ? (demVotes / totalVotes) * 100 : 0;
    const repPct = totalVotes > 0 ? (repVotes / totalVotes) * 100 : 0;
    return { demVotes, repVotes, totalVotes, demPct, repPct, margin: repPct - demPct, demUnits, repUnits };
  }, [slice]);

  const districtGeoUrl = getCongressionalDistrictsGeoUrl(year);

  const onHover = useCallback((sel: Selection | null) => setHovered(sel), []);
  // Where the press that selected a place landed: a phone shows the hover card pinned there.
  const [pin, setPin] = useState<MapPin | null>(null);
  const onSelect = useCallback((sel: Selection, at: MapPin | null) => { setSelected((cur) => (cur?.key === sel.key ? null : sel)); setPin(at); }, []);
  const selectedKey = selected?.key ?? null;

  // One description of the hovered/selected area, drawn as the hover popup and as the panels.
  const card = (sel: Selection): CountyTooltipProps => {
    const base = { title: sel.title, subtitle: sel.subtitle || undefined };
    const r = sel.result;
    if (!r) {
      const msg = isPresident ? `No ${year} data` : sel.hasElection ? `${raceLabel} data coming soon` : `No ${raceLabel} election in ${year}`;
      return { ...base, kind: "message", message: msg };
    }
    // A same-party race (SAME_PARTY_STATEWIDE_RACES / applyHouseSamePartyResult) puts the other
    // party's candidate in one slot: that row reads and colours as its true party.
    const demParty = r.demIsRep ? "R" : "D";
    const repParty = r.repIsDem ? "D" : "R";
    const partyWord = (p: "D" | "R") => (p === "D" ? "Democrat" : "Republican");
    // Candidate surnames where the area has one race; the House's state view and counties split
    // between districts sum several races, so they read "Democrats" / "Republicans".
    const nameKey = sel.nameKey && specialOnly && raceType === "senate" ? `${sel.nameKey}:S` : sel.nameKey;
    const names = nameKey ? slice?.names?.[nameKey] : undefined;
    const fallback = (p: "D" | "R") => (raceType === "house" && !sel.nameKey ? `${partyWord(p)}s` : partyWord(p));
    const demName = names?.[0] ?? fallback(demParty);
    const repName = names?.[1] ?? fallback(repParty);
    if (r.votesKnown === false || r.totalVotes === 0) {
      const winner = r.margin > 0 ? repParty : demParty;
      const winnerName = (r.margin > 0 ? names?.[1] : names?.[0]) ?? `The ${partyWord(winner)}`;
      const winnerInc = names?.[2] === (r.margin > 0 ? 1 : 0) ? "*" : "";
      return { ...base, kind: "message", headline: { text: "Uncontested", party: winner, tag: false }, message: `${winnerName}${winnerInc}${(r.margin > 0 ? names?.[1] : names?.[0]) ? ` (${winner})` : ""} ran unopposed in ${year}, so no vote count was reported.` };
    }
    // Control view: tag the winner when the seat flipped or they never took it.
    const winnerNote = control ? (sel.notSeated ? "Not seated" : sel.flipped ? "Flip" : undefined) : undefined;
    return {
      ...base, kind: "result",
      dem: { name: demName, party: demParty, pct: r.demPct, votes: r.demVotes, incumbent: names?.[2] === 0, note: r.margin > 0 ? undefined : winnerNote },
      rep: { name: repName, party: repParty, pct: r.repPct, votes: r.repVotes, incumbent: names?.[2] === 1, note: r.margin > 0 ? winnerNote : undefined },
      ...(sel.runnerUp ? { third: sel.runnerUp, lead: { party: r.margin > 0 ? repParty : demParty, letter: r.margin > 0 ? repParty : demParty, size: Math.abs(sel.runnerUp.lead) } } : {}),
      margin: r.margin, totalVotes: r.totalVotes,
    };
  };

  // The map, memoized apart from hover: rebuilding it on every mouseenter re-walked all ~3,200
  // county shapes (react-simple-maps' zoom context) even though none of them changed.
  const mapSvg = useMemo(() => (
      <ComposableMap
        width={975}
        height={610}
        projection="geoAlbersUsa"
        projectionConfig={{ scale: 1200 }}
        preserveAspectRatio="xMidYMid slice"
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
        }}
      >
        <FlipPatternDefs colors={[CONTROL_D, CONTROL_R]} />
        <ZoomableGroup
          center={mapView.center}
          zoom={mapView.zoom}
          // Default view sits at zoom 1, which is also the furthest you can zoom out.
          minZoom={1}
          filterZoomEvent={filterMapZoomEvent}
          onMoveStart={() => { gestureRef.current = null; }}
          onMove={({ x, y, zoom: k }: { x: number; y: number; zoom: number }) => {
            if (!gestureRef.current) gestureRef.current = { startX: x, startY: y, startK: k, lastX: x, lastY: y, lastK: k };
            else { gestureRef.current.lastX = x; gestureRef.current.lastY = y; gestureRef.current.lastK = k; }
          }}
          onMoveEnd={({ coordinates, zoom }: { coordinates: [number, number] | null; zoom: number }) => {
            const validCenter = coordinates
              && coordinates.length === 2
              && coordinates.every(Number.isFinite);
            const gesture = gestureRef.current;
            gestureRef.current = null;
            if (!validCenter || !Number.isFinite(zoom)) return;

            // A plain click still nudges d3-zoom's internal transform by a pixel or two
            // (it has no click/drag tolerance of its own). Detect that here by pixel
            // distance + zoom delta over the gesture, and snap back to rest instead of
            // committing it as a real pan.
            const pixelDist = gesture ? Math.hypot(gesture.lastX - gesture.startX, gesture.lastY - gesture.startY) : 0;
            const zoomDelta = gesture ? Math.abs(gesture.lastK - gesture.startK) : 0;
            if (pixelDist < 4 && zoomDelta < 0.001) {
              setMapView({ center: coordinates, zoom });
              requestAnimationFrame(() => setMapView(settledViewRef.current));
              return;
            }

            const next = { center: coordinates, zoom };
            settledViewRef.current = next;
            setMapView(next);
            setViewChanged(
              zoom !== 1
              || Math.abs(coordinates[0] - DEFAULT_MAP_CENTER[0]) > 0.001
              || Math.abs(coordinates[1] - DEFAULT_MAP_CENTER[1]) > 0.001
            );
          }}
        >
          {geoLevel === "county" && (
            <>
              <Geographies geography={COUNTIES_URL}>
                {({ geographies }: { geographies: GeoFeature[] }) => (
                  <GeoLayer level="county" geographies={geographies} entries={entries} specialOnly={specialOnly} control={false} raceType={raceType} year={year} isPresident={isPresident} selectedKey={selectedKey} t={t} onHover={onHover} onSelect={onSelect} />
                )}
              </Geographies>

              <StateOutlines t={t} />
            </>
          )}

          {geoLevel === "district" && (
            <>
            <Geographies
              key={districtGeoUrl}
              geography={districtGeoUrl}
              parseGeographies={parseDistrictGeographies}
            >
              {({ geographies }: { geographies: DistrictGeoFeature[] }) => (
                <GeoLayer level="district" geographies={geographies} entries={entries} specialOnly={specialOnly} control={control} raceType={raceType} year={year} isPresident={isPresident} selectedKey={selectedKey} t={t} onHover={onHover} onSelect={onSelect} />
              )}
            </Geographies>
            <StateOutlines t={t} />
            </>
          )}

          {geoLevel === "state" && (
            <>
            <Geographies geography={STATES_URL}>
              {({ geographies }: { geographies: GeoFeature[] }) => (
                <GeoLayer level="state" geographies={geographies} entries={entries} specialOnly={specialOnly} control={control} raceType={raceType} year={year} isPresident={isPresident} selectedKey={selectedKey} t={t} onHover={onHover} onSelect={onSelect} />
              )}
            </Geographies>
            <StateOutlines t={t} />
            </>
          )}
        </ZoomableGroup>
      </ComposableMap>
  ), [t, geoLevel, entries, specialOnly, control, raceType, year, isPresident, selectedKey, districtGeoUrl, mapView, onHover, onSelect]);

  const controlButton = (className: string) => canControl && (
    <button
      type="button"
      onClick={() => setControlView(!controlView)}
      aria-pressed={control}
      title={control ? "Showing who won each seat — click to show vote margins" : "Show who won each seat, with flipped seats striped"}
      className={`h-7 shrink-0 rounded-md px-2 text-xs font-semibold sm:px-2.5 ${className}`}
      style={
        control
          ? { background: t.textPrimary, color: t.bg, border: `1px solid ${t.textPrimary}` }
          : { background: "transparent", color: t.textMuted, border: `1px solid ${t.border}` }
      }
    >
      Party control
    </button>
  );

  const openFromLink = useCallback((open: { office: RaceType; level: GeoLevel; year: number }) => {
    setRaceType(open.office);
    setGeoLevel(open.level);
    setYear(open.year);
  }, []);

  return (
    <>
      <Suspense fallback={null}><OpenParamSync onOpen={openFromLink} /></Suspense>
      {/* ── Hero: title, then the controls (geography toggle, office + year dropdowns) ── */}
      <div
        style={{
          background: PAGE_HERO_BG,
        }}
      >
        {/* Title on its own line, controls in one row beneath it: beside a 48px title the row ran out of room and wrapped "Specials only" (and the title) onto a second line. */}
        <div className={`${PAGE_CONTAINER} ${PAGE_HERO_TOP} flex flex-col gap-4 pb-3`}>
          <h1 style={{ ...PAGE_TITLE_STYLE, color: "var(--app-text-primary)" }}>Historical Results</h1>
          {/* What to show (office, year, specials) on the left; how to draw it (geography) on the right.
              Below sm the geography toggle wraps onto its own line. */}
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-2.5 sm:gap-x-2">
            <select
              value={raceType}
              onChange={(e) => selectRaceType(e.target.value as RaceType)}
              aria-label="Office"
              className={SELECT_CLASS_TIGHT}
              style={{ ...SELECT_STYLE, ...SELECT_STYLE_TIGHT }}
            >
              {RACE_TYPES.map((rt) => <option key={rt.key} value={rt.key}>{rt.label}</option>)}
            </select>
            {/* Year stepper: older ‹ year › newer, the dropdown still jumps anywhere. */}
            <div className="flex h-7 items-stretch overflow-hidden rounded-md" style={{ background: "var(--app-tab-bg)", border: "1px solid var(--app-border)" }} role="group" aria-label="Election year">
              <button
                type="button"
                onClick={() => olderYear != null && selectYear(olderYear)}
                disabled={olderYear == null}
                aria-label={olderYear != null ? `Previous election, ${olderYear}` : "No earlier election"}
                title={olderYear != null ? `${olderYear}` : undefined}
                className="flex w-6 items-center justify-center transition-colors sm:w-7 enabled:hover:bg-[color-mix(in_srgb,var(--app-text-primary)_7%,transparent)] disabled:opacity-30"
                style={{ color: "var(--app-text-primary)" }}
              >
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden><path d="M7.5 2.5 4 6l3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button>
              <select
                value={year}
                onChange={(e) => selectYear(Number(e.target.value))}
                aria-label="Year"
                className="appearance-none bg-transparent px-1.5 text-center text-xs font-semibold tabular-nums leading-none outline-none sm:px-2"
                style={{ color: "var(--app-text-primary)", borderLeft: "1px solid var(--app-border)", borderRight: "1px solid var(--app-border)", textAlignLast: "center" }}
              >
                {yearOptions.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
              <button
                type="button"
                onClick={() => newerYear != null && selectYear(newerYear)}
                disabled={newerYear == null}
                aria-label={newerYear != null ? `Next election, ${newerYear}` : "No later election"}
                title={newerYear != null ? `${newerYear}` : undefined}
                className="flex w-6 items-center justify-center transition-colors sm:w-7 enabled:hover:bg-[color-mix(in_srgb,var(--app-text-primary)_7%,transparent)] disabled:opacity-30"
                style={{ color: "var(--app-text-primary)" }}
              >
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden><path d="M4.5 2.5 8 6 4.5 9.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button>
            </div>
            {hasSpecialThisYear && (
              <button
                type="button"
                onClick={() => setSpecialOnly(!specialOnly)}
                aria-pressed={specialOnly}
                title={specialOnly ? "Showing special elections only — click to show all" : "Show special elections only"}
                className="h-7 rounded-md px-2 text-xs font-semibold sm:px-2.5"
                style={
                  specialOnly
                    ? { background: t.textPrimary, color: t.bg, border: `1px solid ${t.textPrimary}` }
                    : { background: "transparent", color: t.textMuted, border: `1px solid ${t.border}` }
                }
              >
                Specials<span className="hidden sm:inline"> only</span>
              </button>
            )}
            {/* Phones carry this button in the results strip instead, opposite the margin label. */}
            {controlButton("hidden md:block")}
            {/* Phones: a dropdown, so office, year, specials and geography share one line. */}
            <select
              value={geoLevel}
              onChange={(e) => selectGeoLevel(e.target.value as GeoLevel)}
              aria-label="Geography"
              className={`${SELECT_CLASS_TIGHT} sm:hidden`}
              style={{ ...SELECT_STYLE, ...SELECT_STYLE_TIGHT }}
            >
              {GEO_LEVELS.map((gl) => <option key={gl.key} value={gl.key}>{gl.label}</option>)}
            </select>
            <div className="hidden sm:ml-auto sm:flex">
              <Segmented label="Geography" value={geoLevel} onChange={selectGeoLevel} options={GEO_LEVELS.map((gl) => [gl.key, gl.label])} />
            </div>
          </div>
        </div>
      </div>

      <div className={`${PAGE_CONTAINER} flex w-full flex-col gap-3`}>

        {/* ── National results dashboard ── */}
        <div
          // Fixed side columns from md up, so the strip's sections sit in the same place whichever
          // geography is shown ("Counties won 2,474 – 614" is wider than "States won 3 – 8").
          className="grid grid-cols-2 gap-x-6 gap-y-3 py-2.5 md:grid-cols-[15rem_minmax(0,1fr)_8.5rem_9rem] md:items-center md:gap-x-0"
          style={{ borderTop: `2px solid ${t.textPrimary}`, borderBottom: `1px solid ${t.border}`, opacity: sliceLoading ? 0.55 : 1 }}
        >
          {/* Margin */}
          <div className="col-span-2 flex items-center justify-between gap-3 md:col-span-1 md:block md:pr-6">
            <div className="min-w-0">
            <div className={STAT_LABEL} style={{ color: t.textMuted }}>{sliceLoading ? "Loading results…" : `${year} ${raceLabel} · National margin`}</div>
            <div className="tabular-nums" style={{ fontFamily: "var(--font-serif)", fontWeight: 700, fontSize: "1.65rem", lineHeight: 1.1, color: stats.margin <= 0 ? t.demText : t.repText }}>
              {marginLabel(stats.margin)}
            </div>
            <div className="mt-0.5 text-xs tabular-nums" style={{ color: t.textVeryMuted }}>{stats.totalVotes.toLocaleString()} votes</div>
            </div>
            {controlButton("md:hidden")}
          </div>

          {/* Popular vote share bar */}
          <div className="col-span-2 md:col-span-1 md:border-l md:px-6" style={{ borderColor: t.border }}>
            <div className="flex items-baseline justify-between tabular-nums">
              <span className="text-base font-bold" style={{ fontFamily: "var(--font-serif)", color: t.demText }}><span className="text-[0.75em]">D </span>{stats.demPct.toFixed(1)}%</span>
              <span className={STAT_LABEL} style={{ color: t.textMuted, marginBottom: 0 }}>Popular vote</span>
              <span className="text-base font-bold" style={{ fontFamily: "var(--font-serif)", color: t.repText }}><span className="text-[0.75em]">R </span>{stats.repPct.toFixed(1)}%</span>
            </div>
            <div className="relative my-1 flex h-2 overflow-hidden rounded-full" style={{ background: t.border }}>
              <div style={{ width: `${stats.demPct}%`, background: "var(--party-dem-fill)" }} />
              <div className="flex-1" />
              <div style={{ width: `${stats.repPct}%`, background: "var(--party-rep-fill)" }} />
              <span className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2" style={{ background: t.bg }} />
            </div>
            <div className="flex justify-between text-xs tabular-nums" style={{ color: t.textMuted }}>
              <span>{stats.demVotes.toLocaleString()}</span>
              <span>{stats.repVotes.toLocaleString()}</span>
            </div>
          </div>

          {/* Units won + seats */}
          {[
            { label: `${unitLabel} won`, dem: stats.demUnits, rep: stats.repUnits },
            ...(seatCount ? [{ label: seatLabel, dem: seatCount.seatsD, rep: seatCount.seatsR }] : []),
          ].map((row) => (
            <div key={row.label} className="md:border-l md:px-6 md:last:pr-0" style={{ borderColor: t.border }}>
              <div className={STAT_LABEL} style={{ color: t.textMuted }}>{row.label}</div>
              <div className="flex items-baseline gap-1.5 whitespace-nowrap tabular-nums text-lg font-bold">
                <span style={{ fontFamily: "var(--font-serif)", color: t.demText }}>{row.dem.toLocaleString()}<span className="text-[0.7em]">D</span></span>
                <span className="text-xs font-normal" style={{ color: t.textVeryMuted }}>–</span>
                <span style={{ fontFamily: "var(--font-serif)", color: t.repText }}>{row.rep.toLocaleString()}<span className="text-[0.7em]">R</span></span>
              </div>
            </div>
          ))}
        </div>

        {/* ── Map — the box takes the projection's 975×610 shape at every width, so "slice" crops
           nothing and the whole country fits the page column (a fixed desktop height cropped the
           coasts once the column narrowed to PAGE_CONTAINER) ── */}
        {/* The outer box measures presses and holds the phone's pinned card, outside the map's clip. */}
        <div className="relative" data-map-pin="">
        <div
          className="relative aspect-[975/610] w-full overflow-hidden rounded-xl"
          style={{ background: t.bg }}
          onMouseMove={tip.onMouseMove}
        >
          {/* Hover tooltip */}
          {hovered && <CountyTooltip {...card(hovered)} boxRef={tip.tooltipRef} className="absolute z-20 hidden md:block" />}

          {mapSvg}

          {viewChanged && (
            <button
              type="button"
              onClick={resetView}
              className="absolute z-10 rounded-lg px-2.5 py-1 text-xs font-semibold backdrop-blur-sm"
              style={{ top: "0.5rem", left: "0.5rem", background: t.legendBg, border: `1px solid ${t.border}`, color: t.textMuted }}
            >
              Reset view
            </button>
          )}

          {/* ── Desktop floating selected panel (bottom-right) ── */}
          {selected && (
            <div
              className="hidden md:block absolute z-20 rounded-xl backdrop-blur-sm"
              style={{ bottom: "1rem", right: "1rem", width: 200, padding: "8px 10px", background: t.legendBg, border: `1px solid ${t.border}`, boxShadow: "0 12px 28px rgba(0,0,0,0.25)" }}
            >
              <CountyTooltip
                {...card(selected)}
                variant="card"
                aside={<CountyCardClose onClick={() => setSelected(null)} label="Close selection" />}
                footer={selected.moreInfoHref ? <CountyCardLink href={selected.moreInfoHref}>More info →</CountyCardLink> : undefined}
              />
            </div>
          )}
        </div>
          {/* ── Phones: the hover card itself, pinned where the tap landed ── */}
          {selected && pin && (
            <PinnedMapCard pin={pin} label={selected.title} className="md:hidden">
              <CountyTooltip
                {...card(selected)}
                variant="pinned"
                aside={<PinnedCardClose onClick={() => setSelected(null)} />}
                footer={selected.moreInfoHref ? <PinnedCardLink href={selected.moreInfoHref}>Go to {selected.title}</PinnedCardLink> : undefined}
              />
            </PinnedMapCard>
          )}
        </div>

        {/* ── Map legend ── */}
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 md:gap-x-4">
          {(control ? CONTROL_LEGEND : MAP_LEGEND).map(({ color, label }) => (
            <div key={label} className="flex items-center gap-1 md:gap-1.5">
              <span className="h-2 w-2 shrink-0 rounded-full md:h-2.5 md:w-2.5" style={{ background: color }} />
              <span className="whitespace-nowrap text-[9px] font-medium md:text-[10px]" style={{ color: t.textMuted }}>{label}</span>
            </div>
          ))}
          {control && (
            <div className="flex items-center gap-1 md:gap-1.5">
              <FlipSwatch size={10} />
              <span className="whitespace-nowrap text-[9px] font-medium md:text-[10px]" style={{ color: t.textMuted }}>Flipped</span>
            </div>
          )}
        </div>

        {/* ── Every race page for this office + year (reads the selection only, not the geography view) ── */}
        <PastRaceTable office={raceType} year={year} />

      </div>
    </>
  );
}
