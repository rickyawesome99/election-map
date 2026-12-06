"""The tracked statewide races, read from data/statewideOffices.json.

One Race per election of a tracked office (lib/statewideOffices.ts explains the tracking marks).
A seat on a multi-member body is its own seat id, so "previous election of this seat" means the
same seat six years earlier, not last cycle's race for a different seat.
"""
import json
import re
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OFFICES = ROOT / "data" / "statewideOffices.json"

STATE_NAMES = {"AL": "Alabama", "AK": "Alaska", "AZ": "Arizona", "AR": "Arkansas", "CA": "California", "CO": "Colorado", "CT": "Connecticut", "DE": "Delaware", "FL": "Florida", "GA": "Georgia", "HI": "Hawaii", "ID": "Idaho", "IL": "Illinois", "IN": "Indiana", "IA": "Iowa", "KS": "Kansas", "KY": "Kentucky", "LA": "Louisiana", "ME": "Maine", "MD": "Maryland", "MA": "Massachusetts", "MI": "Michigan", "MN": "Minnesota", "MS": "Mississippi", "MO": "Missouri", "MT": "Montana", "NE": "Nebraska", "NV": "Nevada", "NH": "New Hampshire", "NJ": "New Jersey", "NM": "New Mexico", "NY": "New York", "NC": "North Carolina", "ND": "North Dakota", "OH": "Ohio", "OK": "Oklahoma", "OR": "Oregon", "PA": "Pennsylvania", "RI": "Rhode Island", "SC": "South Carolina", "SD": "South Dakota", "TN": "Tennessee", "TX": "Texas", "UT": "Utah", "VT": "Vermont", "VA": "Virginia", "WA": "Washington", "WV": "West Virginia", "WI": "Wisconsin", "WY": "Wyoming"}


def slug(s: str) -> str:
    return re.sub(r"-+", "-", re.sub(r"[^a-z0-9]+", "-", s.lower())).strip("-")


def office_slug(office: str) -> str:
    o = re.sub(r"\s*\(.*?\)", "", office)          # "Auditor of State (State Comptroller)", "(at-large seat)"
    o = re.sub(r"^(State|Commonwealth)\s+", "", o) if not re.match(r"^State (Board|Mine|School)", o) else o
    return slug(o)


@dataclass
class Race:
    state: str
    office: str          # as in statewideOffices.json
    office_slug: str
    seat: str            # "" for a single officer
    seat_id: str         # url id: tx-attorney-general, tx-railroad-commission-christian-seat
    year: int
    date: str
    special: bool
    winner: str
    winner_party: str
    winner_pct: float | None
    runner_up: str | None
    runner_up_party: str | None
    runner_up_pct: float | None
    note: str
    rule: str

    @property
    def race_id(self) -> str:
        return f"{self.seat_id}-{self.year}{'-special' if self.special else ''}"


# Bodies whose three seats rotate on six-year terms and carry no official name: the research labels
# them by whoever held them, which changes, so a seat is named by its cycle instead.
CYCLE_BODIES = {"ND", "OK", "SD", "TX"}


def seat_name(st: str, label: str, year: int, special: bool) -> tuple[str, str]:
    """(display name, slug) of a seat on a multi-member body."""
    if st in CYCLE_BODIES:
        ys = [int(y) for y in re.findall(r"\b(20\d\d)\b", label)]
        if not ys and special:
            raise ValueError(f"{st} {label} {year}: a special election needs its seat's cycle in the label")
        first = (ys[0] if ys else year)
        n = ((first - 2016) % 6) // 2 + 1
        base = 2016 + (n - 1) * 2
        return f"Seat {n} (up {base}, {base + 6}, {base + 12})", f"seat-{n}"
    m = re.match(r"^(District \d+|Place \d+|President)", label)
    name = m.group(1) if m else label
    return name, slug(name)


def tracked_races() -> list[Race]:
    data = json.loads(OFFICES.read_text())
    out = []
    for st, d in data.items():
        for o in d["offices"]:
            if o.get("tracking") != "tracked":
                continue
            osl = office_slug(o["office"])
            for e in o["elections"]:
                seat, seat_slug = seat_name(st, e["seat"], e["year"], e["type"] != "regular") if o["seats"] > 1 else ("", "")
                sid = f"{st.lower()}-{osl}" + (f"-{seat_slug}" if seat else "")
                out.append(Race(st, o["office"], osl, seat, sid, e["year"], e["date"] or "", e["type"] != "regular",
                                e["winner"] or "", e["winner_party"] or "", e["winner_pct"], e["runner_up"], e["runner_up_party"], e["runner_up_pct"], e["note"], o["tracking_rule"]))
    return out


if __name__ == "__main__":
    rs = tracked_races()
    print(len(rs), "races;", len({r.seat_id for r in rs}), "seats")
    import collections
    dup = [k for k, n in collections.Counter(r.race_id for r in rs).items() if n > 1]
    print("duplicate race ids:", dup)
    for sid in sorted({r.seat_id for r in rs if r.seat}):
        print(" ", sid, sorted((r.year, r.special) for r in rs if r.seat_id == sid))
