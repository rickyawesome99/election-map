"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

// The race audit page (/audit/race): shows what `npm run standard:lookup -- <race> --json` returns.
// The shapes below are that command's (scripts/standard/lookup.py).

type Line = { candidate: string; party: string; slot: string; votes: number; winner: boolean; source: string };
type Place = { place_id: string; name: string; D: number; R: number; O: number; estimated: boolean };
type Level = { level: string; places: number; D: number; R: number; O: number; gap_D: number | null; gap_R: number | null; gap_O: number | null; source: string; note: string; rows: Place[] | null };
type Round = { round: string; deciding: boolean; lines: Line[]; total: { D: number; R: number; O: number } | null; levels: Level[] };
type Correction = { id: string; date: string; level: string; round: string; place_id: string; candidate: string; source: string; old: string; new: string; why: string; evidence: string };
type Result = {
  race: Record<string, string>;
  rounds: Round[];
  corrections: Correction[];
  explained: { check: string; item: string; cause: string; source: string; date: string }[];
  listed: { check: string; item: string; explained: boolean }[];
  listed_complete: boolean;
  source_choices: { round: string; kept: string; set_aside: string; why: string }[];
  sources: { source: string; publisher: string; kind: string }[];
};
type Answer = Result | { matches: { race_id: string; candidates: string }[]; count: number } | { error: string };

const LISTS = ["counties", "districts", "precincts"] as const;
const num = (v: number | null | undefined) => (v == null ? "" : v.toLocaleString("en-US"));
const gap = (v: number | null) => (v == null ? "" : v === 0 ? "0" : `${v > 0 ? "+" : "−"}${Math.abs(v).toLocaleString("en-US")}`);

const TH: CSSProperties = { textAlign: "left", fontWeight: 600, fontSize: 11, letterSpacing: "0.04em", textTransform: "uppercase", color: "var(--app-text-muted)", padding: "6px 10px 6px 0", borderBottom: "1px solid var(--app-border)", whiteSpace: "nowrap" };
const TD: CSSProperties = { padding: "5px 10px 5px 0", borderBottom: "1px solid var(--app-border)", fontSize: 13, verticalAlign: "top" };
const NUM: CSSProperties = { ...TD, textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };
const NUM_TH: CSSProperties = { ...TH, textAlign: "right" };

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="mt-9">
      <div className="pb-2 mb-3" style={{ borderBottom: "2px solid var(--app-text-primary)" }}>
        <h2 className="text-lg font-bold" style={{ fontFamily: "var(--font-serif)" }}>{title}</h2>
        {note && <p className="text-xs mt-1" style={{ color: "var(--app-text-muted)" }}>{note}</p>}
      </div>
      {children}
    </section>
  );
}

function Gap({ v }: { v: number | null }) {
  return <td style={{ ...NUM, color: v ? "var(--app-text-primary)" : "var(--app-text-muted)", fontWeight: v ? 700 : 400 }}>{gap(v)}</td>;
}

