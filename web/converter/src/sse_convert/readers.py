"""Readers for the files of a ShapeSpaceExplorer analysis folder.

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-21 (ticket C1).

Each reader works on either MATLAB format (see :mod:`sse_convert.matfile`) and returns plain
numpy values in MATLAB's orientation. Large per-shape data (outlines, contours, Morphframe
fields) is *streamed*: the readers yield one item at a time and never hold a whole file.

Never read ``CellShapeData.set.Long_D``: 715 million values in Experiment 3. Nothing here does.
Source facts behind these readers are in ``web/schema/SOURCE_FIELDS.md``.
"""

from __future__ import annotations

import os
from collections.abc import Iterator
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

from .matfile import MatFile, open_mat

SHAPE_FILE = "CellShapeData_slim.mat"
MED_SHAPE_FILE = "CellShapeData_med.mat"
TRACK_FILE = "BigCellDataStruct.mat"
CELL_ARRAY_FILE = "Bigcellarrayandindex.mat"
MORPH_FILE = "Morphframe.mat"

OUTLINE_POINTS = 512


def _ints(value: np.ndarray) -> list[int]:
    """A MATLAB numeric value as a list of ints (empty for ``[]``)."""
    flat = np.asarray(value, dtype=float).ravel(order="F")
    if np.any(flat != np.round(flat)):
        raise ValueError(f"expected whole numbers, got {flat[:5]}")
    return [int(v) for v in flat]


# --------------------------------------------------------------------------------------------
# CellShapeData*.mat


class ShapeData:
    """``CellShapeData`` from ``CellShapeData_slim.mat`` (or ``_med`` / the full file).

    Use as a context manager. Reads ``set.SCORE`` and ``point(i).SCORE`` / ``coords_comp``.
    """

    VAR = "CellShapeData"

    def __init__(self, path: str | os.PathLike):
        self.path = Path(path)
        self._mat: MatFile = open_mat(self.path)
        self.format = self._mat.format

    def __enter__(self) -> ShapeData:
        return self

    def __exit__(self, *exc: object) -> None:
        self.close()

    def close(self) -> None:
        self._mat.close()

    @property
    def point_fields(self) -> list[str]:
        return self._mat.struct_fields(f"{self.VAR}/point")

    @property
    def set_fields(self) -> list[str]:
        return self._mat.struct_fields(f"{self.VAR}/set")

    @property
    def n_shapes(self) -> int:
        return self._mat.struct_length(f"{self.VAR}/point")

    def score(self) -> np.ndarray:
        """``set.SCORE``: N x 5 float64 diffusion coordinates, row ``i`` for shape ``i``."""
        score = np.asarray(self._mat.read(f"{self.VAR}/set/SCORE"), dtype=np.float64)
        if score.ndim != 2:
            raise ValueError(f"set.SCORE has shape {score.shape}")
        return score

    def iter_point_scores(self) -> Iterator[np.ndarray]:
        """``point(i).SCORE`` for each shape, as a flat float64 vector."""
        for value in self._mat.iter_field(f"{self.VAR}/point", "SCORE"):
            yield np.asarray(value, dtype=np.float64).ravel(order="F")

    def iter_outlines(self) -> Iterator[np.ndarray]:
        """``point(i).coords_comp`` for each shape: 512 complex128 values."""
        for value in self._mat.iter_field(f"{self.VAR}/point", "coords_comp"):
            outline = np.asarray(value, dtype=np.complex128).ravel(order="F")
            if outline.size != OUTLINE_POINTS:
                raise ValueError(f"outline has {outline.size} points, expected {OUTLINE_POINTS}")
            yield outline


# --------------------------------------------------------------------------------------------
# BigCellDataStruct.mat


@dataclass
class TrackEntry:
    """One element of ``BigCellDataStruct``.

    ``stack`` is ``None`` when ``Stack_number`` is empty. ``cells`` is a list because
    ``Cell_number`` holds several ids when cells were merged during inspection.
    """

    index: int  # 0-based position in BigCellDataStruct
    stack: int | None
    cells: list[int]
    n_frames: int
    n_bad_frames: int = 0
    contour_shapes: list[tuple[int, int]] = field(default_factory=list, repr=False)

    @property
    def is_empty(self) -> bool:
        return self.n_frames == 0


class TrackData:
    """``BigCellDataStruct``: track entries and their raw image-space contours."""

    VAR = "BigCellDataStruct"

    def __init__(self, path: str | os.PathLike):
        self.path = Path(path)
        self._mat: MatFile = open_mat(self.path)
        self.format = self._mat.format

    def __enter__(self) -> TrackData:
        return self

    def __exit__(self, *exc: object) -> None:
        self.close()

    def close(self) -> None:
        self._mat.close()

    @property
    def fields(self) -> list[str]:
        return self._mat.struct_fields(self.VAR)

    def __len__(self) -> int:
        return self._mat.struct_length(self.VAR)

    def entries(self) -> list[TrackEntry]:
        """Every entry, with frame counts but without holding the contours."""
        stacks = self._mat.iter_field(self.VAR, "Stack_number")
        cells = self._mat.iter_field(self.VAR, "Cell_number")
        bad = self._mat.iter_field(self.VAR, "BadFrames")
        out = []
        for i, (stack, cell, bad_frames, contours) in enumerate(
            zip(stacks, cells, bad, self._iter_contour_cells(), strict=True)
        ):
            stack_ids = _ints(stack)
            if len(stack_ids) > 1:
                raise ValueError(f"entry {i}: Stack_number has {len(stack_ids)} values")
            out.append(
                TrackEntry(
                    index=i,
                    stack=stack_ids[0] if stack_ids else None,
                    cells=_ints(cell),
                    n_frames=len(contours),
                    n_bad_frames=int(np.size(bad_frames)),
                    contour_shapes=[np.shape(c) for c in contours],
                )
            )
        return out

    def _iter_contour_cells(self) -> Iterator[list[np.ndarray]]:
        for value in self._mat.iter_field(self.VAR, "Contours"):
            if np.size(value) == 0:
                yield []
            else:
                yield [np.asarray(c, dtype=np.float64) for c in value.ravel(order="F")]

    def iter_contours(self) -> Iterator[np.ndarray]:
        """Every frame's contour (P x 2, pixels), entry by entry, in shape order."""
        for contours in self._iter_contour_cells():
            yield from contours


