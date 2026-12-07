import { getRaceColor } from "@/lib/colorScale";

const STEPS = [-20, -10, -3, -0.5, 0.5, 3, 10, 20];

/** The eight-step margin key, "D ▪▪▪▪▪▪▪▪ R": the letters name the parties so the key never rests
 *  on colour alone. */
export default function MarginKey({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 ${className}`}>
      <span className="text-[10px] font-bold leading-none" style={{ color: "var(--party-dem)" }}>D</span>
      <span className="flex items-center gap-px" aria-hidden="true">
        {STEPS.map((m) => <i key={m} className="block h-2 w-3.5" style={{ background: getRaceColor(m) }} />)}
      </span>
      <span className="text-[10px] font-bold leading-none" style={{ color: "var(--party-rep)" }}>R</span>
    </span>
  );
}
