# Precinct project data

Workplan: https://claude.ai/artifact/5U1Npb4bXgpRoELf8U1UNC (decisions D1–D8 and the phase table).

Anchor rule (D1, 2026-11-14): every state uses its **2024 general-election precinct layer** as the one
geometry. Results from other years are re-aggregated onto it through 2020 Census blocks, weighted by
population, never by area. 2026 results join by precinct name where the state did not re-precinct.

```
data-entry/precincts/
  raw/            gitignored  downloads as fetched (RDH zips, state GIS, VEST, MEDSL, block files)
  anchor/         gitignored  {ST}.geojsonl  repaired anchor layer, one feature per precinct
  anchors/        committed   {ST}.json      provenance + per-precinct metadata (pid, geoid, name,
                                             county, cd/sldu/sldl per era, pop, area_km2)
  sources.csv     committed   one row per state: anchor source, URL, license, download date, notes
public/precincts/
  tiles/{ST}.pmtiles          per-state geometry archive (scripts/precincts/build_tiles.py), ~150 MB total
  results/{ST}/{year}.json    positional vote arrays aligned to pid order (later phase)
```

Anchor feature properties (GeoJSONSeq, one line per precinct):

| field | type | meaning |
|---|---|---|
| `pid` | int | unique nationally; `state_fips * 1_000_000 + running index`; the tile feature id |
| `st` | str | postal code |
| `geoid` | str | source precinct id (official code or RDH `UNIQUE_ID`) |
| `name` | str | display name |
| `county` | str | 5-digit county FIPS |

Everything else about a precinct (district assignments per era, population, flags) lives in
`anchors/{ST}.json`, keyed by `pid`, so the tiles never need rebuilding for an attribute change.

Credit lines required by sources (keep /sources in step): Redistricting Data Hub boundaries →
"This map was created using data from the Redistricting Data Hub."

## 2012–2015

Partial, and rougher than 2016 on: no national precinct file with boundaries exists for those years. Sources,
run order and the rules for dropping weak contests are in `docs/PROJECT_2012_SOURCES.md` ("Precinct results for
2012–2015"). Builders: `build_results_swdb.py`, `build_results_vest.py`, `build_results_older.py` (dra, tlc,
mggg, prune, seed), and the by-name route `split_openelections.py` / `split_heda.py` → `build_results_medsl.py`.
Raw inputs: `raw/swdb`, `raw/vest/2012|2015`, `raw/tlc`, `raw/mggg`, `raw/heda`, `raw/openelections`.

## Conversion record (`crosswalk/`, from 2026-12-22)

`build_results_medsl.py` and `build_results_vest.py` leave a record of how they moved votes onto the base precincts in `crosswalk/{year}/{ST}/`, one set of files per office (`scripts/precincts/crosswalk_log.py` says what each holds). After a rebuild, run `npm run standard:build` and accept it: the standard reads the record into `data/standard/places/precinct_crosswalk/` and checks that the steps give back what the builder wrote. Do not edit these files by hand. The other builders leave no record yet (`docs/data-standard.md`, "The conversion record").
