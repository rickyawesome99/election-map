import { winChanceLabel } from "@/components/RaceHero";
import { PILL } from "@/components/RaceHeroPills";
import { fmtLean, formatProjectedMargin, getRatingColors, leanColor, projectedMarginColor } from "@/lib/colorScale";

export type LineStat = { label: string; value: string; color: string };

/** One small line of figures: what they are, an optional rating pill, then each figure in its party's color. Client-safe. */
export function StatLine({ label, rating, stats }: { label: string; rating?: string | null; stats: LineStat[] }) {
  const c = rating ? getRatingColors(rating) : null;
  return (
    <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[13px]" style={{ color: "var(--app-text-muted)" }}>
      <span className="flex items-center gap-2">{label}{c && <> <span className={PILL} style={{ background: c.bg, color: c.text }}>{rating}</span></>}</span>
      {stats.map((s) => (
        <span key={s.label} className="whitespace-nowrap">{s.label} <b className="font-bold tabular-nums" style={{ color: s.color }}>{s.value}</b></span>
      ))}
    </div>
  );
}

/** The final forecast's headline figures for a House, Senate or governor race, above its election section. */
export default function ForecastLine({ year, rating, projectedMargin, pollMargin, marketDemProb, tpl }: {
  year: number;
  rating: string;
  projectedMargin: number;
  pollMargin: number | null;
  marketDemProb: number | null;
  /** The district's or state's TPL (R-positive). */
  tpl: number;
}) {
  const market = marketDemProb == null ? null : winChanceLabel(marketDemProb);
  return (
    <StatLine
      label={`${year} forecast`}
      rating={rating}
      stats={[
        { label: "Proj.", value: formatProjectedMargin(projectedMargin), color: projectedMarginColor(projectedMargin) },
        { label: "Polls", value: fmtLean(pollMargin), color: leanColor(pollMargin) },
        { label: "Markets", value: market?.text ?? "—", color: market == null ? leanColor(null) : market.party === "D" ? "var(--party-dem)" : "var(--party-rep)" },
        { label: "TPL", value: fmtLean(tpl), color: leanColor(tpl) },
      ]}
    />
  );
}
