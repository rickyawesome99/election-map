"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

// The filterable list on /specials. Rows arrive ready to print from the server page.
export type SpecialRow = {
  id: string;
  /** The race's page: its full past-election page, or a legislative district's Electoral History. */
  href: string;
  /** This list's summary page for the race (/specials/[id]): vacancy, first round, why it does or does not count toward TPL. */
  detailsHref: string;
  date: string;      // ISO
  dateLabel: string;
  office: string;    // key
  officeLabel: string;
  state: string;
  seat: string;
  winner: string;
  winnerParty: "D" | "R" | "O";
  result: string;    // "D+12.3", "Unopposed", "No count"
  isNew: boolean;
  tpl: "yes" | "unused" | "no";
  tplReason: string;
};

const PARTY_COLOR = { D: "var(--party-dem)", R: "var(--party-rep)", O: "var(--party-ind)" } as const;
const PAGE = 150;

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <label className="flex flex-col gap-1 text-[11px] font-bold uppercase tracking-wider" style={{ color: "var(--app-text-muted)" }}>
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-md px-2 py-1.5 text-sm font-normal normal-case tracking-normal"
        style={{ background: "var(--app-bg)", color: "var(--app-text-primary)", border: "1px solid var(--app-border)" }}
      >
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}

export default function SpecialsTable({ rows, offices, states, years }: { rows: SpecialRow[]; offices: [string, string][]; states: string[]; years: string[] }) {
  const [office, setOffice] = useState("all");
  const [state, setState] = useState("all");
  const [year, setYear] = useState("all");
  const [status, setStatus] = useState("all");
  const [tpl, setTpl] = useState("all");
  const [shown, setShown] = useState(PAGE);

  const filtered = useMemo(
    () => rows.filter((r) =>
      (office === "all" || r.office === office) &&
      (state === "all" || r.state === state) &&
      (year === "all" || r.date.startsWith(year)) &&
      (status === "all" || (status === "new") === r.isNew) &&
      (tpl === "all" || tpl === r.tpl)),
    [rows, office, state, year, status, tpl],
  );
  const reset = (fn: (v: string) => void) => (v: string) => { fn(v); setShown(PAGE); };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Select label="Office" value={office} onChange={reset(setOffice)} options={[["all", "All offices"], ...offices]} />
        <Select label="State" value={state} onChange={reset(setState)} options={[["all", "All states"], ...states.map((s) => [s, s] as [string, string])]} />
        <Select label="Year" value={year} onChange={reset(setYear)} options={[["all", "All years"], ...years.map((y) => [y, y] as [string, string])]} />
        <Select label="On the site" value={status} onChange={reset(setStatus)} options={[["all", "All"], ["new", "Added December 2026"], ["old", "Tracked before"]]} />
        <Select label="TPL" value={tpl} onChange={reset(setTpl)} options={[["all", "All"], ["yes", "Counts toward TPL"], ["unused", "Meets the rule, not used"], ["no", "Does not count"]]} />
        <span className="ml-auto pb-1.5 text-xs tabular-nums" style={{ color: "var(--app-text-very-muted)" }}>{filtered.length.toLocaleString()} of {rows.length.toLocaleString()}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm" style={{ borderCollapse: "collapse" }}>
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wider" style={{ color: "var(--app-text-muted)", borderBottom: "1px solid var(--app-border)" }}>
              <th className="py-2 pr-3 font-bold">Date</th>
              <th className="py-2 pr-3 font-bold">Office</th>
              <th className="py-2 pr-3 font-bold">Seat</th>
              <th className="py-2 pr-3 font-bold">Winner</th>
              <th className="py-2 pr-3 text-right font-bold">Result</th>
              <th className="py-2 pr-3 font-bold">TPL</th>
              <th className="py-2 font-bold">On the site</th>
            </tr>
          </thead>
          <tbody>
            {filtered.slice(0, shown).map((r) => (
              <tr key={r.id} style={{ borderBottom: "1px solid var(--app-border)" }}>
                <td className="whitespace-nowrap py-2 pr-3 tabular-nums" style={{ color: "var(--app-text-muted)" }}>
                  <Link prefetch={false} href={r.detailsHref} className="underline-offset-2 hover:underline" title="Summary: vacancy, first round, TPL">{r.dateLabel}</Link>
                </td>
                <td className="whitespace-nowrap py-2 pr-3">{r.officeLabel}</td>
                <td className="py-2 pr-3">
                  <Link prefetch={false} href={r.href} className="font-semibold underline-offset-2 hover:underline">{r.seat}</Link>
                </td>
                <td className="py-2 pr-3">
                  {r.winner || "—"}
                  {r.winner && <span className="ml-1 font-bold" style={{ color: PARTY_COLOR[r.winnerParty] }}>({r.winnerParty === "O" ? "I" : r.winnerParty})</span>}
                </td>
                <td className="whitespace-nowrap py-2 pr-3 text-right font-semibold tabular-nums" style={{ color: /^[DR]\+/.test(r.result) ? PARTY_COLOR[r.result[0] as "D" | "R"] : "var(--app-text-muted)" }}>{r.result}</td>
                <td className="py-2 pr-3 text-xs" title={r.tplReason} style={{ color: r.tpl === "yes" ? "var(--app-text-primary)" : "var(--app-text-very-muted)" }}>{r.tpl === "yes" ? "Counts" : r.tpl === "unused" ? "Meets rule, unused" : "No"}</td>
                <td className="py-2 text-xs" style={{ color: r.isNew ? "var(--app-text-primary)" : "var(--app-text-very-muted)" }}>{r.isNew ? "Added Dec 2026" : "Tracked before"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {filtered.length > shown && (
        <button
          type="button"
          onClick={() => setShown((n) => n + PAGE * 2)}
          className="mt-4 rounded-md px-3 py-1.5 text-sm font-semibold"
          style={{ border: "1px solid var(--app-border)", color: "var(--app-text-primary)" }}
        >
          Show more ({(filtered.length - shown).toLocaleString()} left)
        </button>
      )}
    </div>
  );
}
