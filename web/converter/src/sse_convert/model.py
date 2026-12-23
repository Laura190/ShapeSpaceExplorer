"""Model build (ticket C2): which stack, track and frame each shape belongs to.

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-21 (ticket C2).

Rules (architecture plan §2.1-2.2, ``web/schema/SOURCE_FIELDS.md``, client decisions of
2026-12-21):

* **Shape order** is the order of ``CellShapeData``, ``BigCellArray`` and ``Morphframe``,
  which is also the order of the frames when ``BigCellDataStruct`` entries are walked in order.
* **Stack** of a shape is the ``Stack_number`` of the entry that owns it, exactly as
  ``Utilities/getIndicesForGroup.m`` does. Labels are kept as they are in the files.
* **Track** of a shape is its entry: the client wants the Track Viewer to offer whole
  ``BigCellDataStruct`` entries. The track id is the entry's 0-based index in the file (MATLAB's
  ``AbsIdx`` minus 1), so ids have gaps where empty entries were dropped.
* **Frame** is the 0-based position of the shape within its track. Frames are in time order but
  not evenly spaced (frames removed during inspection leave gaps), so it is not a time.
* **Piece** is ``cell_indices``, kept "for later". In Experiment 1 it equals the 1-based entry
  index; in Experiment 3 it splits some entries further.
* **Cells**: ``Cell_number`` is a list when ids were merged; it is one cell.
* **Empty entries** (no frames) own no shapes and are dropped and logged: 17 in Experiment 1
  (every field empty) and 6 in Experiment 3 (a stack number but no frames).

The build reads only the small index files plus the two shape counts, so it is fast. The
cross-file checks (contour equality, ``_med`` against ``_slim``) stream the large files and can
be switched off.
"""

from __future__ import annotations

import logging
import re
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

from .compare import first_difference
from .readers import (
    CELL_ARRAY_FILE,
    MED_SHAPE_FILE,
    MORPH_FILE,
    SHAPE_FILE,
    TRACK_FILE,
    CellArrayData,
    MorphData,
    ShapeData,
    TrackData,
    TrackEntry,
    stack_per_shape,
)

log = logging.getLogger(__name__)


class ModelError(ValueError):
    """The files of an analysis folder do not fit together."""


@dataclass
class Track:
    """One non-empty ``BigCellDataStruct`` entry, as the viewer shows it."""

    id: int  # = entry, the 0-based BigCellDataStruct index
    stack: int
    cells: list[int]
    first_shape: int
    n_frames: int
    pieces: list[int]  # distinct cell_indices values inside, in order

    @property
    def label(self) -> str:
        """``Cell 1+3+8+9`` for merged ids (client decision 1)."""
        return "Cell " + "+".join(str(c) for c in self.cells)


@dataclass
class Group:
    """A named set of stack labels (``groups.mat`` in MATLAB; ``groups.json`` in the bundle)."""

    name: str
    stacks: list[int]

    @classmethod
    def parse(cls, spec: str) -> Group:
        """Parse ``NAME=RANGES``, for example ``siKif1C=1-45`` or ``late=50,52-60``."""
        if "=" not in spec:
            raise ValueError(f"group {spec!r}: expected NAME=RANGES, for example siKif1C=1-45")
        name, ranges = (part.strip() for part in spec.split("=", 1))
        if not name:
            raise ValueError(f"group {spec!r}: empty name")
        return cls(name, parse_ranges(ranges))


#: Stack labels are stored as UInt16 (BUNDLE_FORMAT §5), so a group's stacks are 0 to 65,535, for
#: ``--group`` and ``--groups-mat`` alike (added 2026-12-23 by Claude, Opus 5.5, as C, A's review
#: of #71: before, only the end-of-run check caught larger ones).
STACK_MAX = 65_535


def parse_ranges(text: str) -> list[int]:
    """``"1-45,50"`` -> ``[1, ..., 45, 50]`` (sorted, without duplicates)."""
    out: set[int] = set()
    for part in filter(None, (p.strip() for p in text.split(","))):
        m = re.fullmatch(r"(\d+)(?:\s*-\s*(\d+))?", part)
        if not m:
            raise ValueError(f"stack range {part!r}: expected N or N-M")
        lo, hi = int(m[1]), int(m[2] or m[1])
        if hi < lo:
            raise ValueError(f"stack range {part!r}: end before start")
        if hi > STACK_MAX:
            raise ValueError(f"stack range {part!r}: stacks go up to {STACK_MAX:,}")
        out.update(range(lo, hi + 1))
    if not out:
        raise ValueError(f"no stacks in {text!r}")
    return sorted(out)


