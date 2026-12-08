import Link from "next/link";
import { notFound } from "next/navigation";
import type { CSSProperties, ReactNode } from "react";
import { LedgerSectionHead, LedgerSubhead } from "@/components/LedgerSectionHead";
import { Fig, StandfirstHeader } from "@/components/StandfirstHeader";
import { statesData } from "@/data/statesData";
import {
  COMMON_OFFICES, TRACKING_RULE, commonKey, electionShape, stateOffices, stateOfficeRows,
  type OfficeCategory, type OfficeElection, type StateOffices, type StatewideOffice, type StateOfficeRow, type Tracking, type TrackingRule,
} from "@/lib/statewideOffices";

// Internal reference: every office each state fills by a statewide vote, with its term, term
// limit, election cycle and the elections held since 2016. Research only; no other page reads
// this data yet. One URL per state (/analysis/statewide-offices/oh) so a state's table can be linked.
const BASE = "/analysis/statewide-offices";

export function generateStaticParams() {
  return [{ state: [] }, ...statesData.map((s) => ({ state: [s.id] }))];
}

function parseState(segments: string[] | undefined) {
  if (!segments || segments.length === 0) return null;
  if (segments.length > 1) notFound();
  const s = statesData.find((x) => x.id === segments[0].toLowerCase());
  if (!s) notFound();
  return s;
}

export async function generateMetadata({ params }: { params: Promise<{ state?: string[] }> }) {
  const s = parseState((await params).state);
  return {
    title: s ? `${s.name} · Statewide Elected Offices` : "Statewide Elected Offices",
    description: "Every office each state fills by a statewide vote: terms, term limits, election years and results since 2016.",
    robots: { index: false },
  };
}

const muted = { color: "var(--app-text-muted)" } as const;
const veryMuted = { color: "var(--app-text-very-muted)" } as const;
const rule = { borderBottom: "1px solid var(--app-border)" } as const;
const partyColor = (p: string | null | undefined) => (p === "D" ? "var(--party-dem)" : p === "R" ? "var(--party-rep)" : "var(--party-ind)");

const th = (h: ReactNode, a: "left" | "right" | "center" = "left", extra = "", key?: string) => (
  <th key={key ?? String(h)} scope="col" className={`py-1.5 pr-3 align-bottom text-[10px] font-semibold uppercase tracking-wider text-${a} ${extra}`} style={muted}>{h}</th>
);

const CATEGORY_LABEL: Record<OfficeCategory, string> = {
  executive: "Executive offices",
  commission: "Commissions",
  education: "Education boards",
  judicial: "Courts",
};
const CATEGORY_ORDER: OfficeCategory[] = ["executive", "commission", "education", "judicial"];
const METHOD_LABEL = { partisan: "Partisan", nonpartisan: "Nonpartisan", retention: "Retention", mixed: "Mixed" } as const;
const CYCLE_LABEL = { midterm: "Midterm years", presidential: "Presidential years", odd: "Odd years", two_year: "Every two years", staggered: "Staggered" } as const;
const TYPE_LABEL = { regular: "", special: "Special", recall: "Recall", retention: "Retention" } as const;

const isGovernor = (o: StatewideOffice) => /^governor$/i.test(o.office.trim());
const isJoint = (o: StatewideOffice) => /joint|ticket|running mate/i.test(o.method_note) && !/separate(ly)? from the governor|not .{0,20}joint/i.test(o.method_note);
const isJointLg = (o: StatewideOffice) => o.tracking_rule === "joint_ticket";
const yy = (y: number) => `’${String(y).slice(2)}`;
const fmtDate = (iso: string | null) => (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : "");
const pct = (v: number | null) => (v == null ? "" : `${v.toFixed(1)}%`);

// The winner's lead over the runner-up, named for the winner's party (never "EVEN" unless exactly 0).
function margin(e: OfficeElection): ReactNode {
  if (e.winner_pct == null) return <span style={veryMuted}>—</span>;
  if (e.runner_up_pct == null) return <span style={veryMuted}>{e.runner_up ? "—" : e.type === "retention" || e.type === "recall" ? "—" : "Unopposed"}</span>;
  const m = e.winner_pct - e.runner_up_pct;
  const letter = e.winner_party && /^[A-Z]$/.test(e.winner_party) ? e.winner_party : "";
  return <span className="font-semibold" style={{ color: partyColor(e.winner_party) }}>{m === 0 ? "EVEN" : `${letter}+${m.toFixed(1)}`}</span>;
}

