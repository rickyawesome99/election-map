"use client";

// The District Finder: a search box, a street map and, once an address is looked up, a result
// section beside the map (below it on a phone) listing every office the address is represented in,
// who holds it, how its last election went, and the address's precinct with its results.
//
// Lookups go through /api/districts, which keeps the district datasets on the server. The precinct is
// found in the browser from the precinct tiles (lib/precinctLookup) and its results read from the
// same per-state files /precincts uses.

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { feature as topoFeature } from "topojson-client";
import type { Topology } from "topojson-specification";
import type { FeatureCollection } from "geojson";
import { useDarkMode } from "@/lib/useDarkMode";
import { fmtMargin, getRatingColors, marginColor } from "@/lib/colorScale";
import type { AddressLookup, DistrictsResponse, Seat, SeatElection, SeatHolder, SeatParty } from "@/app/api/districts/route";
import { GEOCODER_TIMEOUT_MS, NOMINATIM, fetchSuggestions, formatUSAddress, nominatimSearch, type NominatimAddress, type Suggestion } from "@/lib/geocode";
import { precinctAt } from "@/lib/precinctLookup";
import { OFFICES, OFFICE_LABEL, marginOf, type Office, type StateIndex, type StateResults } from "@/components/precincts/types";
import PrecinctTrend from "@/components/precincts/PrecinctTrend";
import PrecinctTurnout from "@/components/precincts/PrecinctTurnout";
import { EST_FLAG, ONE_PARTY_OPACITY, blendYear, districtHref, onePartyRace, turnoutPoint, type OnePartyData, type ShellSums, type TplWeights } from "@/components/precincts/shared";
import type { StateDemographics } from "@/components/precincts/types";
import CandidateLink from "@/components/CandidateLink";
import { LEG_MIN_ZOOM, PRECINCT_MIN_ZOOM, type FinderHighlight, type FinderLayer, type FinderView } from "@/components/DistrictFinderMap";

const DistrictFinderMap = dynamic(() => import("@/components/DistrictFinderMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center text-sm" style={{ color: "var(--app-text-muted)" }}>Loading map…</div>
  ),
});

// Typography shared with the precinct page's panel and the site's ledgers.
const LABEL = "text-[10px] font-semibold uppercase tracking-[0.06em]";
const KICKER = "text-[10.5px] font-bold uppercase tracking-[0.07em]";
const SERIF = { fontFamily: "var(--font-serif)", fontWeight: 700 } as const;
const partyColor = (p: SeatParty | null) => (p === "D" ? "var(--party-dem)" : p === "R" ? "var(--party-rep)" : "var(--party-ind)");
const partyWord = (p: SeatParty | null) => (p === "D" ? "Democrat" : p === "R" ? "Republican" : p === "I" ? "Independent" : p === "O" ? "Other party" : "");

const LAYERS: { key: FinderLayer; label: string; short: string }[] = [
  { key: "cd", label: "Congressional", short: "Congress" },
  { key: "senate", label: "State Senate", short: "St. Senate" },
  { key: "house", label: "State House", short: "St. House" },
  { key: "precinct", label: "Precincts", short: "Precincts" },
];
// How close the map goes to a looked-up point, by the lines showing: close enough to see the district whole-ish.
const ZOOM_FOR_LAYER: Record<FinderLayer, number> = { cd: 10, senate: 11, house: 12, precinct: 14 };
// A suggestion that is a place rather than an address: how far in to go, and what to call it.
const PLACE_KINDS: Record<string, { zoom: number; word: string }> = {
  state: { zoom: 6, word: "state" }, county: { zoom: 8.5, word: "county" }, city: { zoom: 10, word: "city" },
  district: { zoom: 11, word: "neighborhood" }, locality: { zoom: 11, word: "place" }, street: { zoom: 13, word: "street" },
};
const KIND_TAG: Record<string, string> = { house: "Address", street: "Street", city: "City", county: "County", state: "State", district: "Area", locality: "Area" };

function SectionHead({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 pb-1.5" style={{ borderBottom: "2px solid var(--app-text-primary)" }}>
      <h3 className="text-[11px] font-bold uppercase tracking-wider" style={{ color: "var(--app-text-muted)" }}>{children}</h3>
      {right && <span className="text-[11px]" style={{ color: "var(--app-text-very-muted)" }}>{right}</span>}
    </div>
  );
}

/** The race pages' photo frame: rounded, party-colored border, the party placeholder when there's no photo. */
function Photo({ name, party, photo, w }: { name: string; party: SeatParty | null; photo: string | null; w: number }) {
  const h = Math.round(w * 1.25);
  const placeholder = party === "D" ? "/candidates/placeholder-democrat.png" : party === "R" ? "/candidates/placeholder-republican.png" : null;
  return (
    <span className="block shrink-0 overflow-hidden" style={{ width: w, height: h, borderRadius: 8, border: `2px solid ${partyColor(party)}`, background: "var(--app-tab-bg)" }}>
      {photo ? (
        <Image src={photo} alt={name} width={w * 2} height={h * 2} className="h-full w-full object-cover object-top" />
      ) : placeholder ? (
        <Image src={placeholder} alt="" width={w * 2} height={h * 2} className="h-full w-full object-contain p-1 opacity-55" />
      ) : (
        <svg viewBox="0 0 64 80" className="h-full w-full" aria-hidden="true">
          <circle cx="32" cy="28" r="14" fill="var(--app-border)" />
          <ellipse cx="32" cy="76" rx="25" ry="18" fill="var(--app-border)" />
        </svg>
      )}
    </span>
  );
}

/** "R Hold" in plain party-colored text; "D Flip" as a filled pill, as on the state pages. */
function OutcomeTag({ party, flip }: { party: SeatParty; flip: boolean }) {
  const letter = party === "O" ? "Oth" : party;
  if (!flip) return <span className="text-xs font-semibold" style={{ color: partyColor(party) }}>{letter} Hold</span>;
  const { bg, text } = party === "D" || party === "R" ? getRatingColors(`Safe ${party}`) : { bg: "var(--party-ind)", text: "#fff" };
  return <span className="rounded-full px-2 py-0.5 text-xs font-semibold" style={{ background: bg, color: text }}>{letter} Flip</span>;
}

