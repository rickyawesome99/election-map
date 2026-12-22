/** A seat that changed party: a filled box in the gaining party's color, on the meta line's text baseline. */
export function FlipBadge({ from, to }: { from?: string | null; to: string }) {
  const color = to === "D" ? "var(--party-dem)" : to === "R" ? "var(--party-rep)" : "var(--party-ind)";
  return (
    <span
      className="ml-2 inline-block rounded-[2px] px-1.5 py-[3px] text-[10px] font-bold uppercase tracking-wider"
      style={{ background: color, color: "#fff", lineHeight: 1, verticalAlign: "baseline" }}
      title={from ? `Seat flipped ${from} → ${to}` : `Seat flipped to ${to}`}
    >
      Flip
    </span>
  );
}
