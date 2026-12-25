#!/usr/bin/env node
/**
 * ELECTION MAP — Spreadsheet → TypeScript build script
 *
 * WORKFLOW:
 *   1. Fill in your Google Sheets tabs
 *   2. For each tab: File → Download → Comma-separated values (.csv)
 *   3. Drop the downloaded CSV into this data-entry/ folder
 *      (replace the existing file with the same name)
 *   4. Run:  node data-entry/build.js
 *   5. Done — data/forecastData.ts is updated automatically
 *
 * Reads:
 *   data-entry/senate_seats.csv
 *   data-entry/senate_past_results.csv
 *   data-entry/governor_seats.csv
 *   data-entry/governor_past_results.csv
 *   data-entry/house_seats.csv
 *   data-entry/house_past_results.csv
 *
 * Writes:
 *   data/forecastData.ts  (replaces the existing file)
 */

const fs   = require("fs");
const path = require("path");

const DATA_DIR  = path.join(__dirname, "../data");
const SHEET_DIR = __dirname;

// ── Election year — change this one value to target a new cycle ───────────────
const ELECTION_YEAR = 2026;

// ── CSV Parser ────────────────────────────────────────────────────────────────

function parseCSV(filename) {
  const full = path.join(SHEET_DIR, filename);
  if (!fs.existsSync(full)) {
    console.error(`ERROR: Missing file: ${full}`);
    process.exit(1);
  }
  const content = fs.readFileSync(full, "utf8").trim();
  const lines   = content.split(/\r?\n/);
  const headers = splitCSVLine(lines[0]);
  return lines.slice(1)
    .filter((l) => l.trim())
    .map((line) => {
      const values = splitCSVLine(line);
      const row = {};
      headers.forEach((h, i) => { row[h.trim()] = (values[i] ?? "").trim(); });
      return row;
    });
}

function splitCSVLine(line) {
  const result = [];
  let cur = "", inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
      else inQ = !inQ;
    } else if (ch === "," && !inQ) {
      result.push(cur); cur = "";
    } else {
      cur += ch;
    }
  }
  result.push(cur);
  return result;
}

// ── Value helpers ─────────────────────────────────────────────────────────────

// Parses a candidate name that may contain a party override like "(D)", "(R)", or "(I)".
// Examples: "Katie Porter (D)" → { name: "Katie Porter", party: "D" }
//           "Dan Osborn (I)"   → { name: "Dan Osborn",   party: "I" }
//           "Barry Moore"      → { name: "Barry Moore",  party: defaultParty }
function parseCandidateName(raw, defaultParty) {
  if (!raw) return { name: raw, party: defaultParty };
  const m = raw.match(/\(([DRI])\)/i) || raw.match(/\(([A-Z]{1,3})\)\s*$/);
  if (!m) return { name: raw.trim(), party: defaultParty };
  // The 2012 and 2014 House rows tag a third-party stand-in with its own letter (L, G, C, ...). Any tag that is
  // not D or R is recorded as "I", the site's one label for a candidate outside the two parties.
  const tag = m[1].toUpperCase();
  return { name: raw.replace(m[0], "").trim(), party: tag === "D" || tag === "R" ? tag : "I" };
}

const num  = (v, def = 0) => { const n = parseFloat(v); return isNaN(n) ? def : n; };
const int2 = (v, def = 0) => { const n = parseInt(v);   return isNaN(n) ? def : n; };
// Handles TRUE/FALSE and Y/N
const bool = (v) => { const s = (v || "").trim().toUpperCase(); return s === "TRUE" || s === "Y" || s === "YES"; };
// Treats blank, "N/A", and "TBD" as missing
const has  = (v) => v != null && v.trim() !== "" && v.trim().toUpperCase() !== "N/A" && v.trim().toUpperCase() !== "TBD";

// Forecast margin, win probability and rating are DERIVED at runtime by lib/forecast.ts
// (forecastRace) from the TPL model — the prob_dem / proj_* CSV columns are ignored.

