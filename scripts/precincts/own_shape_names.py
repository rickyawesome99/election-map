"""Name columns for a state's own precinct shapes (raw/boundaries/, fetch_boundaries.py), written the way that state's
result tables write their precincts, so the matcher in build_results_medsl.py can pair them. Each function takes the
shapes as read and returns them with extra text columns; the matcher tries every text column, so a column that pairs
nothing costs nothing. Added 2026-12-31 with the first 2022 own-shape trials."""
from __future__ import annotations

import re
from pathlib import Path

import geopandas as gpd
import pandas as pd
import pyogrio

RAW = Path(__file__).resolve().parents[2] / "data-entry" / "precincts" / "raw"


def _num(x: object) -> str:
    s = str(x or "").strip()
    return s.lstrip("0") or ("0" if s else "")


def ma_2022(old: gpd.GeoDataFrame) -> gpd.GeoDataFrame:
    """Results: "BOSTON_ward1_precinct15", "FRAMINGHAM_ward0_precinct09B" (ward 0 where a town has no wards)."""
    town = old["TOWN"].astype(str).str.upper().str.strip()
    ward = old["WARD"].map(lambda w: _num(w) or "0")
    prec = old["PRECINCT"].astype(str).str.strip()
    old["NAME_RES"] = town + "_ward" + ward + "_precinct" + prec.map(_num)
    old["NAME_RES2"] = town + "_ward" + ward + "_precinct" + prec.map(lambda p: p.zfill(2) if re.fullmatch(r"\d", p) else (p.zfill(3) if re.fullmatch(r"\d[A-Z]", p) else p))
    return old


def ny_2022(old: gpd.GeoDataFrame) -> gpd.GeoDataFrame:
    """New York City results: "074/69" (election district / assembly district). The file's EDID there is AD then ED, "64086"."""
    edid = old["EDID"].astype(str).str.zfill(5)
    nyc = old["CountyFP"].astype(str).str.zfill(3).isin(["005", "047", "061", "081", "085"])
    old["NAME_NYC"] = [f"{e[2:]}/{e[:2]}" if c else "" for e, c in zip(edid, nyc)]
    return old


def la_2022(old: gpd.GeoDataFrame) -> gpd.GeoDataFrame:
    """Results: "04 02" (ward, precinct) or "00 421" (no ward). The file: "4-2", "421", "6-8A"."""
    def res(n: object) -> str:
        s = str(n or "").replace("Precinct", "").strip()
        if "-" in s:
            w, p = s.split("-", 1)
            return _num(w).zfill(2) + " " + (p.zfill(2) if re.fullmatch(r"\d", p) else p)
        return "00 " + (s.zfill(2) if re.fullmatch(r"\d", s) else s)
    old["NAME_RES"] = old["NAME20"].map(res)
    return old


def mi_2022(old: gpd.GeoDataFrame) -> gpd.GeoDataFrame:
    """Results, county by county: "CITY OF DETROIT, PRECINCT 501", "TOWNSHIP OF GROSSE ILE, PRECINCT 3", "PITTSFIELD
    CHARTER TOWNSHIP, PRECINCT 4", "BYRON TOWNSHIP PRECINCT 6", "FRASER 02". The 2022 file names the town
    (Jurisdiction_Name, "Grosse Ile"); whether it is a city, township or charter township comes from the Census 2014
    county subdivisions by county and MCD code (2026-12-31: the first version read codes as names)."""
    kinds = {}
    p = RAW / "boundaries" / "2014" / "MI" / "census_cousub_2014" / "tl_2014_26_cousub.zip"
    if p.exists():
        t = pyogrio.read_dataframe(p, read_geometry=False)
        for c, m, n, ls in zip(t["COUNTYFP"].astype(str), t["COUSUBFP"].astype(str), t["NAME"].astype(str), t["NAMELSAD"].astype(str)):
            kinds[(c.zfill(3), m.zfill(5))] = (n.upper(), ls[len(n):].strip().upper())
    rows = []
    for c, m, w, pr, jn in zip(old["COUNTYFIPS"].astype(str), old["MCDFIPS"].astype(str), old["WARD"], old["PRECINCT"],
                               old["Jurisdiction_Name"] if "Jurisdiction_Name" in old else [""] * len(old)):
        name, kind = kinds.get((c.zfill(3), m.zfill(5)), (str(jn or "").upper().strip(), ""))
        p_, w_ = _num(pr), _num(w)
        base = kind.replace("CHARTER ", "")  # CITY, TOWNSHIP, VILLAGE
        rows.append({
            "JURIS": name,
            "NAME_OF": f"{base} OF {name}, PRECINCT {p_}" if base else "",
            "NAME_KIND": f"{name} {kind}, PRECINCT {p_}" if kind else "",
            "NAME_KIND2": f"{name} {base} PRECINCT {p_}" if base else "",
            "NAME_SHORT": f"{name} {p_.zfill(2)}" if name else "",
            "NAME_WARD": f"{base} OF {name}, WARD {w_}, PRECINCT {p_}" if base and w_ not in ("", "0") else "",
        })
    extra = pd.DataFrame(rows, index=old.index)
    for col in extra:
        old[col] = extra[col]
    return old


