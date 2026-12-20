"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import LineTabs from "@/components/LineTabs";
import PastElectionCountyMap, { bubbleColor, bubbleMaxNet, type CountyMapEntry } from "@/components/PastElectionCountyMap";
import { LedgerSectionHead } from "@/components/LedgerSectionHead";
import { loadStaticJson, useStaticJson } from "@/lib/useStaticJson";
import type { TopCounty, TopRace, TopSide, TopStatewideCounties, TopStatewideState } from "@/lib/topStatewide";

// /analysis/top-performance: one state at a time, its best statewide race for each party side by
// side (county map, candidates, votes, margin), with arrows to step through the 50 states.
// The state lives in the URL (?state=tx), so a state can be linked to and the arrows never
// navigate. The summaries arrive as props; a state's county results are fetched when it is shown
// and the two neighbours' are warmed up, so an arrow press finds them already there.

const countiesUrl = (abbr: string) => `/api/top-statewide/${abbr}`;
const SERIF = "var(--font-serif)";
const INT = new Intl.NumberFormat("en-US");
const fmtInt = (n: number | null) => (n == null ? "—" : INT.format(Math.round(n)));

// The ?state= value, read straight from the address bar: the server renders the first state and
// the browser moves to the linked one once it has hydrated.
const STATE_EVENT = "top-statewide-state";
const subscribe = (cb: () => void) => {
  window.addEventListener("popstate", cb);
  window.addEventListener(STATE_EVENT, cb);
  return () => { window.removeEventListener("popstate", cb); window.removeEventListener(STATE_EVENT, cb); };
};
const readState = () => new URLSearchParams(window.location.search).get("state")?.toUpperCase() ?? null;

type MapView = "results" | "bubbles";

// `bubbles`: each county also carries its net votes (Republican less Democrat), which the map draws as a circle.
function toEntries(rows: TopCounty[], bubbles: boolean): CountyMapEntry[] {
  return rows.map((c) => {
    const demPct = c.v ? (c.d / c.v) * 100 : 0, repPct = c.v ? (c.r / c.v) * 100 : 0;
    return {
      fips: c.f, name: c.n,
      result: {
        demVotes: c.d, repVotes: c.r, totalVotes: c.v, demPct, repPct, margin: repPct - demPct,
        ...(bubbles ? { net: c.r - c.d } : {}),
        ...(c.t && c.v ? { third: { ...c.t, pct: (c.t.votes / c.v) * 100 } } : {}),
      },
    };
  });
}