// Build a RaceForecast object from a spreadsheet row + associated past results
function buildRaceForecast(row, raceType, id, name, state, pastRows) {
  const forecast = {
    id,
    name,
    state,
    raceType,
  };

  // termLength — governor only (optional)
  if (has(row.term_length || row.Term_Length)) forecast.termLength = int2(row.term_length || row.Term_Length);

  // senate-specific fields
  if (has(row.seat))       forecast.seat        = int2(row.seat);
  if (has(row['class']))   forecast.seatClass   = int2(row['class']);
  if (has(row.type))       forecast.electionType = row.type;

  // race description
  if (has(row.race_desc)) forecast.raceDesc = row.race_desc;

  // Prediction market / poll aggregate data (stored as 0–1 probability)
  if (has(row.kalshi_dem) && has(row.kalshi_rep)) {
    forecast.kalshiDem = num(row.kalshi_dem);
    forecast.kalshiRep = num(row.kalshi_rep);
  }
  if (has(row.rcp_dem) && has(row.rcp_rep)) {
    forecast.rcpDem = num(row.rcp_dem) / 100;
    forecast.rcpRep = num(row.rcp_rep) / 100;
  }
  if (has(row.poly_dem) && has(row.poly_rep)) {
    forecast.polyDem = num(row.poly_dem);
    forecast.polyRep = num(row.poly_rep);
  }

  // Determine incumbency from the "incumbent" column (R / D / Both / none).
  // Falls back to separate dem_incumbent / rep_incumbent columns (Y/N) if "incumbent" is absent.
  // "R*" / "D*" = an appointed or successor incumbent who has never won this seat.
  const incRaw = (row.incumbent || "").trim().toUpperCase();
  const incAppointed = incRaw.endsWith("*");
  const incVal = incRaw.replace(/\*$/, "");
  const isPartyIndicator = ["R", "D", "BOTH", "NONE"].includes(incVal);
  const demInc = isPartyIndicator ? (incVal === "D" || incVal === "BOTH") : bool(row.dem_incumbent);
  const repInc = isPartyIndicator ? (incVal === "R" || incVal === "BOTH") : bool(row.rep_incumbent);

  // Candidates (optional — only include if dem_name or rep_name is filled)
  if (has(row.dem_name) || has(row.rep_name)) {
    const demParsed = parseCandidateName(has(row.dem_name) ? row.dem_name : "Democratic Candidate", "D");
    const repParsed = parseCandidateName(has(row.rep_name) ? row.rep_name : "Republican Candidate", "R");
    forecast.candidates = {
      dem: { name: demParsed.name, party: demParsed.party, incumbent: demInc, ...(demInc && incAppointed ? { appointed: true } : {}) },
      rep: { name: repParsed.name, party: repParsed.party, incumbent: repInc, ...(repInc && incAppointed ? { appointed: true } : {}) },
    };
  }

  // Current seat holder — sourced from "current_incumbent" (all race types) or legacy "incumbent" name field.
  const seatHolderName = has(row.current_incumbent) ? row.current_incumbent
                       : (!isPartyIndicator && has(row.incumbent)) ? row.incumbent
                       : null;
  if (seatHolderName) {
    forecast.seatHolder = seatHolderName;
    const p = (row.inc_party || row.party || "").trim().toLowerCase();
    forecast.seatParty = (p === "d" || p.startsWith("dem")) ? "D" : (p === "r" || p.startsWith("rep")) ? "R" : "I";
  }

  // Past results (optional)
  if (pastRows && pastRows.length > 0) {
    forecast.pastResults = pastRows
      .map((r) => {
        const pr = { year: int2(r.year, 0), demPct: num(r.dem_pct), repPct: num(r.rep_pct) };
        if (has(r.dem_candidate)) {
          const p = parseCandidateName(r.dem_candidate, "D");
          pr.demCandidate = p.name;
          if (p.party !== "D") pr.demParty = p.party;
        }
        if (has(r.rep_candidate)) {
          const p = parseCandidateName(r.rep_candidate, "R");
          pr.repCandidate = p.name;
          if (p.party !== "R") pr.repParty = p.party;
        }
        // Vote counts — strip commas in case of formatted numbers like "412,961"
        const dv = parseInt((r.dem_votes || "").replace(/,/g, ""));
        const rv = parseInt((r.rep_votes || "").replace(/,/g, ""));
        const tv = parseInt((r.total_votes || "").replace(/,/g, ""));
        if (!isNaN(dv)) pr.demVotes = dv;
        if (!isNaN(rv)) pr.repVotes = rv;
        if (!isNaN(tv)) pr.totalVotes = tv;
        if (has(r.margin)) pr.margin = num(r.margin);
        if (has(r.seat)) pr.seat = int2(r.seat);
        if (has(r['class'])) pr.seatClass = int2(r['class']);
        if (has(r.type)) pr.electionType = r.type;
        // incumbent column: R/D/Both/none (house) or dem_incumbent/rep_incumbent (gov/senate)
        const rIncRaw = (r.incumbent || "").trim().toUpperCase();
        const rAppointed = rIncRaw.endsWith("*");
        const rIncVal = rIncRaw.replace(/\*$/, "");
        const rIsParty = ["R", "D", "BOTH", "NONE"].includes(rIncVal);
        if (rIsParty) {
          if (rIncVal === "D" || rIncVal === "BOTH") pr.demIncumbent = true;
          if (rIncVal === "R" || rIncVal === "BOTH") pr.repIncumbent = true;
          if (rAppointed && pr.demIncumbent) pr.demAppointed = true;
          if (rAppointed && pr.repIncumbent) pr.repAppointed = true;
        } else {
          if (has(r.dem_incumbent)) pr.demIncumbent = bool(r.dem_incumbent);
          if (has(r.rep_incumbent)) pr.repIncumbent = bool(r.rep_incumbent);
        }
        return pr;
      })
      .filter((r) => r.year > 0 && (r.demPct > 0 || r.repPct > 0 || (r.totalVotes && r.totalVotes > 0)))
      .sort((a, b) => b.year - a.year);
  }

  return forecast;
}

// Build a NoElectionEntry object
function buildNoElection(row, state, abbr, pastRows) {
  const entry = {
    state,
    abbr,
    incumbent:    has(row.current_incumbent) ? row.current_incumbent : has(row.incumbent) ? row.incumbent : "Incumbent TBD",
    party:        row.inc_party || row.party || "R",
    nextElection: int2(row.next_election, 2028),
  };
  if (has(row.term_length || row.Term_Length)) entry.termLength = int2(row.term_length || row.Term_Length);
  if (has(row.race_desc))   entry.raceDesc   = row.race_desc;
  if (pastRows && pastRows.length > 0) {
    entry.pastResults = pastRows
      .map((r) => {
        const pr = { year: int2(r.year, 0), demPct: num(r.dem_pct), repPct: num(r.rep_pct) };
        if (has(r.dem_candidate)) {
          const p = parseCandidateName(r.dem_candidate, "D");
          pr.demCandidate = p.name;
          if (p.party !== "D") pr.demParty = p.party;
        }
        if (has(r.rep_candidate)) {
          const p = parseCandidateName(r.rep_candidate, "R");
          pr.repCandidate = p.name;
          if (p.party !== "R") pr.repParty = p.party;
        }
        const dv = parseInt((r.dem_votes || "").replace(/,/g, ""));
        const rv = parseInt((r.rep_votes || "").replace(/,/g, ""));
        const tv = parseInt((r.total_votes || "").replace(/,/g, ""));
        if (!isNaN(dv)) pr.demVotes = dv;
        if (!isNaN(rv)) pr.repVotes = rv;
        if (!isNaN(tv)) pr.totalVotes = tv;
        if (has(r.margin)) pr.margin = num(r.margin);
        if (has(r.seat)) pr.seat = int2(r.seat);
        if (has(r['class'])) pr.seatClass = int2(r['class']);
        if (has(r.type)) pr.electionType = r.type;
        const rIncRaw = (r.incumbent || "").trim().toUpperCase();
        const rAppointed = rIncRaw.endsWith("*");
        const rIncVal = rIncRaw.replace(/\*$/, "");
        const rIsParty = ["R", "D", "BOTH", "NONE"].includes(rIncVal);
        if (rIsParty) {
          if (rIncVal === "D" || rIncVal === "BOTH") pr.demIncumbent = true;
          if (rIncVal === "R" || rIncVal === "BOTH") pr.repIncumbent = true;
          if (rAppointed && pr.demIncumbent) pr.demAppointed = true;
          if (rAppointed && pr.repIncumbent) pr.repAppointed = true;
        } else {
          if (has(r.dem_incumbent)) pr.demIncumbent = bool(r.dem_incumbent);
          if (has(r.rep_incumbent)) pr.repIncumbent = bool(r.rep_incumbent);
        }
        return pr;
      })
      .filter((r) => r.year > 0 && (r.demPct > 0 || r.repPct > 0 || (r.totalVotes && r.totalVotes > 0)))
      .sort((a, b) => b.year - a.year);
  }
  return entry;
}

