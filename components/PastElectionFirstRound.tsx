import Image from "next/image";
import CandidateLink from "@/components/CandidateLink";
import FirstRoundTable, { type FirstRoundColumn, type FirstRoundRow } from "@/components/FirstRoundTable";
import PastElectionMapPanel from "@/components/PastElectionMapPanel";
import { LedgerSectionHead } from "@/components/LedgerSectionHead";
import { candidatePhoto } from "@/lib/candidatePhotos";
import { fmtMargin, marginColor } from "@/lib/colorScale";
import { countyHref } from "@/lib/countyHref";
import { lastName } from "@/lib/personName";
import { pastElectionHref, type PastElection } from "@/lib/pastElections";
import type { FirstRound, FirstRoundParty } from "@/lib/firstRound";

// The "First round" view of a past-election page (components/RoundSwitch.tsx picks it), laid out as
// the runoff view is: eyebrow, headline, candidate cards and three figures on the left, the county
// map on the right, then the county table and (statewide races) the congressional districts. The
// map and each table's margin are the party vote: every Republican candidate less every Democratic
// one; the county card and the columns list the candidates. The model and the polls belong to the runoff.

const PARTY_NAME: Record<FirstRoundParty, string> = { D: "Democrat", R: "Republican", L: "Libertarian", G: "Green", I: "Independent", N: "No party", W: "Write-ins", O: "Other" };
const partyColor = (p: FirstRoundParty) => (p === "D" ? "var(--party-dem)" : p === "R" ? "var(--party-rep)" : "var(--party-ind)");
const side = (p: FirstRoundParty): "D" | "R" | "I" => (p === "D" || p === "R" ? p : "I");
const MUTED = { color: "var(--app-text-muted)" };
const VERY_MUTED = { color: "var(--app-text-very-muted)" };
/** Columns in the tables: everyone with 5% or more, at least the two finalists, at most five. */
const COLUMN_MIN_SHARE = 5, COLUMN_MAX = 5;
/** Beside the map: the two finalists as cards, then this many more as short rows; the rest are summed. */
const SHORT_ROWS = 4;
/** Candidates listed in a county's hover card. */
const CARD_ROWS = 5;
const fmtInt = (n: number) => n.toLocaleString("en-US");

function longDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export default function PastElectionFirstRound({ e, round }: { e: PastElection; round: FirstRound }) {
  const pct = (v: number, t = round.total) => (t > 0 ? (v / t) * 100 : 0);
  const cands = round.candidates;
  const [first, second] = cands;
  const shown = cands.filter((c, i) => i < 2 || (pct(c.votes) >= COLUMN_MIN_SHARE && c.party !== "W")).slice(0, COLUMN_MAX);
  const idx = shown.map((c) => cands.indexOf(c));
  const columns: FirstRoundColumn[] = shown.map((c) => ({ name: lastName(c.name), party: c.party, color: partyColor(c.party) }));
  // Party vote of one row of votes (a county, a district, the whole race): R-positive, points of all votes.
  const bloc = (votes: number[], total: number) => {
    const dem = votes.reduce((a, v, i) => a + (cands[i].party === "D" ? v : 0), 0), rep = votes.reduce((a, v, i) => a + (cands[i].party === "R" ? v : 0), 0);
    return { dem, rep, margin: total > 0 ? ((rep - dem) / total) * 100 : 0 };
  };
  const toRow = (id: string, name: string, href: string | null, votes: number[], total: number, mark?: string): FirstRoundRow => {
    const v = idx.map((i) => votes[i] ?? 0);
    return { id, name, href, votes: v, others: total - v.reduce((a, b) => a + b, 0), total, margin: bloc(votes, total).margin, mark };
  };
  const areaPlural = e.stateAbbr === "LA" ? "Parishes" : e.stateAbbr === "AK" ? "Boroughs" : "Counties";
  const areaNoun = e.stateAbbr === "LA" ? "parish" : e.stateAbbr === "AK" ? "borough" : "county";
  const st = e.stateAbbr.toLowerCase();
  const anyEstimated = (round.districts ?? []).some((d) => d.est >= 0.005);
  const race = bloc(cands.map((c) => c.votes), round.total);
  const nD = cands.filter((c) => c.party === "D").length, nR = cands.filter((c) => c.party === "R").length;
  const short = cands.slice(2, 2 + SHORT_ROWS);
  const rest = cands.slice(2 + SHORT_ROWS);
  const restVotes = rest.reduce((a, c) => a + c.votes, 0);
  const leadVotes = first.votes - second.votes;
  // What followed: a runoff, ranked-choice rounds, or nothing (won on first choices).
  const mode = round.mode ?? "runoff";
  const badge = (c: typeof first) => (mode === "runoff" ? "To runoff" : mode === "rcv" ? "Final round" : c === first ? "Winner" : null);
  const headline = mode === "runoff" ? `No majority: ${first.name} and ${second.name} advance to a runoff`
    : mode === "rcv" ? `No majority on first choices: ${first.name} and ${second.name} reach the final round`
    : `${first.name} wins a majority on first choices`;
  const standfirst = mode === "runoff" ? `${first.name} led with ${pct(first.votes).toFixed(1)}%, short of the majority needed to win outright. The runoff was held ${round.runoffDate ? longDate(round.runoffDate) : "later"}.`
    : mode === "rcv" ? `${first.name} led with ${pct(first.votes).toFixed(1)}% of first choices, short of a majority, so the trailing candidates were eliminated and their ballots counted for the next choice marked.`
    : `${first.name} took ${pct(first.votes).toFixed(1)}% of first choices, so no ranked-choice round was counted.`;

  const mapCounties = round.counties.map((c) => {
    const b = bloc(c.votes, c.total);
    const field = c.votes.map((v, i) => ({ name: cands[i].name, tag: cands[i].party, party: side(cands[i].party), pct: pct(v, c.total), votes: v }))
      .filter((r) => r.votes > 0 && r.tag !== "W").sort((a, z) => z.votes - a.votes).slice(0, CARD_ROWS);
    return { fips: c.fips, name: c.name, prevMargin: null, result: { demVotes: b.dem, repVotes: b.rep, totalVotes: c.total, demPct: pct(b.dem, c.total), repPct: pct(b.rep, c.total), margin: b.margin, field } };
  });

  const card = (c: FirstRound["candidates"][number]) => {
    const color = partyColor(c.party), photo = candidatePhoto(c.name, e.stateAbbr);
    return (
      <div key={c.name} className="grid items-center py-[11px]" style={{ gridTemplateColumns: "4px 60px minmax(0,1fr) auto", borderBottom: "1px solid var(--app-border)" }}>
        <span className="h-12 rounded-sm" style={{ background: color }} />
        <div className="ml-1.5 h-16 w-[54px] overflow-hidden rounded" style={{ background: "var(--app-tab-bg)" }}>
          {photo
            ? <Image src={photo} alt={c.name} width={108} height={128} className="h-full w-full object-cover object-top" />
            : <div className="flex h-full w-full items-center justify-center text-base font-bold" style={VERY_MUTED}>{c.party}</div>}
        </div>
        <div className="ml-3 min-w-0">
          <div className="min-w-0 text-[17px] font-semibold leading-tight" style={{ color: "var(--app-text-primary)" }}>
            <CandidateLink name={c.name} state={e.stateAbbr} className="hover:underline">{c.name}</CandidateLink>
            {badge(c) && <span className="ml-2 inline-block whitespace-nowrap rounded px-1.5 py-0.5 align-[2px] text-[10.5px] font-bold uppercase leading-none tracking-wider" style={{ background: `color-mix(in srgb, ${color} 18%, transparent)`, color }}>{badge(c)}</span>}
          </div>
          <div className="mt-0.5 text-[12.5px]" style={MUTED}>{PARTY_NAME[c.party]}</div>
        </div>
        <div className="ml-3 text-right">
          <div className="tabular-nums" style={{ fontFamily: "var(--font-serif)", fontSize: "1.75rem", fontWeight: 700, lineHeight: 1.1, color }}>{pct(c.votes).toFixed(1)}%</div>
          <div className="mt-0.5 text-[12.5px] tabular-nums" style={MUTED}>{fmtInt(c.votes)}</div>
        </div>
      </div>
    );
  };
  // A short row, as the runoff view's "Others" line: bar, name with party letter, share over votes.
  const line = (key: string, name: React.ReactNode, color: string, votes: number, muted: boolean) => (
    <div key={key} className="grid items-center py-1.5" style={{ gridTemplateColumns: "4px 60px minmax(0,1fr) auto", borderBottom: "1px solid var(--app-border)" }}>
      <span className="h-6 rounded-sm" style={{ background: color, opacity: 0.6 }} />
      <span />
      <div className="ml-3 min-w-0 truncate text-[13px] font-semibold" style={{ color: muted ? "var(--app-text-muted)" : "var(--app-text-primary)" }}>{name}</div>
      <div className="ml-3 flex items-baseline gap-2.5 text-right tabular-nums">
        <span className="text-[11px]" style={MUTED}>{fmtInt(votes)}</span>
        <span className="min-w-[3.2em] text-sm font-bold" style={{ color: muted ? "var(--app-text-muted)" : color }}>{pct(votes).toFixed(1)}%</span>
      </div>
    </div>
  );
  const tile = (label: string, value: React.ReactNode, color: string | undefined, sub: string) => (
    <div style={{ borderTop: "1px solid var(--app-border)", paddingTop: 6 }}>
      <div className="text-[10.5px] font-bold uppercase tracking-wider" style={MUTED}>{label}</div>
      <div className="tabular-nums" style={{ fontFamily: "var(--font-serif)", fontSize: "1.25rem", fontWeight: 700, color }}>{value}</div>
      <div className="text-[11px] tabular-nums" style={MUTED}>{sub}</div>
    </div>
  );

  return (
    <>
      <section className="mt-2" style={{ borderTop: "2px solid var(--app-text-primary)", paddingTop: "1.25rem" }} aria-label="First round result">
        <div className="grid gap-x-8 gap-y-6 md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wider" style={MUTED}>
              {[e.officeLabel, e.seatClass != null ? `Class ${e.seatClass}` : null, e.isSpecial ? "Special election" : null, `${round.label}, ${longDate(round.date)}`].filter(Boolean).join(" · ")}
            </div>
            <h1 className="mt-1.5" style={{ fontFamily: "var(--font-serif)", fontSize: "clamp(1.6rem, 3.4vw, 2rem)", fontWeight: 700, lineHeight: 1.15, letterSpacing: "-0.01em", textWrap: "balance" }}>
              {headline}
            </h1>
            <p className="mt-1.5 text-[13px]" style={MUTED}>
              {standfirst}
            </p>

            <div className="mt-[14px]">
              {card(first)}
              {card(second)}
              {short.map((c) => line(c.name, <><CandidateLink name={c.name} state={e.stateAbbr} className="hover:underline">{c.name}</CandidateLink> <span className="font-bold" style={{ color: partyColor(c.party) }}>({c.party})</span></>, partyColor(c.party), c.votes, false))}
              {rest.length > 0 && line("rest", `${rest.length} other${rest.length === 1 ? "" : "s"}`, "var(--party-ind-fill)", restVotes, true)}
            </div>

            <div className="mt-3 grid grid-cols-3 gap-3">
              {tile("Party vote", fmtMargin(race.margin), marginColor(race.margin), `${nR} R ${pct(race.rep).toFixed(1)}% · ${nD} D ${pct(race.dem).toFixed(1)}%`)}
              {tile("First place", `${first.party}+${(pct(first.votes) - pct(second.votes)).toFixed(1)}`, partyColor(first.party), `${fmtInt(leadVotes)} votes over ${lastName(second.name)}`)}
              {tile("Ballots", round.total >= 1e6 ? `${(round.total / 1e6).toFixed(2)}M` : fmtInt(round.total), undefined, e.totalVotes == null ? "" : mode === "runoff" ? `${fmtInt(e.totalVotes)} in the runoff` : mode === "rcv" ? `${fmtInt(e.totalVotes)} counted in the final round` : "")}
            </div>
          </div>

          <div className="min-w-0 md:relative md:min-h-[420px]">
            <div className="md:absolute md:inset-0">
              <PastElectionMapPanel
                stateAbbr={e.stateAbbr}
                stateName={e.stateName}
                dem={{ name: "Democrats", party: "D" }}
                rep={{ name: "Republicans", party: "R" }}
                counties={mapCounties}
                previous={null}
                house={e.house ? { piecesUrl: e.house.piecesUrl, district: e.house.district, label: e.seatId.toUpperCase(), linesChanged: e.house.linesChanged } : null}
                noSwing
                areaSingular={areaNoun}
                areaPlural={areaPlural.toLowerCase()}
              />
            </div>
          </div>
        </div>
        <p className="mt-2 text-[11px]" style={VERY_MUTED}>
          The map is coloured by the party vote: every Republican candidate&rsquo;s votes less every Democratic candidate&rsquo;s. Each {areaNoun}&rsquo;s card lists its leading candidates.
        </p>
      </section>

      {rest.length > 0 && (
        <section className="mt-6" aria-label="All candidates">
          <LedgerSectionHead label="All candidates" meta={`${cands.length} on the ballot`} />
          <div className="grid gap-x-10 md:grid-cols-2">
            {[cands.slice(0, Math.ceil(cands.length / 2)), cands.slice(Math.ceil(cands.length / 2))].map((half, h) => (
              <table key={h} className="w-full border-collapse text-[13px]">
                <tbody>
                  {half.map((c, i) => (
                    <tr key={`${c.name}-${i}`} className="border-b" style={{ borderColor: "var(--app-border)" }}>
                      <td className="py-1.5 pr-3 font-semibold" style={{ color: "var(--app-text-primary)" }}>
                        {c.party === "W" ? c.name : <CandidateLink name={c.name} state={e.stateAbbr} className="hover:underline">{c.name}</CandidateLink>}{" "}
                        {c.party !== "W" && <span className="font-bold" style={{ color: partyColor(c.party) }} title={PARTY_NAME[c.party]}>({c.party})</span>}
                      </td>
                      <td className="py-1.5 pr-3 text-right tabular-nums" style={MUTED}>{fmtInt(c.votes)}</td>
                      <td className="w-[4.2em] py-1.5 text-right font-bold tabular-nums" style={{ color: partyColor(c.party) }}>{pct(c.votes).toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ))}
          </div>
        </section>
      )}

      <FirstRoundTable
        label={areaPlural}
        noun={areaNoun}
        columns={columns}
        rows={round.counties.map((c) => toRow(c.fips, c.name, countyHref(c.fips) ?? null, c.votes, c.total))}
        note={e.office === "house" ? `Only the district's share of each ${areaNoun} is counted.` : undefined}
      />

      {round.districts && round.districts.length > 1 && (
        <FirstRoundTable
          label="Congressional districts"
          noun="district"
          columns={columns}
          rows={round.districts.map((d) => {
            const id = `${st}-${String(d.district).padStart(2, "0")}`;
            return toRow(id, id.toUpperCase(), pastElectionHref("house", id, e.year % 2 === 0 ? e.year : e.year - 1) ?? `/house/${id}`, d.votes, d.total, d.est >= 0.005 ? "~" : undefined);
          })}
          note={`Districts as drawn for the ${e.year % 2 === 0 ? e.year : e.year - 1} U.S. House election. A district made of whole ${areaPlural.toLowerCase()} is exact.${anyEstimated ? ` ~ Part of the district lies in a ${areaNoun} divided between districts; that ${areaNoun}'s votes are split candidate by candidate the way its Democratic, Republican and total vote split on each side of the line in the nearest top-of-the-ticket contest with precinct returns, so the figures are estimates.` : ""}`}
        />
      )}

      <p className="mt-3 text-[11px]" style={VERY_MUTED}>
        Source: {round.source}. Party vote is every Republican candidate less every Democratic candidate, in points of all votes cast{e.partyMargin != null ? "; it is the figure TPL reads for this race" : ""}.{e.stateAbbr === "AK" ? " Alaska counts absentee, early and questioned ballots by state House district: each district's are placed in its boroughs in proportion to each candidate's election-day vote there." : ""}{cands.length > shown.length ? ` The tables give a column to each candidate with ${COLUMN_MIN_SHARE}% or more; the rest are in Others.` : ""}
      </p>
    </>
  );
}