/** Runs from zero up to `target` when `run` is set (a state the reader stepped to); the first state shows its figure at once. */
function useCountUp(target: number, run: boolean, ms = 720): number {
  const [value, setValue] = useState(run ? 0 : target);
  useEffect(() => {
    if (!run || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      const id = requestAnimationFrame(() => setValue(target));
      return () => cancelAnimationFrame(id);
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      setValue(target * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, run, ms]);
  return value;
}

function Arrow({ dir, name, onClick }: { dir: "prev" | "next"; name: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-dir={dir}
      aria-label={`${dir === "prev" ? "Previous" : "Next"} state: ${name}`}
      className={`tp-arrow flex shrink-0 items-center gap-2 rounded-full py-2.5 text-[12px] font-bold uppercase tracking-wider ${dir === "prev" ? "pl-3 pr-3 sm:pr-4" : "pl-3 pr-3 sm:pl-4"}`}
      style={{ background: "var(--app-tab-bg)", color: "var(--app-text-muted)", border: "1px solid var(--app-border)" }}
    >
      {dir === "next" && <span className="hidden sm:inline">{name}</span>}
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {dir === "prev" ? <path d="M11 4 6 9l5 5" /> : <path d="m7 4 5 5-5 5" />}
      </svg>
      {dir === "prev" && <span className="hidden sm:inline">{name}</span>}
    </button>
  );
}

function CandidateRow({ c, party, winner, lead }: { c: TopSide; party: "D" | "R"; winner: boolean; lead: boolean }) {
  const color = party === "D" ? "var(--party-dem)" : "var(--party-rep)";
  return (
    <div className="grid items-center py-[10px]" style={{ gridTemplateColumns: "4px 52px minmax(0,1fr) auto", borderBottom: "1px solid var(--app-border)", opacity: lead ? 1 : 0.86 }}>
      <span className="h-11 rounded-sm" style={{ background: color }} />
      <div className="ml-1.5 h-14 w-[46px] overflow-hidden rounded" style={{ background: "var(--app-tab-bg)" }}>
        {c.photo
          ? <Image src={c.photo} alt={c.name} width={92} height={112} className="h-full w-full object-cover object-top" />
          : <Image src={`/candidates/placeholder-${party === "D" ? "democrat" : "republican"}.png`} alt={party === "D" ? "Democrat" : "Republican"} width={92} height={112} className="h-full w-full object-contain p-1" />}
      </div>
      <div className="ml-3 min-w-0">
        <div className="min-w-0 text-[16px] font-semibold leading-tight">
          {c.href ? <Link prefetch={false} href={c.href} className="hover:underline">{c.name}</Link> : c.name}
          {winner && (
            <span className="ml-2 inline-block whitespace-nowrap rounded px-1.5 py-0.5 align-[2px] text-[10.5px] font-bold uppercase leading-none tracking-wider" style={{ background: `color-mix(in srgb, ${color} 18%, transparent)`, color }}>Winner</span>
          )}
        </div>
        <div className="mt-0.5 text-[12.5px]" style={{ color: "var(--app-text-muted)" }}>
          {party === "D" ? "Democrat" : "Republican"}{c.incumbent ? " · Incumbent" : ""}
        </div>
      </div>
      <div className="ml-3 text-right">
        <div className="tabular-nums" style={{ fontFamily: SERIF, fontSize: lead ? "1.6rem" : "1.35rem", fontWeight: 700, lineHeight: 1.1, color }}>{c.pct.toFixed(1)}%</div>
        <div className="mt-0.5 text-[12.5px] tabular-nums" style={{ color: "var(--app-text-muted)" }}>{fmtInt(c.votes)}</div>
      </div>
    </div>
  );
}

function Panel({ side, race, state, counties, animate, bubbles }: {
  side: "D" | "R";
  race: TopRace;
  state: TopStatewideState;
  counties: CountyMapEntry[] | null;
  animate: boolean;
  bubbles: boolean;
}) {
  const shown = useCountUp(Math.abs(race.margin), animate);
  const leader = race.margin > 0 ? "R" : "D";
  const leaderColor = leader === "R" ? "var(--party-rep)" : "var(--party-dem)";
  const won = leader === side;
  const partyWord = side === "D" ? "Democratic" : "Republican";
  const rows: { c: TopSide; party: "D" | "R" }[] = side === "D"
    ? [{ c: race.dem, party: "D" }, { c: race.rep, party: "R" }]
    : [{ c: race.rep, party: "R" }, { c: race.dem, party: "D" }];
  const other = Math.max(0, 100 - race.dem.pct - race.rep.pct);

  return (
    <section aria-label={`Top ${partyWord} performance in ${state.name}`} className="min-w-0">
      <LedgerSectionHead label={`Top ${partyWord} performance`} right={<span className="text-xs" style={{ color: "var(--app-text-very-muted)" }}>{won ? "Widest win" : "Narrowest loss"}</span>} />

      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="text-[11px] font-bold uppercase tracking-wider tabular-nums" style={{ color: "var(--app-text-muted)" }}>
            {race.year}{race.tag ? ` · ${race.tag}` : ""}
          </div>
          <h3 className="mt-0.5" style={{ fontFamily: SERIF, fontSize: "clamp(1.25rem, 2.4vw, 1.6rem)", fontWeight: 700, lineHeight: 1.12, letterSpacing: "-0.01em", textWrap: "balance" }}>
            <Link href={race.href} prefetch={false} className="hover:underline">{race.title}</Link>
          </h3>
          <div className="mt-1 text-[12.5px]" style={{ color: "var(--app-text-very-muted)" }}>{race.dateLabel}</div>
        </div>
        <div className="shrink-0 text-right">
          <div className="tabular-nums" style={{ fontFamily: SERIF, fontSize: "clamp(2.1rem, 5vw, 3rem)", fontWeight: 700, lineHeight: 0.95, letterSpacing: "-0.02em", color: leaderColor }} aria-label={`${leader}+${Math.abs(race.margin).toFixed(1)}`}>
            {leader}+{shown.toFixed(1)}
          </div>
          {race.voteMargin != null && (
            <div className="mt-1 text-[12.5px] tabular-nums" style={{ color: "var(--app-text-muted)" }}>{fmtInt(Math.abs(race.voteMargin))} votes</div>
          )}
        </div>
      </div>

      {/* Democrat from the left, Republican from the right, everyone else in between; the tick is 50%. */}
      <div className="relative mt-3 flex h-2.5 overflow-hidden rounded-full" style={{ background: "var(--app-tab-bg)" }} aria-hidden="true">
        <div className="vh-bar-d h-full" style={{ width: `${race.dem.pct}%`, background: "var(--party-dem)" }} />
        <div className="h-full" style={{ width: `${other}%` }} />
        <div className="vh-bar-r h-full" style={{ width: `${race.rep.pct}%`, background: "var(--party-rep)" }} />
        <span className="absolute inset-y-0 left-1/2 w-px" style={{ background: "var(--app-bg)" }} />
      </div>

      <div className="mt-4">
        {race.counties === 0 ? (
          <div className="flex h-[300px] items-center justify-center text-sm" style={{ color: "var(--app-text-very-muted)" }}>No county results on file for this race.</div>
        ) : (
          <PastElectionCountyMap
            stateAbbr={state.abbr}
            stateName={state.name}
            counties={counties ?? []}
            demName={race.dem.name}
            repName={race.rep.name}
            height={300}
            fill
            pinTaps="phone"
            bubbles={bubbles}
          />
        )}
        {bubbles && counties && counties.length > 0 && (
          <div className="mt-1 text-center text-[10.5px] tabular-nums" style={{ color: "var(--app-text-very-muted)" }}>Largest circle: {fmtInt(bubbleMaxNet(counties))} votes</div>
        )}
      </div>

      <div className="mt-3" style={{ borderTop: "1px solid var(--app-border)" }}>
        {rows.map((r, i) => <CandidateRow key={r.party} c={r.c} party={r.party} winner={r.party === leader} lead={i === 0} />)}
      </div>
      <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-[12.5px] tabular-nums" style={{ color: "var(--app-text-muted)" }}>
        <span>
          {race.otherVotes != null && race.otherVotes > 0 ? <>Others {race.otherPct?.toFixed(1)}% · {fmtInt(race.otherVotes)}</> : <>No other votes counted</>}
          {race.totalVotes != null && <> · {fmtInt(race.totalVotes)} votes cast</>}
        </span>
        <Link href={race.href} prefetch={false} className="font-bold hover:underline" style={{ color: "var(--app-text-primary)" }}>Full results →</Link>
      </div>
    </section>
  );
}

export default function TopStatewideExplorer({ states }: { states: TopStatewideState[] }) {
  const fromUrl = useSyncExternalStore(subscribe, readState, () => null);
  const found = states.findIndex((s) => s.abbr === fromUrl);
  const index = found >= 0 ? found : 0;
  const state = states[index];
  const prev = states[(index - 1 + states.length) % states.length];
  const next = states[(index + 1) % states.length];
  // Which way the reader last moved: null until they do, so the first state appears without sliding.
  const [dir, setDir] = useState<"prev" | "next" | null>(null);

  const go = useCallback((abbr: string, d: "prev" | "next") => {
    setDir(d);
    const url = new URL(window.location.href);
    url.searchParams.set("state", abbr.toLowerCase());
    window.history.replaceState(window.history.state, "", url);
    window.dispatchEvent(new Event(STATE_EVENT));
  }, []);

  // ← and → step through the states, unless the reader is in a form control.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName))) return;
      if (e.key === "ArrowLeft") go(prev.abbr, "prev");
      else if (e.key === "ArrowRight") go(next.abbr, "next");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, prev.abbr, next.abbr]);

  // Warm up both neighbours: their county results and their map shapes.
  useEffect(() => {
    for (const s of [prev, next]) {
      loadStaticJson(countiesUrl(s.abbr)).catch(() => {});
      loadStaticJson(`/state-counties/${s.abbr}.json`).catch(() => {});
    }
  }, [prev, next]);

  const { data } = useStaticJson<TopStatewideCounties>(countiesUrl(state.abbr));
  // The maps' view, kept from state to state.
  const [view, setView] = useState<MapView>("results");
  const bubbles = view === "bubbles";
  const maps = useMemo(() => (data ? { dem: toEntries(data.dem, bubbles), rep: toEntries(data.rep, bubbles) } : null), [data, bubbles]);
  const slide = dir === "prev" ? "tp-prev" : dir === "next" ? "tp-next" : "";

  return (
    <div>
      <div className="flex items-center justify-between gap-3 pb-5 sm:gap-6">
        <Arrow dir="prev" name={prev.name} onClick={() => go(prev.abbr, "prev")} />
        <div className="min-w-0 text-center" aria-live="polite">
          <h2 key={state.abbr} className={dir ? "tp-name" : undefined} style={{ fontFamily: SERIF, fontSize: "clamp(2rem, 6vw, 3.5rem)", fontWeight: 700, lineHeight: 1, letterSpacing: "-0.02em", textWrap: "balance" }}>
            <Link href={`/states/${state.id}`} prefetch={false} className="hover:underline">{state.name}</Link>
          </h2>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-xs tabular-nums" style={{ color: "var(--app-text-very-muted)" }}>
            <span>{index + 1} of {states.length} · {state.races} races</span>
            <select
              value={state.abbr}
              onChange={(e) => go(e.target.value, states.findIndex((s) => s.abbr === e.target.value) < index ? "prev" : "next")}
              aria-label="State"
              className="rounded px-1.5 py-1 text-xs font-semibold"
              style={{ background: "var(--app-tab-bg)", color: "var(--app-text-primary)", border: "1px solid var(--app-border)" }}
            >
              {states.map((s) => <option key={s.abbr} value={s.abbr}>{s.name}</option>)}
            </select>
          </div>
        </div>
        <Arrow dir="next" name={next.name} onClick={() => go(next.abbr, "next")} />
      </div>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <LineTabs label="Map of counties" options={[["results", "Results"], ["bubbles", "Bubbles"]]} value={view} onChange={setView} />
        {bubbles && (
          <span className="flex items-center gap-1.5 text-[10.5px]" style={{ color: "var(--app-text-very-muted)" }}>
            <i className="block h-2.5 w-2.5 rounded-full" style={{ background: bubbleColor(-1, "D", "R"), opacity: 0.72 }} aria-hidden="true" />
            <b style={{ color: "var(--party-dem)" }}>D</b>
            <i className="ml-1 block h-2.5 w-2.5 rounded-full" style={{ background: bubbleColor(1, "D", "R"), opacity: 0.72 }} aria-hidden="true" />
            <b style={{ color: "var(--party-rep)" }}>R</b>
            <span className="ml-1">Circle area is each county&rsquo;s net vote lead.</span>
          </span>
        )}
      </div>

      {/* Keyed on the state, so both panels (and their maps) start fresh and slide in together. */}
      <div key={state.abbr} className={`grid gap-x-10 gap-y-12 overflow-x-clip md:grid-cols-2 ${slide}`}>
        <Panel side="D" race={state.dem} state={state} counties={maps?.dem ?? null} animate={dir != null} bubbles={bubbles} />
        <Panel side="R" race={state.rep} state={state} counties={maps?.rep ?? null} animate={dir != null} bubbles={bubbles} />
      </div>
    </div>
  );
}
