"use client";

import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import LineTabs from "@/components/LineTabs";
import PastElectionCountyMap, { DESKTOP_MAP_HEIGHT, bubbleColor, type CountyMapEntry, type CountyThird } from "@/components/PastElectionCountyMap";
import HouseDistrictCountyMap from "@/components/HouseDistrictCountyMap";
import { fmtLean, getRaceColor, getIndColor, leanColor } from "@/lib/colorScale";
import { startPendingNav } from "@/lib/navPending";
import { useDesktopPointer } from "@/lib/useDesktopPointer";

// The past-election page's county map with its three views, switched by the tabs under it:
//   Results  each county filled by its margin.
//   Bubbles  a circle per county over plain land, its area the county's net vote lead (as /enight's
//            Remaining view draws votes left).
//   Swing    each county's margin less its margin the last time THIS seat was up (not the last
//            presidential race), filled on the same rating scale.
// The tabs sit over the map. On the past-election pages, as on the site's other maps, desktop
// hovers a county for its card and a click opens the county's page; under the map is only the
// view's note. With `race` (the 2026 race pages) the map is full width at a set height; a desktop
// click there opens the county's page too (the map does it itself, via pinTaps "phone"). On a
// phone, in both layouts, a tap pins the hover card itself (components/maps/PinnedMapCard), with a
// link to the county.

type Party = "D" | "R" | "I";
type Side = { name: string; party: Party };
type View = "results" | "bubbles" | "swing";

export type PastMapCounty = {
  fips: string;
  name: string;
  result: { demVotes: number; repVotes: number; totalVotes: number; demPct: number; repPct: number; margin: number; third?: CountyThird; field?: CountyMapEntry["result"]["field"] };
  /** R-positive margin the last time this seat was up, in this county; null when not on file. */
  prevMargin: number | null;
};

type Props = {
  stateAbbr: string;
  stateName: string;
  dem: Side;
  rep: Side;
  counties: PastMapCounty[];
  /** The seat's previous election: the Swing view's baseline. Null leaves the view out. */
  previous: { year: number; isSpecial: boolean } | null;
  house: { piecesUrl: string; district: number; label: string; linesChanged: boolean } | null;
  /** Uncontested or same-party: no two-party margin to swing. */
  noSwing: boolean;
  areaSingular: string;
  areaPlural: string;
  /** The race-page layout: the line under the map (source, as-of) and the map's height. */
  race?: { footnote: ReactNode; height: number };
};

const SWATCH_MARGINS = [-20, -10, -3, -0.5, 0.5, 3, 10, 20];
const fmtInt = (n: number) => Math.round(n).toLocaleString("en-US");
// A county's own margin at ±100 is an uncontested race there: no swing to speak of.
const contested = (m: number | null): m is number => m != null && Math.abs(m) < 99.9;