// ── Procedural house generation (fallback for unfilled districts) ─────────────

const STATE_INFO = [
  ["01","AL","Alabama",7,0.22],["02","AK","Alaska",1,0.36],
  ["04","AZ","Arizona",9,0.50],["05","AR","Arkansas",4,0.18],
  ["06","CA","California",52,0.65],["08","CO","Colorado",8,0.55],
  ["09","CT","Connecticut",5,0.65],["10","DE","Delaware",1,0.70],
  ["12","FL","Florida",28,0.38],["13","GA","Georgia",14,0.44],
  ["15","HI","Hawaii",2,0.82],["16","ID","Idaho",2,0.15],
  ["17","IL","Illinois",17,0.60],["18","IN","Indiana",9,0.28],
  ["19","IA","Iowa",4,0.35],["20","KS","Kansas",4,0.25],
  ["21","KY","Kentucky",6,0.20],["22","LA","Louisiana",6,0.22],
  ["23","ME","Maine",2,0.58],["24","MD","Maryland",8,0.72],
  ["25","MA","Massachusetts",9,0.82],["26","MI","Michigan",13,0.52],
  ["27","MN","Minnesota",8,0.52],["28","MS","Mississippi",4,0.28],
  ["29","MO","Missouri",8,0.28],["30","MT","Montana",2,0.30],
  ["31","NE","Nebraska",3,0.22],["32","NV","Nevada",4,0.54],
  ["33","NH","New Hampshire",2,0.57],["34","NJ","New Jersey",12,0.60],
  ["35","NM","New Mexico",3,0.66],["36","NY","New York",26,0.62],
  ["37","NC","North Carolina",14,0.46],["38","ND","North Dakota",1,0.18],
  ["39","OH","Ohio",15,0.38],["40","OK","Oklahoma",5,0.16],
  ["41","OR","Oregon",6,0.62],["42","PA","Pennsylvania",17,0.52],
  ["44","RI","Rhode Island",2,0.80],["45","SC","South Carolina",7,0.26],
  ["46","SD","South Dakota",1,0.20],["47","TN","Tennessee",9,0.20],
  ["48","TX","Texas",38,0.34],["49","UT","Utah",4,0.26],
  ["50","VT","Vermont",1,0.84],["51","VA","Virginia",11,0.54],
  ["53","WA","Washington",10,0.60],["54","WV","West Virginia",2,0.14],
  ["55","WI","Wisconsin",8,0.48],["56","WY","Wyoming",1,0.08],
];

function proceduralHouseDistrict(fips, abbr, stateName, d) {
  const distStr  = String(d).padStart(2, "0");
  const id       = fips + distStr;
  const name     = `${abbr}-${String(d).padStart(2, "0")}`;
  return { id, name, state: stateName, raceType: "house" };
}

// ── Load all CSVs ─────────────────────────────────────────────────────────────

function parseCSVOptional(filename) {
  const full = path.join(SHEET_DIR, filename);
  if (!fs.existsSync(full)) return [];
  const content = fs.readFileSync(full, "utf8").trim();
  const lines   = content.split(/\r?\n/);
  const headers = splitCSVLine(lines[0]);
  return lines.slice(1)
    .filter((l) => l.trim())
    .map((line) => {
      const values = splitCSVLine(line);
      const row = {};
      headers.forEach((h, i) => { row[h.trim()] = (values[i] ?? "").trim(); });
      return row;
    });
}

function parseTSVOptional(filename) {
  const full = path.join(SHEET_DIR, filename);
  if (!fs.existsSync(full)) return [];
  const content = fs.readFileSync(full, "utf8").trim();
  const lines   = content.split(/\r?\n/);
  const headers = lines[0].split("\t");
  return lines.slice(1)
    .filter((l) => l.trim())
    .map((line) => {
      const values = line.split("\t");
      const row = {};
      headers.forEach((h, i) => { row[h.trim()] = (values[i] ?? "").trim(); });
      return row;
    });
}

console.log("Reading spreadsheet files…");
const senateRows    = parseCSV("senate_seats.csv");
const senatePast    = parseCSV("senate_past_results.csv");
const govRows       = parseCSV("governor_seats.csv");
const govPast       = parseCSVOptional("governor_past_results.csv");
const houseRows     = parseCSV("house_seats.csv");
const housePast     = parseCSV("house_past_results.csv");
const districtInfoRows  = parseCSVOptional("house_redistrict.csv");
const presHistoryRows   = parseCSVOptional("president_past_results.csv");
const houseDelHistoryRows = parseCSVOptional("house_del_history.csv");
const pviRows           = parseCSVOptional("pvi.csv");

