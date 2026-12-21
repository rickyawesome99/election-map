"use client";

import TurnoutGraph, { fmtFull, kindOf } from "@/components/TurnoutGraph";
import type { CountyTurnoutYear } from "@/lib/countyTurnoutTypes";

/**
 * A county's turnout by election year: the votes cast in each year's largest race; the hover card
 * adds it as a share of the county's citizen voting-age population.
 */

const RACE_WORD: Record<CountyTurnoutYear["race"], string> = {
  President: "President",
  Senate: "Senate",
  "Senate Special": "Senate special",
  Governor: "Governor",
  House: "U.S. House",
};

export default function CountyTurnoutGraph({ data, name }: { data: CountyTurnoutYear[]; name: string }) {
  return (
    <TurnoutGraph
      data={data}
      name={name}
      tip={(d) => (
        <>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-[11px] font-bold uppercase tracking-wider" style={{ color: "var(--app-text-muted)" }}>
            <span>{d.year}</span>
            <span className="font-semibold normal-case tracking-normal" style={{ color: "var(--app-text-very-muted)" }}>{RACE_WORD[d.race]}</span>
          </div>
          <div className="flex flex-col gap-0.5 tabular-nums">
            <div className="flex items-baseline justify-between gap-3"><span>Votes cast</span><b>{fmtFull(d.votes)}</b></div>
            <div className="flex items-baseline justify-between gap-3">
              <span>Turnout</span>
              <b>{d.rate != null ? `${d.rate.toFixed(1)}%` : "—"}</b>
            </div>
            {d.cvap != null && (
              <div className="flex items-baseline justify-between gap-3" style={{ color: "var(--app-text-muted)" }}><span>Eligible (CVAP)</span><span>{fmtFull(d.cvap)}</span></div>
            )}
          </div>
          {(() => {
            const p = [...data].reverse().find((x) => x.year < d.year && kindOf(x.year) === kindOf(d.year));
            if (!p) return null;
            return <div className="mt-1 text-[11px]" style={{ color: "var(--app-text-very-muted)" }}>{d.votes >= p.votes ? "+" : "−"}{(Math.abs(d.votes / p.votes - 1) * 100).toFixed(1)}% votes vs. {p.year}</div>;
          })()}
          {d.cvapRelease != null && d.cvapRelease !== d.year && (
            <div className="mt-0.5 text-[11px]" style={{ color: "var(--app-text-very-muted)" }}>CVAP from the {d.cvapRelease - 4}–{String(d.cvapRelease).slice(2)} ACS</div>
          )}
        </>
      )}
    />
  );
}
