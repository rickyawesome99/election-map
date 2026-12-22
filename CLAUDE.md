# Election map

## Data standard (in progress, started 2026-12-22)

Results data is being moved into one format. Read `docs/data-standard.md` before touching results data.

- `data/standard/` is build output. Never edit a file in it by hand, and never write to it from a script other than the standard build.
- Hand edits go only in `data/edits/`.
- Until phase 7 is done: no data corrections, no new data, no audits. Note anything found and make it afterwards through the new route.
- A phase's old files are removed only after its values and pages match the baseline and the user has approved the listed differences.
- The 2026 forecast is frozen: never recompute it. Phase 6 only changes how it is stored.
- Work each phase on its own branch (`data-standard/phase-N`).
