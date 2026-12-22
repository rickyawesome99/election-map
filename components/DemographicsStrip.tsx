import type { Demographics } from "@/data/demographics";

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <span style={{ color: "var(--app-text-primary)" }}>
      <b className="font-bold">{value}</b> {label}
    </span>
  );
}

type RaceSegment = { label: string; pct: number };

// Darkest first, as a share of the page's text colour, so the bar reads in light and dark mode.
const RACE_SHADES = [78, 52, 34, 22, 12];

/**
 * The race shares in the row's own figure style (serif value over a muted label, the label keyed
 * by a small swatch), with a thin 100% bar under the group as the picture of the mix.
 */
function RaceFigures({ segments }: { segments: RaceSegment[] }) {
  const shade = (i: number) => `color-mix(in srgb, var(--app-text-primary) ${RACE_SHADES[i] ?? 12}%, transparent)`;
  return (
    <div className="flex min-w-0 flex-col gap-2.5" style={{ flex: "0 1 auto" }}>
      <dl className="flex flex-wrap gap-x-9 gap-y-3">
        {segments.map((s, i) => (
          <div key={s.label}>
            <dd className="tabular-nums" style={{ fontFamily: "var(--font-serif)", fontSize: "1.25rem", fontWeight: 700, color: "var(--app-text-primary)" }}>{s.pct.toFixed(1)}%</dd>
            <dt className="flex items-center gap-1.5 text-xs" style={{ color: "var(--app-text-muted)" }}>
              <span aria-hidden className="inline-block h-2 w-2 rounded-[2px]" style={{ background: shade(i) }} />
              {s.label}
            </dt>
          </div>
        ))}
      </dl>
      <div aria-hidden className="flex h-1.5 gap-px overflow-hidden rounded-full">
        {segments.map((s, i) => <div key={s.label} style={{ width: `${s.pct}%`, background: shade(i) }} />)}
      </div>
    </div>
  );
}

/**
 * The inline demographic summary shared by county, district and state pages. Takes the same
 * shape everywhere (data/demographics.ts's Demographics, which data/countyDemographics.ts's
 * CountyDemographics is a subset of) and simply omits any figure its source does not carry.
 */
export default function DemographicsStrip({
  population,
  collegePct,
  whitePct,
  blackPct,
  hispanicPct,
  asianPct,
  medianHouseholdIncome,
  layout = "inline",
}: Demographics & { /** "grid": figures over labels, for the race pages' Demographics subsection. */ layout?: "inline" | "grid" }) {
  const stats: { label: string; value: string }[] = [];
  if (population != null) stats.push({ label: "population", value: population.toLocaleString() });
  if (collegePct != null) stats.push({ label: "college", value: `${collegePct.toFixed(1)}%` });
  if (whitePct != null) stats.push({ label: "white", value: `${whitePct.toFixed(1)}%` });
  if (blackPct != null) stats.push({ label: "Black", value: `${blackPct.toFixed(1)}%` });
  if (hispanicPct != null) stats.push({ label: "Hispanic", value: `${hispanicPct.toFixed(1)}%` });
  if (asianPct != null) stats.push({ label: "Asian", value: `${asianPct.toFixed(1)}%` });
  if (medianHouseholdIncome != null) stats.push({ label: "median income", value: `$${medianHouseholdIncome.toLocaleString()}` });

  if (stats.length === 0) return null;

  if (layout === "grid") {
    // Size of the place first (population, median income, college) as figures; the race shares
    // beside them in the same style, tied together by a thin 100% bar. Greys only: party colour on this site means partisan lean.
    const figures = ["population", "median income", "college"]
      .map((l) => stats.find((s) => s.label === l))
      .filter((s): s is { label: string; value: string } => s != null);
    const race: RaceSegment[] = [
      { label: "White", pct: whitePct },
      { label: "Hispanic", pct: hispanicPct },
      { label: "Black", pct: blackPct },
      { label: "Asian", pct: asianPct },
    ].filter((s): s is RaceSegment => s.pct != null);
    if (race.length > 0) {
      const other = 100 - race.reduce((a, s) => a + s.pct, 0);
      if (other >= 0.05) race.push({ label: "Other", pct: other });
    }
    return (
      <div className="flex flex-wrap items-start gap-x-9 gap-y-4">
        <dl className="flex flex-wrap gap-x-9 gap-y-3">
          {figures.map((s) => (
            <div key={s.label}>
              <dd className="tabular-nums" style={{ fontFamily: "var(--font-serif)", fontSize: "1.25rem", fontWeight: 700, color: "var(--app-text-primary)" }}>{s.value}</dd>
              <dt className="text-xs" style={{ color: "var(--app-text-muted)" }}>{s.label[0].toUpperCase() + s.label.slice(1)}</dt>
            </div>
          ))}
        </dl>
        {race.length > 0 && <RaceFigures segments={race} />}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1.5 text-sm">
      {stats.map((s) => (
        <Stat key={s.label} value={s.value} label={s.label} />
      ))}
    </div>
  );
}
