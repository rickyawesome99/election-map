import Link from "next/link";
import { notFound } from "next/navigation";
import { LedgerSectionHead } from "@/components/LedgerSectionHead";
import { StandfirstHeader } from "@/components/StandfirstHeader";
import { specialPastElectionHref } from "@/lib/pastElections";
import { statewideHref } from "@/lib/statewideRaces";
import { OFFICE_LABEL, formatSpecialDate, specialById, specialField, specialLead, specialSeatHref, specialsForSeat } from "@/lib/specialElections";
import { shownCandidate } from "@/lib/standard/names";

export const dynamicParams = true;

type Props = { params: Promise<{ id: string }> };

const PARTY_COLOR = { D: "var(--party-dem)", R: "var(--party-rep)", O: "var(--party-ind)" } as const;
const PARTY_NAME = { D: "Democratic", R: "Republican", O: "Other" } as const;

export async function generateMetadata({ params }: Props) {
  const s = specialById(decodeURIComponent((await params).id));
  if (!s) return { title: "Special election" };
  return { title: `${s.seat_label} special election, ${formatSpecialDate(s.date)}` };
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-0.5 py-2.5 text-sm" style={{ borderBottom: "1px solid var(--app-border)" }}>
      <dt className="w-40 shrink-0 text-[11px] font-bold uppercase tracking-wider" style={{ color: "var(--app-text-muted)", paddingTop: 2 }}>{label}</dt>
      <dd className="min-w-0 flex-1">{children}</dd>
    </div>
  );
}

