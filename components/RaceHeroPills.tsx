import Link from "next/link";
// The pill row above a race page's title: state · office.

// State and office pills are links, so they read in the primary text color.
const LINK_PILL = { background: "var(--app-tab-bg)", color: "var(--app-text-primary)" } as const;
/** Every pill shares this size: the forecast line's rating pill uses it too. */
export const PILL = "text-xs font-bold px-2.5 py-1 rounded-full shrink-0";

const OFFICE = {
  house: { label: "U.S. House", href: "/house" },
  senate: { label: "U.S. Senate", href: "/senate" },
  governor: { label: "Governor", href: "/governor" },
} as const;

export function StatePill({ name, abbr }: { name: string; abbr: string }) {
  return (
    <Link prefetch={false} href={`/states/${abbr.toLowerCase()}`} aria-label={`View ${name} state page`} className={`${PILL} ix-lift hover:underline`} style={LINK_PILL}>
      {name}
    </Link>
  );
}

/** Links to the office's tab under Forecast. */
export function OfficePill({ office }: { office: keyof typeof OFFICE }) {
  const o = OFFICE[office];
  return (
    <Link prefetch={false} href={o.href} aria-label={`${o.label} forecast`} className={`${PILL} ix-lift hover:underline`} style={LINK_PILL}>
      {o.label}
    </Link>
  );
}
