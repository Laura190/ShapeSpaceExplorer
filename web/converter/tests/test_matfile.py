"""Tests for the format layer: both backends must return the same values.

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-21 (ticket C1).
"""

from __future__ import annotations

import h5py
import numpy as np
import pytest
from matwriter import Cell, StructArray, write

from sse_convert.matfile import V5, V73, MatFormatError, detect_format, open_mat

VALUES = {
    "x": np.arange(6.0).reshape(2, 3),
    "z": (np.arange(4.0) + 1j * np.arange(4.0)[::-1]).reshape(4, 1),
    "b": np.array([[True, False, True]]),
    "u": np.array([[1, 2, 65535]], dtype=np.uint16),
    "e": np.zeros((0, 0)),
    "c": Cell([np.array([[1.0, 2.0]]), np.zeros((0, 0)), np.ones((3, 2))]),
    "s": {"inner": np.array([[5.0]]), "arr": np.arange(10.0).reshape(5, 2)},
    "sa": StructArray(
        {
            "a": [np.array([[1.0]]), np.zeros((0, 0)), np.array([[3.0], [4.0]])],
            "b": [Cell([np.ones((2, 2))]), np.array([[2.0]]), np.zeros((0, 0))],
        }
    ),
}


@pytest.fixture(params=[V73, V5])
def mat(request, tmp_path):
    path = tmp_path / f"values_{request.param}.mat"
    write(path, VALUES, request.param)
    with open_mat(path) as m:
        yield m


def test_detect_format(tmp_path):
    write(tmp_path / "a.mat", {"x": np.ones((1, 1))}, V73)
    write(tmp_path / "b.mat", {"x": np.ones((1, 1))}, V5)
    assert detect_format(tmp_path / "a.mat") == V73
    assert detect_format(tmp_path / "b.mat") == V5
    (tmp_path / "c.mat").write_bytes(b"not a mat file" * 20)
    with pytest.raises(MatFormatError):
        detect_format(tmp_path / "c.mat")


def test_plain_hdf5_without_header_counts_as_v73(tmp_path):
    with h5py.File(tmp_path / "plain.mat", "w") as f:
        f["x"] = np.ones(3)
    assert detect_format(tmp_path / "plain.mat") == V73


def test_numeric_arrays_keep_matlab_orientation(mat):
    np.testing.assert_array_equal(mat.read("x"), VALUES["x"])
    assert mat.read("x").shape == (2, 3)


def test_complex(mat):
    z = mat.read("z")
    assert np.iscomplexobj(z)
    np.testing.assert_array_equal(z, VALUES["z"])


def test_logical_and_integer_classes(mat):
    np.testing.assert_array_equal(mat.read("b"), VALUES["b"])
    # scipy reads MATLAB 5 logical arrays as uint8 (documented in matfile.py).
    assert mat.read("b").dtype == (bool if mat.format == V73 else np.uint8)
    np.testing.assert_array_equal(mat.read("u"), VALUES["u"])


def test_empty_is_empty_not_its_dimension_vector(mat):
    # v7.3 stores [] as uint64 [0 0]; reading that as data gave "Stack_number 0, 2 frames".
    assert mat.read("e").size == 0


def test_cell(mat):
    c = mat.read("c")
    assert c.shape == (1, 3)
    np.testing.assert_array_equal(c[0, 0], [[1.0, 2.0]])
    assert c[0, 1].size == 0
    np.testing.assert_array_equal(c[0, 2], np.ones((3, 2)))
    assert mat.cell_length("c") == 3
    assert [np.shape(v) for v in mat.iter_cell("c")] == [(1, 2), (0, 0), (3, 2)]


def test_scalar_struct(mat):
    s = mat.read("s")
    np.testing.assert_array_equal(s["inner"], [[5.0]])
    np.testing.assert_array_equal(mat.read("s/arr"), VALUES["s"]["arr"])
    assert mat.struct_fields("s") == ["inner", "arr"]
    assert mat.struct_length("s") == 1


def test_struct_array(mat):
    assert mat.struct_length("sa") == 3
    assert mat.struct_fields("sa") == ["a", "b"]
    a = list(mat.iter_field("sa", "a"))
    np.testing.assert_array_equal(a[0], [[1.0]])
    assert a[1].size == 0
    np.testing.assert_array_equal(a[2], [[3.0], [4.0]])
    b = list(mat.iter_field("sa", "b"))
    np.testing.assert_array_equal(b[0][0, 0], np.ones((2, 2)))
    assert [np.shape(v) for v in mat.iter_field("sa", "a", indices=[2, 0])] == [(2, 1), (1, 1)]


def test_field_shapes_without_reading(mat):
    shapes = list(mat.iter_field_shapes("sa", "a"))
    assert [s for s, _ in shapes] == [(1, 1), (0, 0), (2, 1)]
    assert shapes[0][1] == "double"


def test_describe_lists_everything(mat):
    paths = {e.path: e for e in mat.describe()}
    assert paths["x"].shape == (2, 3)
    assert paths["sa"].kind == "struct array" and paths["sa"].shape == (3,)
    assert "sa/a" in paths and "s/inner" in paths
    assert set(mat.variables()) == set(VALUES)


def test_both_backends_agree(tmp_path):
    for fmt in (V73, V5):
        write(tmp_path / f"{fmt}.mat", VALUES, fmt)
    with open_mat(tmp_path / "7.3.mat") as a, open_mat(tmp_path / "5.mat") as b:
        for name in ("x", "z", "b", "u"):
            np.testing.assert_array_equal(a.read(name), b.read(name))
        for x, y in zip(a.iter_field("sa", "a"), b.iter_field("sa", "a"), strict=True):
            np.testing.assert_array_equal(x, y)


def test_scalar_field_reads_numbers_and_empties_as_nan(tmp_path, mat, monkeypatch):
    """Added 2026-12-22 by Claude (Opus 5.5, ``claude-opus-5-5``) as C (C4): the fast v7.3 path
    and the generic path give the same values, including ``single``, NaN and empty elements.
    Updated 2026-12-23 after A's review: on v7.3 the fast path must take the two ``double``
    elements, so only the empty and ``single`` ones go through ``_convert``."""
    values = [
        np.array([[1.5]]),
        np.zeros((0, 0)),
        np.array([[2.5]], dtype=np.float32),
        np.array([[np.nan]]),
    ]
    path = tmp_path / f"scalars_{mat.format}.mat"
    write(path, {"s": StructArray({"v": values, "w": [np.ones((1, 2))] * 4})}, mat.format)
    with open_mat(path) as m:
        if m.format == V73:
            converted = []
            real = type(m)._convert
            monkeypatch.setattr(
                type(m), "_convert", lambda self, obj: converted.append(obj) or real(self, obj)
            )
        np.testing.assert_array_equal(m.scalar_field("s", "v"), [1.5, np.nan, 2.5, np.nan])
        if m.format == V73:
            assert len(converted) == 2
        with pytest.raises(ValueError, match="2 values"):
            m.scalar_field("s", "w")