const surname = (name: string) => name.toLowerCase().replace(/[.,]/g, "").replace(/\s+(jr|sr|ii|iii|iv)$/, "").split(/\s+/).pop() ?? "";

/** One election for a seat: who ran, their shares, the margin and whether the seat changed party. */
function ElectionBlock({ e }: { e: SeatElection }) {
  const several = e.seats > 1;
  return (
    <div className="mt-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className={LABEL} style={{ color: "var(--app-text-muted)" }}>
          {e.year} election{e.note ? ` · ${e.note}` : ""}{several ? ` · ${e.seats} seats` : ""}{e.called ? "" : " · not yet called"}
        </span>
        <span className="flex shrink-0 items-baseline gap-2.5">
          {e.margin != null && e.party ? (
            <span className="tabular-nums" style={{ ...SERIF, fontSize: "1.15rem", lineHeight: 1, color: partyColor(e.party) }}>{e.party === "O" ? "Oth" : e.party}+{e.margin.toFixed(1)}</span>
          ) : e.unopposed ? (
            <span className="text-xs font-semibold" style={{ color: "var(--app-text-very-muted)" }}>Unopposed</span>
          ) : null}
          {e.called && e.flip != null && e.party && <OutcomeTag party={e.party} flip={e.flip} />}
        </span>
      </div>
      <div className="mt-2 grid gap-2">
        {e.candidates.map((c) => (
          <div key={`${c.name}-${c.party}`}>
            <div className="flex items-baseline justify-between gap-3 text-[13px] leading-tight">
              <span className="min-w-0 truncate">
                <span className="inline-block w-3.5 font-bold" style={{ color: "var(--app-text-primary)" }} aria-label={c.winner && e.called ? "winner" : undefined}>{c.winner && e.called ? "✓" : ""}</span>
                <span className="font-semibold" style={{ color: partyColor(c.party) }}>{c.name}</span>
                <span className="ml-1.5 text-[11px]" style={{ color: "var(--app-text-very-muted)" }}>{c.party === "O" ? "" : c.party}{c.incumbent ? `${c.party === "O" ? "" : " · "}incumbent` : ""}</span>
              </span>
              <span className="shrink-0 tabular-nums" style={{ color: "var(--app-text-primary)" }}>
                {c.votes != null && <span className="mr-2.5 hidden text-[11px] sm:inline" style={{ color: "var(--app-text-very-muted)" }}>{c.votes.toLocaleString()}</span>}
                <span className="font-semibold">{c.pct != null ? `${c.pct.toFixed(1)}%` : "—"}</span>
              </span>
            </div>
            <div className="ml-3.5 mt-1 h-[3px] overflow-hidden rounded-full" style={{ background: "var(--app-tab-bg)" }}>
              <div className="h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, c.pct ?? 0))}%`, background: partyColor(c.party) }} />
            </div>
          </div>
        ))}
      </div>
      {(e.total != null || (e.otherPct ?? 0) >= 0.05) && (
        <div className="ml-3.5 mt-1.5 text-[11px] tabular-nums" style={{ color: "var(--app-text-very-muted)" }}>
          {[e.total != null ? `${e.total.toLocaleString()} votes` : null, (e.otherPct ?? 0) >= 0.05 ? `others ${e.otherPct!.toFixed(1)}%` : null].filter(Boolean).join(" · ")}
        </div>
      )}
    </div>
  );
}

function Holder({ h, stateAbbr, link }: { h: SeatHolder; stateAbbr: string; link: boolean }) {
  const nameStyle = { ...SERIF, fontSize: "1.15rem", lineHeight: 1.15, color: partyColor(h.party) };
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Photo name={h.name} party={h.party} photo={h.photo} w={40} />
      <span className="min-w-0">
        {link ? (
          <CandidateLink name={h.name} state={stateAbbr} className="block truncate hover:underline" style={nameStyle}>{h.name}</CandidateLink>
        ) : (
          <span className="block truncate" style={nameStyle}>{h.name}</span>
        )}
        <span className="block text-xs" style={{ color: "var(--app-text-very-muted)" }}>{[partyWord(h.party), "incumbent"].filter(Boolean).join(" · ")}</span>
      </span>
    </div>
  );
}

const LAYER_FOR_OFFICE: Record<string, FinderLayer> = { "U.S. House": "cd", "State Senate": "senate", Legislature: "senate", "State House": "house" };