const TRACK_COLOR: Record<Tracking, string> = { tracked: "#23935a", elsewhere: "var(--app-text-muted)", not_tracked: "var(--app-text-very-muted)", undecided: "#b7791f" };
const TRACK_LABEL: Record<Tracking, string> = { tracked: "Tracking", elsewhere: "Tracked elsewhere", not_tracked: "Not tracking", undecided: "To decide" };

// Filled dot = tracked, hollow = not tracked, half = waiting on a decision.
function TrackDot({ t }: { t: Tracking }) {
  const c = TRACK_COLOR[t];
  return <span aria-hidden="true" className="mr-1.5 inline-block h-2.5 w-2.5 shrink-0 rounded-full align-[-1px]" style={{ border: `2px solid ${c}`, background: t === "tracked" || t === "elsewhere" ? c : t === "undecided" ? `linear-gradient(to right, ${c} 50%, transparent 50%)` : "transparent" }} />;
}
function TrackMark({ o }: { o: StatewideOffice }) {
  return (
    <span className="block">
      <span className="whitespace-nowrap text-[13px] font-semibold" style={{ color: o.tracking === "not_tracked" || o.tracking === "elsewhere" ? "var(--app-text-muted)" : TRACK_COLOR[o.tracking] }}><TrackDot t={o.tracking} />{TRACK_LABEL[o.tracking]}</span>
      <span className="block text-xs leading-snug" style={veryMuted}>{o.tracking === "elsewhere" ? "Governor pages" : TRACKING_RULE[o.tracking_rule].label}</span>
    </span>
  );
}
const SHAPE_TAG = { dvr: "", unopposed: "Unopposed", same_party: "Same party", other: "Not D v R" } as const;

function Party({ p }: { p: string | null }) {
  if (!p || p === "NP") return null;
  return <span className="text-xs font-semibold" style={{ color: partyColor(p) }}> ({p})</span>;
}

// One election as a small year mark, in the winner's party colour; a ring marks a special or recall.
function YearChip({ e }: { e: OfficeElection }) {
  const off = e.type === "special" || e.type === "recall";
  const label = `${e.year}${e.type !== "regular" ? ` ${e.type}` : ""}${e.seat ? `, ${e.seat}` : ""}: ${e.winner ?? "?"}${e.winner_party && e.winner_party !== "NP" ? ` (${e.winner_party})` : ""}`;
  const c = partyColor(e.winner_party);
  const style: CSSProperties = off
    ? { color: c, border: `1.5px solid ${c}`, background: "transparent" }
    : { color: "#fff", border: `1.5px solid ${c}`, background: c };
  return <span title={label} aria-label={label} className="inline-block rounded px-1 text-[11px] font-bold leading-[1.35]" style={{ ...style, fontVariantNumeric: "tabular-nums" }}>{yy(e.year)}{off ? "s" : ""}</span>;
}

