"use client";

// Precinct-name search for the open state on /precincts: type part of a precinct's name (and, to
// narrow it, its county), pick a suggestion, and the explorer selects that precinct and flies the map
// to it. Works on the state's name index, already loaded for the hover card, so nothing is fetched.
// Many precincts are named by a bare code ("10", "001-0004") that repeats across counties, so every
// suggestion carries its county and the county's name is searchable too: "10 adams".

import { useEffect, useMemo, useRef, useState } from "react";
import type { StateIndex } from "./types";

const MAX_SHOWN = 8;
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

type Hit = { n: number; name: string; county: string };

export default function PrecinctSearch({ index, onPick }: { index: StateIndex | null; onPick: (n: number) => void }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const wrap = useRef<HTMLFormElement>(null);

  // Each precinct's searchable text, built once per state: its name, then its county.
  const rows = useMemo(() => (index ? index.names.map((name, n) => {
    const county = index.counties[index.county[n]]?.[1] ?? "";
    return { name: norm(name), text: `${norm(name)} ${norm(county)}` };
  }) : []), [index]);

  // Every typed word must appear. Best first: the name is the query, starts with it, has a word
  // starting with it, then anything else; ties in the file's own order (by county).
  const hits = useMemo((): Hit[] => {
    const text = norm(q);
    if (!index || !text) return [];
    const words = text.split(" ");
    const found: { n: number; rank: number }[] = [];
    for (let n = 0; n < rows.length; n++) {
      const r = rows[n];
      if (!words.every((w) => r.text.includes(w))) continue;
      const rank = r.name === text ? 0 : r.name.startsWith(text) ? 1 : r.text.startsWith(text) ? 1 : ` ${r.name}`.includes(` ${words[0]}`) ? 2 : 3;
      found.push({ n, rank });
    }
    found.sort((a, b) => a.rank - b.rank || a.n - b.n);
    return found.slice(0, MAX_SHOWN).map(({ n }) => ({ n, name: index.names[n] || `Precinct ${index.first + n}`, county: index.counties[index.county[n]]?.[1] ?? "" }));
  }, [q, rows, index]);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  function pick(h: Hit) {
    setQ(h.county ? `${h.name}, ${h.county}` : h.name);
    setOpen(false);
    onPick(h.n);
  }

  const showList = open && hits.length > 0;
  const noMatch = open && !!norm(q) && !!index && hits.length === 0;
  return (
    <form ref={wrap} onSubmit={(e) => { e.preventDefault(); if (showList && hits[active]) pick(hits[active]); }} className="relative" role="search">
      <input
        id="precinct-name-search"
        type="search"
        value={q}
        placeholder={index ? "Search a precinct" : "Loading precincts…"}
        disabled={!index}
        autoComplete="off"
        role="combobox"
        aria-expanded={showList}
        aria-controls="precinct-name-list"
        aria-label="Search this state's precincts by name"
        onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(0); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
          if (!showList) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(i + 1, hits.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
        }}
        className="w-44 px-2 py-1 text-sm"
        style={{ background: "var(--app-bg)", color: "var(--app-text-primary)", border: "1px solid var(--app-border)" }}
      />
      {showList && (
        <ul id="precinct-name-list" role="listbox" className="absolute left-0 top-full z-30 min-w-full text-sm" style={{ width: "max-content", maxWidth: "min(22rem, 90vw)", background: "var(--app-bg)", border: "1px solid var(--app-border)", borderTop: "none", boxShadow: "0 6px 18px -8px rgba(0,0,0,0.25)" }}>
          {hits.map((h, k) => (
            <li key={h.n} role="option" aria-selected={k === active}>
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); pick(h); }}
                onMouseEnter={() => setActive(k)}
                className="flex w-full items-baseline justify-between gap-3 px-2 py-1.5 text-left"
                style={{ background: k === active ? "var(--app-tab-bg)" : undefined, color: "var(--app-text-primary)" }}
              >
                <span className="truncate">{h.name}</span>
                {h.county && <span className="shrink-0 text-[11px]" style={{ color: "var(--app-text-muted)" }}>{h.county}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {noMatch && <div className="absolute left-0 top-full z-30 mt-1 whitespace-nowrap text-[11px]" style={{ color: "var(--app-text-muted)" }}>No precinct by that name here.</div>}
    </form>
  );
}
