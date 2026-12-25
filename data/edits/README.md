# data/edits

The only data files edited by hand. Rules and columns: `docs/data-standard.md`.

| File | What it holds |
|---|---|
| `sources.csv` | every source, its kind (which sets its rank) and licence |
| `preferred.csv` | exceptions to the source ranking: a source to keep for a level (`total`, county, district, precinct), state, year and office (blank = any) whatever its kind. The build stops when an exception is not used |
| `district_stores.csv` | the ranking of the stores that hold a statewide race by district (`family, rank, role, why`): where several hold a district, the first by rank is the chosen figure and the others are copies to compare. The build stops on a store with no rank, a line that names no store, or a rank used twice |
| `corrections.csv` | fixes, each tied to a source, an old value and its evidence; `level` is total, county, district or precinct; `new` = `absent` removes a line; the ones applied are listed in `data/standard/corrections_applied.csv` |
| `row_sources.csv` | the known source of rows the standard holds under the stand-in source `site_files_2026-12`, by office, year, state and (where narrower) district, round or county; later lines win. `level` is `county` or `total`; at level `total` the `places` column holds slots (D, R, O). A line with no districts or places does not override a House county row labelled by the piece it came from. Mark an attribution that rests on inference with "likely" in `basis` |
| `candidate_names.csv` | every spelling on file and the person it leads to; the row whose basis starts "standard name" sets the name the site shows |
| `candidate_aliases.csv` | page addresses used before and the id they lead to now |
| `candidate_rulings.csv` | same person / different people rulings with their evidence |
| `party_assignments.csv` | the side a candidate's votes count on where the ballot carries no party (Nebraska) |
| `candidate_in_race.csv` | which person a spelling means in one race, where two people in a state share it |
| `explained.csv` | items a check lists that are not errors, each with its cause and source: `check` is the check's name as the report prints it, `item` the race id (sum and winner checks) or the item's text. The build stops on a row that explains nothing any more |

To change the name a person is shown under: `python3 scripts/standard/rename-candidate.py <id> "New Name" "why"`
(or `--file` with columns id,name,why). It keeps the old name as a spelling, moves the id to the new
name's address form, adds the old id to `candidate_aliases.csv` and renames the person in `corrections.csv`.
Then run the standard build and `python3 scripts/standard/apply-names.py --write`. The build checks that every
id has one standard name and that every old address leads to one person.

To rule two entries one person: `python3 scripts/standard/merge-candidates.py <id that goes> <id that stays> "why"`. Where the two shared a name, the "shared name" and "shared spelling" marks are cleared when nobody else in the state shares it.
It repoints the spellings, keeps the old address as a redirect and records the ruling.

A builder of a hand-kept list converts names as it reads them with `scripts/standard/names.mjs` (or runs
`apply-names.py --write --only <file>` on its output), so its own joins compare standard names.

To rule one entry two people: `python3 scripts/standard/split-candidate.py <id> <new id> "<new standard name>" (--spellings "A;B" | --races r1,r2) --why "evidence"`.
With `--spellings` the named spellings move to the new person. With `--races` the two keep one spelling:
the new person gets a standard-name row, both are marked as sharing the name, and each named race gets a row
in `candidate_in_race.csv`. A race can be moved to a person already on the list with a row there by hand.
