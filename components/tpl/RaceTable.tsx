"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { lastName } from "@/lib/personName";
import { useTouchHover } from "@/lib/useTouchHover";
import type { FormulaKey } from "./TplModals";
import { fmt2, marginBg, marginColor, signed } from "./format";
import type { TplRace } from "./types";
import { ArrowOut, CandidateLink, TD, TD_R, TH, TH_R, VERY_MUTED } from "./ui";

// The per-race table under a matrix. One row per race with the two nominees,
// the strips, the neutralized margin (before the year's environment is removed: that comes off
// once, on the year's total in the result table) and the aggregation weight. Clicking a row opens its step-by-step calculation; the
// links inside a row go where they say. Phones keep only Race, Raw, NM and WT.

// Nominees show by surname (full name on hover). Race and nominee cells wrap; the numbers stay on one line. From sm up the table is
// fixed-layout with set column widths, so columns don't shift with name lengths.
const TD_WRAP = TD.replace("whitespace-nowrap", "whitespace-normal");

export function RaceTable({ races, state, variant, showYear, onRow, onFormula, emptyText = "No races match.", nomineeHeads = ["Winner", "Runner-up"] }: {
  races: TplRace[];
  /** The state these races are in, for the candidate links (two candidates can share a name). */
  state?: string;
  variant: "state" | "district";
  showYear: boolean;
  onRow: (race: TplRace) => void;
  onFormula: (k: FormulaKey) => void;
  emptyText?: string;
  /** Headings of the two nominee columns. A county page's rows are ordered by who carried the county, not who won the race. */
  nomineeHeads?: [string, string];
}) {
  const strip = (label: string, k: FormulaKey, title: string) => (
    <th className={`${TH_R} hidden sm:table-cell sm:w-[3.75rem]`} style={{ color: "var(--app-text-muted)" }}>
      <button type="button" onClick={() => onFormula(k)} className="hover:underline" title={title}>{label} <ArrowOut /></button>
    </th>
  );
  const stop = (e: React.MouseEvent) => e.stopPropagation();
  // Every row reserves the height of an imputed row's second line (number centered in it), so rows
  // are the same height in every view, with or without imputed races.
  // A finger gets the same row tint as the mouse (data-touch, styled with :hover in globals.css).
  useTouchHover();
  return (
    <div className="-mx-1 overflow-x-auto px-1">
      <table className="w-full border-collapse sm:min-w-[640px] sm:table-fixed text-xs">
        <thead>
          <tr style={{ borderBottom: "1px solid var(--app-border)", color: "var(--app-text-muted)" }}>
            <th className={`${TH} sm:w-[22%]`}>Race</th>
            <th className={`${TH} hidden sm:table-cell`}>{nomineeHeads[0]}</th>
            <th className={`${TH} hidden sm:table-cell`}>{nomineeHeads[1]}</th>
            <th className={`${TH_R} sm:w-[4.5rem]`}>Raw</th>
            {strip("IF", "IF", "Incumbency points")}
            {strip("FF", "FF", "Fundraising points")}
            {variant === "district" && strip("BS", "BS", "Boundary shift")}
            <th className={`${TH_R} sm:w-20`}><button type="button" onClick={() => onFormula("NM")} className="hover:underline" title="Neutralized margin">NM<span className="hidden sm:inline"> <ArrowOut /></span></button></th>
            <th className={`${TH_R} sm:w-12`}><button type="button" onClick={() => onFormula("WT")} className="hover:underline" title="Weight in aggregation: how it is set for each office">WT<span className="hidden sm:inline"> <ArrowOut /></span></button></th>
          </tr>
        </thead>
        <tbody>
          {races.length === 0 && (
            <tr><td colSpan={12} className="px-2 py-6 text-center" style={VERY_MUTED}>{emptyText}</td></tr>
          )}
          {races.map((r, i) => {
            const rWon = (r.rawMargin ?? 0) > 0;
            const winner = rWon ? { name: r.repCandidate, party: r.repParty ?? "R" } : { name: r.demCandidate, party: r.demParty ?? "D" };
            const loser = rWon ? { name: r.demCandidate, party: r.demParty ?? "D" } : { name: r.repCandidate, party: r.repParty ?? "R" };
            const label = r.raceType === "H" ? r.race.replace(/^House /, "")
              : r.race === "State Legislature (unopposed seats)" ? "Legislature Unopposed"
              : r.race === "State Legislature" ? "Legislature"
              : r.statewideRaces ? `Statewide offices (${r.statewideRaces.length})` : r.race;
            const href = r.pastHref ?? r.detailHref;
            const num = (v: number | null, cls = "") => <td className={`${TD_R} ${cls}`} style={{ color: v ? "var(--app-text-primary)" : "var(--app-text-very-muted)" }}>{v ? signed(v) : "—"}</td>;
            return (
              <tr key={`${r.raceType}-${r.year}-${r.race}-${i}`} onClick={() => onRow(r)} data-touch-hover className="tbl-tr cursor-pointer" style={{ borderBottom: "1px solid var(--app-border)" }}
                title="Open this race's step-by-step calculation">
                <td className={`${TD_WRAP} font-semibold`}>
                  {showYear && <span className="mr-1.5 font-normal" style={{ color: "var(--app-text-muted)" }}>{r.year}</span>}
                  {href ? <Link href={href} onClick={stop} className="underline decoration-dotted underline-offset-4 hover:decoration-solid" style={{ textDecorationColor: "var(--app-border)" }} title={r.pastHref ? "Full results for this election" : "Seat page"}>{label}</Link> : label}
                  {r.imputed && <span className="ml-1" style={VERY_MUTED} title="Imputed from the presidential baseline">⊘</span>}
                </td>
                <td className={`${TD_WRAP} hidden sm:table-cell`} onClick={stop}><CandidateLink name={winner.name} label={winner.name && lastName(winner.name)} state={state} party={winner.party} tint className="font-bold" /></td>
                <td className={`${TD_WRAP} hidden sm:table-cell`} onClick={stop}><CandidateLink name={loser.name} label={loser.name && lastName(loser.name)} state={state} party={loser.party} tint /></td>
                <td className={TD_R} style={{ color: marginColor(r.rawMargin) }}>
                  {r.imputed ? <>{fmt2(r.rawMargin)}<span className="block text-[10px]" style={VERY_MUTED} title={r.envCarry ? `Adjusted (imputed): the ${r.imputedSourceYear} presidential margin carried into ${r.year}'s environment` : "Adjusted (imputed)"}>⊘ {fmt2(r.adjustedMargin == null ? null : r.adjustedMargin + r.envCarry)}</span></>
                    : <span className="flex min-h-8 items-center justify-end">{fmt2(r.rawMargin)}</span>}
                </td>
                {num(r.incumbencyPts, "hidden sm:table-cell")}
                {num(r.FF_pts, "hidden sm:table-cell")}
                {variant === "district" && num(r.raceType === "H" ? r.BS_pts : null, "hidden sm:table-cell")}
                <td className={`${TD_R} font-bold`}><span className="rounded px-1.5 py-0.5" style={{ color: marginColor(r.preEnv), background: marginBg(r.preEnv) }}>{fmt2(r.preEnv)}</span></td>
                <td className={`${TD_R}`} style={{ color: "var(--app-text-muted)" }}>{r.aggWeight.toFixed(2)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function TableCaption({ children }: { children: ReactNode }) {
  return <div className="mt-2 max-w-4xl text-[11px] leading-relaxed" style={VERY_MUTED}>{children}</div>;
}
