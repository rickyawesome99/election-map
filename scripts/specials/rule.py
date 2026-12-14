"""When a special election counts toward TPL (user rule, 2026-12-14).

A special counts only if it was held on the state's regular November election day in a year when that state
elected its U.S. House members or its legislature. Runoff races are judged by their first round (my reading:
Georgia's 2020 Senate special was on the November ballot and decided in January). A special for a seat whose
regular election was on the same ballot does not count a second time (my reading; it duplicates that contest).
The same table is mirrored in lib/specialElectionRule.ts.
"""

GENERAL_DAY = {2012: "2012-11-06", 2013: "2013-11-05", 2014: "2014-11-04", 2015: "2015-11-03", 2016: "2016-11-08",
               2017: "2017-11-07", 2018: "2018-11-06", 2019: "2019-11-05", 2020: "2020-11-03", 2021: "2021-11-02",
               2022: "2022-11-08", 2023: "2023-11-07", 2024: "2024-11-05", 2025: "2025-11-04", 2026: "2026-11-03"}
# States that elect a legislature in odd years (U.S. House is every even year, every state).
ODD_YEAR_LEG = {"NJ": {2013, 2015, 2017, 2019, 2021, 2023, 2025}, "VA": {2013, 2015, 2017, 2019, 2021, 2023, 2025},
                "MS": {2015, 2019, 2023}, "LA": {2015, 2019, 2023}}
# Louisiana's regular legislative election days: October primary and November general.
LA_DAYS = {2015: {"2015-10-24", "2015-11-21"}, 2019: {"2019-10-12", "2019-11-16"}, 2023: {"2023-10-14", "2023-11-18"}}


def regular_days(state, year):
    if year % 2 == 0:
        return {GENERAL_DAY[year]} if year in GENERAL_DAY else set()
    if year in ODD_YEAR_LEG.get(state, ()):
        return LA_DAYS[year] if state == "LA" else {GENERAL_DAY[year]}
    return set()


def tpl_status(state, date, first_round_date="", concurrent_regular=False, office_in_tpl=True):
    """(counts, reason)."""
    if not office_in_tpl:
        return False, "Office is not part of TPL"
    day = first_round_date or date
    year = int(day[:4])
    days = regular_days(state, year)
    if not days:
        return False, f"{state} held no U.S. House or legislative election in {year}"
    if day not in days:
        return False, "Not held on the regular November election day"
    if concurrent_regular:
        return False, "Same seat's regular election was on the same ballot and counts instead"
    return True, "Held with the regular November election"