function RoundBlock({ rd }: { rd: Round }) {
  return (
    <Section title={`Round: ${rd.round.replace(/_/g, " ")}`} note={rd.deciding ? "This round decides the race." : undefined}>
      {rd.lines.length ? (
        <div className="overflow-x-auto">
          <table style={{ borderCollapse: "collapse" }}>
            <thead><tr><th style={TH}>Candidate</th><th style={TH}>Party</th><th style={TH}>Side</th><th style={NUM_TH}>Votes</th><th style={TH} /><th style={TH}>Source</th></tr></thead>
            <tbody>
              {rd.lines.map((l, i) => (
                <tr key={i}><td style={{ ...TD, fontWeight: l.winner ? 700 : 400 }}>{l.candidate}</td><td style={TD}>{l.party}</td><td style={TD}>{l.slot}</td><td style={NUM}>{num(l.votes)}</td><td style={TD}>{l.winner ? "won" : ""}</td><td style={{ ...TD, color: "var(--app-text-muted)" }}>{l.source}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="text-sm" style={{ color: "var(--app-text-muted)" }}>The race has no lines of its own for this round.</p>}

      {rd.levels.length > 0 && (
        <div className="overflow-x-auto mt-6">
          <table style={{ borderCollapse: "collapse", width: "100%" }}>
            <thead>
              <tr>
                <th style={TH}>Level</th><th style={NUM_TH}>Places</th><th style={NUM_TH}>D</th><th style={NUM_TH}>R</th><th style={NUM_TH}>Other</th>
                <th style={NUM_TH}>D gap</th><th style={NUM_TH}>R gap</th><th style={NUM_TH}>Other gap</th><th style={TH}>Source</th><th style={TH}>Note</th>
              </tr>
            </thead>
            <tbody>
              {rd.total && <tr><td style={{ ...TD, fontWeight: 700 }}>Race total</td><td style={NUM} /><td style={NUM}>{num(rd.total.D)}</td><td style={NUM}>{num(rd.total.R)}</td><td style={NUM}>{num(rd.total.O)}</td><td style={NUM} /><td style={NUM} /><td style={NUM} /><td style={TD} /><td style={TD} /></tr>}
              {rd.levels.map((lv, i) => (
                <tr key={i}>
                  <td style={TD}>{lv.level}</td><td style={NUM}>{num(lv.places)}</td><td style={NUM}>{num(lv.D)}</td><td style={NUM}>{num(lv.R)}</td><td style={NUM}>{num(lv.O)}</td>
                  <Gap v={lv.gap_D} /><Gap v={lv.gap_R} /><Gap v={lv.gap_O} />
                  <td style={{ ...TD, color: "var(--app-text-muted)", wordBreak: "break-word" }}>{lv.source}</td><td style={{ ...TD, color: "var(--app-text-muted)" }}>{lv.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {rd.levels.filter((lv) => lv.rows).map((lv, i) => (
        <details key={i} className="mt-5" open={(lv.rows?.length ?? 0) <= 80}>
          <summary className="text-sm font-semibold cursor-pointer">{lv.level}: {num(lv.rows?.length)} places</summary>
          <div className="overflow-x-auto mt-2">
            <table style={{ borderCollapse: "collapse" }}>
              <thead><tr><th style={TH}>Id</th><th style={TH}>Name</th><th style={NUM_TH}>D</th><th style={NUM_TH}>R</th><th style={NUM_TH}>Other</th><th style={TH} /></tr></thead>
              <tbody>
                {lv.rows?.map((p) => (
                  <tr key={p.place_id}><td style={{ ...TD, color: "var(--app-text-muted)" }}>{p.place_id}</td><td style={TD}>{p.name}</td><td style={NUM}>{num(p.D)}</td><td style={NUM}>{num(p.R)}</td><td style={NUM}>{num(p.O)}</td><td style={{ ...TD, color: "var(--app-text-muted)" }}>{p.estimated ? "estimated" : ""}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      ))}
    </Section>
  );
}

export default function RaceAudit() {
  const [query, setQuery] = useState("");
  const [lists, setLists] = useState<string[]>([]);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [busy, setBusy] = useState(false);
  const latest = useRef(0);

  const run = useCallback(async (q: string, list: string[]) => {
    if (!q.trim()) return;
    const mine = ++latest.current;
    setBusy(true);
    const address = new URL(window.location.href);
    address.searchParams.set("race", q.trim());
    if (list.length) address.searchParams.set("list", list.join(",")); else address.searchParams.delete("list");
    window.history.replaceState(null, "", address);
    let got: Answer;
    try {
      got = await (await fetch(`/api/audit-race?q=${encodeURIComponent(q.trim())}&list=${list.join(",")}`)).json();
    } catch {
      got = { error: "The lookup did not answer. It runs only on a local development server." };
    }
    if (mine !== latest.current) return;
    setAnswer(got);
    setBusy(false);
  }, []);

  // A link can open the page on a race: /audit/race?race=2022-NH-senate&list=counties
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const q = params.get("race");
    if (!q) return;
    const list = (params.get("list") ?? "").split(",").filter((l) => (LISTS as readonly string[]).includes(l));
    void (async () => { setQuery(q); setLists(list); await run(q, list); })();
  }, [run]);

  const open = (raceId: string) => { setQuery(raceId); void run(raceId, lists); };
  const toggle = (l: string) => {
    const next = lists.includes(l) ? lists.filter((x) => x !== l) : [...lists, l];
    setLists(next);
    if (answer && "race" in answer) void run(answer.race.race_id, next);
  };

  return (
    <div>
      <form onSubmit={(e) => { e.preventDefault(); void run(query, lists); }} className="flex flex-wrap items-center gap-3">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Race id or search words"
          placeholder="2022-NH-senate, or: 2020 ny assembly 9"
          className="h-9 px-3 rounded-md text-sm flex-1 min-w-[16rem] max-w-xl"
          style={{ background: "var(--app-bg)", color: "var(--app-text-primary)", border: "1px solid var(--app-border)" }}
        />
        <button type="submit" className="h-9 px-4 rounded-md text-sm font-semibold" style={{ background: "var(--app-text-primary)", color: "var(--app-bg)" }}>{busy ? "Looking…" : "Look up"}</button>
        <span className="flex items-center gap-3 text-sm" style={{ color: "var(--app-text-muted)" }}>
          List each:
          {LISTS.map((l) => (
            <label key={l} className="flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={lists.includes(l)} onChange={() => toggle(l)} />{l}</label>
          ))}
        </span>
      </form>

      {answer && "error" in answer && <p className="mt-6 text-sm" role="alert">{answer.error}</p>}

      {answer && "matches" in answer && (
        <Section title={answer.count ? `${num(answer.count)} races match` : "No race matches"} note={answer.count > answer.matches.length ? `The first ${answer.matches.length} are shown; add a word to narrow it.` : undefined}>
          <table style={{ borderCollapse: "collapse" }}>
            <tbody>
              {answer.matches.map((m) => (
                <tr key={m.race_id}>
                  <td style={TD}><button type="button" onClick={() => open(m.race_id)} className="underline text-left" style={{ color: "var(--app-text-primary)" }}>{m.race_id}</button></td>
                  <td style={{ ...TD, color: "var(--app-text-muted)" }}>{m.candidates}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}

      {answer && "race" in answer && (
        <>
          <div className="mt-8">
            <h2 className="text-2xl font-bold" style={{ fontFamily: "var(--font-serif)" }}>{answer.race.race_id}</h2>
            <p className="text-sm mt-1" style={{ color: "var(--app-text-muted)" }}>
              {[answer.race.office.replace(/_/g, " "), [answer.race.state, answer.race.district].filter(Boolean).join(" "), answer.race.date, answer.race.type, answer.race.status,
                answer.race.seats && answer.race.seats !== "1" ? `${answer.race.seats} seats` : "", answer.race.certified ? `certified ${answer.race.certified}` : ""].filter(Boolean).join(" · ")}
            </p>
            {answer.race.note && <p className="text-sm mt-1">{answer.race.note}</p>}
          </div>

          {answer.rounds.map((rd) => <RoundBlock key={rd.round} rd={rd} />)}

          <Section title="Sources">
            {answer.sources.length ? (
              <table style={{ borderCollapse: "collapse" }}>
                <tbody>{answer.sources.map((s) => <tr key={s.source}><td style={TD}>{s.source}</td><td style={TD}>{s.kind.replace(/_/g, " ")}</td><td style={{ ...TD, color: "var(--app-text-muted)" }}>{s.publisher}</td></tr>)}</tbody>
              </table>
            ) : <p className="text-sm" style={{ color: "var(--app-text-muted)" }}>None of this race&rsquo;s sources is on the source list by name.</p>}
            {answer.source_choices.map((c, i) => <p key={i} className="text-sm mt-2">Two sources held the {c.round} round: kept {c.kept}, set aside {c.set_aside} ({c.why}).</p>)}
          </Section>

          <Section title={`Corrections: ${answer.corrections.length}`}>
            {answer.corrections.map((c) => (
              <div key={c.id} className="py-2" style={{ borderBottom: "1px solid var(--app-border)" }}>
                <p className="text-sm"><b>{c.id}</b> · {c.date} · {c.level} · {c.place_id || "race total"} · {c.candidate} · {c.source}: <span style={{ fontVariantNumeric: "tabular-nums" }}>{c.old} → {c.new}</span></p>
                <p className="text-xs mt-1" style={{ color: "var(--app-text-muted)" }}>{c.why}</p>
                <p className="text-xs mt-1" style={{ color: "var(--app-text-muted)" }}>Evidence: {c.evidence}</p>
              </div>
            ))}
          </Section>

          <Section title={`Listed by checks: ${answer.listed.length}`} note={answer.listed_complete ? undefined : "Examples only: the last build's full list is not on this machine."}>
            {answer.listed.map((l, i) => (
              <p key={i} className="text-sm py-1" style={{ borderBottom: "1px solid var(--app-border)" }}><b>{l.explained ? "Explained" : "Open"}</b> · {l.check}: {l.item}</p>
            ))}
            {answer.explained.map((e, i) => (
              <div key={`e${i}`} className="py-2" style={{ borderBottom: "1px solid var(--app-border)" }}>
                <p className="text-sm"><b>Explained row</b> · {e.check} · {e.item}</p>
                <p className="text-xs mt-1" style={{ color: "var(--app-text-muted)" }}>{e.cause}</p>
                <p className="text-xs mt-1" style={{ color: "var(--app-text-muted)" }}>Source: {e.source} ({e.date})</p>
              </div>
            ))}
          </Section>
        </>
      )}
    </div>
  );
}
