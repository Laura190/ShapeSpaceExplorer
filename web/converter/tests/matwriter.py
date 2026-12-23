"""Write small .mat files in MATLAB 5 and v7.3 layout, for tests (no MATLAB needed).

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-21 (ticket C1).

The v7.3 writer copies what MATLAB itself writes, as seen in the Zenodo files: a 512-byte
header block, numeric arrays stored transposed, complex numbers as a ``{real, imag}`` compound,
``[]`` as a ``uint64`` dimension vector flagged ``MATLAB_empty``, cells and struct-array fields as
object references into ``#refs#``. Values are given in MATLAB orientation:

* ``np.ndarray`` (numeric, bool or complex) -> a MATLAB array (at least 2-D);
* :class:`Cell` -> a cell array;
* :class:`StructArray` -> a 1 x n struct array; ``dict`` -> a scalar struct;
* ``str`` -> a 1 x n ``char`` array (v7.3: ``uint16`` codes with ``MATLAB_int_decode`` 2, as
  MATLAB writes them; added 2026-12-23 by Claude, Opus 5.5, ``claude-opus-5-5``, as C, for
  ``groups.mat``).
"""

from __future__ import annotations

import itertools
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import h5py
import numpy as np
import scipy.io


@dataclass
class Cell:
    items: list[Any]
    shape: tuple[int, int] | None = None  # default 1 x n

    def as_array(self) -> np.ndarray:
        shape = self.shape or (1, len(self.items))
        out = np.empty(shape, dtype=object)
        for i, item in enumerate(self.items):
            out[np.unravel_index(i, shape, order="F")] = item
        return out


@dataclass
class StructArray:
    fields: dict[str, list[Any]]  # field -> one value per element

    def __len__(self) -> int:
        return len(next(iter(self.fields.values())))


# --------------------------------------------------------------------------------------------
# MATLAB 5 (scipy)


def _to_v5(value: Any) -> Any:
    if isinstance(value, Cell):
        arr = value.as_array()
        out = np.empty(arr.shape, dtype=object)
        for idx, item in np.ndenumerate(arr):
            out[idx] = _to_v5(item)
        return out
    if isinstance(value, StructArray):
        names = list(value.fields)
        out = np.empty((1, len(value)), dtype=[(n, object) for n in names])
        for n in names:
            for i, item in enumerate(value.fields[n]):
                out[0, i][n] = _to_v5(item)
        return out
    if isinstance(value, dict):
        return {k: _to_v5(v) for k, v in value.items()}
    return value


def write_v5(path: Path, variables: dict[str, Any]) -> None:
    scipy.io.savemat(path, {k: _to_v5(v) for k, v in variables.items()}, format="5")


# --------------------------------------------------------------------------------------------
# v7.3 (h5py)

_CLASS = {
    "f8": "double",
    "f4": "single",
    "u1": "uint8",
    "u2": "uint16",
    "u4": "uint32",
    "u8": "uint64",
    "i1": "int8",
    "i2": "int16",
    "i4": "int32",
    "i8": "int64",
    "c16": "double",
    "b1": "logical",
}
_COMPLEX = np.dtype([("real", "<f8"), ("imag", "<f8")])
_HEADER = b"MATLAB 7.3 MAT-file, Platform: GLNXA64, Created on: test HDF5 schema 1.00 ."


def _fields_attr(names: list[str]) -> np.ndarray:
    out = np.empty(len(names), dtype=object)
    for i, n in enumerate(names):
        out[i] = np.array([c.encode() for c in n], dtype="S1")
    return out


class _V73Writer:
    def __init__(self, f: h5py.File):
        self.f = f
        self.refs = f.require_group("#refs#")
        self._names = (f"r{i}" for i in itertools.count())

    def ref_to(self, value: Any) -> h5py.Reference:
        name = next(self._names)
        self.write(self.refs, name, value)
        return self.refs[name].ref

    def write(self, parent: h5py.Group, name: str, value: Any) -> None:
        if isinstance(value, Cell):
            arr = value.as_array()
            refs = np.empty(arr.shape, dtype=h5py.ref_dtype)
            for idx, item in np.ndenumerate(arr):
                refs[idx] = self.ref_to(item)
            ds = parent.create_dataset(name, data=refs.T)
            ds.attrs["MATLAB_class"] = np.bytes_("cell")
        elif isinstance(value, StructArray):
            g = parent.create_group(name)
            g.attrs["MATLAB_class"] = np.bytes_("struct")
            g.attrs.create(
                "MATLAB_fields",
                _fields_attr(list(value.fields)),
                dtype=h5py.vlen_dtype(np.dtype("S1")),
            )
            for field, items in value.fields.items():
                refs = np.array([[self.ref_to(item)] for item in items], dtype=h5py.ref_dtype)
                g.create_dataset(field, data=refs)  # MATLAB 1 x n appears as (n, 1)
        elif isinstance(value, str):
            # MATLAB 1 x n, in UTF-16 code units (a character outside the BMP takes two)
            codes = np.frombuffer(value.encode("utf-16-le"), dtype="<u2").astype(np.uint16)[None, :]
            if codes.size == 0:
                ds = parent.create_dataset(name, data=np.array([0, 0], dtype=np.uint64))
                ds.attrs["MATLAB_empty"] = np.uint8(1)
            else:
                ds = parent.create_dataset(name, data=codes.T)
                ds.attrs["MATLAB_int_decode"] = np.int32(2)
            ds.attrs["MATLAB_class"] = np.bytes_("char")
        elif isinstance(value, dict):
            g = parent.create_group(name)
            g.attrs["MATLAB_class"] = np.bytes_("struct")
            g.attrs.create(
                "MATLAB_fields", _fields_attr(list(value)), dtype=h5py.vlen_dtype(np.dtype("S1"))
            )
            for field, item in value.items():
                self.write(g, field, item)
        else:
            arr = np.atleast_2d(np.asarray(value))
            if arr.size == 0:
                ds = parent.create_dataset(name, data=np.array(arr.shape[::-1], dtype=np.uint64))
                ds.attrs["MATLAB_class"] = np.bytes_("canonical empty")
                ds.attrs["MATLAB_empty"] = np.uint8(1)
                return
            cls = _CLASS[arr.dtype.str[1:]]
            if np.iscomplexobj(arr):
                data = np.empty(arr.T.shape, dtype=_COMPLEX)
                data["real"], data["imag"] = arr.T.real, arr.T.imag
            elif arr.dtype == bool:
                data = arr.T.astype(np.uint8)
            else:
                data = arr.T
            ds = parent.create_dataset(name, data=data)
            ds.attrs["MATLAB_class"] = np.bytes_(cls)


def write_v73(path: Path, variables: dict[str, Any]) -> None:
    with h5py.File(path, "w", userblock_size=512) as f:
        writer = _V73Writer(f)
        for name, value in variables.items():
            writer.write(f, name, value)
    with open(path, "r+b") as raw:
        raw.write(_HEADER.ljust(116, b" ") + b"\x00" * 8 + b"\x00\x02IM")


def write(path: Path, variables: dict[str, Any], fmt: str) -> None:
    (write_v73 if fmt == "7.3" else write_v5)(path, variables)