# --------------------------------------------------------------------------------------------
# Bigcellarrayandindex.mat


class CellArrayData:
    """``BigCellArray`` (one contour per shape) and ``cell_indices`` (track id per shape)."""

    def __init__(self, path: str | os.PathLike):
        self.path = Path(path)
        self._mat: MatFile = open_mat(self.path)
        self.format = self._mat.format

    def __enter__(self) -> CellArrayData:
        return self

    def __exit__(self, *exc: object) -> None:
        self.close()

    def close(self) -> None:
        self._mat.close()

    def cell_indices(self) -> np.ndarray:
        """Track id per shape, as int64 (stored as double or uint16 depending on the file)."""
        raw = np.asarray(self._mat.read("cell_indices")).ravel(order="F")
        values = raw.astype(np.int64)
        if np.any(values != raw):
            raise ValueError("cell_indices holds non-integer values")
        return values

    def __len__(self) -> int:
        return self._mat.cell_length("BigCellArray")

    def iter_contours(self) -> Iterator[np.ndarray]:
        """``BigCellArray{i}`` for each shape: P x 2 float64 pixel coordinates."""
        for value in self._mat.iter_cell("BigCellArray"):
            yield np.asarray(value, dtype=np.float64)


# --------------------------------------------------------------------------------------------
# Morphframe.mat

SCALAR = "scalar"
VECTOR = "vector"
SKIP = "skip"


@dataclass
class MorphField:
    """How a ``morphframe`` field is stored, from the shape of every element."""

    name: str
    kind: str  # SCALAR (keep as a feature), VECTOR (small fixed-length), SKIP
    matlab_class: str
    shape: tuple[int, ...] | None  # common shape, or None when it varies
    n_empty: int


class MorphData:
    """``morphframe``: region properties per shape (``regionprops`` plus SSE's own)."""

    VAR = "morphframe"
    MAX_VECTOR = 8  # a fixed shape with at most this many values counts as a small vector

    def __init__(self, path: str | os.PathLike):
        self.path = Path(path)
        self._mat: MatFile = open_mat(self.path)
        self.format = self._mat.format

    def __enter__(self) -> MorphData:
        return self

    def __exit__(self, *exc: object) -> None:
        self.close()

    def close(self) -> None:
        self._mat.close()

    @property
    def fields(self) -> list[str]:
        return self._mat.struct_fields(self.VAR)

    def __len__(self) -> int:
        return self._mat.struct_length(self.VAR)

    def classify(self, name: str) -> MorphField:
        """Look at the shape of every element (no data read for v7.3 files)."""
        shapes: set[tuple[int, ...]] = set()
        classes: set[str] = set()
        n_empty = 0
        for shape, cls in self._mat.iter_field_shapes(self.VAR, name):
            if 0 in shape:
                n_empty += 1
                continue
            shapes.add(tuple(shape))
            classes.add(cls)
        numeric = classes <= {"double", "single"}
        common = next(iter(shapes)) if len(shapes) == 1 else None
        if numeric and common is not None and int(np.prod(common)) == 1:
            kind = SCALAR
        elif numeric and common is not None and int(np.prod(common)) <= self.MAX_VECTOR:
            kind = VECTOR
        else:
            kind = SKIP
        return MorphField(name, kind, "/".join(sorted(classes)), common, n_empty)

    def read_scalar(self, name: str) -> np.ndarray:
        """One scalar field for every shape, as float64; empty elements become NaN."""
        out = np.full(len(self), np.nan)
        for i, value in enumerate(self._mat.iter_field(self.VAR, name)):
            if np.size(value) == 1:
                out[i] = float(np.asarray(value).ravel()[0])
            elif np.size(value) != 0:
                raise ValueError(f"morphframe({i + 1}).{name} has {np.size(value)} values")
        return out


# --------------------------------------------------------------------------------------------
# Mapping helpers used by inspect and, later, the model build (C2)


def stack_per_shape(entries: list[TrackEntry]) -> np.ndarray:
    """Stack label of each shape, walking entries in order (as ``getIndicesForGroup.m`` does).

    Entries without frames own no shapes and are skipped. Returns int64, one value per shape.
    """
    labels = []
    for entry in entries:
        if entry.n_frames == 0:
            continue
        if entry.stack is None:
            raise ValueError(f"entry {entry.index} has frames but no Stack_number")
        labels.append(np.full(entry.n_frames, entry.stack, dtype=np.int64))
    return np.concatenate(labels) if labels else np.zeros(0, dtype=np.int64)


def analysis_file(folder: str | os.PathLike, name: str) -> Path:
    path = Path(folder) / name
    if not path.is_file():
        raise FileNotFoundError(f"{path} not found")
    return path