// ── Senate ────────────────────────────────────────────────────────────────────

// Index past results by "stateAbbr-seat"
const senatePastMap = {};
for (const r of senatePast) {
  const key = `${r.state_abbr}-${r.seat}`;
  (senatePastMap[key] = senatePastMap[key] || []).push(r);
}

const senateData       = [];
const senateNoElection = [];
const senateHoldovers  = [];

for (const row of senateRows) {
  const abbr  = row.state_abbr;
  const state = row.state_name;
  const seat  = parseInt(row.seat || row.seate);
  const nextY = int2(row.next_election, 2028);

  if (nextY === ELECTION_YEAR) {
    // Active race — seat 1 uses abbr as id (e.g. "AK"), seat 2 uses "abbr-2" (e.g. "DE-2")
    const raceId = seat === 2 ? `${abbr}-2` : abbr;
    const past = senatePastMap[`${abbr}-${seat}`] || [];
    senateData.push(buildRaceForecast(row, "senate", raceId, state, state, past));
  } else if (seat === 1) {
    const past = senatePastMap[`${abbr}-${seat}`] || [];
    senateNoElection.push(buildNoElection(row, state, abbr, past));
  } else {
    const past = senatePastMap[`${abbr}-${seat}`] || [];
    senateHoldovers.push(buildNoElection(row, state, abbr, past));
  }
}

// Build senateCurrent from all senate rows grouped by state
const senateSeatsByState = {};
for (const row of senateRows) {
  const abbr = row.state_abbr;
  if (!senateSeatsByState[abbr]) senateSeatsByState[abbr] = {};
  senateSeatsByState[abbr][row.seat || row.seate] = row.inc_party || row.party || "R";
}

const senateCurrent = {};
for (const [abbr, seats] of Object.entries(senateSeatsByState)) {
  senateCurrent[abbr] = [seats["1"] || "R", seats["2"] || "R"];
}

// ── Governor ──────────────────────────────────────────────────────────────────

const govPastMap = {};
for (const r of govPast) {
  (govPastMap[r.state_abbr] = govPastMap[r.state_abbr] || []).push(r);
}

const governorData       = [];
const governorNoElection = [];

for (const row of govRows) {
  const abbr  = row.state_abbr;
  const state = row.state_name;
  const nextY = int2(row.next_election, 2028);

  if (nextY === ELECTION_YEAR) {
    const past = govPastMap[abbr] || [];
    governorData.push(buildRaceForecast(row, "governor", abbr, state, state, past));
  } else {
    governorNoElection.push(buildNoElection(row, state, abbr, govPastMap[abbr] || []));
  }
}

// ── House ─────────────────────────────────────────────────────────────────────

// Index entered house data by district_id (as integer, e.g. 101 for AL-1)
const houseEnteredMap = {};
for (const row of houseRows) {
  if (row.district_id) houseEnteredMap[parseInt(row.district_id)] = row;
}

// Index house past results by district_id (integer) → array of rows
const housePastMap = {};
for (const row of housePast) {
  if (row.district_id) {
    const key = parseInt(row.district_id);
    (housePastMap[key] = housePastMap[key] || []).push(row);
  }
}

// Keep history for districts that no longer exist in the current apportionment
// and therefore are not represented in houseData.
const currentHouseIds = new Set();
for (const [fips, , , districtCount] of STATE_INFO) {
  for (let district = 1; district <= districtCount; district++) {
    currentHouseIds.add(fips + String(district).padStart(2, "0"));
  }
}
const housePastResults = {};
for (const [rawId, rows] of Object.entries(housePastMap)) {
  const id = String(parseInt(rawId)).padStart(4, "0");
  if (currentHouseIds.has(id)) continue;
  const first = rows[0] || {};
  const history = buildRaceForecast(
    {},
    "house",
    id,
    first.district_name || id,
    first.state_name || "",
    rows
  ).pastResults;
  if (history?.length) housePastResults[id] = history;
}

const houseData = [];
for (const [fips, abbr, stateName, n, base] of STATE_INFO) {
  for (let d = 1; d <= n; d++) {
    const distStr = String(d).padStart(2, "0");
    const id      = fips + distStr;
    const entered = houseEnteredMap[parseInt(id)];

    if (entered) {
      const row = Object.assign({}, entered);
      const past = housePastMap[parseInt(id)] || [];
      houseData.push(buildRaceForecast(row, "house", id,
        `${abbr}-${String(d).padStart(2, "0")}`, stateName, past));
    } else {
      // Fall back to procedural generation
      houseData.push(proceduralHouseDistrict(fips, abbr, stateName, d));
    }
  }
}

// ── House Statewide Results (presidential vote by district) ───────────────────

// The rows of house_statewide_results.csv are in data/standard/district/ (store house_statewide) since 2026-12-23:
// lib/raceData.ts builds houseStatewideResults from them. Only the type is written here.

// ── House District PVI ────────────────────────────────────────────────────────

const PVI_YEAR_COLS = [
  { col: "2026_pvi", year: 2026 },
  { col: "2024_pvi", year: 2024 },
  { col: "2022_pvi", year: 2022 },
  { col: "2020_pvi", year: 2020 },
  { col: "2018_pvi", year: 2018 },
  { col: "2016_pvi", year: 2016 },
  // The 2012-2014 lines: Cook's method of the time, the 2008 and 2012 two-party presidential share
  // against the nation, weighted equally (2012 alone in California, where 2008 on these lines is
  // not published). From data-entry/pres_by_cd_downballot/pres_by_cd_2012_lines.csv.
  { col: "2014_pvi", year: 2014 },
];

