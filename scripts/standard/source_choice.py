"""The source ranking, applied (step 1.5, 2026-12-23).

When two sources give the same rows (a race's totals in a round, or a race's county rows in a round), the
build keeps one and sets the other aside. Which one is decided here and nowhere else:

  1. an exception in data/edits/preferred.csv (level, state, year, office, source, why) names the source
     to keep for its scope: an empty state, year or office matches any;
  2. otherwise the better kind wins: state_certified > county_official > state_unofficial > compiled > press
     (the kind of each source is in data/edits/sources.csv);
  3. two sources of the same kind: the one already held is kept (the file the build reads first), so a
     tie never moves a figure.

Every choice is written down (races/source_choices.csv): the race, the round, the level, both sources,
which was kept, why, and whether the two sets of figures differ. An adapter that brings a second source
for rows already held calls `pick` and follows its answer; it does not decide by itself.
"""

KIND_RANK = {"state_certified": 1, "county_official": 2, "state_unofficial": 3, "compiled": 4, "press": 5}
CHOICE_COLS = ["level", "race_id", "round", "kept", "set_aside", "why", "figures_differ", "note"]


class Choice:
    def __init__(self, source_rows, preferred_rows):
        self.kind = {r["source"]: r["kind"] for r in source_rows}
        self.preferred = list(preferred_rows)
        self.log = []
        self.used = set()

    def rank(self, source):
        return KIND_RANK[self.kind[source]]

    def exception(self, level, state, year, office):
        for i, p in enumerate(self.preferred):
            if p["level"] == level and p["state"] in ("", state) and p["year"] in ("", str(year)) and p["office"] in ("", office):
                return i, p
        return None, None

    def pick(self, level, race_id, rnd, state, year, office, held, offered, differ, note=""):
        """held: the source of the rows the build already has; offered: the source of the rows now brought.
        Returns True when the offered rows are to replace the held ones. differ: do the figures differ."""
        if held == offered:
            return False
        i, p = self.exception(level, state, year, office)
        if p is not None and p["source"] in (held, offered):
            self.used.add(i)
            take, why = p["source"] == offered, f"exception: {p['why']}"
        elif self.rank(offered) < self.rank(held):
            take, why = True, f"{self.kind[offered]} outranks {self.kind[held]}"
        elif self.rank(offered) > self.rank(held):
            take, why = False, f"{self.kind[held]} outranks {self.kind[offered]}"
        else:
            take, why = False, f"both {self.kind[held]}: the source already held is kept"
        kept, aside = (offered, held) if take else (held, offered)
        self.log.append([level, race_id, rnd, kept, aside, why, 1 if differ else "", note])
        return take

    def unused_exceptions(self):
        return [f"line {i + 2}: {p['level']} {p['state']} {p['year']} {p['office']} {p['source']}" for i, p in enumerate(self.preferred) if i not in self.used]
