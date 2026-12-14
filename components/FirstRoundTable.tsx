"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

// A first-round table (counties or congressional districts), built like the page's normal county
// table (components/PastCountyTable.tsx) with the head-to-head bar replaced by a column per leading
// candidate: share over votes. Everyone else is in "Others". The margin is the party vote: every
// Republican candidate less every Democratic one, as the map is coloured. Sortable by any column,
// with the same chips, search box and "show all"; a row opens its page. Phones stack each row.

export type FirstRoundColumn = { name: string; party: string; color: string };
export type FirstRoundRow = { id: string; name: string; href: string | null; votes: number[]; others: number; total: number; /** R-positive party-vote margin, points of all votes. */ margin: number; mark?: string };

type Show = "all" | "close";
const SHOW_FIRST = 15;
const CLOSE_PTS = 10;
const MUTED = { color: "var(--app-text-muted)" };
const VERY_MUTED = { color: "var(--app-text-very-muted)" };
// Sort keys: -1 name, 0…n-1 a candidate's share, n others, n+1 margin, n+2 votes.

export default function FirstRoundTable({ label, noun, columns, rows, note }: { label: string; noun: string; columns: FirstRoundColumn[]; rows: FirstRoundRow[]; note?: string }) {
  const router = useRouter();
  const n = columns.length, OTHERS = n, MARGIN = n + 1, TOTAL = n + 2;
  const [sort, setSort] = useState<{ col: number; dir: 1 | -1 }>({ col: TOTAL, dir: -1 });
  const [show, setShow] = useState<Show>("all");
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const hasOthers = rows.some((r) => r.others > 0);
  const share = (v: number, r: FirstRoundRow) => (r.total > 0 ? (v / r.total) * 100 : 0);
  const q = query.trim().toLowerCase();
  const val = (r: FirstRoundRow) => sort.col === TOTAL ? r.total : sort.col === MARGIN ? Math.abs(r.margin) : sort.col === OTHERS ? share(r.others, r) : share(r.votes[sort.col], r);
  const sorted = rows.filter((r) => (!q || r.name.toLowerCase().includes(q)) && (show === "all" || Math.abs(r.margin) < CLOSE_PTS))
    .sort((a, b) => (sort.col === -1 ? sort.dir * a.name.localeCompare(b.name, "en", { numeric: true }) : sort.dir * (val(a) - val(b))) || b.total - a.total);
  const filtered = !!q || show !== "all";
  const visible = showAll || filtered ? sorted : sorted.slice(0, SHOW_FIRST);
  const hidden = sorted.length - visible.length;
  const grid = { gridTemplateColumns: `8.5rem repeat(${n + (hasOthers ? 1 : 0)}, minmax(0, 1fr)) 5rem 5.5rem` };
  const marginText = (m: number) => ({ label: m === 0 ? "EVEN" : `${m < 0 ? "D" : "R"}+${Math.abs(m).toFixed(1)}`, color: m === 0 ? "var(--app-text-primary)" : m < 0 ? "var(--party-dem)" : "var(--party-rep)" });

  const header = (col: number, text: string, align: "left" | "right" = "right", color?: string) => {
    const active = sort.col === col;
    return (
      <button type="button" title={text} className={`${align === "right" ? "text-right" : "text-left"} truncate uppercase transition-colors hover:text-[var(--app-text-primary)]`} style={{ color: color ?? (active ? "var(--app-text-primary)" : undefined) }}
        onClick={() => setSort((s) => ({ col, dir: s.col === col ? (s.dir === 1 ? -1 : 1) : col === -1 || col === MARGIN ? 1 : -1 }))}>
        {text}{active ? (sort.dir === -1 ? " ↓" : " ↑") : ""}
      </button>
    );
  };
  const sortOptions: { col: number; dir: 1 | -1; label: string }[] = [
    { col: TOTAL, dir: -1, label: "Most votes" }, { col: MARGIN, dir: 1, label: "Closest first" }, { col: MARGIN, dir: -1, label: "Widest margin first" },
    ...columns.map((c, i) => ({ col: i, dir: -1 as const, label: `Best for ${c.name}` })), { col: -1, dir: 1, label: "A–Z" },
  ];
  const sortIndex = Math.max(0, sortOptions.findIndex((o) => o.col === sort.col && o.dir === sort.dir));
  const chips: [Show, string][] = [["all", "All"], ["close", `Under ${CLOSE_PTS} pts`]];

  return (
    <section className="mt-6" aria-label={label}>
      <div className="flex flex-col gap-2 pb-2.5 md:flex-row md:items-end md:justify-between" style={{ borderBottom: "2px solid var(--app-text-primary)" }}>
        <div className="flex items-baseline gap-3">
          <h2 className="text-[11px] font-bold uppercase tracking-wider" style={MUTED}>{label}</h2>
          <span className="text-xs" style={VERY_MUTED}>{filtered ? `${sorted.length} of ${rows.length}` : rows.length} · first round<span className="hidden md:inline"> · click a row to open its page</span></span>
        </div>
        <div className="flex flex-col gap-2 md:flex-row md:items-center">
          <div className="flex gap-1" role="group" aria-label="Show">
            {chips.map(([key, text]) => (
              <button key={key} type="button" onClick={() => setShow(key)} aria-pressed={show === key}
                className="h-8 flex-1 whitespace-nowrap rounded px-2.5 text-xs font-semibold md:h-7 md:flex-none"
                style={show === key
                  ? { background: "var(--app-text-primary)", color: "var(--app-bg)", border: "1px solid var(--app-text-primary)" }
                  : { background: "transparent", color: "var(--app-text-muted)", border: "1px solid var(--app-border)" }}>
                {text}
              </button>
            ))}
          </div>
          {rows.length > SHOW_FIRST && (
            <input type="search" value={query} onChange={(ev) => setQuery(ev.target.value)} placeholder={`Find a ${noun}`} aria-label={`Filter ${label.toLowerCase()}`}
              className="h-9 w-full rounded-md px-2.5 text-base outline-none md:h-7 md:w-44 md:text-xs" style={{ background: "var(--app-tab-bg)", color: "var(--app-text-primary)" }} />
          )}
        </div>
      </div>

      {/* Column headers (md+) / sort menu (phones) */}
      <div className="hidden items-center gap-x-3.5 pt-2.5 pb-1.5 text-[10px] font-bold uppercase tracking-wider md:grid" style={{ ...grid, ...MUTED }}>
        {header(-1, noun, "left")}
        {columns.map((c, i) => <span key={c.name} className="flex min-w-0 justify-end">{header(i, `${c.name} (${c.party})`, "right", c.color)}</span>)}
        {hasOthers && header(OTHERS, "Others")}
        {header(MARGIN, "Party vote")}
        {header(TOTAL, "Votes")}
      </div>
      <div className="flex items-center justify-end pt-2 pb-0.5 text-[10px] font-bold uppercase tracking-wider md:hidden" style={MUTED}>
        <label className="relative flex items-center gap-1" style={{ color: "var(--app-text-primary)" }}>
          <span>{sortOptions[sortIndex].label}</span>
          <span aria-hidden>▾</span>
          <select aria-label={`Sort ${label.toLowerCase()}`} value={sortIndex} className="absolute inset-0 cursor-pointer opacity-0" style={{ fontSize: 16 }}
            onChange={(ev) => { const o = sortOptions[Number(ev.target.value)]; setSort({ col: o.col, dir: o.dir }); }}>
            {sortOptions.map((o, i) => <option key={o.label} value={i}>{o.label}</option>)}
          </select>
        </label>
      </div>

      <div className="md:flex md:flex-col md:gap-1.5">
        {visible.map((r) => {
          const m = marginText(r.margin);
          const lead = Math.max(...r.votes);
          return (
            <div key={r.id}
              className={`group -mx-2 flex flex-col gap-1 rounded-md border-b px-2 py-2 transition-colors duration-150 md:grid md:items-center md:gap-x-3.5 ${r.href ? "cursor-pointer hover:bg-[color-mix(in_srgb,var(--app-text-primary)_5%,transparent)]" : ""}`}
              style={{ ...grid, borderColor: "var(--app-border)" }}
              onClick={(ev) => { if (!r.href || (ev.target as HTMLElement).closest("a")) return; router.push(r.href); }}>
              {/* Name (+ margin on phones) */}
              <div className="flex items-baseline justify-between gap-2">
                <span className="flex min-w-0 items-baseline gap-1">
                  {r.href
                    ? <Link prefetch={false} href={r.href} className="truncate text-[15px] font-bold group-hover:underline md:text-sm" style={{ color: "var(--app-text-primary)" }}>{r.name}</Link>
                    : <span className="truncate text-[15px] font-bold md:text-sm" style={{ color: "var(--app-text-primary)" }}>{r.name}</span>}
                  {r.mark && <span className="shrink-0 text-[11px]" style={VERY_MUTED} title="Partly estimated">{r.mark}</span>}
                </span>
                <span className="shrink-0 font-bold tabular-nums md:hidden" style={{ fontFamily: "var(--font-serif)", fontSize: 17, color: m.color }}>{m.label}</span>
              </div>
              {/* md+: a column per candidate, share over votes. */}
              {columns.map((c, i) => (
                <div key={c.name} className="hidden text-right tabular-nums md:block">
                  <div className="text-[13px]" style={{ color: c.color, fontWeight: r.votes[i] === lead && lead > 0 ? 800 : 600 }}>{share(r.votes[i], r).toFixed(1)}%</div>
                  <div className="text-[11px]" style={MUTED}>{r.votes[i].toLocaleString()}</div>
                </div>
              ))}
              {hasOthers && (
                <div className="hidden text-right tabular-nums md:block" style={MUTED}>
                  <div className="text-[13px]">{share(r.others, r).toFixed(1)}%</div>
                  <div className="text-[11px]">{r.others.toLocaleString()}</div>
                </div>
              )}
              <span className="hidden text-right font-bold tabular-nums md:block" style={{ fontFamily: "var(--font-serif)", fontSize: 18, color: m.color }}>{m.label}</span>
              <span className="hidden text-right text-xs tabular-nums md:block" style={MUTED}>{r.total.toLocaleString()}</span>
              {/* Phones: the candidates as lines under the name. */}
              <div className="grid gap-x-3 gap-y-0.5 text-[12px] tabular-nums md:hidden" style={{ gridTemplateColumns: "minmax(0,1fr) auto auto" }}>
                {columns.map((c, i) => (
                  <div key={c.name} className="contents">
                    <span className="truncate" style={{ color: c.color, fontWeight: r.votes[i] === lead && lead > 0 ? 800 : 600 }}>{c.name} ({c.party})</span>
                    <span className="text-right" style={MUTED}>{r.votes[i].toLocaleString()}</span>
                    <span className="text-right font-bold" style={{ color: c.color }}>{share(r.votes[i], r).toFixed(1)}%</span>
                  </div>
                ))}
                {hasOthers && r.others > 0 && (
                  <div className="contents" style={VERY_MUTED}>
                    <span>Others</span><span className="text-right">{r.others.toLocaleString()}</span><span className="text-right">{share(r.others, r).toFixed(1)}%</span>
                  </div>
                )}
              </div>
              <div className="flex justify-end text-[11px] md:hidden" style={VERY_MUTED}><span className="tabular-nums">{r.total.toLocaleString()} votes</span></div>
            </div>
          );
        })}
      </div>

      {sorted.length === 0 && <div className="py-6 text-center text-xs" style={VERY_MUTED}>{q ? `No ${label.toLowerCase()} match “${query.trim()}”.` : `No ${label.toLowerCase()} in this view.`}</div>}
      {hidden > 0 && (
        <button type="button" onClick={() => setShowAll(true)} className="mt-3 text-xs font-semibold hover:underline" style={{ color: "var(--app-text-primary)" }}>Show all {sorted.length} {label.toLowerCase()} ↓</button>
      )}
      {showAll && !filtered && sorted.length > SHOW_FIRST && (
        <button type="button" onClick={() => setShowAll(false)} className="mt-3 text-xs font-semibold hover:underline" style={{ color: "var(--app-text-primary)" }}>Show fewer ↑</button>
      )}
      {note && <p className="mt-2 text-[11px]" style={VERY_MUTED}>{note}</p>}
    </section>
  );
}
