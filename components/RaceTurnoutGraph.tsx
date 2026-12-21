"use client";

import TurnoutGraph, { fmtFull, kindOf } from "@/components/TurnoutGraph";
import type { RaceTurnoutYear } from "@/lib/raceTurnoutTypes";

/**
 * One race's turnout by year, on the Senate, governor, House and legislative-district pages: the votes
 * cast in that race at each election in the seat's history. A district's years are the elections held
 * under its number, so a redraw between two of them is not adjusted for (user, 2026-12-20). Draws
 * nothing when no year has a count.
 */
export default function RaceTurnoutGraph({ data, name }: { data: RaceTurnoutYear[]; name: string }) {
  if (!data.some((d) => d.votes != null)) return null;
  const perSeat = data.some((d) => d.seats);
  return (
    <>
      <TurnoutGraph
        data={data}
        name={name}
        tip={(d) => {
          // Against the last contested election of the same kind (presidential year, midterm, odd year), when it
          // is a like-for-like count: same lines, same number of seats, and neither or both a runoff.
          const p = d.votes == null || d.unopposed ? undefined
            : [...data].reverse().find((x) => x.year < d.year && kindOf(x.year) === kindOf(d.year) && x.votes != null && !x.unopposed && x.mapLabel === d.mapLabel && x.seats === d.seats && !x.runoff === !d.runoff);
          const notes = [d.unopposed && "Unopposed", d.runoff && "Runoff vote", d.mapLabel].filter(Boolean).join(" · ");
          return (
            <>
              <div className="mb-1 flex items-baseline justify-between gap-3 text-[11px] font-bold uppercase tracking-wider" style={{ color: "var(--app-text-muted)" }}>
                <span>{d.year}</span>
                <span className="font-semibold normal-case tracking-normal" style={{ color: "var(--app-text-very-muted)" }}>{d.race}</span>
              </div>
              <div className="flex items-baseline justify-between gap-3 tabular-nums">
                <span>{d.seats ? `Votes per seat (${d.seats} seats)` : "Votes cast"}</span>
                <b>{d.votes != null ? fmtFull(d.votes) : "No count"}</b>
              </div>
              {p?.votes != null && d.votes != null && (
                <div className="mt-1 text-[11px]" style={{ color: "var(--app-text-very-muted)" }}>{d.votes >= p.votes ? "+" : "−"}{(Math.abs(d.votes / p.votes - 1) * 100).toFixed(1)}% votes vs. {p.year}</div>
              )}
              {notes && <div className="mt-0.5 text-[11px]" style={{ color: "var(--app-text-very-muted)" }}>{notes}</div>}
            </>
          );
        }}
      />
      {perSeat && (
        <p className="mt-2 text-xs" style={{ color: "var(--app-text-very-muted)" }}>
          Where voters can pick a candidate for each of several seats, a column is the votes cast divided by the seats filled.
        </p>
      )}
    </>
  );
}