export default async function SpecialPage({ params }: Props) {
  const s = specialById(decodeURIComponent((await params).id));
  if (!s) notFound();
  const field = [...specialField(s)].sort((a, b) => (b.votes ?? 0) - (a.votes ?? 0));
  const lead = specialLead(s);
  const listed = field.reduce((t, c) => t + (c.votes ?? 0), 0);
  const total = s.total_votes || listed;
  const other = total - listed;
  const seatHref = specialSeatHref(s);
  const fullHref = specialPastElectionHref(s) ?? (s.office === "statewide" ? statewideHref(s.seat, Number(s.date.slice(0, 4))) : undefined);
  const siblings = specialsForSeat(s.office, s.state, s.seat).filter((x) => x.id !== s.id);
  const winner = field.find((c) => c.winner) ?? field[0];
  const headline = winner
    ? lead.pts != null
      ? `${winner.name} won by ${lead.pts.toFixed(1)} points${lead.sameParty ? " over a candidate of the same party" : ""}.`
      : lead.unopposed ? `${winner.name} won without an opponent.` : `${winner.name} won; no vote count is on file.`
    : "No result is on file for this election yet.";

  return (
    <div className="min-h-screen" style={{ background: "var(--app-bg)", color: "var(--app-text-primary)" }}>
      <StandfirstHeader kicker="Special elections" href="/specials" hubLabel="Special elections" title={`${s.seat_label} special election`}>
        {formatSpecialDate(s.date)}{s.round === "runoff" ? " (runoff)" : ""}. {headline}
      </StandfirstHeader>
      <main className="mx-auto max-w-4xl px-4 pb-14 pt-7 sm:px-6 sm:pt-8">
        <section className="mb-10">
          <LedgerSectionHead label="Result" meta={s.round === "runoff" ? "The runoff is the entry; the first round is below" : s.round === "rcv-final" ? "Final ranked-choice round" : OFFICE_LABEL[s.office]} />
          {field.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm" style={{ borderCollapse: "collapse" }}>
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wider" style={{ color: "var(--app-text-muted)", borderBottom: "1px solid var(--app-border)" }}>
                    <th className="py-2 pr-3 font-bold">Candidate</th>
                    <th className="py-2 pr-3 font-bold">Party</th>
                    <th className="py-2 pr-3 text-right font-bold">Votes</th>
                    <th className="py-2 text-right font-bold">Share</th>
                  </tr>
                </thead>
                <tbody>
                  {field.map((c) => (
                    <tr key={`${c.name}-${c.party}`} style={{ borderBottom: "1px solid var(--app-border)" }}>
                      <td className="py-2 pr-3" style={{ fontWeight: c.winner ? 700 : 400 }}>{shownCandidate(c.name, s.state)}{c.incumbent ? " (incumbent)" : ""}{c.winner ? " ✓" : ""}</td>
                      <td className="py-2 pr-3 font-semibold" style={{ color: PARTY_COLOR[c.party] }}>{c.label && c.party === "O" ? c.label : PARTY_NAME[c.party]}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{c.votes != null ? c.votes.toLocaleString() : "—"}</td>
                      <td className="py-2 text-right tabular-nums">{c.votes != null && total ? `${((100 * c.votes) / total).toFixed(1)}%` : "—"}</td>
                    </tr>
                  ))}
                  {other > 0 && (
                    <tr style={{ borderBottom: "1px solid var(--app-border)", color: "var(--app-text-muted)" }}>
                      <td className="py-2 pr-3">Other and write-in</td>
                      <td />
                      <td className="py-2 pr-3 text-right tabular-nums">{other.toLocaleString()}</td>
                      <td className="py-2 text-right tabular-nums">{((100 * other) / total).toFixed(1)}%</td>
                    </tr>
                  )}
                  {total > 0 && (
                    <tr className="font-semibold">
                      <td className="py-2 pr-3">Total</td>
                      <td />
                      <td className="py-2 pr-3 text-right tabular-nums">{total.toLocaleString()}</td>
                      <td />
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm" style={{ color: "var(--app-text-muted)" }}>No candidates or votes are on file for this election.</p>
          )}
        </section>

        {s.counties && s.counties.length > 0 && (
          <section className="mb-10">
            <LedgerSectionHead label="By county" meta={`${s.counties.length} ${s.counties.length === 1 ? "county" : "counties"}; a county split between districts shows only its part of this one`} />
            <div className="overflow-x-auto">
              <table className="w-full text-sm" style={{ borderCollapse: "collapse" }}>
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wider" style={{ color: "var(--app-text-muted)", borderBottom: "1px solid var(--app-border)" }}>
                    <th className="py-2 pr-3 font-bold">County</th>
                    <th className="py-2 pr-3 text-right font-bold">{s.dem_candidate ? s.dem_candidate.split(" ").slice(-1)[0] : "Democratic"} (D)</th>
                    <th className="py-2 pr-3 text-right font-bold">{s.rep_candidate ? s.rep_candidate.split(" ").slice(-1)[0] : "Republican"} (R)</th>
                    <th className="py-2 pr-3 text-right font-bold">Total</th>
                    <th className="py-2 text-right font-bold">Margin</th>
                  </tr>
                </thead>
                <tbody>
                  {s.counties.map(([name, d, r, t]) => {
                    const m = t > 0 ? (100 * (r - d)) / t : null;
                    return (
                      <tr key={name} style={{ borderBottom: "1px solid var(--app-border)" }}>
                        <td className="py-1.5 pr-3">{name}</td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">{d.toLocaleString()}</td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">{r.toLocaleString()}</td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">{t.toLocaleString()}</td>
                        <td className="py-1.5 text-right font-semibold tabular-nums" style={{ color: m == null || m === 0 ? "var(--app-text-muted)" : m > 0 ? "var(--party-rep)" : "var(--party-dem)" }}>
                          {m == null ? "—" : m === 0 ? "EVEN" : `${m > 0 ? "R" : "D"}+${Math.abs(m).toFixed(1)}`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <section className="mb-10">
          <LedgerSectionHead label="About this election" />
          <dl>
            <Info label="Seat">{seatHref ? <Link prefetch={false} href={seatHref} className="underline underline-offset-2">{s.seat_label}</Link> : s.seat_label}</Info>
            {fullHref && <Info label="Full results"><Link prefetch={false} href={fullHref} className="underline underline-offset-2">Map, counties and the seat&apos;s other elections</Link></Info>}
            <Info label="Decided">{formatSpecialDate(s.date)}{s.first_round_date ? `; first round ${formatSpecialDate(s.first_round_date)}` : ""}</Info>
            {s.vacated_by && <Info label="Vacancy">{s.vacated_by}{s.reason ? `. ${s.reason}` : ""}</Info>}
            {s.first_round && <Info label="First round">{s.first_round}</Info>}
            <Info label="Counts toward TPL">{s.tpl_used === 1 ? "Yes" : "No"}. {s.tpl_reason}.</Info>
            {s.note && <Info label="Note">{s.note}</Info>}
            <Info label="Source">{s.source_url ? <a href={s.source_url} className="underline underline-offset-2" rel="noopener noreferrer" target="_blank">{s.source}</a> : s.source}</Info>
          </dl>
        </section>

        {siblings.length > 0 && (
          <section>
            <LedgerSectionHead label="Other special elections for this seat" />
            <ul className="text-sm">
              {siblings.map((x) => (
                <li key={x.id} className="py-2" style={{ borderBottom: "1px solid var(--app-border)" }}>
                  <Link prefetch={false} href={`/specials/${encodeURIComponent(x.id)}`} className="underline underline-offset-2">{formatSpecialDate(x.date)}</Link>
                  {x.winner ? `: ${x.winner} (${x.winner_party === "O" ? "I" : x.winner_party})` : ""}
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
