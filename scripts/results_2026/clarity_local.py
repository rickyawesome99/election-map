"""A county's results from its own site on the Clarity host, as fetch_clarity_precincts.py keeps them
(raw/direct/{ST}/precincts/{County}/ALL.json + summary.json). `areas(folder)` yields (precinct as printed,
contest title, choice as printed, votes). The "-1" area is the county's total; a cell printed "protected" is
withheld for ballot secrecy and is not a figure."""
import json
from pathlib import Path


def areas(folder):
    folder = Path(folder)
    contests = {str(c["K"]): c for c in json.loads((folder / "summary.json").read_text())}
    for area in json.loads((folder / "ALL.json").read_text())["Contests"]:
        name = str(area["A"]).strip()
        if name == "-1":
            continue
        for key, votes in zip(area["C"], area["V"]):
            c = contests[str(key)]
            for choice, v in zip(c["CH"], votes):
                if str(v) != "protected":
                    yield name, " ".join(str(c["C"]).split()), " ".join(str(choice).split()), int(v)