// Maps redistrict year → [newPviYear, oldPviYear]
const REDISTRICT_PVI_YEARS = {
  2026: [2026, 2024],
  2024: [2024, 2022],
  2022: [2022, 2020],
  2020: [2020, 2018],
  2018: [2018, 2016],
  2016: [2016, 2014],
};

const pviByDistrict = {};
const houseDistrictPvi = {};
const statePvi = {};

// Name→abbr lookup built from STATE_INFO for statewide PVI matching
const stateNameToAbbr = {};
for (const [, abbr, stateName] of STATE_INFO) {
  stateNameToAbbr[stateName.toLowerCase()] = abbr;
}

for (const row of pviRows) {
  if (!row.id) continue;
  const isStatewide = row.id.trim().toUpperCase() === "STATEWIDE";

  if (isStatewide) {
    const v = row["2026_pvi"];
    const n = parseInt(v);
    if (!has(v) || isNaN(n)) continue;
    const rawName = row.state.trim().toLowerCase();
    let abbr = stateNameToAbbr[rawName];
    if (!abbr) {
      // Handle cases like "Nebraska AL" → match "Nebraska"
      for (const [name, a] of Object.entries(stateNameToAbbr)) {
        if (rawName.startsWith(name)) { abbr = a; break; }
      }
    }
    if (abbr) statePvi[abbr] = n;
    continue;
  }

  const distId = String(parseInt(row.id)).padStart(4, "0");
  const yearMap = {};
  for (const { col, year } of PVI_YEAR_COLS) {
    const v = row[col];
    const n = parseInt(v);
    if (has(v) && !isNaN(n)) yearMap[year] = n;
  }
  if (Object.keys(yearMap).length === 0) continue;
  pviByDistrict[distId] = yearMap;
  if (yearMap[2026] != null) houseDistrictPvi[distId] = yearMap[2026];
}

// ── House District Boundary Info ──────────────────────────────────────────────

// Year columns: key in CSV → actual year
const BOUNDARY_YEAR_COLS = [
  { col: "new_26", descCol: "new_26_desc", year: 2026 },
  { col: "24",     descCol: "24_desc",     year: 2024 },
  { col: "22",     descCol: "22_desc",     year: 2022 },
  { col: "20",     descCol: "20_desc",     year: 2020 },
  { col: "18",     descCol: "18_desc",     year: 2018 },
  { col: "16",     descCol: "16_desc",     year: 2016 },
];

const houseDistrictInfo = {};
for (const row of districtInfoRows) {
  // Accept district_id column or scan row values for a 3-4 digit numeric ID
  const rawId = row.district_id || Object.values(row).find(v => /^\d{3,4}$/.test((v || "").trim()));
  if (!rawId) continue;
  // Normalize district_id to 4-char padded string matching race.id (e.g. "0101" for AL-1)
  const key = String(parseInt(rawId)).padStart(4, "0");
  const history = [];
  for (const { col, descCol, year } of BOUNDARY_YEAR_COLS) {
    const val = (row[col] || "").trim().toUpperCase();
    if (val === "YES") {
      const entry = { year, description: (row[descCol] || "").trim() };
      const pviYears = REDISTRICT_PVI_YEARS[year];
      if (pviYears && pviByDistrict[key]) {
        const [newYear, oldYear] = pviYears;
        if (pviByDistrict[key][newYear] != null) entry.pviNew = pviByDistrict[key][newYear];
        if (oldYear != null && pviByDistrict[key][oldYear] != null) entry.pviOld = pviByDistrict[key][oldYear];
      }
      history.push(entry);
    }
    // "NO" and "INACTIVE" are skipped
  }
  if (history.length > 0) {
    houseDistrictInfo[key] = history;
  }
}

// ── House Delegation History ──────────────────────────────────────────────────

const houseDelegationHistory = {};
for (const row of houseDelHistoryRows) {
  const stateName = (row.state_name || row.State || row.state || "").trim();
  if (!stateName) continue;
  const year = int2(row.Year || row.year, 0);
  if (!year) continue;
  const entry = {
    year,
    demSeats: int2(row.Dem_Seats || row.dem_seats, 0),
    repSeats: int2(row.Rep_Seats || row.rep_seats, 0),
    demPct:   num(row.dem_pct),
    repPct:   num(row.rep_pct),
    margin:   num(row.margin),
  };
  const dv = parseInt((row.dem_votes   || "").replace(/,/g, ""));
  const rv = parseInt((row.rep_votes   || "").replace(/,/g, ""));
  const vm = parseInt((row.vote_margin || "").replace(/,/g, ""));
  const tv = parseInt((row["total votes"] || row.total_votes || "").replace(/,/g, ""));
  if (!isNaN(dv)) entry.demVotes   = dv;
  if (!isNaN(rv)) entry.repVotes   = rv;
  if (!isNaN(vm)) entry.voteMargin = vm;
  if (!isNaN(tv)) entry.totalVotes = tv;
  (houseDelegationHistory[stateName] = houseDelegationHistory[stateName] || []).push(entry);
}
for (const key of Object.keys(houseDelegationHistory)) {
  houseDelegationHistory[key].sort((a, b) => b.year - a.year);
}

// ── Presidential Past Results ─────────────────────────────────────────────────

