"""``sse-convert inspect``: describe an analysis folder and check what the converter relies on.

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-21 (ticket C1).

The report lists each file's format and every variable and field (class and shape, no data
read), then the counts and consistency checks from the week-1 brief, then peak memory.
Everything per shape is streamed, so memory stays low even on Experiment 3.
"""

from __future__ import annotations

import json
import sys
import time
from collections.abc import Callable
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, TextIO

import numpy as np

from .compare import first_difference
from .matfile import detect_format, open_mat
from .readers import (
    CELL_ARRAY_FILE,
    MED_SHAPE_FILE,
    MORPH_FILE,
    SCALAR,
    SHAPE_FILE,
    TRACK_FILE,
    CellArrayData,
    MorphData,
    ShapeData,
    TrackData,
    stack_per_shape,
)

REQUIRED = (SHAPE_FILE, TRACK_FILE, CELL_ARRAY_FILE, MORPH_FILE)
OPTIONAL = (MED_SHAPE_FILE, "CellShapeData.mat")


def peak_rss_mb() -> float | None:
    """Peak resident memory of this process so far, in MB (None where not available)."""
    try:
        import resource
    except ImportError:  # Windows
        return None
    peak = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    return peak / 1024**2 if sys.platform == "darwin" else peak / 1024


@dataclass
class Check:
    name: str
    ok: bool
    detail: str = ""


@dataclass
class Report:
    folder: str
    files: dict[str, dict[str, Any]] = field(default_factory=dict)
    counts: dict[str, Any] = field(default_factory=dict)
    checks: list[Check] = field(default_factory=list)
    morph_fields: list[dict[str, Any]] = field(default_factory=list)
    timings_s: dict[str, float] = field(default_factory=dict)
    peak_rss_mb: float | None = None

    @property
    def ok(self) -> bool:
        return all(c.ok for c in self.checks)

    def check(self, name: str, ok: bool, detail: str = "") -> None:
        self.checks.append(Check(name, bool(ok), detail))


def _timed(report: Report, name: str, fn: Callable[[], Any]) -> Any:
    start = time.perf_counter()
    result = fn()
    report.timings_s[name] = round(time.perf_counter() - start, 2)
    return result


class FolderError(ValueError):
    """The path given is not an analysis folder the converter can read."""


def check_analysis_folder(folder: str | Path) -> None:
    """Check that ``folder`` is a ShapeSpaceExplorer analysis folder, before any work starts.

    Added 2026-12-23 by Claude (Opus 5.5, ``claude-opus-5-5``) as C (week 4, P1 groundwork):
    the common mistakes (a wrong path, a file instead of its folder, the wrong folder of the
    analysis) get one plain sentence instead of a traceback.

    :param folder: the path given on the command line.
    :raises FolderError: naming what is wrong, and the files that are needed.
    """
    folder = Path(folder)
    needed = ", ".join(REQUIRED)
    if not folder.exists():
        raise FolderError(f"{folder}: no such folder")
    if not folder.is_dir():
        hint = " (give the folder that holds it)" if folder.suffix.lower() == ".mat" else ""
        raise FolderError(f"{folder} is a file, not an analysis folder{hint}")
    missing = [name for name in REQUIRED if not (folder / name).is_file()]
    if len(missing) == len(REQUIRED):
        raise FolderError(
            f"{folder} is not a ShapeSpaceExplorer analysis folder: it has none of {needed}. "
            "Give the folder where MATLAB saved its results"
        )
    if missing:
        raise FolderError(f"{folder} is missing {', '.join(missing)} (needed: {needed})")