/** One office: its name and district, who holds it, and its latest election. */
function SeatBlock({ seat, stateAbbr, layer, onLayer }: { seat: Seat; stateAbbr: string; layer: FinderLayer; onLayer: (l: FinderLayer) => void }) {
  const mapLayer = seat.geoid ? LAYER_FOR_OFFICE[seat.office] : undefined;
  // The latest winner where they are not the sitting member: the seat has a new holder coming.
  const latest = seat.elections.length === 1 ? seat.elections[0] : null;
  const winner = latest?.called && latest.seats === 1 ? latest.candidates.find((c) => c.winner) : undefined;
  const newcomer = winner && seat.holders.length > 0 && !seat.holders.some((h) => surname(h.name) === surname(winner.name)) ? winner : null;
  return (
    <div className="py-4" style={{ borderBottom: "1px solid var(--app-border)" }}>
      <div className="flex items-baseline justify-between gap-3">
        <div className="min-w-0 leading-tight">
          {seat.href ? (
            <Link prefetch={false} href={seat.href} className="text-sm font-semibold hover:underline" style={{ color: "var(--app-text-primary)" }}>{seat.office}</Link>
          ) : (
            <span className="text-sm font-semibold" style={{ color: "var(--app-text-primary)" }}>{seat.office}</span>
          )}
          {seat.district && <span className="ml-2 text-sm tabular-nums" style={{ color: "var(--app-text-muted)" }}>{seat.district}</span>}
        </div>
        <div className="flex shrink-0 items-baseline gap-3 text-xs">
          {seat.nextElection != null && <span style={{ color: "var(--app-text-very-muted)" }}>Next election {seat.nextElection}</span>}
          {mapLayer && (
            <button
              type="button"
              onClick={() => onLayer(mapLayer)}
              aria-pressed={layer === mapLayer}
              className="font-semibold hover:underline"
              style={{ color: layer === mapLayer ? "var(--app-text-very-muted)" : "var(--app-text-primary)" }}
              title="Show this district's lines on the map"
            >
              {layer === mapLayer ? "On the map" : "Show on map"}
            </button>
          )}
        </div>
      </div>

      <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
        {seat.holders.length === 0 ? (
          <div className="text-sm italic" style={{ color: "var(--app-text-very-muted)" }}>Vacant</div>
        ) : (
          seat.holders.map((h) => <Holder key={h.name} h={h} stateAbbr={stateAbbr} link={seat.group === "federal" || seat.office === "Governor"} />)
        )}
      </div>
      {newcomer && (
        <div className="mt-2 text-xs" style={{ color: "var(--app-text-muted)" }}>
          Elected in {latest!.year}: <b style={{ color: partyColor(newcomer.party) }}>{newcomer.name}</b>{newcomer.party === "D" || newcomer.party === "R" || newcomer.party === "I" ? ` (${newcomer.party})` : ""}
        </div>
      )}

      {seat.elections.map((e, i) => <ElectionBlock key={i} e={e} />)}

      {(seat.pres2024 != null || seat.href) && (
        <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs">
          {seat.pres2024 != null ? (
            <span style={{ color: "var(--app-text-muted)" }}>
              2024 president in this district: <b className="tabular-nums" style={{ color: marginColor(seat.pres2024) }}>{fmtMargin(seat.pres2024)}</b>
            </span>
          ) : <span />}
          {seat.href && (
            <Link prefetch={false} href={seat.href} className="font-bold hover:underline" style={{ color: "var(--app-text-primary)" }}>
              {seat.district && seat.group === "state" ? "View district" : "View race"} →
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

// ── Precinct ─────────────────────────────────────────────────────────────────
// The precinct page's own panel pieces (components/precincts): the year's race table, the blended
// trend and the turnout bars, fed by the same arithmetic (components/precincts/shared).

type PrecinctState =
  | { status: "idle" | "loading" | "none" | "error" }
  | {
      status: "ready"; abbr: string; pid: number; i: number; name: string; county: string;
      byYear: Record<number, StateResults>; pending: boolean;
      oneParty: OnePartyData | null;
      /** Residents 18 and over at the 2020 Census, for turnout as a share; null where not on file. */
      adults: number | null;
    };

const fetchJson = <T,>(url: string): Promise<T | null> => fetch(url).then((r) => (r.ok ? (r.json() as Promise<T>) : null)).catch(() => null);

// The statewide offices' statewide sums, which the one-party test reads where its file has no entry.
const STATEWIDE: Office[] = ["USS", "USSS", "GOV"];
function shellSums(abbr: string, byYear: Record<number, StateResults>): ShellSums {
  const years: ShellSums["years"] = {};
  for (const [y, res] of Object.entries(byYear)) {
    years[y] = {};
    for (const o of STATEWIDE) {
      const rows = res.offices[o];
      if (rows) years[y][o] = rows.reduce((sum, row) => (row ? { d: sum.d + row[0], r: sum.r + row[1] } : sum), { d: 0, r: 0 });
    }
  }
  return { abbr, years };
}

function SubHead({ children }: { children: React.ReactNode }) {
  return <div className={`${KICKER} pb-1`} style={{ color: "var(--app-text-muted)", borderBottom: "1px solid var(--app-border)" }}>{children}</div>;
}

function PrecinctSection({ precinct, stateName, stateAbbr, layer, onLayer, tplWeights }: { precinct: PrecinctState; stateName: string; stateAbbr: string; layer: FinderLayer; onLayer: (l: FinderLayer) => void; tplWeights: TplWeights }) {
  // The year the race table shows: the reader's pick from either chart, else the newest year the precinct voted in.
  const [picked, setPicked] = useState<{ pid: number; year: number } | null>(null);
  const ready = precinct.status === "ready" ? precinct : null;
  const shell = useMemo(() => (ready ? shellSums(ready.abbr, ready.byYear) : null), [ready]);
  const head = <SectionHead right="November 2024 precinct lines">Precinct</SectionHead>;
  if (!ready || !shell) {
    return (
      <div className="mt-8">
        {head}
        <p className="py-4 text-sm" style={{ color: "var(--app-text-muted)" }}>
          {precinct.status === "loading" ? "Finding the precinct…" : precinct.status === "error" ? "The precinct map could not be loaded. Try again in a moment." : "No precinct on file covers this point."}
        </p>
      </div>
    );
  }
  const { i, byYear } = ready;
  const voted = (y: number) => OFFICES.some((o) => marginOf(byYear[y].offices[o]?.[i]) !== null);
  const years = Object.keys(byYear).map(Number).filter(voted).sort((a, b) => a - b);
  const latest = years[years.length - 1];
  const year = picked && picked.pid === ready.pid && years.includes(picked.year) ? picked.year : latest;
  const pick = (y: number) => setPicked({ pid: ready.pid, year: y });
  const res = byYear[year];
  const trend = years.flatMap((y) => { const pt = blendYear(shell, byYear[y], i, y, ready.oneParty, tplWeights); return pt ? [pt] : []; });
  const turnout = years.flatMap((y) => { const pt = turnoutPoint(byYear[y], i, y); return pt ? [pt] : []; });
  // The headline is the latest presidential vote.
  const presYear = [...years].reverse().find((y) => marginOf(byYear[y].offices.PRES?.[i]) !== null);
  const presRow = presYear !== undefined ? byYear[presYear].offices.PRES?.[i] : undefined;
  const presMargin = marginOf(presRow);
  const anyEst = turnout.some((p) => p.est) || (res ? OFFICES.some((o) => (res.est?.[o]?.[i] ?? 0) > EST_FLAG && marginOf(res.offices[o]?.[i]) !== null) : false);
  return (
    <div className="mt-8">
      {head}
      <div className="flex items-start justify-between gap-3 pt-4">
        <div className="min-w-0">
          <div className={KICKER} style={{ color: "var(--app-text-primary)", overflowWrap: "anywhere" }}>{ready.name || `Precinct ${ready.pid}`}</div>
          <div className="mt-px text-[11px]" style={{ color: "var(--app-text-very-muted)" }}>{ready.county && ready.county !== stateName ? `${ready.county}, ` : ""}{stateName}</div>
        </div>
        <button
          type="button"
          onClick={() => onLayer("precinct")}
          aria-pressed={layer === "precinct"}
          className="shrink-0 text-xs font-semibold hover:underline"
          style={{ color: layer === "precinct" ? "var(--app-text-very-muted)" : "var(--app-text-primary)" }}
        >
          {layer === "precinct" ? "On the map" : "Show on map"}
        </button>
      </div>

      {presRow && presMargin !== null && (
        <div className="mt-3 flex items-end justify-between gap-3">
          <div>
            <div className="tabular-nums" style={{ ...SERIF, fontSize: 30, lineHeight: 1.05, color: marginColor(presMargin) }}>{fmtMargin(presMargin)}</div>
            <div className={`mt-0.5 ${LABEL}`} style={{ color: "var(--app-text-muted)" }}>President · {presYear}</div>
          </div>
          <div className="text-right">
            <div className="text-[13px] font-bold tabular-nums" style={{ color: "var(--app-text-primary)" }}>{(presRow[0] + presRow[1] + presRow[2]).toLocaleString()}</div>
            <div className={LABEL} style={{ color: "var(--app-text-muted)" }}>Votes</div>
          </div>
        </div>
      )}

      {res && (
        <div id="finder-precinct-races">
          <div className="mt-5"><SubHead>Every race here, {year}</SubHead></div>
          <table className="w-full tabular-nums" style={{ borderCollapse: "collapse" }}>
            <thead>
              <tr className={LABEL} style={{ color: "var(--app-text-muted)" }}>
                <th className="py-1.5 text-left font-semibold">Office</th>
                <th className="py-1.5 text-right font-semibold">Dem</th>
                <th className="py-1.5 text-right font-semibold">Rep</th>
                <th className="py-1.5 text-right font-semibold">Margin</th>
              </tr>
            </thead>
            <tbody>
              {OFFICES.map((o) => {
                const row = res.offices[o]?.[i];
                if (!row) return null;
                const m = marginOf(row);
                const district = res.districts[o]?.[i];
                const one = m === null ? null : onePartyRace(shell, res, o, i, year, ready.oneParty);
                const est = m !== null && (res.est?.[o]?.[i] ?? 0) > EST_FLAG;
                const href = district ? districtHref(ready.abbr, o, district, year) : null;
                const label = /^statewide$/i.test(district ?? "") ? undefined : district?.replace(/^0+(?=\d)/, "");
                return (
                  <tr key={o} style={{ borderTop: "1px solid var(--app-border)" }}>
                    <td className="py-1.5 pr-2 text-[13px]" style={{ color: "var(--app-text-primary)" }}>
                      <span className="font-semibold">{OFFICE_LABEL[o]}</span>
                      {label && (href ? (
                        <Link prefetch={false} href={href} title={`Go to ${OFFICE_LABEL[o]} district ${label}`} className="ml-1.5 text-[11px] underline decoration-dotted underline-offset-2 hover:decoration-solid" style={{ color: "var(--app-text-muted)" }}>{label}</Link>
                      ) : (
                        <span className="ml-1.5 text-[11px]" style={{ color: "var(--app-text-very-muted)" }}>{label}</span>
                      ))}
                    </td>
                    <td className="py-1.5 pl-1 text-right text-xs" style={{ color: "var(--party-dem)" }}>{m === null ? "" : row[0].toLocaleString()}</td>
                    <td className="py-1.5 pl-2 text-right text-xs" style={{ color: "var(--party-rep)" }}>{m === null ? "" : row[1].toLocaleString()}</td>
                    <td className="py-1.5 pl-2 text-right text-[13px] font-bold" title={one?.long ?? (est ? "Estimate: divided from different lines or a larger area." : undefined)} style={{ color: marginColor(m), whiteSpace: "nowrap" }}>
                      {m === null
                        ? <span className="text-[11px] font-normal" style={{ color: "var(--app-text-very-muted)" }}>no contest</span>
                        : <span style={{ opacity: one ? ONE_PARTY_OPACITY : undefined, fontStyle: est ? "italic" : undefined }}>{fmtMargin(m)}</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {trend.length > 1 && (
        <div id="finder-precinct-trend">
          <div className="mt-6"><SubHead>Trend</SubHead></div>
          <div className="mt-2"><PrecinctTrend points={trend} year={year} onPick={pick} /></div>
        </div>
      )}
      {turnout.length > 1 && (
        <div id="finder-precinct-turnout">
          <div className="mt-6"><SubHead>Turnout</SubHead></div>
          <div className="mt-2"><PrecinctTurnout points={turnout} year={year} onPick={pick} adults={ready.adults} /></div>
        </div>
      )}

      <p className="mt-3 text-[11.5px] leading-snug" style={{ color: "var(--app-text-muted)" }}>
        {ready.pending ? "Loading earlier years… " : ""}
        The precinct is found on the state&rsquo;s November 2024 precinct lines, and every year is shown on those lines. An address
        within a few yards of a precinct line can be placed on the wrong side of it, and precincts may have been redrawn since.
        {trend.length > 1 ? " The trend blends each year’s contested races; click a year on either chart to see its races above." : ""}
        {anyEst ? " A figure in italics is an estimate: that year’s votes were counted on different lines or for a larger area, and were divided among precincts." : ""}
      </p>
      <Link prefetch={false} href={`/precincts#${stateAbbr}`} className="mt-3 inline-block text-xs font-bold hover:underline" style={{ color: "var(--app-text-primary)" }}>
        Open {stateName} in the precinct map →
      </Link>
    </div>
  );
}

// ── Lookups ──────────────────────────────────────────────────────────────────

interface FinderResult {
  lat: number;
  lng: number;
  /** The address as matched; empty for a map click nothing could name. */
  address: string;
  /** Said under the address when the point is not the reader's exact address. */
  note: string | null;
  stateName: string | null;
  county: string | null;
  /** The legislative districts by name, for a state whose seats are not on file. */
  districtNames: string[];
  lookup: AddressLookup | null;
}

// Module-level caches so data is loaded at most once per page session
let statesGeoJSONCache: FeatureCollection | null = null;
let districtsGeoJSONCache: FeatureCollection | null = null;

async function loadStatesGeoJSON(): Promise<FeatureCollection> {
  if (statesGeoJSONCache) return statesGeoJSONCache;
  const topo = (await fetch("https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json").then((r) => r.json())) as Topology;
  const geo = topoFeature(topo, topo.objects["states"]) as unknown as FeatureCollection;
  statesGeoJSONCache = geo;
  return geo;
}

// congressional-districts-2026.json is TopoJSON (scripts/split-national-maps.mjs) — MapLibre's
// GeoJSON source only understands GeoJSON, so it's converted client-side instead of handed to
// MapLibre as a source URL directly.
async function loadDistrictsGeoJSON(): Promise<FeatureCollection> {
  if (districtsGeoJSONCache) return districtsGeoJSONCache;
  const topo = (await fetch("/congressional-districts-2026.json").then((r) => r.json())) as Topology;
  const geo = topoFeature(topo, topo.objects["congressional-districts-2026"]) as unknown as FeatureCollection;
  districtsGeoJSONCache = geo;
  return geo;
}

type Districts = Pick<FinderResult, "stateName" | "county" | "districtNames" | "lookup">;

function readResponse(data: DistrictsResponse): Districts {
  const geo = data.result?.geographies ?? {};
  const first = (match: (key: string) => boolean) => { const key = Object.keys(geo).find(match); return key ? geo[key]?.[0] ?? null : null; };
  const upper = first((k) => k.includes("Legislative Districts") && k.endsWith("- Upper"));
  const lower = first((k) => k.includes("Legislative Districts") && k.endsWith("- Lower"));
  return {
    stateName: geo["States"]?.[0]?.NAME ?? null,
    county: first((k) => k === "Counties")?.NAME ?? null,
    districtNames: [upper?.NAME, lower?.NAME].filter((n): n is string => !!n),
    lookup: data.lookup ?? null,
  };
}

async function lookupByCoordinates(lat: number, lng: number): Promise<Districts> {
  // Rounded to the precision the server caches at (about 11 m), so repeat lookups share one URL.
  const res = await fetch(`/api/districts?lat=${lat.toFixed(4)}&lng=${lng.toFixed(4)}`);
  if (!res.ok) throw new Error("District lookup failed");
  return readResponse((await res.json()) as DistrictsResponse);
}

/** The address shown for a clicked point. Cosmetic, so any failure is an empty string. */
async function reverseGeocode(lat: number, lng: number): Promise<string> {
  const params = new URLSearchParams({ format: "json", lat: String(lat), lon: String(lng) });
  try {
    const res = await fetch(`${NOMINATIM}/reverse?${params}`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(GEOCODER_TIMEOUT_MS),
    });
    if (!res.ok) return "";
    const data: { address?: NominatimAddress; display_name?: string } = await res.json();
    if (data.address) return formatUSAddress(data.address) || data.display_name?.replace(/, United States$/, "") || "";
    return data.display_name?.replace(/, United States$/, "") ?? "";
  } catch {
    return "";
  }
}

type Located = Omit<FinderResult, "note">;

/** The Census address geocoder behind /api/districts, which places a street address and returns
 *  its districts in one call. It knows street addresses only, not place names. null when it is
 *  unreachable or has no match. */
async function censusAddressSearch(address: string): Promise<Located | null> {
  try {
    const res = await fetch(`/api/districts?${new URLSearchParams({ address })}`);
    if (!res.ok) return null;
    const data = (await res.json()) as DistrictsResponse;
    if (!data.match) return null;
    return { lat: data.match.lat, lng: data.match.lng, address: data.match.matchedAddress, ...readResponse(data) };
  } catch {
    return null;
  }
}

async function nominatimAddressSearch(address: string): Promise<Located | null> {
  const found = await nominatimSearch(address);
  return found ? { lat: found.lat, lng: found.lng, address: found.matchedAddress, ...(await lookupByCoordinates(found.lat, found.lng)) } : null;
}

// Nominatim's usage policy requires results to be cached, so a repeated search costs it nothing.
const geocodeCache = new Map<string, Located>();

async function geocodeAddress(address: string): Promise<Located> {
  const key = address.toLowerCase().replace(/\s+/g, " ");
  const cached = geocodeCache.get(key);
  if (cached) return cached;
  // A query that opens with a house number goes to the Census first: it is the authority on US
  // street addresses, where Nominatim can land on a same-named street in another city. Anything
  // else (a city, a landmark) is Nominatim's to answer. Each is the other's fallback.
  const order = /^\d/.test(address) ? [censusAddressSearch, nominatimAddressSearch] : [nominatimAddressSearch, censusAddressSearch];
  const result = (await order[0](address)) ?? (await order[1](address));
  if (!result) throw new Error("Address not found. Try a more specific address including city and state.");
  geocodeCache.set(key, result);
  return result;
}

export default function DistrictFinder({ tplWeights }: { tplWeights: TplWeights }) {
  const darkMode = useDarkMode();

  const [address, setAddress] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<FinderResult | null>(null);
  const [pinPosition, setPinPosition] = useState<[number, number] | null>(null);
  const [flyTarget, setFlyTarget] = useState<{ lat: number; lng: number; zoom: number; nonce: number } | null>(null);
  const [statesGeoJSON, setStatesGeoJSON] = useState<FeatureCollection | null>(null);
  const [districtsGeoJSON, setDistrictsGeoJSON] = useState<FeatureCollection | null>(null);
  const [view, setView] = useState<FinderView>({ lat: 39.5, lng: -98.35, zoom: 4, moved: false });
  const [resetTrigger, setResetTrigger] = useState(0);
  const [layer, setLayer] = useState<FinderLayer>("cd");
  const [precinct, setPrecinct] = useState<PrecinctState>({ status: "idle" });

  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  // The text in the box was put there by a pick or a map click, not typed: no suggestions for it.
  const suppressSuggestionsRef = useRef(false);
  const suggestAbortRef = useRef<AbortController | null>(null);
  const searchWrapperRef = useRef<HTMLDivElement>(null);
  const layoutRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef(view);
  useEffect(() => { viewRef.current = view; }, [view]);
  const layerRef = useRef(layer);
  useEffect(() => { layerRef.current = layer; }, [layer]);
  const flyNonce = useRef(0);
  // Each lookup takes a number; an answer to an older one is dropped.
  const lookupSeq = useRef(0);

  useEffect(() => {
    loadStatesGeoJSON().then(setStatesGeoJSON).catch(() => {});
    loadDistrictsGeoJSON().then(setDistrictsGeoJSON).catch(() => {});
  }, []);

  // Suggestions as the reader types, biased toward where the map is looking.
  useEffect(() => {
    const text = address.trim();
    if (suppressSuggestionsRef.current) { suppressSuggestionsRef.current = false; return; }
    if (text.length < 3) { setSuggestions([]); return; }
    const controller = new AbortController();
    suggestAbortRef.current = controller;
    const timer = setTimeout(async () => {
      const results = await fetchSuggestions(text, controller.signal, viewRef.current).catch(() => null);
      // A request overtaken by more typing is dropped, not shown late.
      if (controller.signal.aborted || !results) return;
      setSuggestions(results);
      setActiveIndex(-1);
    }, 220);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [address]);

  // Close dropdown when clicking outside
  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (searchWrapperRef.current && !searchWrapperRef.current.contains(e.target as Node)) setShowSuggestions(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  /** Starts a lookup: clears the list, and hands back whether its answer is still the one wanted. */
  const begin = useCallback(() => {
    const seq = ++lookupSeq.current;
    suggestAbortRef.current?.abort();
    setSuggestions([]);
    setShowSuggestions(false);
    setActiveIndex(-1);
    setLoading(true);
    setError(null);
    return () => seq === lookupSeq.current;
  }, []);

  const show = useCallback((found: FinderResult, zoom?: number) => {
    setResult(found);
    setPinPosition([found.lat, found.lng]);
    if (zoom !== undefined) setFlyTarget({ lat: found.lat, lng: found.lng, zoom, nonce: ++flyNonce.current });
    if (found.address) { suppressSuggestionsRef.current = true; setAddress(found.address); }
    // On a phone the result section sits under the map: bring the map and its first rows into view.
    if (window.matchMedia("(max-width: 1023px)").matches) requestAnimationFrame(() => layoutRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }, []);

  const fail = useCallback((message: string) => {
    setError(message);
    setResult(null);
    setPinPosition(null);
  }, []);

  /** A picked suggestion is looked up at once: no second trip through a geocoder for what is already placed. */
  const pickSuggestion = useCallback(async (s: Suggestion) => {
    const current = begin();
    suppressSuggestionsRef.current = true;
    setAddress(s.shortName);
    try {
      const place = s.kind && s.kind !== "house" ? PLACE_KINDS[s.kind] ?? { zoom: 12, word: "place" } : null;
      // The reader's house number on a street OpenStreetMap knows: the Census places the house itself.
      const exact = s.approximate ? await censusAddressSearch(s.shortName) : null;
      if (!current()) return;
      const found: FinderResult = exact
        ? { ...exact, note: null }
        : {
            lat: s.lat, lng: s.lng, address: s.shortName, ...(await lookupByCoordinates(s.lat, s.lng)),
            note: s.approximate
              ? "This house number could not be placed, so these are the districts at the middle of the street."
              : place ? `A ${place.word}, not an address: these are the districts at its center point.` : null,
          };
      if (!current()) return;
      show(found, place ? place.zoom : ZOOM_FOR_LAYER[layerRef.current]);
    } catch (err) {
      if (current()) fail(err instanceof Error ? err.message : "Failed to find address");
    } finally {
      if (current()) setLoading(false);
    }
  }, [begin, show, fail]);

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    const open = showSuggestions && suggestions.length > 0;
    if (!open) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, suggestions.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, -1));
    } else if (e.key === "Escape") {
      setShowSuggestions(false);
      setActiveIndex(-1);
    } else if (e.key === "Enter" && activeIndex >= 0) {
      e.preventDefault();
      pickSuggestion(suggestions[activeIndex]);
    }
  }

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const text = address.trim();
    if (!text) return;
    const current = begin();
    try {
      const geocoded = await geocodeAddress(text);
      if (current()) show({ ...geocoded, note: null }, ZOOM_FOR_LAYER[layer]);
    } catch (err) {
      if (current()) fail(err instanceof Error ? err.message : "Failed to find address");
    } finally {
      if (current()) setLoading(false);
    }
  }

  const handleMapClick = useCallback(async (lat: number, lng: number) => {
    const current = begin();
    setPinPosition([lat, lng]); // place pin immediately for instant feedback
    try {
      const [districts, addr] = await Promise.all([lookupByCoordinates(lat, lng), reverseGeocode(lat, lng)]);
      // A click keeps the map where the reader put it.
      if (current()) show({ lat, lng, address: addr, note: addr ? "The nearest address to the point you clicked." : null, ...districts });
    } catch (err) {
      if (current()) fail(err instanceof Error ? err.message : "Location not found");
    } finally {
      if (current()) setLoading(false);
    }
  }, [begin, show, fail]);

  function handleReset() {
    lookupSeq.current++;
    setResetTrigger((n) => n + 1);
    setResult(null);
    setPinPosition(null);
    setFlyTarget(null);
    setAddress("");
    setSuggestions([]);
    setError(null);
    setLoading(false);
  }

  /** Switching the lines with an address on the map also moves in or out to suit them. */
  const chooseLayer = useCallback((next: FinderLayer) => {
    setLayer(next);
    if (pinPosition) setFlyTarget({ lat: pinPosition[0], lng: pinPosition[1], zoom: ZOOM_FOR_LAYER[next], nonce: ++flyNonce.current });
  }, [pinPosition]);

  const lookup = result?.lookup ?? null;
  const stateAbbr = lookup?.state?.abbr ?? null;

  // ── The precinct at the point, and its results: the latest year first, the rest behind it ──
  const precinctYears = lookup?.precinctYears;
  const lat = result?.lat, lng = result?.lng;
  useEffect(() => {
    if (!stateAbbr || lat === undefined || lng === undefined || !precinctYears?.length) { setPrecinct({ status: "idle" }); return; }
    let stale = false;
    setPrecinct({ status: "loading" });
    (async () => {
      try {
        const pid = await precinctAt(stateAbbr, lat, lng);
        if (stale) return;
        if (pid === null) { setPrecinct({ status: "none" }); return; }
        const years = precinctYears.slice().sort((a, b) => b - a);
        // The newest year leads: it is the one the race table opens on.
        const lead = years[0];
        const [index, first, oneParty] = await Promise.all([
          fetchJson<StateIndex>(`/precincts/index/${stateAbbr}.json`),
          fetchJson<StateResults>(`/precincts/results/${stateAbbr}/${lead}.json`),
          fetchJson<OnePartyData>("/precincts/one-party.json"),
        ]);
        if (stale) return;
        if (!first) { setPrecinct({ status: "error" }); return; }
        const i = pid - first.first_pid;
        const rest = years.filter((y) => y !== lead);
        const base = { status: "ready" as const, abbr: stateAbbr, pid, i, name: index?.names[i] ?? "", county: index ? index.counties[index.county[i]]?.[1] ?? "" : "", oneParty };
        setPrecinct({ ...base, byYear: { [lead]: first }, pending: rest.length > 0, adults: null });
        const [demo, ...others] = await Promise.all([
          fetchJson<StateDemographics>(`/precincts/demographics/${stateAbbr}.json`),
          ...rest.map((y) => fetchJson<StateResults>(`/precincts/results/${stateAbbr}/${y}.json`)),
        ]);
        if (stale) return;
        const byYear: Record<number, StateResults> = { [lead]: first };
        rest.forEach((y, n) => { const r = others[n] as StateResults | null; if (r) byYear[y] = r; });
        setPrecinct({ ...base, byYear, pending: false, adults: (demo as StateDemographics | null)?.cols.vap[i] ?? null });
      } catch {
        if (!stale) setPrecinct({ status: "error" });
      }
    })();
    return () => { stale = true; };
  }, [stateAbbr, lat, lng, precinctYears]);

  const precinctPid = precinct.status === "ready" ? precinct.pid : null;
  const highlight = useMemo<FinderHighlight>(() => {
    const seats = lookup?.seats ?? [];
    const geoids = (office: string[]) => seats.filter((s) => office.includes(s.office) && s.geoid).map((s) => s.geoid!);
    return { cd: geoids(["U.S. House"])[0] ?? null, senate: geoids(["State Senate", "Legislature"]), house: geoids(["State House"]), precinct: precinctPid };
  }, [lookup, precinctPid]);

  const federal = lookup?.seats.filter((s) => s.group === "federal") ?? [];
  const state = lookup?.seats.filter((s) => s.group === "state") ?? [];
  const listOpen = showSuggestions && suggestions.length > 0;

  // What the reader needs to do to see the chosen lines, when the map is too far out to draw them.
  const zoomHint = stateAbbr ? null
    : (layer === "senate" || layer === "house") && view.zoom < LEG_MIN_ZOOM ? `Zoom in or search an address to see ${layer === "senate" ? "state senate" : "state house"} lines`
    : layer === "precinct" && view.zoom < PRECINCT_MIN_ZOOM ? "Zoom in or search an address to see precinct lines"
    : null;

  // On a wide screen the map fills the view under the search bar, and with a result it shares that
  // row with the result section, which scrolls inside the same height. On a phone the map shrinks
  // above the result section and the page scrolls.
  const VIEW_H = "lg:h-[calc(100svh_-_9rem)] lg:min-h-[420px]";
  const mapBox = `${result ? "h-[44svh] min-h-[300px]" : "h-[min(68svh,720px)] min-h-[340px]"} ${VIEW_H}`;

  return (
    <div>
      <form onSubmit={handleSearch} className="flex max-w-2xl gap-2" role="search">
        <div ref={searchWrapperRef} className="relative min-w-0 flex-1">
          <input
            type="text"
            value={address}
            onChange={(e) => { setAddress(e.target.value); setShowSuggestions(true); }}
            onFocus={() => setShowSuggestions(true)}
            onKeyDown={handleKeyDown}
            placeholder="Enter any US address"
            aria-label="Address"
            role="combobox"
            aria-expanded={listOpen}
            aria-controls="finder-suggestions"
            aria-autocomplete="list"
            className="w-full px-3.5 py-1.5 outline-none"
            style={{
              background: "var(--app-panel)",
              border: `1px solid ${listOpen ? "var(--app-text-primary)" : "var(--app-border)"}`,
              borderRadius: listOpen ? "8px 8px 0 0" : 8,
              color: "var(--app-text-primary)",
              // 16px keeps iOS Safari from zooming the page when the box takes focus.
              fontSize: 16,
              fontFamily: "var(--font-serif)",
            }}
            autoComplete="off"
          />
          {listOpen && (
            <ul
              id="finder-suggestions"
              role="listbox"
              className="absolute left-0 right-0 top-full overflow-hidden"
              style={{ zIndex: 60, background: "var(--app-panel)", border: "1px solid var(--app-text-primary)", borderTop: "none", borderRadius: "0 0 8px 8px", boxShadow: "0 10px 24px -8px rgba(0,0,0,0.25)" }}
            >
              {suggestions.map((s, i) => (
                <li
                  key={`${s.shortName}-${i}`}
                  role="option"
                  aria-selected={i === activeIndex}
                  onMouseDown={(e) => { e.preventDefault(); pickSuggestion(s); }}
                  onMouseMove={() => { if (i !== activeIndex) setActiveIndex(i); }}
                  className="flex cursor-pointer items-baseline justify-between gap-3 px-3.5 py-2.5 text-sm"
                  style={{ background: i === activeIndex ? "var(--app-tab-bg)" : "transparent", color: "var(--app-text-primary)", borderTop: i > 0 ? "1px solid var(--app-border)" : "none" }}
                >
                  <span className="min-w-0 truncate">
                    {s.shortName}
                    {s.detail && <span className="ml-2 text-xs" style={{ color: "var(--app-text-very-muted)" }}>{s.detail}</span>}
                  </span>
                  <span className={`shrink-0 ${LABEL}`} style={{ color: "var(--app-text-very-muted)" }}>{KIND_TAG[s.kind ?? ""] ?? "Place"}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <button
          type="submit"
          disabled={loading}
          className="ix-press shrink-0 rounded-lg px-4 py-1.5 text-sm font-semibold sm:px-5"
          style={{ background: "var(--app-text-primary)", color: "var(--app-bg)", opacity: loading ? 0.65 : 1, cursor: loading ? "default" : "pointer" }}
        >
          {loading ? "Searching…" : "Search"}
        </button>
      </form>
      {error && <p className="mt-2 text-sm" role="alert" style={{ color: "var(--party-rep)" }}>{error}</p>}

      <div ref={layoutRef} className={`mt-3 scroll-mt-20 ${result ? "lg:grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-start lg:gap-8" : ""}`}>
        <div className={`relative overflow-hidden rounded-xl ${mapBox}`} style={{ border: "1px solid var(--app-border)" }}>
          <DistrictFinderMap
            darkMode={darkMode}
            pinPosition={pinPosition}
            flyTarget={flyTarget}
            statesGeoJSON={statesGeoJSON}
            districtsGeoJSON={districtsGeoJSON}
            layer={layer}
            stateAbbr={stateAbbr}
            highlight={highlight}
            resetTrigger={resetTrigger}
            onView={setView}
            onMapClick={handleMapClick}
          />

          {/* Which lines the map draws. Floats over the map, so it keeps the panel chrome. */}
          <div className="absolute left-2.5 top-2.5 max-w-[calc(100%-1.25rem)]" style={{ zIndex: 5 }}>
            <div role="group" aria-label="District lines on the map" className="flex overflow-hidden rounded-lg text-xs font-semibold" style={{ background: "var(--app-panel)", border: "1px solid var(--app-border)", boxShadow: "0 2px 8px rgba(0,0,0,0.16)" }}>
              {LAYERS.map((l, n) => (
                <button
                  key={l.key}
                  type="button"
                  onClick={() => chooseLayer(l.key)}
                  aria-pressed={layer === l.key}
                  className="whitespace-nowrap px-2.5 py-1.5 sm:px-3"
                  style={{ background: layer === l.key ? "var(--app-text-primary)" : "transparent", color: layer === l.key ? "var(--app-bg)" : "var(--app-text-primary)", borderLeft: n > 0 ? "1px solid var(--app-border)" : "none" }}
                >
                  <span className="sm:hidden">{l.short}</span><span className="hidden sm:inline">{l.label}</span>
                </button>
              ))}
            </div>
          </div>

          {(view.moved || !!result) && (
            <button
              type="button"
              onClick={handleReset}
              className="absolute left-2.5 top-[3.1rem] rounded-lg px-2.5 py-1.5 text-xs font-semibold"
              style={{ zIndex: 5, background: "var(--app-panel)", border: "1px solid var(--app-border)", color: "var(--app-text-muted)", boxShadow: "0 2px 8px rgba(0,0,0,0.16)" }}
              aria-label="Reset view"
            >
              Reset
            </button>
          )}

          {(zoomHint || (!pinPosition && !loading)) && (
            <div
              className="pointer-events-none absolute bottom-12 left-1/2 w-max max-w-[calc(100%-1.25rem)] -translate-x-1/2 rounded-lg px-4 py-2 text-center text-xs font-medium"
              style={{ zIndex: 5, background: "var(--app-panel)", border: "1px solid var(--app-border)", color: "var(--app-text-muted)", boxShadow: "0 2px 8px rgba(0,0,0,0.16)" }}
            >
              {zoomHint ?? "Search above or click the map to find districts"}
            </div>
          )}
        </div>

        {result && (
          <section className={`mt-6 min-w-0 lg:mt-0 lg:overflow-y-auto lg:overscroll-contain lg:pr-3 ${VIEW_H}`} style={{ scrollbarWidth: "thin" }} aria-label="Districts for this address" id="finder-result">
            <div className={KICKER} style={{ color: "var(--app-text-muted)" }}>Districts for</div>
            <h2 className="mt-1" style={{ ...SERIF, fontSize: "clamp(1.4rem, 2.6vw, 1.75rem)", lineHeight: 1.12, letterSpacing: "-0.01em", color: "var(--app-text-primary)", overflowWrap: "anywhere" }}>
              {result.address || "Dropped pin"}
            </h2>
            <div className="mt-1.5 text-sm" style={{ color: "var(--app-text-muted)" }}>
              {result.county && <>{result.county} · </>}
              {lookup?.state?.id ? (
                <Link prefetch={false} href={`/states/${lookup.state.id}`} className="font-semibold hover:underline" style={{ color: "var(--app-text-primary)" }}>{lookup.state.name}</Link>
              ) : (
                result.stateName ?? "Outside the fifty states"
              )}
              <span className="tabular-nums" style={{ color: "var(--app-text-very-muted)" }}> · {result.lat.toFixed(4)}, {result.lng.toFixed(4)}</span>
            </div>
            {result.note && <p className="mt-1.5 text-xs" style={{ color: "var(--app-text-very-muted)" }}>{result.note}</p>}

            {federal.length > 0 && (
              <div className="mt-6">
                <SectionHead right={`${federal.length} ${federal.length === 1 ? "seat" : "seats"}`}>Federal</SectionHead>
                {federal.map((s) => <SeatBlock key={s.key} seat={s} stateAbbr={stateAbbr!} layer={layer} onLayer={chooseLayer} />)}
              </div>
            )}
            {state.length > 0 && (
              <div className="mt-8">
                <SectionHead right={`${state.length} ${state.length === 1 ? "seat" : "seats"}`}>State</SectionHead>
                {state.map((s) => <SeatBlock key={s.key} seat={s} stateAbbr={stateAbbr!} layer={layer} onLayer={chooseLayer} />)}
              </div>
            )}
            {(!lookup || lookup.seats.length === 0) && (
              <p className="mt-6 text-sm" style={{ color: "var(--app-text-muted)" }}>
                {result.districtNames.length ? result.districtNames.join(" · ") : stateAbbr === "DC" ? "The District of Columbia has no voting seats in Congress and no state offices." : "No congressional or state legislative seats are on file for this point."}
              </p>
            )}
            {lookup?.state && precinct.status !== "idle" && (
              <PrecinctSection precinct={precinct} stateName={lookup.state.name} stateAbbr={lookup.state.abbr} layer={layer} onLayer={chooseLayer} tplWeights={tplWeights} />
            )}
          </section>
        )}
      </div>
    </div>
  );
}