// presPastResults: keyed by state_abbr from the CSV (e.g. "AL", "ME", "ME-01", "NE", "NE-02", "DC")
// Convention: margin = rep_pct - dem_pct (positive = Rep wins, R-positive), consistent with rest of codebase
const presPastResults = {};
for (const row of presHistoryRows) {
  const abbr = (row.state_abbr || "").trim();
  if (!abbr) continue;
  const demPct = num(row.dem_pct);
  const repPct = num(row.rep_pct);
  const entry = {
    stateAbbr:     abbr,
    electoralVotes: int2(row["electoral_votes"] || row["Electoral"], 0),
    year:           int2(row.year, 0),
    demPct,
    repPct,
    margin:         parseFloat((repPct - demPct).toFixed(2)),
  };
  const presDv = parseInt((row.dem_votes   || "").replace(/,/g, ""));
  const presRv = parseInt((row.rep_votes   || "").replace(/,/g, ""));
  const presVm = parseInt((row.vote_margin || "").replace(/,/g, ""));
  const presTv = parseInt((row.total_votes || "").replace(/,/g, ""));
  if (!isNaN(presDv)) entry.demVotes   = presDv;
  if (!isNaN(presRv)) entry.repVotes   = presRv;
  if (!isNaN(presVm)) entry.voteMargin = presVm;
  if (!isNaN(presTv)) entry.totalVotes = presTv;
  if (has(row.dem_candidate)) entry.demCandidate = row.dem_candidate;
  if (has(row.rep_candidate)) entry.repCandidate = row.rep_candidate;
  const pIncVal = (row.incumbent || "").trim().toUpperCase();
  if (pIncVal === "D" || pIncVal === "BOTH") entry.demIncumbent = true;
  if (pIncVal === "R" || pIncVal === "BOTH") entry.repIncumbent = true;
  (presPastResults[abbr] = presPastResults[abbr] || []).push(entry);
}
// Sort each state's entries by year descending
for (const key of Object.keys(presPastResults)) {
  presPastResults[key].sort((a, b) => b.year - a.year);
}

// ── Presidential 2024 ─────────────────────────────────────────────────────────

// Build pres2024 from CSV statewide 2024 entries
// ME and NE statewide rows are already keyed correctly; skip district rows (ME-01, ME-02, NE-01…)
const pres2024 = {};
for (const row of presHistoryRows) {
  if (int2(row.year) !== 2024) continue;
  const abbr = (row.state_abbr || "").trim();
  // Skip sub-district rows (ME-01, ME-02, NE-01, NE-02, NE-03) and DC
  if (/^(ME|NE)-\d/.test(abbr) || abbr === "DC") continue;
  pres2024[abbr] = parseFloat((num(row.dem_pct) - num(row.rep_pct)).toFixed(2));
}

// ── State Legislature Data ────────────────────────────────────────────────────

const stateLegRows = parseCSVOptional("state_leg.csv");
const stateLegData = {};

// A chamber's votes come from the data standard (data/standard/aggregates/{year}.csv: the deciding round of
// every regular race and of every special held that election day), not from state_leg.csv's own vote
// columns, which are kept as first entered and say only whether the chamber-year has a count. The file's
// seat columns (chamber composition) are not in the standard and are read as before.
const standardChamberVotes = (() => {
  const out = {};
  const dir = path.join(DATA_DIR, "standard", "aggregates");
  for (const f of fs.readdirSync(dir)) {
    if (!/^\d{4}\.csv$/.test(f)) continue;
    const lines = fs.readFileSync(path.join(dir, f), "utf8").trim().split("\n");
    const h = lines[0].split(",");
    const ix = (c) => h.indexOf(c);
    for (const line of lines.slice(1)) {
      const c = line.split(",");
      const office = c[ix("office")];
      if (office !== "state_house" && office !== "state_senate") continue;
      const k = `${c[ix("year")]}|${c[ix("state")]}|${office}`;
      (out[k] = out[k] || { D: 0, R: 0, O: 0 })[c[ix("party")]] = parseInt(c[ix("votes")], 10) || 0;
    }
  }
  return out;
})();
let stateLegFromStandard = 0;
const stateLegNotInStandard = [];

for (const row of stateLegRows) {
  const stateName = (row.state_name || "").trim();
  if (!stateName) continue;
  const type = (row.type || "").trim(); // "House" or "Senate"

  const year = int2(row.year, 0);
  if (!year) continue;

  // Helper: parse value, treating #DIV/0!, blank, and N/A as null
  const safeNum = (v) => {
    if (!v || v.trim() === "" || v.includes("#") || v.trim().toUpperCase() === "N/A") return null;
    const n = parseFloat(v.replace(/,/g, ""));
    return isNaN(n) ? null : n;
  };
  const safeInt = (v) => {
    if (!v || v.trim() === "" || v.includes("#")) return null;
    const n = parseInt(v.replace(/,/g, ""));
    return isNaN(n) ? null : n;
  };

  const demSeats   = safeInt(row.dem_seats);
  const repSeats   = safeInt(row.rep_seats);
  const othSeats   = safeInt(row.oth_seats);
  const totalSeats = safeInt(row.total_seats);
  const demSeatsWon = safeInt(row.dem_seats_won);
  const repSeatsWon = safeInt(row.rep_seats_won);
  const othSeatsWon = safeInt(row.oth_seats_won);
  const seatsUp    = safeInt(row.seats_up);
  const demPct     = safeNum(row.dem_pct);
  const repPct     = safeNum(row.rep_pct);
  const othPct     = safeNum(row.oth_pct);
  const demVotes   = safeInt(row.dem_votes);
  const repVotes   = safeInt(row.rep_votes);
  const othVotes   = safeInt(row.oth_votes);
  const totalVotes = safeInt(row.total_votes);
  const freq       = safeInt(row.freq);

  const entry = { year, type };
  if (freq       !== null) entry.freq       = freq;
  if (demSeats   !== null) entry.demSeats   = demSeats;
  if (repSeats   !== null) entry.repSeats   = repSeats;
  if (othSeats   !== null) entry.othSeats   = othSeats;
  if (totalSeats !== null) entry.totalSeats = totalSeats;
  if (demSeatsWon !== null) entry.demSeatsWon = demSeatsWon;
  if (repSeatsWon !== null) entry.repSeatsWon = repSeatsWon;
  if (othSeatsWon !== null) entry.othSeatsWon = othSeatsWon;
  if (seatsUp    !== null) entry.seatsUp    = seatsUp;
  if (demPct     !== null) entry.demPct     = demPct;
  if (repPct     !== null) entry.repPct     = repPct;
  if (othPct     !== null) entry.othPct     = othPct;
  if (demVotes   !== null) entry.demVotes   = demVotes;
  if (repVotes   !== null) entry.repVotes   = repVotes;
  if (othVotes   !== null) entry.othVotes   = othVotes;
  if (totalVotes !== null) entry.totalVotes = totalVotes;
  if (demVotes !== null && repVotes !== null && year >= 2012) {
    const abbr = stateNameToAbbr[stateName.toLowerCase()];
    // Nebraska's one chamber is filed as "House" here and as the state senate in the standard.
    const std = standardChamberVotes[`${year}|${abbr}|${abbr === "NE" || type === "Senate" ? "state_senate" : "state_house"}`];
    const total = std ? std.D + std.R + std.O : 0;
    if (total > 0) {
      const pct = (v) => Math.round((v / total) * 1000) / 10;
      entry.demVotes = std.D; entry.repVotes = std.R; entry.othVotes = std.O; entry.totalVotes = total;
      entry.demPct = pct(std.D); entry.repPct = pct(std.R); entry.othPct = pct(std.O);
      stateLegFromStandard++;
    } else stateLegNotInStandard.push(`${stateName} ${year} ${type}`);
  }
  const noteStr = (row.note || "").trim();
  if (noteStr) entry.note = noteStr;
  // Provenance: distinguishes a row sourced from the Klarner returns dataset from one
  // still carrying the original Wikipedia figure. Consumed by the state-leg audit page.
  const sourceStr = (row.source || "").trim();
  if (sourceStr) entry.source = sourceStr;

  (stateLegData[stateName] = stateLegData[stateName] || []).push(entry);
}
for (const key of Object.keys(stateLegData)) {
  stateLegData[key].sort((a, b) => b.year - a.year);
}