def ma_2012(old: gpd.GeoDataFrame) -> gpd.GeoDataFrame:
    """Results: town "BOSTON" with precinct "WARD 11 PCT 6", or "CHELMSFORD" with "PCT 1" (the matcher joins the two).
    The 2012 file: TOWN, WARD (blank where a town has no wards), PRECINCT ("1", "A", "3A")."""
    town = old["TOWN"].astype(str).str.upper().str.strip()
    ward = old["WARD"].map(_num)
    prec = old["PRECINCT"].astype(str).str.strip().map(lambda p: _num(p) if p.isdigit() else p.upper())
    old["NAME_RES"] = [f"{t} WARD {w} PCT {p}" if w else f"{t} PCT {p}" for t, w, p in zip(town, ward, prec)]
    old["NAME_PCT"] = [f"WARD {w} PCT {p}" if w else f"PCT {p}" for w, p in zip(ward, prec)]
    return old


def pa_2012(old: gpd.GeoDataFrame) -> gpd.GeoDataFrame:
    """Results: the county's precinct code, "1460", "310". The 2011 file's CORRECTSTF is state, county and that code,
    "420791025"; NAME10 is the name ("HAZLETON WD 10")."""
    code = old["CORRECTSTF"].astype(str).str.strip()
    old["NAME_CODE"] = [_num(c[5:]) if re.fullmatch(r"\d{9}", c) else "" for c in code]
    return old


def _mi_cousub() -> dict[tuple[str, str], str]:
    """County subdivision names by (county, MCD code), from the Census 2014 file: "CANTON TOWNSHIP", "DETROIT CITY"."""
    p = RAW / "boundaries" / "2014" / "MI" / "census_cousub_2014" / "tl_2014_26_cousub.zip"
    if not p.exists():
        return {}
    t = pyogrio.read_dataframe(p, read_geometry=False)
    out = {}
    for c, m, n in zip(t["COUNTYFP"].astype(str), t["COUSUBFP"].astype(str), t["NAMELSAD"].astype(str)):
        out[(c.zfill(3), m.zfill(5))] = re.sub(r"\bCHARTER\s+", "", n.upper()).strip()
    return out


def mi_2014(old: gpd.GeoDataFrame) -> gpd.GeoDataFrame:
    """Results: jurisdiction "CANTON TOWNSHIP", precinct "CANTON TOWNSHIP PRECINCT 011" or "EAST GRAND RAPIDS CITY WARD 2,
    PRECINCT 004". The 2014 file has codes only: VP is county (3), MCD (5), ward (2), precinct (3)."""
    names = _mi_cousub()
    vp = old["VP"].astype(str).str.zfill(13)
    jur = [names.get((v[:3], v[3:8]), "") for v in vp]
    ward = [_num(v[8:10]) for v in vp]
    prec = [v[10:13] for v in vp]
    old["JURIS"] = jur
    old["NAME_RES"] = [f"{j} PRECINCT {p}" if j else "" for j, p in zip(jur, prec)]
    old["NAME_WARD"] = [f"{j} WARD {w}, PRECINCT {p}" if j and w not in ("", "0") else "" for j, w, p in zip(jur, ward, prec)]
    return old


def wa_2014(old: gpd.GeoDataFrame) -> gpd.GeoDataFrame:
    """Results write a county's precincts its own way: "1 ADNA" (Lewis), "AIRPORT 064" (Thurston), "PCT 001" (Franklin),
    "00324 HATTON RURAL" (Adams). The file: PRECCODE and PRECNAME. The matcher's word-and-number comparison ignores
    order and leading zeros, so code with name, and "PCT" with code, cover these."""
    code = old["PRECCODE"].map(_num)
    name = old["PRECNAME"].astype(str).str.upper().str.strip()
    old["NAME_CN"] = [f"{c} {n}" for c, n in zip(code, name)]
    old["NAME_NC"] = [f"{n} {c}" for c, n in zip(code, name)]
    old["NAME_PCT"] = [f"PCT {c}" for c in code]
    return old