#: Experiment 1's published groups (architecture plan §2, G7). Not applied automatically.
EXPERIMENT1_GROUPS = (Group("siKif1C", list(range(1, 46))), Group("siControl", list(range(46, 89))))


@dataclass
class Model:
    n_shapes: int
    stack: np.ndarray  # int64, per shape
    track: np.ndarray  # int64, per shape: entry index
    frame: np.ndarray  # int64, per shape: 0-based position in its track
    piece: np.ndarray  # int64, per shape: cell_indices value
    tracks: list[Track]
    dropped: list[TrackEntry]  # empty entries, in file order
    n_entries: int
    checks: dict[str, bool] = field(default_factory=dict)
    notes: dict[str, object] = field(default_factory=dict)

    def group_mask(self, group: Group) -> np.ndarray:
        """Shapes in the group: those whose stack is listed (``getIndicesForGroup.m``)."""
        return np.isin(self.stack, group.stacks)

    def group_counts(self, groups: list[Group] | tuple[Group, ...]) -> dict[str, int]:
        return {g.name: int(self.group_mask(g).sum()) for g in groups}

    def subset(self, track_ids: list[int]) -> tuple[Model, np.ndarray]:
        """The model restricted to whole tracks, for a small bundle such as F6's fixture.

        Added 2026-12-22 by Claude (Opus 5.5, ``claude-opus-5-5``) as C (ticket F6). Shapes keep
        their order; each kept track's ``first_shape`` is renumbered within the subset. Track
        ids, stacks, cells, pieces and the dropped entries stay as they are in the files.

        :param track_ids: ids of the tracks to keep (``BigCellDataStruct`` entries, 0-based, as
            in ``tracks/index.json``), in any order.
        :returns: the subset model, and a boolean mask over this model's shapes saying which are
            kept (to cut the other per-shape tables the same way).
        :raises ModelError: if an id is not a track of this model, or no id is given.
        """
        wanted = set(track_ids)
        _require(bool(wanted), "the subset names no tracks")
        unknown = wanted - {t.id for t in self.tracks}
        _require(not unknown, f"the subset names tracks that do not exist: {sorted(unknown)}")
        keep = np.isin(self.track, sorted(wanted))
        tracks, start = [], 0
        for t in self.tracks:
            if t.id in wanted:
                tracks.append(Track(t.id, t.stack, t.cells, start, t.n_frames, t.pieces))
                start += t.n_frames
        sub = Model(
            int(keep.sum()),
            self.stack[keep],
            self.track[keep],
            self.frame[keep],
            self.piece[keep],
            tracks,
            self.dropped,
            self.n_entries,
            dict(self.checks),
            dict(self.notes),
        )
        return sub, keep


def _require(ok: bool, message: str) -> None:
    if not ok:
        raise ModelError(message)