// ── Output forecastData.ts ────────────────────────────────────────────────────

// Returns true if v is an object (not array) with only primitive values.
function isSimpleObject(v) {
  if (v === null || Array.isArray(v) || typeof v !== 'object') return false;
  return Object.values(v).every(val => val === null || typeof val !== 'object');
}

// Returns true if v can be serialized on a single line (primitive, simple object, or
// array whose every element is a primitive or simple object).
function isInlinable(v) {
  if (v === null || typeof v !== 'object') return true;
  if (Array.isArray(v)) return v.every(i => i === null || typeof i !== 'object');
  return isSimpleObject(v);
}

// Serialize v onto a single line (no newlines).
function inlineVal(v) {
  if (v === null) return 'null';
  if (typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(inlineVal).join(', ') + ']';
  const pairs = Object.entries(v).map(([k, u]) => JSON.stringify(k) + ': ' + JSON.stringify(u));
  return '{ ' + pairs.join(', ') + ' }';
}

// Compact serializer: keeps flat (all-primitive) objects/arrays on one line,
// expands complex structures. Produces valid TypeScript object literal syntax.
function j(v, depth) {
  if (depth === undefined) depth = 0;
  if (v === null) return 'null';
  if (typeof v !== 'object') return JSON.stringify(v);

  const pad  = '  '.repeat(depth);
  const pad1 = '  '.repeat(depth + 1);

  if (!Array.isArray(v)) {
    if (isSimpleObject(v)) return inlineVal(v);
    const lines = Object.entries(v).map(([k, u]) => pad1 + JSON.stringify(k) + ': ' + j(u, depth + 1));
    return '{\n' + lines.join(',\n') + '\n' + pad + '}';
  }

  if (v.length === 0) return '[]';

  // Array of all-inlinable items: put each item on its own line (1 line per item).
  // Exception: if every item is a primitive and the whole array fits on one line, inline it.
  if (v.every(isInlinable)) {
    const allPrimitive = v.every(i => i === null || typeof i !== 'object');
    if (allPrimitive && inlineVal(v).length <= 80) return inlineVal(v);
    return '[\n' + v.map(i => pad1 + inlineVal(i)).join(',\n') + '\n' + pad + ']';
  }

  return '[\n' + v.map(i => pad1 + j(i, depth + 1)).join(',\n') + '\n' + pad + ']';
}

const bare = (list) => list.map(({ pastResults, ...rest }) => rest);

const output = `// ⚠️  AUTO-GENERATED — do not edit by hand.
// Edit your Google Sheets, export CSVs to data-entry/, then run:
//   node data-entry/build.js

export type RaceType = "house" | "senate" | "governor";

export type Candidate = {
  name: string;
  party: "D" | "R" | "I";
  incumbent: boolean;
  appointed?: boolean; // incumbent by appointment/succession — has never won this seat
};

export type PastResult = {
  year: number;
  demPct: number;
  repPct: number;
  demCandidate?: string;
  repCandidate?: string;
  /** A name to print in place of the one above; unset now that every name is the standard's (2026-12-23). */
  demShown?: string;
  repShown?: string;
  demParty?: "D" | "R" | "I";
  repParty?: "D" | "R" | "I";
  demVotes?: number;
  repVotes?: number;
  totalVotes?: number;
  margin?: number;
  seat?: number;
  seatClass?: number;
  electionType?: string;
  demIncumbent?: boolean;
  repIncumbent?: boolean;
  demAppointed?: boolean;
  repAppointed?: boolean;
};

export type RaceForecast = {
  id: string;
  name: string;
  state: string;
  raceType: RaceType;
  termLength?: number;
  seat?: number;
  seatClass?: number;
  electionType?: string;
  raceDesc?: string;
  kalshiDem?: number;
  kalshiRep?: number;
  rcpDem?: number;
  rcpRep?: number;
  polyDem?: number;
  polyRep?: number;
  candidates?: { dem: Candidate; rep: Candidate };
  seatHolder?: string;
  seatParty?: "D" | "R" | "I";
  pastResults?: PastResult[];
};

export type NoElectionEntry = {
  state: string;
  abbr: string;
  incumbent: string;
  party: "D" | "R" | "I";
  nextElection: number;
  termLength?: number;
  raceDesc?: string;
  pastResults?: PastResult[];
};

/**
 * An entry as this file stores it: without past results. Results are read from data/standard/;
 * lib/raceData.ts hands out these same lists with each entry's pastResults filled in. Server code
 * imports the lists from there.
 */
export type Bare<T> = Omit<T, "pastResults">;

export const senateData: Bare<RaceForecast>[] = ${j(bare(senateData))};

export const senateNoElection: Bare<NoElectionEntry>[] = ${j(bare(senateNoElection))};

export const senateHoldovers: Bare<NoElectionEntry>[] = ${j(bare(senateHoldovers))};

export const senateCurrent: Record<string, ["D" | "R" | "I", "D" | "R" | "I"]> = ${j(senateCurrent)};

export const governorData: Bare<RaceForecast>[] = ${j(bare(governorData))};

export const governorNoElection: Bare<NoElectionEntry>[] = ${j(bare(governorNoElection))};

export const houseData: Bare<RaceForecast>[] = ${j(bare(houseData))};

/** House districts that no longer exist, by their old id. Their results are read from data/standard/ (lib/raceData.ts). */
export const formerHouseDistricts: string[] = ${j(Object.keys(housePastResults))};

export type BoundaryHistoryEntry = {
  year: number;
  description: string;
  pviOld?: number;
  pviNew?: number;
};

export const houseDistrictInfo: Record<string, BoundaryHistoryEntry[]> = ${j(houseDistrictInfo)};

export const houseDistrictPvi: Record<string, number> = ${j(houseDistrictPvi)};

export const statePvi: Record<string, number> = ${j(statePvi)};

export type PresResult = {
  stateAbbr: string;
  electoralVotes: number;
  year: number;
  demPct: number;
  repPct: number;
  margin: number;
  demVotes?: number;
  repVotes?: number;
  voteMargin?: number;
  totalVotes?: number;
  demCandidate?: string;
  repCandidate?: string;
  demIncumbent?: boolean;
  repIncumbent?: boolean;
  demAppointed?: boolean;
  repAppointed?: boolean;
};

export const pres2024: Record<string, number> = ${j(pres2024)};

export type HouseDelegationEntry = {
  year: number;
  demSeats: number;
  repSeats: number;
  demPct: number;
  repPct: number;
  margin: number;
  demVotes?: number;
  repVotes?: number;
  voteMargin?: number;
  totalVotes?: number;
};

export const houseDelegationHistory: Record<string, HouseDelegationEntry[]> = ${j(houseDelegationHistory)};

export type HouseStatewideResult = {
  year: number;
  race: string;
  demPct: number; // share of totalVotes (D+R+Other all sum to 100), not two-party
  repPct: number;
  demVotes?: number;
  repVotes?: number;
  totalVotes?: number;
};

export const electionYear: number = ${ELECTION_YEAR};

export type StateLegEntry = {
  year: number;
  type: "House" | "Senate";
  freq?: number;
  demSeats?: number;
  repSeats?: number;
  /** Seats held by neither major party in the chamber's composition AFTER this election. */
  othSeats?: number;
  /** Full chamber size. demSeats + repSeats + othSeats. */
  totalSeats?: number;
  /**
   * Seats WON in this cycle. Distinct from demSeats/repSeats/othSeats, which are the
   * chamber's composition afterwards and include holdovers in a staggered chamber.
   */
  demSeatsWon?: number;
  repSeatsWon?: number;
  othSeatsWon?: number;
  /** Seats contested in this cycle. demSeatsWon + repSeatsWon + othSeatsWon. */
  seatsUp?: number;
  demPct?: number;
  repPct?: number;
  othPct?: number;
  demVotes?: number;
  repVotes?: number;
  othVotes?: number;
  totalVotes?: number;
  note?: string;
  /** Where the vote figures came from, e.g. "Klarner SLERS 1967-2022". */
  source?: string;
};

export const stateLegData: Record<string, StateLegEntry[]> = ${j(stateLegData)};
`;

// Past results are not written into the output (data standard, phase 2): the site reads them
// from data/standard/. The past-results CSVs are still parsed above for the fields derived from them.
// FORECAST_DATA_OUT writes somewhere else, to compare with the file in place before replacing it.
const outPath = process.env.FORECAST_DATA_OUT || path.join(DATA_DIR, "forecastData.ts");
fs.writeFileSync(outPath, output);

console.log(`\n✓ Senate races:      ${senateData.length}`);
console.log(`✓ Senate holdovers:  ${senateNoElection.length + senateHoldovers.length}`);
console.log(`✓ Governor races:    ${governorData.length}`);
console.log(`✓ Governor holdouts: ${governorNoElection.length}`);
console.log(`✓ House districts:   ${houseData.length}`);
console.log(`✓ Pres 2024 states:  ${Object.keys(pres2024).length}`);
console.log(`✓ House del history: ${Object.keys(houseDelegationHistory).length} states`);
console.log(`✓ District PVI:      ${Object.keys(houseDistrictPvi).length} districts`);
console.log(`✓ State PVI:         ${Object.keys(statePvi).length} states`);
console.log(`✓ State leg data:    ${Object.keys(stateLegData).length} states`);
console.log(`  chamber votes from the standard: ${stateLegFromStandard}; with votes on file and no sum in the standard: ${stateLegNotInStandard.length}${stateLegNotInStandard.length ? " (" + stateLegNotInStandard.join("; ") + ")" : ""}`);
console.log(`\n✅  data/forecastData.ts updated successfully.`);