def ks_2022(old: gpd.GeoDataFrame) -> gpd.GeoDataFrame:
    """Results: "COFFEYVILLE WARD 1 PRECINCT 09", "WARD 10 PRECINCT 2", "GARDNER PRECINCT 10", "PLEASANT RIDGE TOWNSHIP";
    Johnson "OLATHE WARD 2 PRECINCT 09" / "MCCAMISH TOWNSHIP PRECINCT 06"; Wyandotte "KC07-08", "BS01-01"; Sedgwick
    "506" (Wichita) and "HA15" (two letters of the place and its number). The KLRD file names the pieces of a precinct
    that districts split ("Kansas City Ward 10 Precinct 02 Part B H34"), Johnson as "Olathe 2-09" / "McCamish Township 0-01",
    Sedgwick as "506 Precinct" / "Haysville 12 Precinct"."""
    if "VTD_2022_N" not in old:  # another file (the Redistricting Data Hub's): its own names serve
        return old
    n = old["VTD_2022_N"].astype(str).str.strip()
    clean = n.str.replace(r"\s+Part\s+\w+\b.*$", "", regex=True).str.replace(r"(\s+[HS]\d+)+$", "", regex=True).str.upper().str.strip()
    old["NAME_CLEAN"] = clean
    wp = clean.str.extract(r"((?:WARD\s+\d+\s+)?PRECINCT\s+\w+)$", expand=False).fillna("")
    old["NAME_WARDPCT"] = wp.str.replace(r"\b0+(\d)", r"\1", regex=True)  # Shawnee "WARD 10 PRECINCT 2"
    jo, kc, sg = [], [], []
    for c in clean:
        m = re.fullmatch(r"(.+?)\s+(\d+)-(\d+\w?)", c)  # Johnson "OLATHE 2-09", "MCCAMISH TOWNSHIP 0-01"
        jo.append((f"{m.group(1)} PRECINCT {m.group(3)}" if int(m.group(2)) == 0 else f"{m.group(1)} WARD {m.group(2)} PRECINCT {m.group(3)}") if m else "")
        m = re.fullmatch(r"(.+?)\s+WARD\s+(\d+)\s+PRECINCT\s+(\d+)", c)  # Wyandotte "KANSAS CITY WARD 7 PRECINCT 08" -> KC07-08
        if m:
            words = m.group(1).split()
            ab = "".join(w[0] for w in words) if len(words) > 1 else words[0][:2]
            kc.append(f"{ab}{int(m.group(2)):02d}-{int(m.group(3)):02d}")
        else:
            kc.append("")
        m = re.fullmatch(r"(\d+)\s+PRECINCT", c) or re.fullmatch(r"([A-Z][A-Z ]*?)\s+(\d+)\s+PRECINCT", c)  # Sedgwick
        if m and m.lastindex == 1:
            sg.append(m.group(1))
        elif m:
            sg.append(f"{m.group(1).replace(' ', '')[:2]}{int(m.group(2)):02d}")
        else:
            sg.append("")
    old["NAME_JO"], old["NAME_CODE"], old["NAME_SG"] = jo, kc, sg
    return old


def ga_2022(old: gpd.GeoDataFrame) -> gpd.GeoDataFrame:
    """Results: "LOST MOUNTAIN 02" (name), "03G" (id), "091 BAYCREEK D" (Gwinnett: id and name). The file: PRECINCT_I, PRECINCT_N."""
    old["NAME_IDN"] = old["PRECINCT_I"].astype(str).str.strip() + " " + old["PRECINCT_N"].astype(str).str.strip()
    return old


def wv_2022(old: gpd.GeoDataFrame) -> gpd.GeoDataFrame:
    """Results: "PRECINCT 21", "PRECINCT 415". The file: SHORTNAME "21" (and "21A" where a district splits it)."""
    old["NAME_PCT"] = "PRECINCT " + old["SHORTNAME"].astype(str).str.strip()
    old["NAME_PCT_BASE"] = "PRECINCT " + old["SHORTNAME"].astype(str).str.strip().str.replace(r"[A-Z]$", "", regex=True)
    return old


NAMERS = {("MA", 2022): ma_2022, ("NY", 2022): ny_2022, ("LA", 2022): la_2022, ("MI", 2022): mi_2022,
          ("MA", 2012): ma_2012, ("MA", 2014): ma_2012, ("PA", 2012): pa_2012, ("MI", 2014): mi_2014, ("WA", 2014): wa_2014,
          ("KS", 2022): ks_2022, ("GA", 2022): ga_2022, ("WV", 2022): wv_2022}


def add_names(old: gpd.GeoDataFrame, st: str, year: int) -> gpd.GeoDataFrame:
    f = NAMERS.get((st, year))
    return f(old) if f else old
