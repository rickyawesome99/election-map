import { LedgerSectionHead } from "@/components/LedgerSectionHead";
import { Fig, StandfirstHeader } from "@/components/StandfirstHeader";
import SpecialsTable, { type SpecialRow } from "@/components/specials/SpecialsTable";
import { specialPastElectionHref } from "@/lib/pastElections";
import { statewideHref } from "@/lib/statewideRaces";
import { OFFICE_LABEL, allSpecials, formatSpecialDate, specialHref, specialLead, specialSeatHref, type SpecialOffice } from "@/lib/specialElections";

const withHash = (href: string | null) => (href ? `${href}#electoral-history` : undefined);

export const metadata = {
  title: "Special Elections, 2012–2026",
  description: "Every special election for U.S. House, U.S. Senate, governor, state legislature and tracked statewide offices since November 2012, with results.",
};

export default function SpecialsPage() {
  const all = allSpecials();
  const rows: SpecialRow[] = [...all]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((s) => {
      const lead = specialLead(s);
      const result = lead.pts != null
        ? lead.sameParty ? `${lead.party}+${lead.pts.toFixed(1)} (same party)` : `${lead.party === "O" ? "I" : lead.party}+${lead.pts.toFixed(1)}`
        : lead.unopposed && s.winner ? "Unopposed" : "No count";
      return {
        id: s.id,
        // A special held in the regular files opens its full past-election page (map, counties, districts).
        // The race's own page: the full past-election page (House, Senate, governor, statewide), or for a
        // legislative special its district's Electoral History. The date opens this list's summary page.
        href: specialPastElectionHref(s)
          ?? (s.office === "statewide" ? statewideHref(s.seat, Number(s.date.slice(0, 4))) : undefined)
          ?? (s.office === "state-house" || s.office === "state-senate" ? withHash(specialSeatHref(s)) : undefined)
          ?? specialHref(s),
        detailsHref: specialHref(s),
        date: s.date,
        dateLabel: formatSpecialDate(s.date),
        office: s.office,
        officeLabel: OFFICE_LABEL[s.office],
        state: s.state,
        seat: s.seat_label,
        winner: s.winner ?? "",
        winnerParty: (s.winner_party === "D" || s.winner_party === "R" ? s.winner_party : "O") as "D" | "R" | "O",
        result,
        isNew: !s.tracked_before,
        tpl: s.tpl_used === 1 ? "yes" : s.tpl === 1 ? "unused" : "no",
        tplReason: s.tpl_reason ?? "",
      };
    });
  const offices = (Object.keys(OFFICE_LABEL) as SpecialOffice[]).filter((o) => all.some((s) => s.office === o)).map((o) => [o, OFFICE_LABEL[o]] as [string, string]);
  const states = [...new Set(all.map((s) => s.state))].sort();
  const years = [...new Set(all.map((s) => s.date.slice(0, 4)))].sort().reverse();
  const added = all.filter((s) => !s.tracked_before).length;
  const tpl = all.filter((s) => s.tpl_used === 1).length;

  return (
    <div className="min-h-screen" style={{ background: "var(--app-bg)", color: "var(--app-text-primary)" }}>
      <StandfirstHeader kicker="Reference" title="Special Elections">
        <Fig>{all.length.toLocaleString()}</Fig> special elections since the November 2012 general election, for U.S. House, U.S. Senate, governor, state
        legislatures and the statewide offices the site tracks. <Fig>{added.toLocaleString()}</Fig> were added in the December 2026 sweep, and{" "}
        <Fig>{tpl.toLocaleString()}</Fig> count toward TPL.
      </StandfirstHeader>
      <main className="mx-auto max-w-7xl px-4 pb-14 pt-7 sm:px-6 sm:pt-8">
        <section>
          <LedgerSectionHead label="Every special election" meta="Newest first. A runoff race is listed on the day it was decided." />
          <SpecialsTable rows={rows} offices={offices} states={states} years={years} />
          <p className="mt-5 max-w-3xl text-xs leading-relaxed" style={{ color: "var(--app-text-very-muted)" }}>
            A special election counts toward TPL only when it was held on the state&rsquo;s regular November election day in a year the state elected its
            U.S. House members or its legislature, and the same seat&rsquo;s regular election was not on the same ballot. Every other special is shown
            here and on its seat&rsquo;s page but left out of the baseline.
          </p>
        </section>
      </main>
    </div>
  );
}
