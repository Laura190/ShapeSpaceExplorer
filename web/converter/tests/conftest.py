"""A small synthetic analysis folder with the quirks of the real data.

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-21 (ticket C1).

Nine shapes in five ``BigCellDataStruct`` entries:

=====  ======  ==========  ======  ==========================================================
entry  stack   cells       frames  why it is there
=====  ======  ==========  ======  ==========================================================
0      1       [1]         3
1      []      []          0       Experiment 1's empty placeholder: every field is ``[]``
2      2       [2, 5]      4       merged cell ids; ``cell_indices`` splits it into 2 tracks
3      3       [7]         0       Experiment 3's empty entry: a stack number but no frames
4      46      [1]         2       falls in the 46-88 group
=====  ======  ==========  ======  ==========================================================
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import numpy as np
import pytest
from matwriter import Cell, StructArray, write

N = 9
STACKS = [1, 1, 1, 2, 2, 2, 2, 46, 46]
CELL_INDICES = [1, 1, 1, 2, 2, 3, 3, 4, 4]


@dataclass
class Synthetic:
    folder: Path
    score: np.ndarray
    outlines: list[np.ndarray]
    contours: list[np.ndarray]
    area: np.ndarray


def _empty() -> np.ndarray:
    return np.zeros((0, 0))


def build(folder: Path, index_fmt: str, big_fmt: str, *, with_med: bool = True) -> Synthetic:
    rng = np.random.default_rng(7)
    score = rng.normal(scale=1e-6, size=(N, 5))
    outlines = [rng.normal(size=(512, 1)) + 1j * rng.normal(size=(512, 1)) for _ in range(N)]
    contours = [
        rng.integers(0, 1000, size=(int(rng.integers(5, 12)), 2)).astype(float) for _ in range(N)
    ]
    frames = [contours[0:3], [], contours[3:7], [], contours[7:9]]

    entries = StructArray(
        {
            "Stack_number": [
                np.array([[1.0]]),
                _empty(),
                np.array([[2.0]]),
                np.array([[3.0]]),
                np.array([[46.0]]),
            ],
            "Cell_number": [
                np.array([[1.0]]),
                _empty(),
                np.array([[2.0], [5.0]]),
                np.array([[7.0]]),
                np.array([[1.0]]),
            ],
            "Contours": [Cell(f, (len(f), 1)) if f else _empty() for f in frames],
            "BadFrames": [
                Cell([_empty()]),
                _empty(),
                Cell([_empty(), np.array([[3.0]])]),
                Cell([_empty()]),
                Cell([_empty()]),
            ],
        }
    )
    write(folder / "BigCellDataStruct.mat", {"BigCellDataStruct": entries}, index_fmt)
    ci = np.array([CELL_INDICES], dtype=np.uint16 if index_fmt == "5" else np.float64)
    write(
        folder / "Bigcellarrayandindex.mat",
        {"BigCellArray": Cell(contours), "cell_indices": ci},
        index_fmt,
    )

    def shape_data(extra: bool) -> dict:
        point = {"SCORE": [score[i].reshape(5, 1) for i in range(N)], "coords_comp": outlines}
        if extra:
            point["sum_curve"] = [np.cumsum(o, axis=0) for o in outlines]
        return {
            "set": {"SCORE": score, "Long_D": rng.normal(size=(1, N * (N - 1) // 2))},
            "point": StructArray(point),
        }

    write(folder / "CellShapeData_slim.mat", {"CellShapeData": shape_data(False)}, big_fmt)
    if with_med:
        write(folder / "CellShapeData_med.mat", {"CellShapeData": shape_data(True)}, big_fmt)

    area = rng.uniform(1e3, 4e4, size=N).round()
    morph = StructArray(
        {
            "Area": [np.array([[a]]) for a in area],
            "Centroid": [rng.uniform(0, 500, size=(1, 2)) for _ in range(N)],
            "Image": [rng.integers(0, 2, size=(3 + i, 4)).astype(bool) for i in range(N)],
            "PixelIdxList": [np.arange(1.0, 4 + i).reshape(-1, 1) for i in range(N)],
            "Solidity": [_empty() if i == 4 else np.array([[0.9]]) for i in range(N)],
        }
    )
    write(folder / "Morphframe.mat", {"morphframe": morph}, big_fmt)
    return Synthetic(folder, score, [o.ravel() for o in outlines], contours, area)


@pytest.fixture(
    params=[("7.3", "7.3"), ("5", "7.3"), ("5", "5")],
    ids=["all-v7.3 (like Exp. 1)", "v5 index files (like Exp. 3)", "all-v5"],
)
def synthetic(request, tmp_path) -> Synthetic:
    index_fmt, big_fmt = request.param
    return build(tmp_path, index_fmt, big_fmt)