def inspect_folder(
    folder: str | Path, *, compare_med: bool = True, classify_morph: bool = True
) -> Report:
    folder = Path(folder)
    check_analysis_folder(folder)
    report = Report(str(folder))

    # 1. File formats and layout (no data read).
    for name in REQUIRED + OPTIONAL:
        path = folder / name
        if not path.is_file():
            continue
        with open_mat(path) as mat:
            entries = mat.describe()
        report.files[name] = {
            "format": detect_format(path),
            "size_bytes": path.stat().st_size,
            "entries": [asdict(e) for e in entries],
        }

    # 2. CellShapeData_slim: SCORE and outlines.
    with ShapeData(folder / SHAPE_FILE) as shapes:
        score = _timed(report, "read set.SCORE", shapes.score)
        n = score.shape[0]
        report.counts["shapes (set.SCORE rows)"] = n
        report.counts["set.SCORE columns"] = score.shape[1]
        report.counts["point elements"] = shapes.n_shapes
        report.counts["point fields"] = shapes.point_fields
        report.check("set.SCORE has 5 columns", score.shape[1] == 5, f"{score.shape}")

        def point_scores_match() -> int | None:
            return first_difference((row for row in score), shapes.iter_point_scores())

        diff = _timed(report, "compare point(i).SCORE with set.SCORE", point_scores_match)
        report.check(
            "point(i).SCORE equals set.SCORE(i,:)",
            diff is None,
            "" if diff is None else f"first difference at shape {diff}",
        )

    # 3. Optional: _med against _slim (SCORE and coords_comp identical?).
    med = folder / MED_SHAPE_FILE
    if compare_med and med.is_file():

        def compare() -> tuple[bool, int | None]:
            with ShapeData(folder / SHAPE_FILE) as slim, ShapeData(med) as other:
                same_score = np.array_equal(slim.score(), other.score())
                return same_score, first_difference(slim.iter_outlines(), other.iter_outlines())

        same_score, diff = _timed(report, "compare _med with _slim", compare)
        report.check("_med set.SCORE identical to _slim", same_score)
        report.check(
            "_med coords_comp identical to _slim",
            diff is None,
            "" if diff is None else f"first difference at shape {diff}",
        )

    # 4. BigCellDataStruct: entries, stacks.
    with TrackData(folder / TRACK_FILE) as tracks:
        entries = _timed(report, "read BigCellDataStruct", tracks.entries)
    empty = [e for e in entries if e.is_empty]
    report.counts["BigCellDataStruct entries"] = len(entries)
    report.counts["entries with no frames"] = len(empty)
    report.counts["  of which with a Stack_number"] = sum(e.stack is not None for e in empty)
    report.counts["  their Stack_number values"] = [e.stack for e in empty if e.stack is not None]
    report.counts["entries with several Cell_number ids (merged)"] = sum(
        len(e.cells) > 1 for e in entries
    )
    total_frames = sum(e.n_frames for e in entries)
    report.counts["total frames in Contours"] = total_frames
    stacks = stack_per_shape(entries)
    distinct = np.unique(stacks)
    report.counts["distinct Stack_number values (over shapes)"] = int(distinct.size)
    report.counts["Stack_number range"] = [int(distinct.min()), int(distinct.max())]
    report.counts["stack labels in range with no shapes"] = int(
        distinct.max() - distinct.min() + 1 - distinct.size
    )
    report.counts["shapes in stacks 1-45 / 46-88"] = [
        int(((stacks >= 1) & (stacks <= 45)).sum()),
        int(((stacks >= 46) & (stacks <= 88)).sum()),
    ]
    report.check(
        "frames in BigCellDataStruct equal shapes",
        total_frames == n,
        f"{total_frames} frames, {n} shapes",
    )

    # 5. Bigcellarrayandindex: track ids and contours.
    with CellArrayData(folder / CELL_ARRAY_FILE) as cells:
        cell_indices = cells.cell_indices()
        report.counts["BigCellArray length"] = len(cells)
    report.counts["cell_indices length"] = int(cell_indices.size)
    report.counts["distinct cell_indices values"] = int(np.unique(cell_indices).size)
    report.check("cell_indices has one value per shape", cell_indices.size == n)
    report.check("cell_indices is non-decreasing", bool(np.all(np.diff(cell_indices) >= 0)))
    if cell_indices.size == stacks.size:
        changes = np.flatnonzero(np.diff(cell_indices)) + 1
        bounds = np.cumsum([e.n_frames for e in entries if e.n_frames])[:-1]
        report.check(
            "every BigCellDataStruct boundary is a cell_indices boundary",
            bool(np.isin(bounds, changes).all()),
        )
        report.counts["extra cell_indices boundaries inside entries"] = int(
            np.setdiff1d(changes, bounds).size
        )

    def contours_match() -> tuple[int | None, dict[str, Any]]:
        stats = {
            "non-integer contours": 0,
            "max |coordinate|": 0.0,
            "points per contour": [np.inf, 0],
        }

        def with_stats(it):
            for c in it:
                if np.any(c != np.round(c)):
                    stats["non-integer contours"] += 1
                stats["max |coordinate|"] = max(stats["max |coordinate|"], float(np.abs(c).max()))
                p = stats["points per contour"]
                p[0], p[1] = min(p[0], c.shape[0]), max(p[1], c.shape[0])
                yield c

        with TrackData(folder / TRACK_FILE) as t, CellArrayData(folder / CELL_ARRAY_FILE) as c:
            diff = first_difference(with_stats(t.iter_contours()), c.iter_contours())
        stats["points per contour"] = [int(v) for v in stats["points per contour"]]
        return diff, stats

    diff, stats = _timed(report, "compare Contours with BigCellArray", contours_match)
    report.check(
        "Contours concatenated in order equal BigCellArray",
        diff is None,
        "" if diff is None else f"first difference at shape {diff}",
    )
    report.counts.update({f"contours: {k}": v for k, v in stats.items()})
    report.check(
        "contours fit Int16 losslessly",
        stats["non-integer contours"] == 0 and stats["max |coordinate|"] <= 32767,
    )

    # 6. Morphframe: fields and their kinds.
    with MorphData(folder / MORPH_FILE) as morph:
        report.counts["Morphframe elements"] = len(morph)
        report.counts["Morphframe fields"] = len(morph.fields)
        report.check("Morphframe has one element per shape", len(morph) == n)
        if classify_morph:
            fields = _timed(
                report,
                "classify Morphframe fields",
                lambda: [morph.classify(name) for name in morph.fields],
            )
            report.morph_fields = [asdict(f) for f in fields]
            report.counts["Morphframe scalar fields"] = sum(f.kind == SCALAR for f in fields)

    report.peak_rss_mb = peak_rss_mb()
    return report


