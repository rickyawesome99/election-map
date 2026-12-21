"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import StateLegDistrictMap from "@/components/StateLegDistrictMap";
import StateLegDistrictTable from "@/components/StateLegDistrictTable";
import StateLegCompositionBox from "@/components/StateLegCompositionBox";
import DistrictBoxGrid, { SeatStrip, type BoxItem, type BoxTip, type BoxTipLine, type SeatBox } from "./DistrictBoxGrid";
import DistrictCountBar, { type ProjectedSeats } from "./DistrictCountBar";
import AtlasDistrictDetail from "./AtlasDistrictDetail";
import { LocatorMap } from "./AtlasEraMaps";
import { useStaticJson } from "@/lib/useStaticJson";
import { useRevealOnce } from "@/lib/useRevealOnce";
import { SlidingPills } from "@/components/state/StateMotion";
import { noCountWinner, useStateLegResults } from "@/lib/useStateLegResults";
import { atlasSliceUrl, contest2026, projectedSeatWinners, districtSlug, districtTitle, keyFromHash, resultMargin, shortDistrictName, type AtlasChamber, type AtlasDistrict, type AtlasEra, type AtlasResult2026 } from "@/lib/stateLegAtlas";
import { summarizeUpcoming } from "@/lib/stateLegUpcoming";
import { candidateSlug } from "@/lib/candidateSlug";
import { fmtLean, getRaceColor, getIndColor, getRatingColors, LIGHT_RATING_FILLS } from "@/lib/colorScale";
import { flipBackground, flipFill } from "@/components/FlipStripes";
import type { Chamber, StateLegDistrict } from "@/data/stateLegDistricts";
import type { ChamberMapInfo } from "@/data/stateLegMapInfo";
import type { StateLegCalendar } from "@/data/stateLegCalendar";
import type { StateLegEntry } from "@/data/forecastData";
import type { StateLegPres2024, MapViewMode } from "@/data/stateLegPres2024";
import type { StateLegDistrictResult } from "@/data/stateLegResults";

type ColorMode = "election" | "projection" | "seats" | "president" | "tpl" | "results";
type Filter = "all" | "up" | "competitive" | "open" | "unopposed";
type BoxOrder = "sorted" | "district";

// The open district lives in the URL path: /states/oh/legislature/house/31 (user, 2026-11-30; it was
// the hash #hd-31 before). The server renders that address as a page of its own, but inside the page
// the address is moved with history.pushState / replaceState, never a router navigation: the chamber's
// data is already in the browser, so a district opens at once and the explorer stays mounted.
// Besides history changes, the path is re-read whenever the page is shown again (pageshow) and the
// tab comes back into view: Safari can restore a cached copy of the page on Back with the address
// already moved but no popstate, which left the district on screen over the chamber's URL.
const PATH_EVENT = "atlas:path";
function subscribePath(onChange: () => void) {
  const onVisible = () => { if (document.visibilityState === "visible") onChange(); };
  window.addEventListener(PATH_EVENT, onChange);
  window.addEventListener("popstate", onChange);
  window.addEventListener("pageshow", onChange);
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    window.removeEventListener(PATH_EVENT, onChange);
    window.removeEventListener("popstate", onChange);
    window.removeEventListener("pageshow", onChange);
    document.removeEventListener("visibilitychange", onVisible);
  };
}
/** Move the address without a navigation, and tell the atlas. */
function movePath(path: string, how: "push" | "replace") {
  if (how === "push") window.history.pushState(null, "", path);
  else window.history.replaceState(null, "", path);
  window.dispatchEvent(new Event(PATH_EVENT));
}
/** The district segment under the chamber's path, or null on the chamber page itself. */
function slugFromPath(pathname: string, basePath: string): string | null {
  if (!pathname.startsWith(`${basePath}/`)) return null;
  const slug = decodeURIComponent(pathname.slice(basePath.length + 1).split("/")[0]);
  return slug || null;
}

const PARTY_FILL: Record<string, string> = { D: "var(--party-dem)", R: "var(--party-rep)", I: "var(--party-ind)", O: "var(--party-ind)" };
const NO_DATA = "var(--app-tab-bg)";
// The chamber map's height follows the state's shape within these bounds (px).
const MAP_FIT = { min: 300, max: 560 };
const SPLIT_FILL = "#4B0082";
// A seat not on this year's ballot in the sorted projection strip: its sitting member's party, faded.
const HOLDOVER_FILL: Record<string, string> = { D: "var(--party-dem-muted)", R: "var(--party-rep-muted)", I: "var(--party-ind-muted)", O: "var(--party-ind-muted)" };

/** A swatch legend under the seat boxes (rounded squares, matching the boxes). */
function BoxLegend({ items }: { items: { label: string; bg: string }[] }) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs" style={{ color: "var(--app-text-muted)" }}>
      {items.map((it) => (
        <span key={it.label} className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3 w-3 rounded-sm" style={{ background: it.bg, border: "1px solid var(--app-border)" }} />
          {it.label}
        </span>
      ))}
    </div>
  );
}

const PARTY_TEXT: Record<string, string> = { D: "var(--party-dem)", R: "var(--party-rep)", I: "var(--party-ind)", O: "var(--app-text-secondary)" };
const PARTY_NAME: Record<string, string> = { D: "Democrat", R: "Republican", I: "Independent", O: "Independent" };
const fmtMargin = (m: number) => (m === 0 ? "Even" : `${m > 0 ? "R" : "D"}+${Math.abs(m).toFixed(1)}`);
const marginColor = (m: number) => (m > 0 ? "var(--party-rep)" : "var(--party-dem)");
const NOT_A_CANDIDATE = /write.?in|scatter|blank|void|under.?vote|over.?vote|none of/i;

/** An independent's margin over the major-party nominee: "I+4.2" or "R+4.2". */
function fmtIndep(advantage: number, opp: "D" | "R"): string {
  return advantage === 0 ? "Even" : `${advantage > 0 ? "I" : opp}+${Math.abs(advantage).toFixed(1)}`;
}

/** A seat projected to change hands in the projection view: every sitting member is of one party
 *  and the projected winner (the map's colour) is another. Vacant seats, mixed delegations and
 *  districts not on the ballot are never marked; margin 0 counts as D, as on the forecast maps. */
function projectedFlip(d: AtlasDistrict): { from: "D" | "R" | "I"; to: "D" | "R" | "I" } | null {
  const pr = d.projection;
  if (!pr) return null;
  const parties = new Set(d.incumbents.map((i) => (i.party === "O" ? "I" : i.party)));
  if (parties.size !== 1) return null;
  const from = [...parties][0];
  const byMargin = (m: number) => (m <= 0 ? "D" : "R") as "D" | "R";
  let to: "D" | "R" | "I" | null = null;
  if (pr.contest === "contested" && pr.margin != null) to = byMargin(pr.margin);
  else if (pr.contest === "uncontested-D") to = "D";
  else if (pr.contest === "uncontested-R") to = "R";
  else if (pr.contest === "independent" && pr.pI != null && pr.margin != null) to = pr.pI >= 0.5 ? "I" : byMargin(pr.margin);
  else if (pr.contest === "other" && pr.pI === 1) to = "I";
  return to && to !== from ? { from, to } : null;
}
const FLIP_LEGEND = { label: "Projected flip", bg: flipBackground("#6e7781") };
const FLIPPED_LEGEND = { label: "Flipped", bg: flipBackground("#6e7781") };

/** The parties holding a district's seats after the count, one entry per seat (D, then I, then R). */
function seatParties(res: AtlasResult2026): ("D" | "R" | "I")[] {
  return [...Array(res.winners.D).fill("D"), ...Array(res.winners.I).fill("I"), ...Array(res.winners.R).fill("R")];
}

