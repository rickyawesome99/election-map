# data/edits

The only data files edited by hand. Rules and columns: `docs/data-standard.md`.

| File | What it holds |
|---|---|
| `sources.csv` | every source, its kind (which sets its rank) and licence |
| `preferred.csv` | exceptions to the source ranking |
| `corrections.csv` | fixes, each tied to a source, an old value and its evidence; `level` is total, county, district or precinct; `new` = `absent` removes a line; the ones applied are listed in `data/standard/corrections_applied.csv` |
| `row_sources.csv` | the known source of rows the standard holds under the stand-in source `site_files_2026-12`, by office, year, state and (where narrower) district, round or county; later lines win |
| `candidate_names.csv` | every spelling on file and the person it leads to; the row whose basis starts "standard name" sets the name the site shows |
| `candidate_aliases.csv` | page addresses used before and the id they lead to now |
| `candidate_rulings.csv` | same person / different people rulings with their evidence |
| `party_assignments.csv` | the side a candidate's votes count on where the ballot carries no party (Nebraska) |
| `candidate_in_race.csv` | which person a spelling means in one race, where two people in a state share it |

To change the name a person is shown under: `python3 scripts/standard/rename-candidate.py <id> "New Name" "why"`
(or `--file` with columns id,name,why). It keeps the old name as a spelling, moves the id to the new
name's address form, adds the old id to `candidate_aliases.csv` and renames the person in `corrections.csv`.
Then run the standard build and `python3 scripts/standard/apply-names.py --write`. The build checks that every
id has one standard name and that every old address leads to one person.

To rule two entries one person: `python3 scripts/standard/merge-candidates.py <id that goes> <id that stays> "why"`.
It repoints the spellings, keeps the old address as a redirect and records the ruling.
