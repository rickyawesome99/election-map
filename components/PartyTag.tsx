/** "(D)" / "(R)" / "(I)" after a candidate's name, in small muted type, so a reader never has to
 *  tell the party from the name's colour alone (colour-blind readers). Renders nothing for a
 *  party outside D/R/I or none. Size and spacing come from the caller's className. */
export function partyLetter(party: string | null | undefined): "D" | "R" | "I" | null {
  if (party === "D" || party === "R" || party === "I") return party;
  return null;
}

export default function PartyTag({ party, className = "ml-1 text-[0.72em]" }: { party: string | null | undefined; className?: string }) {
  const p = partyLetter(party);
  if (!p) return null;
  return (
    <span className={`shrink-0 font-semibold ${className}`} style={{ color: "var(--app-text-very-muted)", fontFamily: "var(--font-sans)" }}>
      ({p})
    </span>
  );
}
