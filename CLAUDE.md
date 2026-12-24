# Election map

## Data standard (structure finished 2026-12-23)

Election results are held in one format. Read `docs/data-standard.md` before touching results data.

- `data/standard/` is build output and is sealed. Never edit a file in it by hand, and never write to it from a script other than the standard build. `npm run standard:check` (run before every build and in CI) fails if the folder differs from its seal.
- Every change takes one route: change a source file, an adapter, or a file in `data/edits/`; run `npm run standard:build`; read the report; accept with `npm run standard:build -- --accept --note "..."`. Hand edits go only in `data/edits/`.
- A correction is a row in `data/edits/corrections.csv` with its old value, source and evidence. Do not write scripts that edit data files in place.
- New results come from official sources (state or county election offices), through an adapter.
- The 2026 forecast is frozen: never recompute it. It is stored in `data/forecast-2026/` and guarded by `npm run check-final-2026`.
- New specials, new or changed results and corrections each have a route: the table under "Routes for new and changed results" in `docs/data-standard.md`. Corrections take `level` total, county, district or precinct.
- Names: one set, the standard's (`data/standard/candidates.csv`). Loaders hand out standard names; hand-kept candidate lists are put on them with `python3 scripts/standard/apply-names.py --write` (rerun after refreshing such a list or changing a standard name, then `node data-entry/build.js` for the seat lists). Do not add a new name map: add the spelling to `data/edits/candidate_names.csv`. Rename a person with `scripts/standard/rename-candidate.py`, never by hand. A candidate page's address is the person's id; build links with `candidateAddressSlug` or `candidatePageHref`, never `candidateSlug` (a key, not an address); the frozen forecast's names are converted as read (`lib/standard/forecast2026.ts`), its files never. See "Names" in `docs/data-standard.md`.
- 2026 Senate, governor and House results on regular pages come from the standard through `lib/results2026Seats.ts` (seat and county rows). The saved election-night feed (`data-entry/results_2026_seats.csv`, `results_2026_counties.csv`) and `/enight`'s archive are a record of the night: no page other than `/enight` reads them, no script other than the night's own tools, and they never enter `data/standard/`. Legislature pages and the overview's chamber table read the standard too (`lib/stateLegResults2026.ts`); the AP file `results_2026_state_leg.csv` is only a source of `npm run results-2026`. The list of 2026 seats is `data-entry/seats_2026.csv`. Never name the 2026 round `general` in code: use `results2026OwnRounds()`. A candidate's side where party alone does not give it is a row of `data/edits/slots.csv`.
- The old in-place edit scripts are gone (git history keeps them). Do not bring that pattern back.
- Still open, listed in `docs/data-standard.md`: "After phase 7" (parts of the plan not built, among them: source ranking not applied) and "Noted for later" (data items left unchanged). Read both before adding data.