/**
 * How a district reads in the 2026 results view. A Democrat against a Republican is shaded by the
 * margin; a seat with one major party, an independent winner or no printed count takes the winner's
 * solid colour; a multi-member district that split is purple. `score` orders the seat strip D to R.
 */
function electionShade(res: AtlasResult2026 | undefined): { fill: string; darkText: boolean; score: number; kind: "margin" | "solid" | "split" | "none" } {
  if (!res) return { fill: NO_DATA, darkText: true, score: NaN, kind: "none" };
  const parties = [...new Set(seatParties(res))];
  if (parties.length === 0) return { fill: NO_DATA, darkText: true, score: NaN, kind: "none" };
  if (parties.length > 1) return { fill: SPLIT_FILL, darkText: false, score: 0, kind: "split" };
  const p = parties[0];
  const m = res.margin;
  // The margin colours the seat only when it names the party that won it.
  if (p !== "I" && m != null && res.dem > 0 && res.rep > 0 && (m > 0 ? "R" : "D") === p) return { fill: getRaceColor(m), darkText: Math.abs(m) < 10, score: m, kind: "margin" };
  return { fill: PARTY_FILL[p], darkText: false, score: p === "D" ? -200 : p === "R" ? 200 : 0, kind: "solid" };
}

/** The box grid's hover card for one district under the current color mode. */
function boxTip(d: AtlasDistrict, mode: ColorMode, year: number | null, electionYear: number): BoxTip {
  // A 2026 special: the whole race ("… Special"), or one seat beside the regular race (West Virginia).
  const special = d.candidates2026?.special ? (d.candidates2026.candidates.every((c) => c.special) ? " Special" : " + Special") : "";
  const heading = mode === "projection" || mode === "election" ? `${d.label}${special}` : d.label;
  if (mode === "election") {
    const res = d.result2026;
    if (!res) return { heading, lines: [{ label: `Not on the ${electionYear} ballot`, value: d.nextElection ? `next ${d.nextElection}` : undefined }] };
    const lines: BoxTipLine[] = res.races.flatMap((r) => r.candidates.map((c) => ({
      // The winner carries a check in the party colour, as on the district map's card.
      label: `${c.name}${c.winner ? " ✓" : ""}`, color: PARTY_TEXT[c.party], party: c.party,
      sub: [r.special ? "special" : r.post ? `pos. ${r.post}` : "", c.incumbent ? "inc." : ""].filter(Boolean).join(" · ") || undefined,
      value: c.votes == null ? "—" : c.votes.toLocaleString(),
    })));
    const counted = res.races.length === 1 ? res.races[0].counted : null;
    const note = [counted != null && counted > 0 && counted < 0.995 ? `About ${Math.round(counted * 100)}% counted` : "", res.called ? "" : "Not yet called"].filter(Boolean).join(" · ") || undefined;
    const sh = electionShade(res);
    if (res.total <= 0) return { heading, lines, total: sh.kind === "none" ? undefined : { label: "No count printed", value: seatParties(res).join(" · "), color: sh.kind === "solid" ? PARTY_TEXT[seatParties(res)[0]] : "var(--app-text-primary)" }, note };
    if (sh.kind === "split") return { heading, lines, total: { label: "Seats", value: `${res.winners.D} D · ${res.winners.R} R${res.winners.I ? ` · ${res.winners.I} I` : ""}`, color: "var(--app-text-primary)" }, note };
    return { heading, lines, total: res.margin == null ? undefined : { label: res.dem > 0 && res.rep > 0 ? "Margin" : "One major party", value: fmtMargin(res.margin), color: marginColor(res.margin) }, note };
  }
  if (mode === "projection") {
    const pr = d.projection;
    const field = d.candidates2026?.candidates ?? [];
    if (!pr || pr.contest === "not-up") return { heading, lines: [{ label: `Not on the ${electionYear} ballot`, value: d.nextElection ? `next ${d.nextElection}` : undefined }] };
    const lines: BoxTipLine[] = field.length
      ? field.map((c) => ({ label: c.name, color: PARTY_TEXT[c.party], sub: [c.post === "Special" ? "special" : c.post ? `pos. ${c.post}` : "", c.incumbent ? "inc." : "", c.writeIn ? "write-in" : ""].filter(Boolean).join(" · ") || undefined, value: c.party === "O" ? (c.partyLabel ?? "Independent").replace(/ Party$/, "") : c.party }))
      : [{ label: "No candidates listed yet" }];
    const flip = projectedFlip(d);
    if (flip) lines.push({ label: "Projected flip", value: `${flip.from} → ${flip.to}`, color: PARTY_TEXT[flip.to] });
    if (pr.contest === "contested" && pr.margin != null) {
      const g = pr.guaranteed && (pr.guaranteed.dem || pr.guaranteed.rep) ? `Decided by the field: ${[pr.guaranteed.dem ? `${pr.guaranteed.dem} D` : "", pr.guaranteed.rep ? `${pr.guaranteed.rep} R` : ""].filter(Boolean).join(", ")}` : undefined;
      return { heading, lines, total: { label: `Projected${pr.rating ? ` · ${pr.rating}` : ""}`, value: fmtMargin(pr.margin), color: marginColor(pr.margin) }, note: g };
    }
    if (pr.contest === "uncontested-D" || pr.contest === "uncontested-R") {
      const dem = pr.contest === "uncontested-D";
      return { heading, lines, total: { label: dem ? "No Republican running" : "No Democrat running", value: dem ? "D hold/gain" : "R hold/gain", color: dem ? "var(--party-dem)" : "var(--party-rep)" } };
    }
    if (pr.contest === "independent" && pr.indep && pr.pI != null) {
      const opp = pr.indep.slot === "D" ? "R" : "D";
      return { heading, lines, total: { label: `${pr.indep.name} vs ${opp}`, value: fmtIndep(pr.indep.advantage, opp), color: pr.pI >= 0.5 ? "var(--party-ind)" : PARTY_TEXT[opp] }, note: `P(${pr.indep.name}) ${Math.round(pr.pI * 100)}% · P(${opp === "D" ? "Democratic" : "Republican"}) ${Math.round((1 - pr.pI) * 100)}%` };
    }
    if (pr.contest === "other" && pr.pI === 1) return { heading, lines, total: { label: "No major party on the ballot", value: "Independent", color: "var(--party-ind)" } };
    if (pr.contest === "split" && pr.guaranteed) return { heading, lines, total: { label: "Every seat decided by the field", value: `${pr.guaranteed.dem} D · ${pr.guaranteed.rep} R`, color: "var(--app-text-primary)" } };
    return { heading, lines, note: "No projection: no major-party contest" };
  }
  if (mode === "seats") {
    const lines: BoxTipLine[] = d.incumbents.length
      ? d.incumbents.map((i) => {
          const leaving = d.outgoing2026?.some((o) => o.name === i.name);
          return { label: i.name, color: PARTY_TEXT[i.party], sub: [i.lastElection ? `elected ${i.lastElection}` : "", leaving ? "not running" : ""].filter(Boolean).join(" · ") || undefined, value: PARTY_NAME[i.party] ?? i.party };
        })
      : [{ label: "Vacant" }];
    const up = d.nextElection === electionYear || d.incumbents.some((i) => (i.nextElection ?? d.nextElection) === electionYear);
    return { heading, lines, note: up ? `Up in ${electionYear}` : d.nextElection ? `Next election ${d.nextElection}` : undefined };
  }
  if (mode === "tpl") {
    if (d.tpl == null) return { heading, lines: [{ label: "No TPL for this district" }] };
    return { heading, lines: [], total: { label: "District TPL", value: fmtLean(d.tpl), color: marginColor(d.tpl) }, note: "Partisan baseline from every race 2016–2026 on today's lines" };
  }
  if (mode === "president") {
    const p = d.presCurrent["2024"];
    if (!p) return { heading, lines: [{ label: "2024 result not available" }] };
    return {
      heading,
      lines: [
        { label: "Harris", value: `${p.demPct.toFixed(1)}%`, color: "var(--party-dem)", party: "D" },
        { label: "Trump", value: `${p.repPct.toFixed(1)}%`, color: "var(--party-rep)", party: "R" },
      ],
      total: { label: "2024 President", value: fmtMargin(p.margin), color: marginColor(p.margin) },
      note: p.estimated ? "Estimated from precinct overlay" : undefined,
    };
  }
  const r = d.results.find((x) => x.year === year);
  if (!r) return { heading, lines: [{ label: `No ${year ?? ""} race for this district`.replace("  ", " ") }] };
  const cands = (r.candidates ?? []).filter((c) => (c.votes == null || c.votes > 0) && !NOT_A_CANDIDATE.test(c.name));
  const lines: BoxTipLine[] = cands.length
    ? cands.map((c) => ({ label: c.name, color: PARTY_TEXT[c.party], party: c.party, sub: [c.winner ? "won" : "", c.incumbent ? "inc." : ""].filter(Boolean).join(" · ") || undefined, value: c.votes == null ? "—" : c.votes.toLocaleString() }))
    : [
        { label: "Democratic", value: (r.demVotes ?? 0).toLocaleString(), color: "var(--party-dem)" },
        { label: "Republican", value: (r.repVotes ?? 0).toLocaleString(), color: "var(--party-rep)" },
      ];
  const m = resultMargin(r);
  return {
    heading: `${heading} · ${r.year}`,
    lines,
    total: m == null ? undefined : { label: r.uncontested ? "Unopposed" : "Margin", value: fmtMargin(m), color: marginColor(m) },
    note: r.noCount ? (r.uncontested ? "Unopposed, no count published" : "No vote count published") : r.era !== "current" ? "Held on the district's earlier lines" : undefined,
  };
}