def build_model(
    folder: str | Path,
    *,
    check_contours: bool = True,
    check_med: bool = True,
) -> Model:
    """Build the per-shape mapping for an analysis folder, checking that the files agree.

    Raises :class:`ModelError` when they do not.
    """
    folder = Path(folder)

    with TrackData(folder / TRACK_FILE) as td:
        entries = td.entries()
    kept = [e for e in entries if not e.is_empty]
    dropped = [e for e in entries if e.is_empty]
    for e in dropped:
        stack = "no Stack_number" if e.stack is None else f"Stack_number {e.stack}"
        log.info("dropped empty BigCellDataStruct entry %d (%s, no frames)", e.index + 1, stack)
    log.info("dropped %d empty entries of %d", len(dropped), len(entries))

    for e in kept:
        _require(e.stack is not None, f"entry {e.index + 1} has frames but no Stack_number")
        _require(len(e.cells) > 0, f"entry {e.index + 1} has frames but no Cell_number")

    n = sum(e.n_frames for e in kept)
    stack = stack_per_shape(entries)
    track = np.concatenate([np.full(e.n_frames, e.index, dtype=np.int64) for e in kept])
    frame = np.concatenate([np.arange(e.n_frames, dtype=np.int64) for e in kept])

    with CellArrayData(folder / CELL_ARRAY_FILE) as ca:
        piece = ca.cell_indices()
        n_cell_array = len(ca)
    with ShapeData(folder / SHAPE_FILE) as sd:
        n_score = sd.n_shapes
    with MorphData(folder / MORPH_FILE) as md:
        n_morph = len(md)

    counts = {
        "frames in BigCellDataStruct": n,
        "CellShapeData points": n_score,
        "BigCellArray": n_cell_array,
        "cell_indices": int(piece.size),
        "morphframe": n_morph,
    }
    _require(len(set(counts.values())) == 1, f"shape counts disagree: {counts}")
    _require(bool(np.all(np.diff(piece) >= 0)), "cell_indices is not non-decreasing")

    # Each piece lies inside one entry, and every entry boundary is a piece boundary.
    owner: dict[int, int] = {}
    for p, t in zip(piece.tolist(), track.tolist(), strict=True):
        _require(
            owner.setdefault(p, t) == t,
            f"cell_indices value {p} spans entries {owner[p] + 1} and {t + 1}",
        )

    tracks = []
    start = 0
    for e in kept:
        pieces = list(dict.fromkeys(piece[start : start + e.n_frames].tolist()))
        tracks.append(Track(e.index, int(e.stack), e.cells, start, e.n_frames, pieces))
        start += e.n_frames

    model = Model(n, stack, track, frame, piece, tracks, dropped, len(entries))
    model.checks["shape counts agree"] = True
    model.checks["each cell_indices piece lies in one entry"] = True

    _diagnostics(model)

    if check_contours:
        with TrackData(folder / TRACK_FILE) as td, CellArrayData(folder / CELL_ARRAY_FILE) as ca:
            diff = first_difference(td.iter_contours(), ca.iter_contours())
        _require(
            diff is None, f"BigCellDataStruct contours differ from BigCellArray at shape {diff}"
        )
        model.checks["Contours concatenated equal BigCellArray"] = True

    med = folder / MED_SHAPE_FILE
    if check_med and med.is_file():
        with ShapeData(folder / SHAPE_FILE) as slim, ShapeData(med) as other:
            same_score = np.array_equal(slim.score(), other.score())
            diff = first_difference(slim.iter_outlines(), other.iter_outlines())
        _require(same_score, "CellShapeData_med SCORE differs from _slim")
        _require(diff is None, f"CellShapeData_med coords_comp differs from _slim at shape {diff}")
        model.checks["_med SCORE and coords_comp identical to _slim"] = True
    elif check_med:
        log.info("no %s: _med check skipped", MED_SHAPE_FILE)

    return model


def _diagnostics(model: Model) -> None:
    """Facts worth knowing that are not errors."""
    merged = sum(len(t.cells) > 1 for t in model.tracks)
    split = sum(len(t.pieces) > 1 for t in model.tracks)
    model.notes["tracks"] = len(model.tracks)
    model.notes["tracks with merged cell ids"] = merged
    model.notes["tracks split into several cell_indices pieces"] = split
    model.notes["distinct stacks"] = int(np.unique(model.stack).size)

    # A cell id listed by two entries of the same stack: MATLAB's Track Viewer would always open
    # the first (CellTrackViewer.m, getHandlesStruc).
    seen = Counter((t.stack, c) for t in model.tracks for c in t.cells)
    model.notes["(stack, cell id) pairs listed by more than one entry"] = sum(
        1 for v in seen.values() if v > 1
    )

    # MATLAB's Track Viewer draws the shape-space path from find(cell_indices == AbsIdx), which
    # assumes cell_indices is the 1-based entry index. Count tracks where that picks other shapes.
    differs = 0
    for t in model.tracks:
        matlab = np.flatnonzero(model.piece == t.id + 1)
        ours = np.arange(t.first_shape, t.first_shape + t.n_frames)
        differs += not np.array_equal(matlab, ours)
    model.notes["tracks whose MATLAB shape-space path differs (cell_indices != entry)"] = differs
    if differs:
        log.warning(
            "%d tracks: MATLAB's Track Viewer would draw a different shape-space path, "
            "because cell_indices is not the entry index in this dataset",
            differs,
        )
