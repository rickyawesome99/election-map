import Image from "next/image";
import type { ReactNode } from "react";

// Who holds a seat and its facts, under the heading of every race and district page: the House,
// Senate and governor pages (SeatHeader.tsx) and the legislative district pages
// (atlas/AtlasDistrictDetail.tsx). Client-safe: no data imports.

export type Party = "D" | "R" | "I";
export const PARTY_COLOR: Record<Party, string> = { D: "var(--party-dem)", R: "var(--party-rep)", I: "var(--party-ind)" };
export const PARTY_NAME: Record<Party, string> = { D: "Democrat", R: "Republican", I: "Independent" };

export const SERIF = { fontFamily: "var(--font-serif)", fontWeight: 700, color: "var(--app-text-primary)" } as const;

/** A small label over a serif value, like the page's other facts (LedgerFacts). */
export function SeatFact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="block min-w-0">
      <span className="block text-[10.5px] font-bold uppercase tracking-wider" style={{ color: "var(--app-text-muted)" }}>{label}</span>
      <span className="mt-0.5 block text-base sm:text-[1.2rem]" style={{ ...SERIF, lineHeight: 1.2 }}>{children}</span>
    </span>
  );
}

/** The holder: a framed photo (the party's emblem where there is none), the name in the serif and the party.
 *  `small` is for a district with several members. */
export function SeatHolder({ name, party, photo, small = false }: { name: ReactNode; party: Party | null; photo?: string | null; small?: boolean }) {
  const color = party ? PARTY_COLOR[party] : "var(--app-text-muted)";
  return (
    <div className={`flex items-center ${small ? "gap-3" : "gap-4"}`}>
      <div className={`shrink-0 overflow-hidden ${small ? "h-12 w-12 rounded-[10px]" : "h-[5.25rem] w-[5.25rem] rounded-[14px]"}`} style={{ border: `${small ? 2 : 3}px solid ${color}`, background: "var(--app-tab-bg)" }}>
        {photo ? <Image src={photo} alt="" width={168} height={168} className="h-full w-full object-cover object-top" />
          : party === "D" || party === "R" ? <Image src={`/candidates/placeholder-${party === "D" ? "democrat" : "republican"}.png`} alt="" width={168} height={168} className={`h-full w-full object-contain ${small ? "p-1" : "p-2"}`} />
          : (
            <svg viewBox="0 0 64 80" className="h-full w-full" fill="none" aria-hidden>
              <circle cx="32" cy="28" r="14" fill="var(--app-border)" />
              <ellipse cx="32" cy="76" rx="25" ry="18" fill="var(--app-border)" />
            </svg>
          )}
      </div>
      <div className="min-w-0">
        <div className={small ? "text-[1.15rem]" : "text-[1.5rem] sm:text-[1.8rem]"} style={{ ...SERIF, lineHeight: 1.05, letterSpacing: "-0.01em", textWrap: "balance" }}>{name}</div>
        {party && <div className={`font-medium ${small ? "mt-0.5 text-xs" : "mt-1 text-sm"}`} style={{ color }}>{PARTY_NAME[party]}{!small && " · Incumbent"}</div>}
      </div>
    </div>
  );
}
