"""A record of how a builder moved reported votes onto the base (2024) precincts.

Written by every builder that writes a precinct file, each time it builds a state, year and office
(data standard, phase 4, option A: past files are not rebuilt to capture this). build_results_medsl.py
records from the reported precinct; build_results_vest.py, build_results_older.py, build_results_swdb.py,
build_results_2024.py and build_alaska_rcv.py record from votes per shape. The standard build
(scripts/standard/precinct_crosswalk.py) reads the record into data/standard/places/precinct_crosswalk/,
checks that the steps give back what the builder wrote, and files whatever was changed afterwards (the
build's match to certified totals, scripts/standard/precinct_match.py) as a last step of its own.

The conversion is not one share per reported precinct, so the record is the steps in order:

  units   a reported precinct's votes per district and side, and where they went: to the shape it
          matched (`shape` >= 0), or into a group that was spread (`grp` >= 0)
  spread  each group's shares over shapes, per side (absentee and countywide lines follow where each
          side votes, so the three sides have different shares)
  moves   votes moved between touching shapes afterwards (2012 to 2015), as a change per shape
  shapes  votes that came as columns on the shape file itself (no reported lines exist for these)
  lines   shape to base precinct shares by 2020 block population (absent when the shapes are the base
          precincts themselves)
  built   what the builder wrote: D, R, other per base precinct, after rounding each side to its total
          by largest remainder

A "shape" is a row of that year's precinct shapes after cleaning (its position), or the base precinct
itself when votes are placed by name. Files: data-entry/precincts/crosswalk/{year}/{ST}/{office}.*.parquet
and {office}.json. Set PRECINCT_CROSSWALK_DIR to write elsewhere, PRECINCT_CROSSWALK=0 to write nothing.
The recorder only reads the builder's arrays: it changes no figure the builder writes.
"""
from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
SIDES = 3


def _dir() -> Path:
    return Path(os.environ.get("PRECINCT_CROSSWALK_DIR") or ROOT / "data-entry" / "precincts" / "crosswalk")


