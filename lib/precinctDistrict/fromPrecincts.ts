import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { DistrictConfig, DistrictResults, OfficeMeta, PrecinctYear, RaceVotes, YearResults } from "./types";

// A precinct district page's results, read from the site's general precinct files: the same
// public/precincts/results/{ST}/{year}.json the precinct map reads (output of data/standard/, every
// year on the 2024 precinct lines), the state's precinct list, and the 2020 Census voting-age
// population by precinct. The district's own file (data/precinct-districts/<slug>/district.json)
// says which precincts are the district's, which township or city each belongs to, and who ran.
//
// reg     = voting-age population (2020 Census). The page's turnout is votes cast over this.
// ballots = votes cast in the precinct's largest race that year.

type PrecinctFile = { n: number; first_pid: number; offices: Record<string, [number, number, number][]>; districts: Record<string, string[]>; est?: Record<string, number[]>; split?: Record<string, [number, string, number, number, number][]> };
type PrecinctIndex = { first: number; names: string[]; county: number[]; counties: [string, string][] };
type PrecinctDemographics = { cols: { vap: number[] } };

const parse = <T,>(text: string): T => JSON.parse(text) as T;

// One literal path per file: a path built from a variable makes Next ship the whole repository with the route.
const STATE_FILES: Record<string, { index: () => PrecinctIndex; vap: () => PrecinctDemographics; years: Record<number, () => PrecinctFile> }> = {
  OH: {
    index: () => parse(readFileSync(join(process.cwd(), "public", "precincts", "index", "OH.json"), "utf8")),
    vap: () => parse(readFileSync(join(process.cwd(), "public", "precincts", "demographics", "OH.json"), "utf8")),
    years: {
      2016: () => parse(readFileSync(join(process.cwd(), "public", "precincts", "results", "OH", "2016.json"), "utf8")),
      2018: () => parse(readFileSync(join(process.cwd(), "public", "precincts", "results", "OH", "2018.json"), "utf8")),
      2020: () => parse(readFileSync(join(process.cwd(), "public", "precincts", "results", "OH", "2020.json"), "utf8")),
      2022: () => parse(readFileSync(join(process.cwd(), "public", "precincts", "results", "OH", "2022.json"), "utf8")),
      2024: () => parse(readFileSync(join(process.cwd(), "public", "precincts", "results", "OH", "2024.json"), "utf8")),
    },
  },
};

/** The page's office key -> the precinct files' office code, and the prefix of a district label. */
const OFFICE_CODE: Record<string, { code: string; prefix?: string }> = {
  pres: { code: "PRES" }, gov: { code: "GOV" }, ussen: { code: "USS" },
  ushouse: { code: "USH", prefix: "CD" }, sthouse: { code: "SLDL", prefix: "HD" }, stsen: { code: "SLDU", prefix: "SD" },
};

const cache = new Map<string, DistrictResults>();

export function resultsFromPrecinctFiles(config: DistrictConfig): DistrictResults {
  const hit = cache.get(config.slug);
  if (hit) return hit;
  const files = STATE_FILES[config.state];
  if (!files) throw new Error(`No precinct files are wired for ${config.state}`);
  if (!config.precincts || !config.countyFips) throw new Error(`${config.slug}: district.json lists no precincts`);
  const index = files.index();
  const vap = files.vap().cols.vap;
  // the district's precincts by the name the county prints, inside the district's county
  const at = new Map<string, number>();
  index.names.forEach((name, i) => { if (index.counties[index.county[i]][0] === config.countyFips) at.set(name, i); });
  const members = config.precincts.map((p) => {
    const i = at.get(p.id);
    if (i === undefined) throw new Error(`${config.slug}: precinct ${p.id} is not on the ${config.state} precinct list`);
    return { ...p, i };
  });
  const era = config.eras.find((e) => e.current) ?? config.eras[0];
  const years: Record<string, YearResults> = {};
  for (const year of config.years) {
    const file = files.years[year]?.();
    if (!file) throw new Error(`${config.slug}: no precinct file is wired for ${year}`);
    const named = config.candidates?.[String(year)] ?? {};
    const keys = Object.keys(config.offices).filter((k) => OFFICE_CODE[k] && file.offices[OFFICE_CODE[k].code] && named[k]);
    const label = (key: string, i: number): string | undefined => {
      const { code, prefix } = OFFICE_CODE[key];
      const d = prefix ? file.districts[code]?.[i] : undefined;
      return d ? `${prefix}-${/^\d+$/.test(d) ? Number(d) : d}` : undefined;
    };
    // A precinct split between two districts of the page's own chamber: the page shows the part that
    // voted in this district (the precinct files keep each part's votes), not the whole precinct.
    const ownKey = config.chamber === "house" ? "sthouse" : "stsen";
    const sameDistrict = (d: string) => (/^\d+$/.test(d) ? String(Number(d)) : d) === config.number;
    const ownPiece = new Map<number, [number, number, number]>();
    for (const [i, d, dv, rv, ov] of file.split?.[OFFICE_CODE[ownKey].code] ?? []) if (sameDistrict(d)) ownPiece.set(i, [dv, rv, ov]);
    const precincts: PrecinctYear[] = members.map((p) => {
      const races: Record<string, RaceVotes> = {};
      let ballots = 0;
      let estimated = false;
      for (const key of keys) {
        const piece = key === ownKey ? ownPiece.get(p.i) : undefined;
        const [d, r, o] = piece ?? file.offices[OFFICE_CODE[key].code][p.i];
        const t = d + r + o;
        if (t <= 0) continue;
        const dist = piece ? `${OFFICE_CODE[key].prefix}-${config.number}` : label(key, p.i);
        races[key] = { d, r, t, ...(dist ? { dist } : {}) };
        if (t > ballots) ballots = t;
        // the precinct files mark how much of a precinct's figure was carried over from differently drawn lines
        if ((file.est?.[OFFICE_CODE[key].code]?.[p.i] ?? 0) > 0) estimated = true;
      }
      return { id: p.id, sub: p.sub, reg: vap[p.i] ?? 0, ballots, races, ...(estimated ? { estimated } : {}) };
    });
    const offices: Record<string, OfficeMeta> = {};
    for (const key of keys) {
      const { districts: namedDistricts, ...names } = named[key];
      const meta: OfficeMeta = { ...config.offices[key], ...names };
      if (config.offices[key].level === "district") {
        // which districts the footprint's precincts voted in that year, with the candidates on file for each
        const count = new Map<string, number>();
        for (const p of precincts) { const d = p.races[key]?.dist; if (d) count.set(d, (count.get(d) ?? 0) + 1); }
        meta.districts = Object.fromEntries([...count.keys()].sort().map((d) => [d, { precincts: count.get(d)!, ...(namedDistricts?.[d] ?? {}) }]));
      }
      offices[key] = meta;
    }
    years[String(year)] = { era: era.id, offices, precincts };
  }
  const out = { slug: config.slug, years };
  cache.set(config.slug, out);
  return out;
}