export default function PastElectionMapPanel({ stateAbbr, stateName, dem, rep, counties, previous, house, noSwing, areaSingular, areaPlural, race }: Props) {
  const [view, setView] = useState<View>("results");
  // Desktop: a click opens the county's page. A phone pins the hover card on a tap instead.
  const desktop = useDesktopPointer();
  const router = useRouter();
  const openPage = useCallback((href: string) => { startPendingNav(href); router.push(href); }, [router]);

  const swingOf = (c: PastMapCounty) => (contested(c.result.margin) && contested(c.prevMargin) ? c.result.margin - c.prevMargin : null);
  const canSwing = !!previous && !noSwing && counties.some((c) => swingOf(c) != null);
  const shown: View = view === "swing" && !canSwing ? "results" : view;
  const prevLabel = previous ? `${previous.year}${previous.isSpecial ? " special" : ""}` : "";

  const entries = useMemo((): CountyMapEntry[] => counties.flatMap((c) => {
    if (shown === "swing") {
      const s = swingOf(c);
      if (s == null) return [];
      return [{ fips: c.fips, name: c.name, result: { ...c.result, margin: s, figure: { label: `Swing vs ${prevLabel}`, value: fmtLean(s), color: leanColor(s) } } }];
    }
    return [{ fips: c.fips, name: c.name, result: shown === "bubbles" ? { ...c.result, net: c.result.repVotes - c.result.demVotes } : c.result }];
  }), [counties, shown, prevLabel]);

  const maxNet = useMemo(() => Math.max(0, ...counties.map((c) => Math.abs(c.result.repVotes - c.result.demVotes))), [counties]);
  const muted = { color: "var(--app-text-muted)" };
  const veryMuted = { color: "var(--app-text-very-muted)" };

  const tabs: View[] = canSwing ? ["results", "bubbles", "swing"] : ["results", "bubbles"];
  const partyTextVar = (p: "D" | "R" | "I") => (p === "R" ? "var(--party-rep)" : p === "I" ? "var(--party-ind)" : "var(--party-dem)");
  // With the Independent scale beside it, the key's swatches narrow so the row still fits its column.
  const hasInd = dem.party === "I" || rep.party === "I" || counties.some((c) => c.result.third);
  const swatch = hasInd ? "w-2" : "w-3.5";
  const key = shown === "bubbles" ? (
    <span className="flex shrink-0 items-center gap-1.5 text-[10.5px] tabular-nums" style={muted}>
      <span className="flex items-center gap-1">
        <i className="block h-2 w-2 rounded-full" style={{ background: bubbleColor(-1, dem.party, rep.party), opacity: 0.72 }} aria-hidden="true" />
        <span className="font-bold" style={{ color: partyTextVar(dem.party) }}>{dem.party}</span>
        <i className="ml-1 block h-3 w-3 rounded-full" style={{ background: bubbleColor(1, dem.party, rep.party), opacity: 0.72 }} aria-hidden="true" />
        <span className="font-bold" style={{ color: partyTextVar(rep.party) }}>{rep.party}</span>
      </span>
      Largest {fmtInt(maxNet)}
    </span>
  ) : (
    <span className="flex shrink-0 items-center gap-1">
      <span className="text-[10px] font-bold leading-none" style={{ color: "var(--party-dem)" }}>D</span>
      <span className="flex items-center gap-px" aria-hidden="true">
        {SWATCH_MARGINS.map((m) => <i key={m} className={`block h-2 ${swatch}`} style={{ background: getRaceColor(m) }} />)}
      </span>
      <span className="text-[10px] font-bold leading-none" style={{ color: "var(--party-rep)" }}>R</span>
      {hasInd && (
        <>
          <span className="ml-1.5 flex items-center gap-px" aria-hidden="true">
            {[0.5, 3, 10, 20].map((m) => <i key={m} className={`block h-2 ${swatch}`} style={{ background: getIndColor(m) }} />)}
          </span>
          <span className="text-[10px] font-bold leading-none" style={{ color: "var(--party-ind)" }}>I</span>
        </>
      )}
    </span>
  );

  const note = shown === "bubbles"
    ? `Circle area is each ${areaSingular}'s net vote lead.`
    : shown === "swing"
      ? `Each ${areaSingular}'s margin minus its margin in ${prevLabel}, the last time this seat was up${house?.linesChanged ? " (on the old lines)" : ""}.`
      : "";

  // Over the map: the view tabs and the colour key. Under it: the view's note.
  const tabRow = (
    <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
      <LineTabs label={`Map of ${areaPlural}`} options={tabs.map((v) => [v, v === "results" ? "Results" : v === "bubbles" ? "Bubbles" : "Swing"])} value={shown} onChange={setView} />
      {key}
    </div>
  );
  const strip = (
    <div className={`md:mt-1 md:min-h-[17px]${note ? " mt-1.5 pt-2 md:pt-0" : ""}`}>
      {note && <p className="text-[11px]" style={veryMuted}>{note}</p>}
    </div>
  );

  if (race) {
    const raceCommon = { counties: entries, demName: dem.name, repName: rep.name, demParty: dem.party, repParty: rep.party, height: race.height, panelSize: "wide" as const, pinTaps: "phone" as const, bubbles: shown === "bubbles",
      caption: <div className="px-1">{note && <p className="mt-2 text-[11px]" style={veryMuted}>{note}</p>}{race.footnote}</div> };
    return (
      <div>
        {tabRow}
        {house ? (
          <HouseDistrictCountyMap {...raceCommon} stateContext piecesUrl={house.piecesUrl} district={house.district} districtLabel={house.label} stateAbbr={stateAbbr} />
        ) : (
          <PastElectionCountyMap {...raceCommon} stateAbbr={stateAbbr} stateName={stateName} />
        )}
      </div>
    );
  }

  const common = { counties: entries, demName: dem.name, repName: rep.name, demParty: dem.party, repParty: rep.party, height: DESKTOP_MAP_HEIGHT, caption: strip, panelSize: "small" as const, fill: true, bubbles: shown === "bubbles", panel: false, pinTaps: "phone" as const, onOpen: desktop ? openPage : undefined };
  return (
    <div>
      {tabRow}
      <div>
        {house ? (
          <HouseDistrictCountyMap {...common} piecesUrl={house.piecesUrl} district={house.district} districtLabel={house.label} stateAbbr={stateAbbr} />
        ) : (
          <PastElectionCountyMap {...common} stateAbbr={stateAbbr} stateName={stateName} />
        )}
      </div>
    </div>
  );
}