function StateBoxes({ rows, active }: { rows: StateOfficeRow[]; active: string | null }) {
  const by = new Map(rows.map((r) => [r.abbr, r]));
  return (
    <nav aria-label="States" className="grid grid-cols-5 gap-1.5 sm:grid-cols-10 sm:gap-2">
      {statesData.map((s) => {
        const r = by.get(s.abbr);
        const on = active === s.abbr;
        return (
          <Link
            key={s.abbr}
            href={on ? BASE : `${BASE}/${s.id}`}
            scroll={false}
            prefetch={false}
            aria-current={on ? "page" : undefined}
            title={r ? `${s.name}: tracking ${r.tracked.length} of ${r.executive - 1 + r.bodies + r.courts} statewide offices below governor${r.undecided.length ? `, ${r.undecided.length} to decide` : ""}` : s.name}
            className="hub-pill flex flex-col items-center rounded-md py-1.5"
            style={{
              background: on ? "var(--app-text-primary)" : "var(--app-tab-bg)",
              color: on ? "var(--app-bg)" : "var(--app-text-primary)",
              border: `1px solid ${on ? "var(--app-text-primary)" : "var(--app-border)"}`,
            }}
          >
            <span className="text-[15px] font-bold leading-tight">{s.abbr}</span>
            <span className="text-[10px] leading-tight opacity-70" style={{ fontVariantNumeric: "tabular-nums" }}>{r ? r.tracked.length : "–"}{r?.undecided.length ? <span style={{ color: on ? undefined : TRACK_COLOR.undecided }}> +{r.undecided.length}</span> : null}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function OfficeTable({ offices }: { offices: StatewideOffice[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[56rem] text-sm" style={{ borderCollapse: "collapse", fontVariantNumeric: "tabular-nums" }}>
        <thead>
          <tr style={rule}>
            {th("Office", "left", "w-[26%]")}{th("Statewide race", "left", "w-[15%]")}{th("Seats", "right")}{th("Ballot")}{th("Term", "right")}{th("Term limit", "left", "w-[17%]")}{th("Elected in")}{th("Next", "right")}{th("Since 2016", "left", "pr-0")}
          </tr>
        </thead>
        <tbody>
          {offices.map((o) => {
            const notes = [o.method_note, o.cycle_note, o.established_note].filter(Boolean);
            return (
              <tr key={o.office} style={rule} className="align-top">
                <td className="py-2 pr-3">
                  <span className="font-semibold">{o.office}</span>
                  {notes.map((n, i) => <span key={i} className="mt-0.5 block text-xs leading-snug" style={veryMuted}>{n}</span>)}
                </td>
                <td className="py-2 pr-3"><TrackMark o={o} /></td>
                <td className="py-2 pr-3 text-right">{o.seats}</td>
                <td className="py-2 pr-3">{METHOD_LABEL[o.method] ?? o.method}</td>
                <td className="py-2 pr-3 text-right whitespace-nowrap">{o.term_years} yr</td>
                <td className="py-2 pr-3 text-[13px] leading-snug" style={o.term_limit_kind === "none" ? veryMuted : undefined}>{o.term_limit || "None"}</td>
                <td className="py-2 pr-3 whitespace-nowrap">{CYCLE_LABEL[o.cycle] ?? o.cycle}</td>
                <td className="py-2 pr-3 text-right">{o.abolished ? <span style={veryMuted}>ended</span> : o.next_regular ?? "—"}</td>
                <td className="py-2 pr-0">
                  <span className="flex flex-wrap gap-1">
                    {o.elections.length ? o.elections.map((e, i) => <YearChip key={i} e={e} />) : <span style={veryMuted}>—</span>}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ElectionTable({ offices }: { offices: StatewideOffice[] }) {
  const rows = offices
    .flatMap((o) => o.elections.map((e) => ({ o, e })))
    .sort((a, b) => a.e.year - b.e.year || (a.e.date ?? "").localeCompare(b.e.date ?? ""));
  if (!rows.length) return null;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[44rem] text-sm" style={{ borderCollapse: "collapse", fontVariantNumeric: "tabular-nums" }}>
        <thead><tr style={rule}>{th("Year")}{th("Office")}{th("Winner")}{th("", "right", "", "wp")}{th("Runner-up")}{th("", "right", "", "rp")}{th("Margin", "right", "pr-0")}</tr></thead>
        <tbody>
          {rows.map(({ o, e }, i) => {
            const firstOfYear = i === 0 || rows[i - 1].e.year !== e.year;
            return (
              <tr key={i} className="align-top" style={{ ...rule, ...(firstOfYear && i > 0 ? { borderTop: "2px solid var(--app-border)" } : null) }}>
                <td className="py-1.5 pr-3 whitespace-nowrap">
                  <span className={firstOfYear ? "font-bold" : ""} style={firstOfYear ? undefined : veryMuted}>{e.year}</span>
                  {e.type !== "regular" || !/-11-0[2-8]$/.test(e.date ?? "") ? <span className="block text-[11px]" style={veryMuted}>{fmtDate(e.date)}</span> : null}
                </td>
                <td className="py-1.5 pr-3">
                  {o.office}{e.seat ? <span style={muted}>, {e.seat}</span> : null}
                  {TYPE_LABEL[e.type] ? <span className="ml-1.5 rounded px-1 text-[10px] font-bold uppercase tracking-wider" style={{ border: "1px solid var(--app-border)", color: "var(--app-text-muted)" }}>{TYPE_LABEL[e.type]}</span> : null}
                  {o.tracking === "tracked" && SHAPE_TAG[electionShape(e)] ? <span className="ml-1.5 rounded px-1 text-[10px] font-bold uppercase tracking-wider" style={{ border: `1px solid ${TRACK_COLOR.undecided}`, color: TRACK_COLOR.undecided }}>{SHAPE_TAG[electionShape(e)]}</span> : null}
                  {e.note ? <span className="mt-0.5 block text-xs leading-snug" style={veryMuted}>{e.note}</span> : null}
                </td>
                <td className="py-1.5 pr-3">{e.winner ?? <span style={veryMuted}>—</span>}<Party p={e.winner_party} /></td>
                <td className="py-1.5 pr-3 text-right">{pct(e.winner_pct)}</td>
                <td className="py-1.5 pr-3">{e.runner_up ?? <span style={veryMuted}>—</span>}<Party p={e.runner_up_party} /></td>
                <td className="py-1.5 pr-3 text-right">{pct(e.runner_up_pct)}</td>
                <td className="py-1.5 pr-0 text-right whitespace-nowrap">{margin(e)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\.|^en\./, ""); } catch { return u; } };

function StateDetail({ name, d }: { name: string; d: StateOffices }) {
  const groups = CATEGORY_ORDER.map((c) => ({ c, offices: d.offices.filter((o) => o.category === c) })).filter((g) => g.offices.length);
  const nonJudicial = d.offices.filter((o) => o.category !== "judicial");
  const judicial = d.offices.filter((o) => o.category === "judicial");
  return (
    <section id="state" className="scroll-mt-24">
      <LedgerSectionHead label={name} meta={`tracking ${d.offices.filter((o) => o.tracking === "tracked").length} of ${d.offices.filter((o) => !isGovernor(o)).length} statewide offices below governor`} />
      <p className="max-w-[72ch] text-[15px] leading-relaxed">{d.summary}</p>

      {groups.map((g, i) => (
        <div key={g.c}>
          <LedgerSubhead label={CATEGORY_LABEL[g.c]} top={i === 0 ? "mt-5" : "mt-8"} rule={false} />
          <OfficeTable offices={g.offices} />
        </div>
      ))}
      <p className="mt-2 max-w-3xl text-xs leading-relaxed" style={veryMuted}>
        A green dot marks an office the site will carry as a statewide race, a grey dot one it already tracks elsewhere, a hollow dot one it will not track, and a half dot one still to decide. Year marks are coloured by the winner&rsquo;s party (grey for nonpartisan and other); an outlined mark with an &ldquo;s&rdquo; is a special or recall election. Governor is shown for its rules; its results live on the governor pages.
      </p>

      {d.not_elected.length > 0 && (
        <>
          <LedgerSubhead label="Not elected statewide" meta="checked, and filled another way" />
          <ul className="max-w-3xl space-y-1 text-sm">
            {d.not_elected.map((n) => <li key={n.office}><span className="font-semibold">{n.office}</span><span style={muted}>: {n.how_filled}</span></li>)}
          </ul>
        </>
      )}

      <LedgerSubhead label="Tracked races since 2012" meta="a tag marks an election that was not a Democrat against a Republican" />
      {d.offices.some((o) => o.tracking === "tracked") ? <ElectionTable offices={d.offices.filter((o) => o.tracking === "tracked")} /> : <p className="text-sm" style={muted}>None: this state has no statewide race that fits the rules.</p>}
      {nonJudicial.some((o) => o.tracking !== "tracked" && !isGovernor(o) && !isJointLg(o) && o.elections.length) && (
        <>
          <LedgerSubhead label="Other elections since 2016" meta="offices not tracked or still to decide; joint-ticket lieutenant governors left out" />
          <ElectionTable offices={nonJudicial.filter((o) => o.tracking !== "tracked" && !isGovernor(o) && !isJointLg(o))} />
        </>
      )}
      {judicial.some((o) => o.elections.length) && (
        <>
          <LedgerSubhead label="Court elections since 2016" meta="contested seats on the court of last resort; retention votes only where notable" />
          <ElectionTable offices={judicial} />
        </>
      )}

      <LedgerSubhead label="Sources" />
      <ul className="max-w-4xl space-y-0.5 text-xs" style={muted}>
        {d.offices.filter((o) => o.sources.length).map((o) => (
          <li key={o.office}>
            {o.office}:{" "}
            {o.sources.map((u, i) => <span key={u}>{i > 0 ? ", " : ""}<a href={u} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{host(u)}</a></span>)}
          </li>
        ))}
      </ul>
    </section>
  );
}

const stateList = (xs: string[]) => xs.join(", ");

// What the site will carry as "Statewide Races", what it will not, and what the rules leave open.
function TrackingPlan({ rows }: { rows: StateOfficeRow[] }) {
  const all = rows.flatMap((r) => (stateOffices(r.abbr)?.offices ?? []).map((o) => ({ r, o })));
  const tracked = all.filter((x) => x.o.tracking === "tracked");
  const groups = new Map<string, { label: string; items: typeof tracked }>();
  for (const x of tracked) {
    const k = commonKey(x.o);
    const label = k ? COMMON_OFFICES.find((c) => c.key === k)!.full : x.o.office;
    const g = groups.get(label) ?? { label, items: [] };
    g.items.push(x); groups.set(label, g);
  }
  const byOffice = [...groups.values()].sort((a, b) => b.items.length - a.items.length || a.label.localeCompare(b.label));
  const els = tracked.flatMap((x) => x.o.elections);
  const shape = (k: ReturnType<typeof electionShape>) => els.filter((e) => electionShape(e) === k).length;
  const byRule = (t: Tracking) => {
    const m = new Map<TrackingRule, typeof all>();
    for (const x of all.filter((y) => y.o.tracking === t)) m.set(x.o.tracking_rule, [...(m.get(x.o.tracking_rule) ?? []), x]);
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length);
  };
  const names = (xs: typeof all) => {
    const m = new Map<string, string[]>();
    for (const x of xs) m.set(x.r.abbr, [...(m.get(x.r.abbr) ?? []), x.o.office.replace(/^(New Mexico|North Carolina|North Dakota) /, "").replace(/ \(.*\)$/, "")]);
    return [...m.entries()].map(([abbr, o]) => `${abbr} ${o.join(", ")}`).join(" · ");
  };
  const td = "py-1.5 pr-3 align-top";
  return (
    <section id="plan" className="scroll-mt-24">
      <LedgerSectionHead label="Tracking plan" meta="single-winner partisan contests for a state office below governor" />
      <p className="max-w-[72ch] text-[15px] leading-relaxed">
        The site will carry <Fig>{tracked.length}</Fig> statewide offices in <Fig>{new Set(tracked.map((x) => x.r.abbr)).size}</Fig> states: <Fig>{els.length}</Fig> elections
        since 2012, of which <Fig>{shape("dvr")}</Fig> were a Democrat against a Republican, <Fig>{shape("unopposed")}</Fig> had one candidate, <Fig>{shape("same_party")}</Fig> were
        between two candidates of one party and <Fig>{shape("other")}</Fig> had an independent or third-party candidate in the top two.
      </p>

      <LedgerSubhead label="Tracked, by office" />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[40rem] text-sm" style={{ borderCollapse: "collapse", fontVariantNumeric: "tabular-nums" }}>
          <thead><tr style={rule}>{th("Office", "left", "w-[26%]")}{th("States", "right")}{th("Elections", "right")}{th("Where", "left", "pr-0")}</tr></thead>
          <tbody>
            {byOffice.map((g) => (
              <tr key={g.label} style={rule}>
                <td className={`${td} font-semibold`}>{g.label}</td>
                <td className={`${td} text-right`}>{g.items.length}</td>
                <td className={`${td} text-right`}>{g.items.reduce((a, x) => a + x.o.elections.length, 0)}</td>
                <td className={`${td} pr-0 text-[13px]`} style={muted}>{stateList(g.items.map((x) => x.r.abbr))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {byRule("undecided").length > 0 && (<>
      <LedgerSubhead label="To decide" meta="the rules do not settle these" />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[40rem] text-sm" style={{ borderCollapse: "collapse", fontVariantNumeric: "tabular-nums" }}>
          <thead><tr style={rule}>{th("Kind", "left", "w-[26%]")}{th("Offices", "right")}{th("Elections", "right")}{th("Which", "left", "pr-0")}</tr></thead>
          <tbody>
            {byRule("undecided").map(([k, xs]) => (
              <tr key={k} style={rule}>
                <td className={td}><span className="font-semibold" style={{ color: TRACK_COLOR.undecided }}><TrackDot t="undecided" />{TRACKING_RULE[k].label}</span><span className="mt-0.5 block text-xs leading-snug" style={veryMuted}>{TRACKING_RULE[k].why}</span></td>
                <td className={`${td} text-right`}>{xs.length}</td>
                <td className={`${td} text-right`}>{xs.reduce((a, x) => a + x.o.elections.length, 0)}</td>
                <td className={`${td} pr-0 text-[13px]`} style={muted}>{names(xs)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      </>)}

      <LedgerSubhead label="Not tracked" meta="governor is tracked elsewhere, on the governor pages, in all 50 states" />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[40rem] text-sm" style={{ borderCollapse: "collapse", fontVariantNumeric: "tabular-nums" }}>
          <thead><tr style={rule}>{th("Rule", "left", "w-[26%]")}{th("Offices", "right")}{th("Which", "left", "pr-0")}</tr></thead>
          <tbody>
            {byRule("not_tracked").map(([k, xs]) => (
              <tr key={k} style={rule}>
                <td className={td}><span className="font-semibold"><TrackDot t="not_tracked" />{TRACKING_RULE[k].label}</span><span className="mt-0.5 block text-xs leading-snug" style={veryMuted}>{TRACKING_RULE[k].why}</span></td>
                <td className={`${td} text-right`}>{xs.length}</td>
                <td className={`${td} pr-0 text-[13px]`} style={muted}>{k === "joint_ticket" || k === "retention" || k === "nonpartisan" ? stateList([...new Set(xs.map((x) => x.r.abbr))]) : names(xs)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// 50 states by the offices most of them share. A cell is the term in years; † = term-limited,
// j = elected on a ticket with the governor.
function Comparison({ rows }: { rows: StateOfficeRow[] }) {
  const cell = (o: StatewideOffice | undefined, joint = false) => o
    ? <span className={o.tracking === "tracked" ? "font-bold" : "font-normal"} style={{ color: o.tracking === "tracked" ? TRACK_COLOR.tracked : o.tracking === "undecided" ? TRACK_COLOR.undecided : "var(--app-text-muted)" }} title={`${o.office}: ${TRACK_LABEL[o.tracking].toLowerCase()} (${TRACKING_RULE[o.tracking_rule].label.toLowerCase()})`}>{o.term_years}{o.term_limit_kind !== "none" ? <sup style={muted}>†</sup> : null}{joint && isJoint(o) ? <span className="text-[10px] font-normal" style={muted}>j</span> : null}</span>
    : <span style={veryMuted}>·</span>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[60rem] text-sm" style={{ borderCollapse: "collapse", fontVariantNumeric: "tabular-nums" }}>
        <thead>
          <tr style={rule}>
            {th("State")}{th("Gov.", "center")}{th("Elected in")}
            {COMMON_OFFICES.map((c) => <th key={c.key} scope="col" title={c.full} className="py-1.5 pr-3 text-center align-bottom text-[10px] font-semibold uppercase tracking-wider" style={muted}>{c.label}</th>)}
            {th("Other executive", "left", "w-[22%]")}{th("Boards", "right")}{th("Courts", "right")}{th("Tracked", "right", "pr-0")}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.abbr} style={rule} className="align-top">
              <th scope="row" className="py-1.5 pr-3 text-left font-semibold whitespace-nowrap"><Link href={`${BASE}/${r.id}#state`} prefetch={false} className="hover:underline">{r.name}</Link></th>
              <td className="py-1.5 pr-3 text-center">{cell(r.governor ?? undefined)}</td>
              <td className="py-1.5 pr-3 whitespace-nowrap text-[13px]" style={muted}>{r.governor ? CYCLE_LABEL[r.governor.cycle].replace(" years", "") : "—"}</td>
              {COMMON_OFFICES.map((c) => <td key={c.key} className="py-1.5 pr-3 text-center">{cell(r.common[c.key], c.key === "ltgov")}</td>)}
              <td className="py-1.5 pr-3 text-xs leading-snug" style={muted}>{r.other.length ? r.other.map((o, i) => <span key={o.office} style={{ color: o.tracking === "tracked" ? TRACK_COLOR.tracked : o.tracking === "undecided" ? TRACK_COLOR.undecided : undefined, fontWeight: o.tracking === "tracked" ? 700 : undefined }}>{i > 0 ? "; " : ""}{o.office}</span>) : "—"}</td>
              <td className="py-1.5 pr-3 text-right">{r.bodies || <span style={veryMuted}>·</span>}</td>
              <td className="py-1.5 pr-3 text-right">{r.courts || <span style={veryMuted}>·</span>}</td>
              <td className="py-1.5 pr-0 text-right font-bold" style={{ color: TRACK_COLOR.tracked }}>{r.tracked.length}{r.undecided.length ? <span className="font-normal" style={{ color: TRACK_COLOR.undecided }}> +{r.undecided.length}</span> : null}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" className="py-2 pr-3 text-left text-[11px] font-semibold uppercase tracking-wider" style={muted}>States electing</th>
            <td className="py-2 pr-3 text-center font-semibold">{rows.filter((r) => r.governor).length}</td>
            <td />
            {COMMON_OFFICES.map((c) => <td key={c.key} className="py-2 pr-3 text-center font-semibold">{rows.filter((r) => r.common[c.key]).length}</td>)}
            <td className="py-2 pr-3 text-xs" style={muted}>{rows.filter((r) => r.other.length).length} states</td>
            <td className="py-2 pr-3 text-right font-semibold">{rows.filter((r) => r.bodies).length}</td>
            <td className="py-2 pr-3 text-right font-semibold">{rows.filter((r) => r.courts).length}</td>
            <td className="py-2 pr-0 text-right font-bold" style={{ color: TRACK_COLOR.tracked }}>{rows.reduce((a, r) => a + r.tracked.length, 0)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export default async function StatewideOfficesPage({ params }: { params: Promise<{ state?: string[] }> }) {
  const active = parseState((await params).state);
  const rows = stateOfficeRows();
  const d = active ? stateOffices(active.abbr) : null;
  const offices = rows.reduce((a, r) => a + r.executive - 1 + r.bodies + r.courts, 0);
  const trackedN = rows.reduce((a, r) => a + r.tracked.length, 0);
  const undecidedN = rows.reduce((a, r) => a + r.undecided.length, 0);
  const list = (rs: typeof rows) => rs.map((r) => r.name).join(", ").replace(/, ([^,]*)$/, " and $1");
  const most = rows.filter((r) => r.executive === Math.max(...rows.map((x) => x.executive)));
  const fewest = rows.filter((r) => r.executive === Math.min(...rows.map((x) => x.executive)));

  return (
    <div className="min-h-screen" style={{ background: "var(--app-bg)", color: "var(--app-text-primary)" }}>
      <StandfirstHeader kicker="Internal" title="Statewide Elected Offices">
        Below governor, the 50 states fill <Fig>{offices}</Fig> offices, commissions, boards and courts by a statewide vote. The site will
        track <Fig>{trackedN}</Fig> of them as statewide races, the single-winner partisan contests{undecidedN ? <>, and <Fig>{undecidedN}</Fig> more wait{undecidedN === 1 ? "s" : ""} on a decision</> : null}.
        {" "}{list(most)} elect{most.length === 1 ? "s" : ""} the most statewide executives, <Fig>{most[0]?.executive}</Fig>; {list(fewest)} elect only a governor.
      </StandfirstHeader>

      <main className="mx-auto max-w-7xl space-y-10 px-4 pb-14 pt-7 sm:px-6 sm:pt-8">
        <section>
          <LedgerSectionHead label="States" meta="pick a state; the figure is the number of statewide races tracked there, + those still to decide" />
          <StateBoxes rows={rows} active={active?.abbr ?? null} />
        </section>

        {active && (d
          ? <StateDetail name={active.name} d={d} />
          : <section id="state"><LedgerSectionHead label={active.name} /><p className="text-sm" style={muted}>Not researched yet.</p></section>)}

        <TrackingPlan rows={rows} />

        <section>
          <LedgerSectionHead label="All states" meta="term in years for each office elected statewide · green bold = tracked, amber = to decide, grey = not tracked or tracked elsewhere · † term-limited · j on a ticket with the governor · a dot means not elected statewide" />
          <Comparison rows={rows} />
          <p className="mt-3 max-w-3xl text-xs leading-relaxed" style={veryMuted}>
            Offices are matched to columns by name, so a state&rsquo;s Chief Financial Officer counts as its treasurer and an office that fits no column is listed under Other executive.
            Boards counts statewide-elected commissions and education boards as bodies, not seats; Courts counts courts whose judges face the whole state&rsquo;s voters, retention votes included.
            US Senate and President are left out. Compiled in December 2026 from Ballotpedia, Wikipedia and state sources; the data is in data/statewideOffices.json.
          </p>
        </section>
      </main>
    </div>
  );
}