def _fmt_shape(shape) -> str:
    return " x ".join(str(s) for s in shape) if shape else "-"


def print_report(report: Report, out: TextIO | None = None) -> None:
    w = (out or sys.stdout).write
    w(f"Analysis folder: {report.folder}\n")
    for name, info in report.files.items():
        w(f"\n== {name}  (MATLAB {info['format']}, {info['size_bytes'] / 1e6:,.1f} MB)\n")
        for e in info["entries"]:
            note = f"  [{e['note']}]" if e["note"] else ""
            w(
                f"  {e['path']:<44} {e['kind']:<13} {e['matlab_class']:<16} "
                f"{_fmt_shape(e['shape'])}{note}\n"
            )
    w("\n== Counts\n")
    for key, value in report.counts.items():
        if isinstance(value, int) and not isinstance(value, bool):
            value = f"{value:,}"
        w(f"  {key:<52} {value}\n")
    if report.morph_fields:
        w("\n== Morphframe fields\n")
        for f in report.morph_fields:
            empty = f"  ({f['n_empty']} empty)" if f["n_empty"] else ""
            w(
                f"  {f['name']:<20} {f['kind']:<7} {f['matlab_class']:<10} "
                f"{_fmt_shape(f['shape']) if f['shape'] else 'varies'}{empty}\n"
            )
    w("\n== Checks\n")
    for c in report.checks:
        detail = f"  ({c.detail})" if c.detail else ""
        w(f"  [{'ok' if c.ok else 'FAIL'}] {c.name}{detail}\n")
    w("\n== Time (s)\n")
    for key, value in report.timings_s.items():
        w(f"  {key:<52} {value}\n")
    peak = (
        "not available on this platform"
        if report.peak_rss_mb is None
        else (f"{report.peak_rss_mb:,.0f} MB")
    )
    w(f"\nPeak memory (RSS): {peak}\n")


def write_json(report: Report, path: str | Path) -> None:
    def default(o: Any) -> Any:
        if isinstance(o, np.generic):
            return o.item()
        raise TypeError(type(o))

    data = asdict(report) | {"ok": report.ok}
    Path(path).write_text(json.dumps(data, indent=2, default=default) + "\n")