/**
 * A chamber's district explorer and its district view, in one window. On the chamber's own address
 * the page is the explorer: color modes, filters, search, the box grid and map, the chamber's
 * history and the district table. A district's address (…/house/12) swaps the explorer out for that
 * district's page, with a locator strip to move between districts. The explorer stays mounted
 * underneath, so its mode, filter, search and scroll position are where the reader left them.
 *
 * A district address loaded directly arrives with that one district from the server (`initial`), so
 * it is on screen, and in the HTML, before the chamber's file has been fetched; the selector's other
 * districts and the locator map fill in when it lands.
 */
export default function LegislativeAtlas({
  abbr,
  stateName,
  chamber,
  isUnicameral,
  mapInfo,
  roster,
  pres2024,
  calendar,
  historicalMaps,
  houseEntries,
  senateEntries,
  adjustedMargins,
  electionYear,
  summary,
  precinctResults = false,
  basePath,
  chamberTitle,
  initial = null,
}: {
  abbr: string;
  stateName: string;
  chamber: Chamber;
  isUnicameral: boolean;
  mapInfo: ChamberMapInfo | null;
  roster: StateLegDistrict[];
  pres2024: Record<string, StateLegPres2024>;
  calendar: StateLegCalendar | null;
  /** Election year -> vintage of the superseded boundary file that election ran on. */
  historicalMaps: Record<string, number>;
  houseEntries: StateLegEntry[];
  senateEntries: StateLegEntry[];
  /** Year → the chamber's corrected margin (lib/stateLegChamberMargin.ts), R-positive. */
  adjustedMargins: Record<number, number>;
  electionYear: number;
  /** The chamber's headline numbers (server-rendered), shown above the explorer. */
  summary: React.ReactNode;
  /** An election-year precinct return is on file for this chamber (colours the district map). */
  precinctResults?: boolean;
  /** The chamber page's path (/states/oh/legislature/house); a district's is one segment below it. */
  basePath: string;
  /** "Ohio State House", for the browser tab as the reader moves between districts. */
  chamberTitle: string;
  /** The district this address names, read on the server (a district page loaded directly). */
  initial?: { district: AtlasDistrict; eras: AtlasEra[] } | null;
}) {
  const { data, loading, failed } = useStaticJson<AtlasChamber>(atlasSliceUrl(abbr, chamber));
  const initialPath = initial ? `${basePath}/${districtSlug(initial.district.key)}` : basePath;
  const pathname = useSyncExternalStore(subscribePath, () => window.location.pathname, () => initialPath);
  const slug = slugFromPath(pathname, basePath);
  const [modeChoice, setModeChoice] = useState<ColorMode | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [boxOrder, setBoxOrder] = useState<BoxOrder>("sorted");
  // The district under the pointer in the seat boxes, outlined on the map.
  const [boxHover, setBoxHover] = useState<string | null>(null);
  // The map column's height, to center it in the window while it sticks.
  const mapColRef = useRef<HTMLDivElement>(null);
  const [mapColH, setMapColH] = useState(0);
  useEffect(() => {
    const el = mapColRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setMapColH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [query, setQuery] = useState("");
  const [resultsYear, setResultsYear] = useState<number | null>(null);
  const [preResultsMode, setPreResultsMode] = useState<ColorMode | null>(null);

  const districts = useMemo(() => data?.districts ?? [], [data]);
  const byKey = useMemo(() => new Map(districts.map((d) => [d.key, d])), [districts]);
  const bySlug = useMemo(() => new Map(districts.map((d) => [districtSlug(d.key), d])), [districts]);
  // The projection leads where the chamber is on the ballot; a chamber sitting 2026 out opens on seat party.
  // Results too: where the chamber held a 2026 election, the count leads.
  const hasProjection = !!data?.projection;
  const hasElection = !!data?.results2026;
  const defaultMode: ColorMode = hasElection ? "election" : hasProjection ? "projection" : "seats";
  const mode: ColorMode = modeChoice ?? defaultMode;

  // A district the data doesn't know (a stale link) falls back to the explorer once the data is in.
  // Until then the server's copy of the district stands in for it.
  const selected: AtlasDistrict | null = !slug ? null
    : data ? bySlug.get(slug) ?? null
    : initial && districtSlug(initial.district.key) === slug ? initial.district : null;
  const eras = data?.eras ?? initial?.eras ?? null;
  const inDistrict = slug != null && (!data || selected != null);

  // A link from before districts had addresses (…/house#hd-31) forwards to the district's page.
  useLayoutEffect(() => {
    const key = keyFromHash(window.location.hash, chamber);
    if (key) movePath(`${basePath}/${districtSlug(key)}`, "replace");
  }, [basePath, chamber]);

  // The browser tab follows the district on screen: the server sets the title only for the address
  // that was loaded, and the moves from there are made in the browser. The title is held, not just
  // set: when the address changes Next can put the loaded page's title back a moment later (its head
  // is keyed on the URL), which intermittently left the first district's name on the tab.
  const wantTitle = `${selected ? districtTitle(chamberTitle, selected.key, selected.label) : `${chamberTitle} Districts`} — CT Strategies`;
  useLayoutEffect(() => {
    // Only while the address is this chamber's: on the way out to another page the title is that page's.
    const apply = () => { if (window.location.pathname.startsWith(basePath) && document.title !== wantTitle) document.title = wantTitle; };
    apply();
    const head = new MutationObserver(apply);
    head.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => head.disconnect();
  }, [wantTitle, basePath]);

  // ── Scroll: the explorer's position is remembered, a district opens at the top ──
  const explorerScroll = useRef(0);
  const inDistrictRef = useRef(inDistrict);
  const wasInDistrict = useRef(inDistrict);
  // District → district from the selector keeps the selector where it is on screen.
  const navRef = useRef<HTMLDivElement>(null);
  const navTopBefore = useRef<number | null>(null);
  const cameFromExplorer = useRef(false);
  useEffect(() => {
    const onScroll = () => { if (!inDistrictRef.current) explorerScroll.current = window.scrollY; };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useLayoutEffect(() => {
    const was = wasInDistrict.current;
    wasInDistrict.current = inDistrict;
    inDistrictRef.current = inDistrict;
    if (inDistrict && was && navTopBefore.current != null) {
      const top = navRef.current?.getBoundingClientRect().top;
      if (top != null) window.scrollBy({ top: top - navTopBefore.current, behavior: "instant" as ScrollBehavior });
      navTopBefore.current = null;
    } else if (inDistrict && !was) window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    else if (was) window.scrollTo({ top: explorerScroll.current, behavior: "instant" as ScrollBehavior });
  }, [inDistrict, slug]);

  const select = useCallback(
    (key: string | null) => {
      if (!key || !byKey.has(key)) return;
      const target = `${basePath}/${districtSlug(key)}`;
      if (window.location.pathname === target) return;
      // Explorer → district is one history step; moving between districts replaces it, so Back
      // (the browser's or "All districts") always lands on the explorer.
      if (!inDistrictRef.current) {
        explorerScroll.current = window.scrollY;
        inDistrictRef.current = true;
        cameFromExplorer.current = true;
        movePath(target, "push");
      }
      else {
        navTopBefore.current = navRef.current?.getBoundingClientRect().top ?? null;
        movePath(target, "replace");
      }
    },
    [basePath, byKey],
  );
  const backToExplorer = useCallback(() => {
    // Back where the reader came from is a real history step; a district opened from a link gets a fresh entry.
    if (cameFromExplorer.current) { cameFromExplorer.current = false; window.history.back(); return; }
    movePath(basePath, "push");
  }, [basePath]);

  // ── Past results: any year on the calendar, on the lines it ran on ──
  const electionYears = useMemo(() => [...(calendar?.electionYears ?? [])].sort((a, b) => b - a), [calendar]);
  const activeYear = resultsYear != null && electionYears.includes(resultsYear) ? resultsYear : electionYears[0] ?? null;
  const { data: resultsData, loading: resultsLoading } = useStateLegResults(abbr, mode === "results");
  const chamberResults = mode === "results" && activeYear != null ? resultsData?.[String(activeYear)]?.[chamber] ?? null : null;
  const results = chamberResults?.districts ?? null;
  const historicalVintage = activeYear != null ? historicalMaps[String(activeYear)] : undefined;
  const boundaryUrl = mode === "results" && historicalVintage
    ? `/state-leg-districts-historical/${chamber}/${abbr}-${historicalVintage}.json`
    : `/state-leg-districts/${chamber}/${abbr}.json`;
  const era = useMemo(() => (activeYear == null ? undefined : calendar?.eras.find((e) => e.electionYears.includes(activeYear))), [calendar, activeYear]);
  const chamberLabel = isUnicameral ? "Legislature" : chamber === "house" ? "State House" : "State Senate";
  const boundaryNote = mode === "results" && era
    ? `${chamberLabel} boundaries used in ${activeYear}${era.source ? ` · ${era.source}` : ""}${historicalVintage ? "" : " (still in effect)"}`
    : null;

  const setMode = (m: ColorMode) => {
    if (m === "results") setResultsYear((y) => (y != null && electionYears.includes(y) ? y : electionYears[0] ?? null));
    else setPreResultsMode(m);
    setModeChoice(m);
  };
  // A history card toggles: clicking the year already on the map takes it back off.
  const selectYear = (year: number) => {
    if (mode === "results" && year === activeYear) { setModeChoice(preResultsMode ?? defaultMode); return; }
    setResultsYear(year);
    setModeChoice("results");
  };

  const upcoming = useMemo(
    () => summarizeUpcoming(roster, electionYear, calendar?.eras.at(-1)?.totalSeats ?? mapInfo?.totalSeats ?? null, calendar?.termYears ?? null),
    [roster, electionYear, calendar, mapInfo],
  );
  // Seats contested per past cycle for the history cards (see the note this replaced in StateLegSection):
  // an unstaggered chamber's era size is exact; a staggered figure well under the class size is a sourcing gap.
  const seatsUpByYear = useMemo(() => {
    if (!calendar) return null;
    const out: Record<number, number> = {};
    for (const e of calendar.eras) {
      for (const year of e.electionYears) {
        if (!calendar.staggered) { out[year] = e.totalSeats; continue; }
        const contested = calendar.seatsUp[String(year)];
        if (contested == null) continue;
        if (contested < ((e.totalSeats * 2) / (calendar.termYears ?? 4)) * 0.8) continue;
        out[year] = contested;
      }
    }
    return out;
  }, [calendar]);

  // ── Filters ──
  const isUp = useCallback((d: AtlasDistrict) => d.nextElection === electionYear || d.incumbents.some((i) => (i.nextElection ?? d.nextElection) === electionYear), [electionYear]);
  const passes = useCallback((d: AtlasDistrict) => {
    if (filter === "up" && !isUp(d)) return false;
    if (filter === "competitive") { const m = d.presCurrent["2024"]?.margin; if (m == null || Math.abs(m) >= 10) return false; }
    if (filter === "open") { const c = contest2026(d.candidates2026, d.incumbents); if (!c || !c.open) return false; }
    if (filter === "unopposed") { const c = contest2026(d.candidates2026, d.incumbents); if (!c || c.status === "contested") return false; }
    if (query) {
      const q = query.toLowerCase();
      if (!d.key.toLowerCase().includes(q) && !d.label.toLowerCase().includes(q) && !d.incumbents.some((i) => i.name.toLowerCase().includes(q))) return false;
    }
    return true;
  }, [filter, query, isUp]);

  const boxes: BoxItem[] = useMemo(
    () =>
      districts.map((d) => {
        let fill = NO_DATA, darkText = true;
        if (mode === "election") {
          ({ fill, darkText } = electionShade(d.result2026));
        } else if (mode === "projection") {
          const pr = d.projection;
          if (pr?.contest === "contested" && pr.margin != null) { fill = getRaceColor(pr.margin); darkText = Math.abs(pr.margin) < 10; }
          else if (pr?.contest === "uncontested-D") { fill = PARTY_FILL.D; darkText = false; }
          else if (pr?.contest === "uncontested-R") { fill = PARTY_FILL.R; darkText = false; }
          else if (pr?.contest === "independent" && pr.margin != null) {
            const indWins = (pr.pI ?? 0) >= 0.5;
            fill = indWins ? (pr.indep ? getIndColor(pr.indep.advantage) : PARTY_FILL.I) : getRaceColor(pr.margin);
            darkText = indWins ? LIGHT_RATING_FILLS.has(fill) : Math.abs(pr.margin) < 10;
          }
          else if (pr?.contest === "other" && pr.pI === 1) { fill = PARTY_FILL.I; darkText = false; }
          else if (pr?.contest === "split") { fill = SPLIT_FILL; darkText = false; }
        } else if (mode === "seats") {
          const parties = new Set(d.incumbents.map((i) => i.party));
          if (parties.size === 1) { fill = PARTY_FILL[[...parties][0]] ?? NO_DATA; darkText = false; }
          else if (parties.size > 1) { fill = SPLIT_FILL; darkText = false; }
        } else if (mode === "president") {
          const m = d.presCurrent["2024"]?.margin ?? null;
          if (m != null) { fill = getRaceColor(m); darkText = Math.abs(m) < 10; }
        } else if (mode === "tpl") {
          if (d.tpl != null) { fill = getRaceColor(d.tpl); darkText = Math.abs(d.tpl) < 10; }
        } else {
          // The race held under this district number in the chosen year, on that year's lines.
          const r = d.results.find((x) => x.year === activeYear);
          const m = r ? resultMargin(r) : null;
          const held = noCountWinner(r);
          if (held) { fill = PARTY_FILL[held]; darkText = false; }
          else if (m != null) { fill = getRaceColor(m); darkText = Math.abs(m) < 10; }
        }
        const inc = d.incumbents.map((i) => `${i.name} (${i.party})`).join(", ") || "vacant";
        const p = d.presCurrent["2024"]?.margin ?? null;
        const c = contest2026(d.candidates2026, d.incumbents);
        return {
          key: d.key,
          fill,
          darkText,
          dimmed: !passes(d),
          flip: fill !== NO_DATA && (mode === "projection" ? !!projectedFlip(d) : mode === "election" ? !!d.result2026?.flip : false),
          tip: boxTip(d, mode, activeYear, electionYear),
          title: `${d.label} · ${inc}${p != null ? ` · 2024 pres ${p > 0 ? "R" : "D"}+${Math.abs(p).toFixed(1)}` : ""}${c ? ` · ${electionYear}: ${c.label}` : isUp(d) ? ` · up in ${electionYear}` : ""}`,
        };
      }),
    [districts, mode, passes, isUp, electionYear, activeYear],
  );
  // The sorted strip: one square per seat, ordered D to R by the color mode's own measure.
  // Projection: margin, with an unopposed seat past every contested one and a seat not on the
  // ballot its sitting member's (faded, between the two), most D to most R by its 2024 margin.
  // Seat party: each member's own party, the district's 2024 margin within it. Others: the margin.
  // Seats with nothing to sort by go last; ties keep district order.
  const seatBoxes: SeatBox[] = useMemo(() => {
    const out: (SeatBox & { score: number; order: number })[] = [];
    const sign = (party: string) => (party === "D" ? -1 : party === "R" ? 1 : 0);
    districts.forEach((d, di) => {
      const box = boxes[di];
      const total = d.seats ?? Math.max(d.incumbents.length, 1);
      const short = shortDistrictName(chamber, d.key).replace(/^[HS]D /, "");
      const label = /^(\d{1,3}[A-Za-z]?|[A-Z]{1,2})$/.test(short) ? short : null;
      const pres = d.presCurrent["2024"]?.margin ?? 0;
      const pr = d.projection;
      const res = d.result2026;
      const won = mode === "election" && res ? seatParties(res) : [];
      const shade = mode === "election" ? electionShade(res) : null;
      const up = mode === "election" ? Math.min(res?.seats ?? 0, total)
        : mode !== "projection" || !pr || pr.contest === "not-up" ? (mode === "projection" ? 0 : total) : Math.min(pr.seats, total);
      // Members whose seats were not on the 2026 ballot (West Virginia's staggered pairs name which).
      const notUp = d.incumbents.filter((x) => (x.nextElection ?? d.nextElection) !== electionYear);
      const holdovers = notUp.length === total - up ? notUp : d.incumbents;
      for (let i = 0; i < total; i++) {
        let fill = box.fill, darkText = box.darkText, flip = box.flip, score = NaN;
        if (mode === "election") {
          if (i < up && shade) {
            // A split district shows each seat in its winner's colour; otherwise the district's shade.
            if (shade.kind === "split") { const p = won[i]; fill = p ? PARTY_FILL[p] : NO_DATA; darkText = !p; score = p === "D" ? -200 : p === "R" ? 200 : p ? 0 : NaN; flip = false; }
            else score = shade.score;
          } else {
            const inc = holdovers[i - up];
            fill = inc ? HOLDOVER_FILL[inc.party] ?? NO_DATA : NO_DATA;
            darkText = !inc;
            flip = false;
            if (inc) score = sign(inc.party) * 150 + pres * 0.4;
          }
        } else if (mode === "projection") {
          if (i < up && pr) {
            if ((pr.contest === "contested" || pr.contest === "independent") && pr.margin != null) score = pr.contest === "independent" && (pr.pI ?? 0) >= 0.5 ? 0 : pr.margin;
            else if (pr.contest === "uncontested-D") score = -200;
            else if (pr.contest === "uncontested-R") score = 200;
            else if (pr.contest === "split" || pr.contest === "other") score = 0;
          } else {
            const inc = d.incumbents[i - up];
            fill = inc ? HOLDOVER_FILL[inc.party] ?? NO_DATA : NO_DATA;
            darkText = !inc;
            flip = false;
            if (inc) score = sign(inc.party) * 150 + pres * 0.4;
          }
        } else if (mode === "seats") {
          const inc = d.incumbents[i];
          fill = inc ? PARTY_FILL[inc.party] ?? NO_DATA : NO_DATA;
          darkText = !inc;
          if (inc) score = sign(inc.party) * 100 + pres / 2;
        } else if (mode === "president") {
          score = d.presCurrent["2024"]?.margin ?? NaN;
        } else if (mode === "tpl") {
          score = d.tpl ?? NaN;
        } else {
          const r = d.results.find((x) => x.year === activeYear);
          const m = r ? resultMargin(r) : null;
          const held = noCountWinner(r);
          if (held) score = held === "R" ? 200 : held === "D" ? -200 : 0;
          else if (m != null) score = m;
        }
        out.push({ ...box, id: `${d.key}#${i}`, label, fill, darkText, flip, score, order: di * 100 + i });
      }
    });
    out.sort((a, b) => (Number.isNaN(a.score) ? 1 : 0) - (Number.isNaN(b.score) ? 1 : 0) || (Number.isNaN(a.score) ? 0 : a.score - b.score) || a.order - b.order);
    return out;
  }, [districts, boxes, mode, chamber, activeYear, electionYear]);
  const sorted = boxOrder === "sorted";

  // The grid's own colours beyond the margin scale the map legend already shows, listed only when
  // some box in this view uses them.
  const boxLegend = useMemo(() => {
    const shownBoxes: BoxItem[] = sorted ? seatBoxes : boxes;
    const used = new Set(shownBoxes.map((b) => b.fill));
    const out: { label: string; bg: string }[] = [];
    // A party-coloured category as one entry per party in use, the party named ("D · Unopposed"),
    // so the key never rests on telling blue from red.
    const pair = (label: string, fills: Record<string, string>, inUse: Set<string>) => {
      for (const p of ["D", "R"]) if (inUse.has(fills[p])) out.push({ label: `${p} · ${label}`, bg: fills[p] });
      // A muted independent holdover shares one fill with "other"; only the holdover set has it.
      if (fills === HOLDOVER_FILL && inUse.has(fills.I)) out.push({ label: `I · ${label}`, bg: fills.I });
    };
    if (mode === "election") {
      pair("One major party or no count", PARTY_FILL, used);
      if (used.has(PARTY_FILL.I)) out.push({ label: "Independent", bg: PARTY_FILL.I });
      if (used.has(SPLIT_FILL)) out.push({ label: "Split between parties", bg: SPLIT_FILL });
      if (shownBoxes.some((b) => b.flip)) out.push(FLIPPED_LEGEND);
      pair(`Not up in ${electionYear}`, HOLDOVER_FILL, used);
      if (used.has(NO_DATA)) out.push({ label: "No result", bg: NO_DATA });
    } else if (mode === "projection") {
      pair("Unopposed", PARTY_FILL, used);
      if (used.has(PARTY_FILL.I)) out.push({ label: "Independent favored", bg: PARTY_FILL.I });
      if (used.has(SPLIT_FILL)) out.push({ label: "Split by the field", bg: SPLIT_FILL });
      if (shownBoxes.some((b) => b.flip)) out.push(FLIP_LEGEND);
      pair(`Not up in ${electionYear}`, HOLDOVER_FILL, used);
      if (used.has(NO_DATA)) out.push({ label: "No projection", bg: NO_DATA });
    } else if (mode === "seats") {
      if (used.has(PARTY_FILL.D)) out.push({ label: "Democrat", bg: PARTY_FILL.D });
      if (used.has(PARTY_FILL.R)) out.push({ label: "Republican", bg: PARTY_FILL.R });
      if (used.has(PARTY_FILL.I)) out.push({ label: "Independent", bg: PARTY_FILL.I });
      if (used.has(SPLIT_FILL)) out.push({ label: "Both parties", bg: SPLIT_FILL });
      if (used.has(NO_DATA)) out.push({ label: "Vacant", bg: NO_DATA });
    } else {
      if (mode === "results") pair("Unopposed, no count", PARTY_FILL, used);
      if (used.has(NO_DATA)) out.push({ label: mode === "results" ? "No result" : "No data", bg: NO_DATA });
    }
    return out;
  }, [boxes, seatBoxes, sorted, mode, electionYear]);
  // The districts the filters set aside, faded on the map as their boxes are; null when none are.
  const dimmedKeys = useMemo(() => {
    const keys = boxes.filter((b) => b.dimmed).map((b) => b.key);
    return keys.length ? new Set(keys) : null;
  }, [boxes]);
  const fills = useMemo(() => Object.fromEntries(boxes.filter((b) => b.fill !== NO_DATA).map((b) => [b.key, b.fill])), [boxes]);

  const shown = districts.filter(passes).length;
  const filteredRoster = useMemo(() => {
    if (!data) return roster;
    const ok = new Set(districts.filter(passes).map((d) => d.key));
    return roster.filter((d) => ok.has(d.number));
  }, [data, roster, districts, passes]);
  const mapMode: MapViewMode = mode === "projection" || mode === "election" || mode === "tpl" ? "seats" : mode;
  // The counter in the projection view: each district's seats go to its projected leader (the
  // map's colour), an uncontested seat to the only major party on the ballot, and seats not up
  // to their sitting member. Whole chamber, like the other counters.
  // In the results view: the winners (leaders where uncalled) of the seats up plus the members not up.
  const projectedSeats = useMemo((): ProjectedSeats | null => {
    if (mode === "projection") return projectedSeatWinners(districts);
    const s = mode === "election" ? data?.results2026?.seats : null;
    return s ? { D: s.dem, R: s.rep, I: s.oth, O: 0, none: s.none } : null;
  }, [mode, districts, data]);
  const customShading = useMemo(() => {
    if (mode === "election") {
      const fill: Record<string, string> = {};
      const tip: Record<string, { label: string; value: string; color?: string; party?: string }[]> = {};
      const flipColors: string[] = [];
      // The margin sits top right of the hover card, as on the other result cards.
      const headline: Record<string, { value: string; color?: string }> = {};
      for (const d of districts) {
        const res = d.result2026;
        if (!res) { tip[d.key] = [{ label: "Not on the ballot", value: d.nextElection ? `next ${d.nextElection}` : "" }]; continue; }
        const sh = electionShade(res);
        const lines: { label: string; value: string; color?: string; party?: string }[] = [];
        // The leading candidates, up to four, then the margin or the seats.
        for (const r of res.races) for (const c of r.candidates.slice(0, Math.max(2, r.seats + 1))) {
          if (lines.length >= 4) break;
          lines.push({ label: `${c.name}${c.winner ? " ✓" : ""}`, value: c.pct != null ? `${c.pct.toFixed(1)}%` : c.party === "O" ? "I" : c.party, color: PARTY_TEXT[c.party], party: c.pct != null ? c.party : undefined });
        }
        if (sh.kind === "split") lines.push({ label: "Seats", value: `${res.winners.D} D · ${res.winners.R} R${res.winners.I ? ` · ${res.winners.I} I` : ""}` });
        else if (res.margin != null && res.dem > 0 && res.rep > 0) headline[d.key] = { value: fmtMargin(res.margin), color: res.margin === 0 ? undefined : marginColor(res.margin) };
        else if (res.total <= 0) lines.push({ label: "No count printed", value: "" });
        const counted = res.races.length === 1 ? res.races[0].counted : null;
        if (counted != null && counted > 0 && counted < 0.995) lines.push({ label: "Counted", value: `about ${Math.round(counted * 100)}%` });
        if (!res.called) lines.push({ label: "Not yet called", value: "" });
        if (sh.kind !== "none") fill[d.key] = sh.fill;
        if (res.flip && fill[d.key]) {
          flipColors.push(fill[d.key]);
          fill[d.key] = flipFill(fill[d.key]);
        }
        tip[d.key] = lines;
      }
      const legend = [...["Safe D", "Likely D", "Lean D", "Tilt D", "Tilt R", "Lean R", "Likely R", "Safe R"].map((label) => ({ label, bg: getRatingColors(label).bg })), FLIPPED_LEGEND];
      return { fill, tip, legend, flipColors, headline, hideLastElected: true, note: `${electionYear} results as counted: shaded by the winner's (or leader's) margin; solid party colour = one major party on the ballot or no count printed; stripes = the seat changed hands.` };
    }
    if (mode === "tpl") {
      const fill: Record<string, string> = {};
      const tip: Record<string, { label: string; value: string; color?: string; party?: string }[]> = {};
      const headline: Record<string, { value: string; color?: string }> = {};
      for (const d of districts) {
        if (d.tpl == null) { tip[d.key] = [{ label: "No TPL for this district", value: "" }]; continue; }
        fill[d.key] = getRaceColor(d.tpl);
        headline[d.key] = { value: fmtLean(d.tpl), color: marginColor(d.tpl) };
        const p = d.presCurrent["2024"]?.margin;
        tip[d.key] = [{ label: "District TPL", value: fmtLean(d.tpl), color: marginColor(d.tpl) }, ...(p != null ? [{ label: "2024 President", value: fmtMargin(p), color: marginColor(p) }] : [])];
      }
      const legend = ["Safe D", "Likely D", "Lean D", "Tilt D", "Tilt R", "Lean R", "Likely R", "Safe R"].map((label) => ({ label, bg: getRatingColors(label).bg }));
      return { fill, tip, legend, flipColors: [], headline, note: "District TPL: each district's partisan baseline from every race 2016–2026 on today's lines, with the national environment, incumbency and money taken out." };
    }
    if (mode !== "projection") return null;
    const fill: Record<string, string> = {};
    const tip: Record<string, { label: string; value: string; color?: string; party?: string }[]> = {};
    for (const d of districts) {
      const pr = d.projection;
      if (!pr || pr.contest === "not-up") { tip[d.key] = [{ label: "Not on the ballot", value: d.nextElection ? `next ${d.nextElection}` : "" }]; continue; }
      if (pr.contest === "contested" && pr.margin != null && pr.pD != null) {
        fill[d.key] = getRaceColor(pr.margin);
        tip[d.key] = [
          { label: "Projected margin", value: fmtMargin(pr.margin), color: pr.margin <= 0 ? "var(--party-dem)" : "var(--party-rep)" },
          { label: "Rating", value: pr.rating ?? "" },
          ...(d.candidates2026 ? [{ label: "Field", value: contest2026(d.candidates2026, d.incumbents)?.label ?? "" }] : []),
        ];
      } else if (pr.contest === "uncontested-D" || pr.contest === "uncontested-R") {
        const dem = pr.contest === "uncontested-D";
        fill[d.key] = dem ? PARTY_FILL.D : PARTY_FILL.R;
        tip[d.key] = [{ label: dem ? "No Republican running" : "No Democrat running", value: dem ? "D hold/gain" : "R hold/gain", color: dem ? "var(--party-dem)" : "var(--party-rep)" }, ...(pr.lean != null ? [{ label: "Lean", value: fmtMargin(pr.lean) }] : [])];
      } else if (pr.contest === "independent" && pr.indep && pr.pI != null && pr.margin != null) {
        const opp = pr.indep.slot === "D" ? "R" : "D";
        fill[d.key] = pr.pI >= 0.5 ? PARTY_FILL.I : getRaceColor(pr.margin);
        tip[d.key] = [
          { label: "Projected margin", value: fmtIndep(pr.indep.advantage, opp), color: pr.pI >= 0.5 ? "var(--party-ind)" : PARTY_TEXT[opp] },
          { label: `P(${pr.indep.name})`, value: `${Math.round(pr.pI * 100)}%` },
          ...(d.candidates2026 ? [{ label: "Field", value: contest2026(d.candidates2026, d.incumbents)?.label ?? "" }] : []),
        ];
      } else if (pr.contest === "other" && pr.pI === 1) {
        fill[d.key] = PARTY_FILL.I;
        tip[d.key] = [{ label: "No major party on the ballot", value: "Independent", color: "var(--party-ind)" }];
      } else if (pr.contest === "split" && pr.guaranteed) {
        fill[d.key] = SPLIT_FILL;
        tip[d.key] = [{ label: "Every seat decided by the field", value: `${pr.guaranteed.dem} D · ${pr.guaranteed.rep} R` }, ...(pr.lean != null ? [{ label: "Lean", value: fmtMargin(pr.lean) }] : [])];
      } else {
        tip[d.key] = [{ label: "No projection", value: pr.contest === "other" ? "no major-party field" : "no candidates listed" }];
      }
    }
    // Stripe the seats projected to change hands over their projected colour.
    const flipColors: string[] = [];
    for (const d of districts) {
      const flip = fill[d.key] ? projectedFlip(d) : null;
      if (!flip) continue;
      flipColors.push(fill[d.key]);
      fill[d.key] = flipFill(fill[d.key]);
      tip[d.key].push({ label: "Projected flip", value: `${flip.from} → ${flip.to}`, color: PARTY_TEXT[flip.to] });
    }
    const legend = [...["Safe D", "Likely D", "Lean D", "Tilt D", "Tilt R", "Lean R", "Likely R", "Safe R"].map((label) => ({ label, bg: getRatingColors(label).bg })), FLIP_LEGEND];
    return { fill, tip, legend, flipColors, note: `${electionYear} projection: lean on today's lines + national environment + incumbency; solid party colour = only one major party on the ballot; stripes = projected to change hands.` };
  }, [mode, districts, electionYear]);

  // ── District view navigation: ‹ › step through the filtered set when the district is in it ──
  const navList = useMemo(() => {
    const f = districts.filter(passes);
    return selected && f.some((d) => d.key === selected.key) ? f : districts;
  }, [districts, passes, selected]);
  const navIdx = selected ? navList.findIndex((d) => d.key === selected.key) : -1;
  const prev = navIdx > 0 ? navList[navIdx - 1] : null;
  const next = navIdx >= 0 && navIdx < navList.length - 1 ? navList[navIdx + 1] : null;
  const allKeys = useMemo(() => districts.map((d) => d.key), [districts]);

  // The table and history sit below the fold: they rise in once scrolled to.
  const { ref: lowerRef, vh: lowerVh } = useRevealOnce();

  const MODE_LABEL: Record<ColorMode, string> = { election: `${electionYear} results`, projection: `${electionYear} projection`, seats: "Seat party", president: "2024 President", tpl: "District TPL", results: "Past results" };
  // The district page's header takes these two apart, like a House race page: the selector at the
  // pill row's end (under the title on a phone), the locator map at the title line's right.
  const navBtn = "ix-press ix-rail-btn h-8 w-8 shrink-0 grid place-items-center rounded-full text-base disabled:opacity-30";
  const navSelector = (
    <div ref={navRef} className="flex items-center gap-2">
      <button type="button" className={navBtn} style={{ background: "var(--app-tab-bg)", color: "var(--app-text-primary)" }} disabled={!prev} onClick={() => prev && select(prev.key)} aria-label={prev ? `Previous: ${prev.label}` : "Previous district"}>‹</button>
      <select
        value={selected?.key ?? ""}
        onChange={(e) => select(e.target.value)}
        aria-label="Choose a district"
        className="min-w-0 flex-1 max-w-xs text-sm px-3 py-1.5 rounded-full"
        style={{ background: "var(--app-bg)", color: "var(--app-text-primary)", border: "1px solid var(--app-border)" }}
      >
        {/* Before the chamber's file lands, a district page loaded directly lists only itself. */}
        {(districts.length ? districts : selected ? [selected] : []).map((d) => (
          <option key={d.key} value={d.key}>
            {shortDistrictName(chamber, d.key)} · {d.incumbents.map((i) => `${i.name} (${i.party})`).join(", ") || "vacant"}
          </option>
        ))}
      </select>
      <button type="button" className={navBtn} style={{ background: "var(--app-tab-bg)", color: "var(--app-text-primary)" }} disabled={!next} onClick={() => next && select(next.key)} aria-label={next ? `Next: ${next.label}` : "Next district"}>›</button>
    </div>
  );
  const navMap = data && selected
    ? <LocatorMap abbr={abbr} chamber={chamber} keys={allKeys} selectedKey={selected.key} onSelect={select} fills={fills} />
    : null;

  return (
    <>
      {/* ── District view ── */}
      {inDistrict && (
        // Keyed on the district, so stepping to the next one plays its entrance again.
        <div key={selected?.key ?? "loading"} className="vh-tab-in">
          {selected && eras ? (
            <AtlasDistrictDetail abbr={abbr} chamber={chamber} district={selected} eras={eras} electionYear={electionYear} selector={navSelector} locatorMap={navMap} chamberLabel={chamberLabel} onBack={backToExplorer} stateName={stateName} precinctResults={precinctResults} termYears={calendar?.termYears ?? null} />
          ) : (
            <p className="text-sm" style={{ color: "var(--app-text-muted)" }}>{failed ? "The district data for this chamber could not be loaded." : "Loading district…"}</p>
          )}
        </div>
      )}

      {/* ── Explorer (kept mounted while a district is open) ── */}
      {/* Coming back from a district re-shows it, which replays the fade-in. */}
      <div className={inDistrict ? "hidden" : "vh-tab-in flex flex-col gap-8"}>
        {summary}

        <section>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pb-3 mb-3" style={{ borderBottom: "2px solid var(--app-text-primary)" }}>
            <h2 className="text-[11px] uppercase tracking-wider font-bold" style={{ color: "var(--app-text-muted)" }}>Districts</h2>
            <div className="flex flex-wrap items-center gap-1">
              <SlidingPills
                label="Color by"
                options={(Object.keys(MODE_LABEL) as ColorMode[]).filter((m) => (m !== "election" || hasElection) && (m !== "projection" || hasProjection) && (m !== "results" || electionYears.length > 0) && (m !== "tpl" || districts.some((d) => d.tpl != null))).map((m) => ({ key: m, label: MODE_LABEL[m] }))}
                value={mode}
                onChange={setMode}
              />
              {mode === "results" && electionYears.length > 0 && (
                // Same 24px height as the pills beside it, so opening "Past results" doesn't nudge the page.
                <span className="vh-tab-in relative inline-flex">
                  <select
                    value={activeYear ?? ""}
                    onChange={(e) => setResultsYear(Number(e.target.value))}
                    aria-label="Election year"
                    className="h-6 appearance-none text-xs leading-none pl-2.5 pr-6 py-0 rounded-full"
                    style={{ background: "var(--app-bg)", color: "var(--app-text-primary)", border: "1px solid var(--app-border)", fontWeight: 600 }}
                  >
                    {electionYears.map((y) => <option key={y} value={y}>{y}</option>)}
                  </select>
                  <svg aria-hidden viewBox="0 0 10 6" className="pointer-events-none absolute right-2 top-1/2 h-1.5 w-2.5 -translate-y-1/2" fill="none" stroke="currentColor" strokeWidth="1.4" style={{ color: "var(--app-text-muted)" }}><path d="M1 1l4 4 4-4" /></svg>
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-1" aria-label="Filter">
              {([["all", "All"], ["up", `Up in ${electionYear}`], ["competitive", "Competitive"], ["open", "Open seats"], ["unopposed", "Unopposed"]] as [Filter, string][]).filter(([f]) => (f !== "open" && f !== "unopposed") || data?.candidates2026Fetched).map(([f, label]) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={filter === f}
                  onClick={() => setFilter(f)}
                  className="ix-press text-xs px-2.5 py-1 rounded-full"
                  style={{ background: filter === f ? "var(--app-tab-bg)" : "transparent", color: "var(--app-text-muted)", border: "1px solid var(--app-border)", fontWeight: 600 }}
                >
                  {label}
                </button>
              ))}
            </div>
            <input
              id="atlas-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="District or legislator"
              className="text-xs px-2.5 py-1 rounded-full min-w-[180px]"
              style={{ background: "var(--app-bg)", color: "var(--app-text-primary)", border: "1px solid var(--app-border)" }}
            />
            <span className="ml-auto text-xs tabular-nums" style={{ color: "var(--app-text-very-muted)" }}>
              {data ? `${shown} of ${districts.length} districts` : loading ? "Loading…" : failed ? "Data unavailable" : ""}
            </span>
          </div>
          {/* Keyed on the view, so the tally fades over when the colours change. */}
          <div key={`${mode}-${mode === "results" ? activeYear : ""}-${results ? 1 : 0}`} className="vh-tab-in mb-4" style={{ minHeight: 22 }}>
            <DistrictCountBar districts={roster} pres2024={pres2024} results={results} viewMode={mapMode} projected={projectedSeats} noneLabel={mode === "election" ? "No result" : undefined} projectedMargin={mode === "election" ? data?.results2026?.raw.margin ?? null : null} />
          </div>

          {/* The map two-thirds, the seat boxes beside it. Where the boxes run longer than the map
              (big chambers), the map holds centered in the window while they scroll past. */}
          <div className="grid grid-cols-1 gap-x-8 gap-y-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <div ref={mapColRef} className="min-w-0 lg:sticky lg:self-start" style={{ top: `max(4.5rem, calc(50vh - ${mapColH / 2}px))` }}>
              <StateLegDistrictMap
                stateAbbr={abbr}
                stateName={stateName}
                chamber={chamber}
                isUnicameral={isUnicameral}
                mapInfo={mapInfo}
                boundaryUrl={boundaryUrl}
                boundaryNote={boundaryNote}
                districts={roster}
                pres2024={pres2024}
                results={results}
                resultsYear={mode === "results" ? activeYear : null}
                resultsSource={chamberResults?.source ?? null}
                resultsLoading={resultsLoading}
                viewMode={mapMode}
                custom={customShading}
                upcomingYear={electionYear}
                selectedKey={null}
                onSelect={select}
                fitHeight={MAP_FIT}
                highlightKey={boxHover}
                dimmedKeys={dimmedKeys}
                hideFinePrint
              />
            </div>
            {/* The seat boxes beside the map: by default every seat ordered D to R, or one box
                per district in number order. */}
            <div className="min-w-0">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h3 className="text-[11px] uppercase tracking-wider font-bold" style={{ color: "var(--app-text-muted)" }}>Seats</h3>
                <SlidingPills label="Box order" options={[{ key: "sorted", label: "D → R" }, { key: "district", label: "District order" }]} value={boxOrder} onChange={setBoxOrder} />
              </div>
              <div key={boxOrder} className="vh-tab-in">
                {!data ? (
                  <div className="h-24 rounded" style={{ background: "var(--app-tab-bg)" }} />
                ) : sorted ? (
                  <SeatStrip items={seatBoxes} onSelect={select} onHover={setBoxHover} />
                ) : (
                  <DistrictBoxGrid chamber={chamber} items={boxes} selectedKey={null} onSelect={select} onHover={setBoxHover} />
                )}
              </div>
              <div className="mt-2"><BoxLegend items={boxLegend} /></div>
            </div>
          </div>
        </section>

        {/* Stacked, chamber history first: in the page's 4xl column the table needs the full width for its seven columns. */}
        <div ref={lowerRef} data-vh={lowerVh} className="grid gap-8 grid-cols-1">
          <section className="vh-in min-w-0">
            <div className="mb-2 pb-2" style={{ borderBottom: "2px solid var(--app-text-primary)" }}>
              <h2 className="text-[11px] uppercase tracking-wider font-bold" style={{ color: "var(--app-text-muted)" }}>Chamber history</h2>
            </div>
            {/* The state page's results rows, each a control that puts its year on the map. */}
            <StateLegCompositionBox
              layout="rows"
              houseEntries={houseEntries}
              senateEntries={senateEntries}
              isUnicameral={isUnicameral}
              chamber={chamber}
              majorityInfo={mapInfo}
              activeYear={mode === "results" ? activeYear : null}
              selectableYears={electionYears}
              onSelectYear={selectYear}
              upcoming={upcoming}
              upcomingActive={filter === "up"}
              onSelectUpcoming={() => setFilter((f) => (f === "up" ? "all" : "up"))}
              seatsUpByYear={seatsUpByYear}
              adjustedMargins={adjustedMargins}
            />
          </section>
          {/* No fixed height: the table runs the full length of its rows and the page scrolls. */}
          <section className="vh-in flex min-w-0 flex-col" style={{ animationDelay: "120ms" }}>
            <div className="mb-2 flex shrink-0 items-baseline justify-between gap-3 pb-2" style={{ borderBottom: "2px solid var(--app-text-primary)" }}>
              <h2 className="text-[11px] uppercase tracking-wider font-bold" style={{ color: "var(--app-text-muted)" }}>
                {mode === "results" ? `${activeYear} ${chamberLabel} Results` : `${chamberLabel} Districts`}
              </h2>
              <span className="shrink-0 text-xs" style={{ color: "var(--app-text-very-muted)" }}>
                {mode === "results" ? "all districts that year" : `${filteredRoster.length} district${filteredRoster.length !== 1 ? "s" : ""}`}
              </span>
            </div>
            <StateLegDistrictTable
              districts={filteredRoster}
              chamber={chamber}
              stateName={stateName}
              isUnicameral={isUnicameral}
              pres2024={pres2024}
              results={results as Record<string, StateLegDistrictResult> | null}
              resultsYear={activeYear}
              resultsLoading={resultsLoading}
              atlasHref={(key) => `${basePath}/${districtSlug(key)}`}
              onAtlasOpen={select}
              candidateHref={(name) => `/candidates/${candidateSlug(name)}-${abbr.toLowerCase()}`}
              viewMode={mapMode}
              selectedKey={null}
              onSelect={select}
              first={20}
            />
          </section>
        </div>
      </div>
    </>
  );
}
