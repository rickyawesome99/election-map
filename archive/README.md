# Archive

Pages that have come off the site but are kept for their design, and data modules no page reads any more. Nothing in this folder is built,
type-checked, linted, or scanned for Tailwind classes (`tsconfig.json` exclude, `eslint.config.mjs`
ignore, `@source not` in `app/globals.css`), so nothing here can reach the live site.

Each page gets its own folder whose `app/`, `components/` and `data/` subfolders mirror the paths the
files had in the project, so restoring a page is copying them back.

| Folder | Page | Retired |
| --- | --- | --- |
| `editorial-prediction/` | `/analysis/editorial-prediction` — CT Strategies Editorial Prediction | 2026-11-25 |
| `state-leg-ballot-2012/` | `data/stateLegBallot2012.ts` — Daily Kos Elections' 2012-2015 statewide races by legislative district (not a page). Its 2012 president is now the standard's store `leg_pres2012_published`, read through `lib/stateLegPres2012ByEra.ts`; the full record stays in `data-entry/state-leg-ballot-2012-2015.json` | 2027-01-01 |