class Log:
    def __init__(self, st: str, year: int, builder: str, variant: str = "") -> None:
        self.st, self.year, self.builder, self.variant = st, year, builder, variant
        self.on = os.environ.get("PRECINCT_CROSSWALK", "1") != "0"
        self.unit_names: pd.DataFrame | None = None
        self.line_rows: pd.DataFrame | None = None
        self.meta: dict = {}
        self._reset()

    def _reset(self) -> None:
        self.unit_rows: list[pd.DataFrame] = []
        self.spread_rows: list[pd.DataFrame] = []
        self.groups = 0
        self.before: dict[str, np.ndarray] | None = None
        self.move_rows: pd.DataFrame | None = None
        self.shape_rows: pd.DataFrame | None = None
        self.office_lines: pd.DataFrame | None = None
        self.office_shapes: int | None = None

    # ── once per build ──────────────────────────────────────────────────────
    def units(self, df: pd.DataFrame) -> None:
        """Reported precincts by the builder's key `mk`, before the builder blanks any column."""
        if self.on:
            self.unit_names = df[["mk", "county", "jurisdiction", "precinct"]].drop_duplicates("mk").astype({"mk": "int64"}).reset_index(drop=True)

    def lines(self, rows: np.ndarray, cols_idx: np.ndarray, w: np.ndarray, split: np.ndarray, first: int, n: int, shapes: int, identity: bool, **meta) -> None:
        if not self.on:
            return
        self.meta.update({"first_pid": int(first), "n": int(n), "shapes": int(shapes), "shapes_are_base": bool(identity), **meta})
        self.line_rows = None if identity else pd.DataFrame({"shape": np.asarray(rows, dtype=np.int64), "precinct": np.asarray(cols_idx, dtype=np.int64), "share": np.asarray(w, dtype=np.float64), "real_split": np.asarray(split, dtype=bool)})

    # ── per office ──────────────────────────────────────────────────────────
    def begin(self, office: str) -> None:
        self._reset()

    def matched(self, m: pd.DataFrame) -> None:
        """Lines whose reported precinct matched a shape: all of the votes go to that shape."""
        if self.on and len(m):
            g = m.groupby(["mk", "district", "comp", "oid"], sort=False)["votes"].sum().reset_index()
            self.unit_rows.append(pd.DataFrame({"mk": g["mk"].astype("int64"), "district": g["district"].astype(str), "side": g["comp"].astype("int8"), "shape": g["oid"].astype("int64"), "grp": -1, "votes": g["votes"].astype("float64")}))

    def spread(self, g: pd.DataFrame, district: str, shares: dict[int, tuple[np.ndarray, np.ndarray]], how: str) -> None:
        """Lines with no shape of their own, spread together: `shares` is side -> (shapes, share of that side's votes)."""
        if not self.on or not len(g):
            return
        gid = self.groups
        self.groups += 1
        u = g.groupby(["mk", "comp"], sort=False)["votes"].sum().reset_index()
        self.unit_rows.append(pd.DataFrame({"mk": u["mk"].astype("int64"), "district": str(district), "side": u["comp"].astype("int8"), "shape": -1, "grp": gid, "votes": u["votes"].astype("float64")}))
        for side, (target, wt) in shares.items():
            self.spread_rows.append(pd.DataFrame({"grp": gid, "side": np.int8(side), "shape": np.asarray(target, dtype=np.int64), "share": np.asarray(wt, dtype=np.float64), "how": how}))

    def district_lines(self, rows: np.ndarray, cols_idx: np.ndarray, share: np.ndarray, split: np.ndarray, shapes: int,
                       extra_moves: pd.DataFrame | None) -> None:
        """This office's own lines, where each district's votes keep to the base precincts inside it (own shapes, 2022 on):
        a shape that holds votes of a second district has a copy past the last shape, the votes moved to it."""
        if not self.on:
            return
        self.office_lines = pd.DataFrame({"shape": np.asarray(rows, dtype=np.int64), "precinct": np.asarray(cols_idx, dtype=np.int64), "share": np.asarray(share, dtype=np.float64), "real_split": np.asarray(split, dtype=bool)})
        self.office_shapes = int(shapes)
        if extra_moves is not None and len(extra_moves):
            self.move_rows = extra_moves if self.move_rows is None else pd.concat([self.move_rows, extra_moves], ignore_index=True)

    def before_moves(self, dv3: dict[str, np.ndarray]) -> None:
        if self.on:
            self.before = {d: a.copy() for d, a in dv3.items()}

    def after_moves(self, dv3: dict[str, np.ndarray]) -> None:
        if not self.on or self.before is None:
            return
        out = []
        for d, a in dv3.items():
            delta = a - self.before.get(d, 0)
            side, shape = np.nonzero(np.abs(delta) > 1e-12)
            if len(side):
                out.append(pd.DataFrame({"district": str(d), "side": side.astype("int8"), "shape": shape.astype("int64"), "votes": delta[side, shape]}))
        self.move_rows = pd.concat(out, ignore_index=True) if out else None
        self.before = None

    def shape_votes(self, sides: list[np.ndarray], columns: dict) -> None:
        """Votes read from columns of the shape file (build_results_vest.py)."""
        if not self.on:
            return
        a = np.vstack(sides).astype("float64")
        side, shape = np.nonzero(a)
        self.shape_rows = pd.DataFrame({"side": side.astype("int8"), "shape": shape.astype("int64"), "votes": a[side, shape]})
        self.meta["columns"] = columns

    def save(self, office: str, parts: list[np.ndarray], src: str, **meta) -> None:
        """Write the office's record. Never lets a failure here stop the builder."""
        if not self.on:
            return
        try:
            out = _dir() / str(self.year) / self.st
            out.mkdir(parents=True, exist_ok=True)
            for old in out.glob(f"{office}.*"):
                old.unlink()
            tables: dict[str, pd.DataFrame | None] = {
                "units": pd.concat(self.unit_rows, ignore_index=True) if self.unit_rows else None,
                "spread": pd.concat(self.spread_rows, ignore_index=True) if self.spread_rows else None,
                "moves": self.move_rows, "shapes": self.shape_rows, "lines": self.line_rows if self.office_lines is None else self.office_lines,
            }
            if self.office_shapes is not None:
                meta = {**meta, "shapes": self.office_shapes, "district_copies": self.office_shapes - int(self.meta.get("shapes", 0))}
            if tables["units"] is not None and self.unit_names is not None:
                used = self.unit_names[self.unit_names["mk"].isin(set(tables["units"]["mk"]))]
                tables["unit_names"] = used
            p = np.vstack(parts).astype("int64")
            keep = np.flatnonzero(p.any(axis=0))
            tables["built"] = pd.DataFrame({"precinct": keep, "d": p[0, keep], "r": p[1, keep], "o": p[2, keep]})
            rows = {}
            for name, t in tables.items():
                if t is not None and len(t):
                    t.to_parquet(out / f"{office}.{name}.parquet", index=False, compression="zstd")
                    rows[name] = int(len(t))
            (out / f"{office}.json").write_text(json.dumps({
                "year": self.year, "st": self.st, "office": office, "builder": self.builder, "variant": self.variant, "src": src,
                "written": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "rounding": "each side to its rounded total by largest remainder",
                **self.meta, **meta, "rows": rows}, indent=1) + "\n")
        except Exception as e:  # noqa: BLE001
            print(f"  {self.st} {self.year} {office}: crosswalk record not written ({type(e).__name__}: {str(e)[:200]})", flush=True)
        self._reset()
