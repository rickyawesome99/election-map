import "server-only";
// President 2016, 2020 and 2024 on the 2026 congressional lines, read from data/standard/district/
// (store pres_2026_lines; lib/standard/districtFiles.ts). Percentages and margins are PERCENT OF
// TOTAL VOTE (third parties included), matching every other margin in the TPL model; margins are
// R-positive. Key = district_id (state FIPS + district, no leading zeros). The file's own two-party
// margin columns are not used. `npm run standard:verify-ts` checks every value against the generated
// module this replaced.
import { pres2026LinesFileRows } from "@/lib/standard/districtFiles";

export type DistrictPresResult = {
  code: string;       // e.g. 'AL-01'
  state: string;      // e.g. 'AL'
  stateName: string;
  // Vote percentages, as a share of the FULL total (not two-party)
  pres16DemPct: number; pres16RepPct: number;
  pres20DemPct: number; pres20RepPct: number;
  pres24DemPct: number; pres24RepPct: number;
  // Raw vote totals; pres{YY}Total is the full total, so third-party votes are total minus dem minus rep.
  pres16DemVotes: number; pres16RepVotes: number; pres16Total: number;
  pres20DemVotes: number; pres20RepVotes: number; pres20Total: number;
  pres24DemVotes: number; pres24RepVotes: number; pres24Total: number;
  // R-positive margins (positive = R wins)
  pres16Margin: number;
  pres20Margin: number;
  pres24Margin: number;
};

function build(): Record<string, DistrictPresResult> {
  const out: Record<string, DistrictPresResult> = {};
  for (const r of pres2026LinesFileRows()) {
    const e: Record<string, string | number> = { code: r.code, state: r.state, stateName: r.state_name };
    for (const yy of ["16", "20", "24"]) {
      const d = Number(r[`pres${yy}_dem`]), rep = Number(r[`pres${yy}_rep`]), t = Number(r[`pres${yy}_total`]);
      e[`pres${yy}DemPct`] = t ? Number((d / t * 100).toFixed(2)) : 0;
      e[`pres${yy}RepPct`] = t ? Number((rep / t * 100).toFixed(2)) : 0;
      e[`pres${yy}DemVotes`] = d;
      e[`pres${yy}RepVotes`] = rep;
      e[`pres${yy}Total`] = t;
      e[`pres${yy}Margin`] = t ? Number(((rep - d) / t * 100).toFixed(4)) : 0;
    }
    out[r.district_id] = e as unknown as DistrictPresResult;
  }
  return out;
}

export const districtPresidentialData: Record<string, DistrictPresResult> = build();
