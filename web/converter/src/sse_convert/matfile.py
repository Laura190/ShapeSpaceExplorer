"""Read MATLAB .mat files of either format through one interface.

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-21 (ticket C1).

ShapeSpaceExplorer results come in two formats, sometimes mixed in one analysis folder:

* **v7.3** (HDF5), read lazily with h5py. Only the values asked for are read, which matters
  because ``CellShapeData*.mat`` holds ``set.Long_D`` (5.7 GB in Experiment 3).
* **MATLAB 5** (v5/v7), read with ``scipy.io.loadmat``, one variable at a time.

Both backends return values the same way, so the code above them does not care which it got:

* numeric arrays keep **MATLAB's orientation** (h5py shows v7.3 arrays with the dimensions
  reversed; this layer transposes them back), and are always at least 2-D;
* complex arrays (stored in v7.3 as a compound of ``real`` and ``imag``) become ``complex128``;
* empty values (``[]``; in v7.3 a ``uint64`` ``[0 0]`` flagged ``MATLAB_empty``) become arrays
  with a zero dimension, never the dimension vector itself;
* cell arrays become object arrays in MATLAB's orientation, holding converted values;
* ``char`` becomes ``str``; ``logical`` becomes ``bool`` from v7.3 files but stays ``uint8``
  from MATLAB 5 files, because ``scipy.io.loadmat`` does not keep the logical flag. Nothing
  the converter keeps is logical (only Morphframe's skipped image fields are).

Paths name a variable and the fields below it, separated by ``/``, for example
``CellShapeData/set/SCORE``. A *struct array* (such as ``CellShapeData/point`` or
``BigCellDataStruct``) is read one field at a time with :meth:`MatFile.iter_field`.
"""

from __future__ import annotations

import os
from collections.abc import Iterable, Iterator
from dataclasses import dataclass
from typing import Any

import h5py
import numpy as np
import scipy.io

V73 = "7.3"
V5 = "5"

_HEADER_BYTES = 128


class MatFormatError(ValueError):
    """The file is not a MATLAB file this converter can read."""


def detect_format(path: str | os.PathLike) -> str:
    """Return ``"7.3"`` or ``"5"`` from the file's header text."""
    with open(path, "rb") as f:
        head = f.read(_HEADER_BYTES)
    if head.startswith(b"MATLAB 7.3 MAT-file"):
        return V73
    if head.startswith(b"MATLAB 5.0 MAT-file"):
        return V5
    if h5py.is_hdf5(path):
        return V73
    raise MatFormatError(f"{path}: not a MATLAB 5 or v7.3 MAT-file (header {head[:20]!r})")


@dataclass(frozen=True)
class Entry:
    """One node of a file, as listed by :meth:`MatFile.describe` (no data read)."""

    path: str
    kind: str  # "array", "struct", "struct array", "cell"
    matlab_class: str
    shape: tuple[int, ...]  # MATLAB orientation; for a struct array, its element count as (n,)
    note: str = ""


class MatFile:
    """Common interface. Use :func:`open_mat` to get the right backend."""

    format: str
    path: str

    def __enter__(self) -> MatFile:
        return self

    def __exit__(self, *exc: object) -> None:
        self.close()

    def close(self) -> None:  # pragma: no cover - overridden
        pass

    def variables(self) -> list[str]:
        raise NotImplementedError

    def read(self, path: str) -> Any:
        """Read a whole value: a numeric array, a cell (object array) or a scalar struct (dict)."""
        raise NotImplementedError

    def struct_length(self, path: str) -> int:
        """Number of elements of the struct array at ``path``."""
        raise NotImplementedError

    def struct_fields(self, path: str) -> list[str]:
        """Field names of the struct (array) at ``path``, in MATLAB's order."""
        raise NotImplementedError

    def iter_field(
        self, path: str, field: str, indices: Iterable[int] | None = None
    ) -> Iterator[Any]:
        """Yield ``s(i).field`` for each 0-based ``i`` (all elements by default), converted."""
        raise NotImplementedError

    def scalar_field(self, path: str, field: str) -> np.ndarray:
        """Read a field holding one number (or ``[]``) per element, for every element.

        Added 2026-12-22 by Claude (Opus 5.5, ``claude-opus-5-5``) as C (ticket C4): the
        features step read every Morphframe value through :meth:`iter_field`; the v7.3 backend
        overrides this with a faster path.

        :param path: the struct array, for example ``morphframe``.
        :param field: the field, for example ``Area``.
        :returns: float64, one value per element; empty elements are NaN.
        :raises ValueError: if an element holds more than one value.
        """
        out = np.full(self.struct_length(path), np.nan)
        for i, value in enumerate(self.iter_field(path, field)):  # one element at a time
            if np.size(value) == 1:
                out[i] = float(np.asarray(value).ravel()[0])
            elif np.size(value) != 0:
                raise ValueError(f"{path}({i + 1}).{field} has {np.size(value)} values")
        return out

    def iter_cell(self, path: str) -> Iterator[Any]:
        """Yield the elements of the cell array at ``path`` in MATLAB's linear order, converted."""
        raise NotImplementedError

    def cell_length(self, path: str) -> int:
        """Number of elements of the cell array at ``path``."""
        raise NotImplementedError

    def iter_field_shapes(self, path: str, field: str) -> Iterator[tuple[tuple[int, ...], str]]:
        """Yield the MATLAB shape and class of ``s(i).field`` for every element.

        For v7.3 files this reads no array data, only each element's dataset header, so it is
        cheap even for image fields.
        """
        raise NotImplementedError

    def describe(self) -> list[Entry]:
        """List every variable and field with its class and shape, without reading data."""
        raise NotImplementedError


def open_mat(path: str | os.PathLike) -> MatFile:
    """Open a .mat file with the backend its header asks for."""
    fmt = detect_format(path)
    return V73File(path) if fmt == V73 else V5File(path)


# --------------------------------------------------------------------------------------------
# v7.3 (HDF5)


def _attr_str(obj: h5py.HLObject, name: str) -> str:
    value = obj.attrs.get(name)
    if value is None:
        return ""
    return value.decode() if isinstance(value, bytes) else str(value)


def _is_empty(obj: h5py.HLObject) -> bool:
    return bool(obj.attrs.get("MATLAB_empty", 0))


def _field_names(group: h5py.Group) -> list[str]:
    raw = group.attrs.get("MATLAB_fields")
    if raw is None:
        return [k for k in group.keys() if not k.startswith("#")]
    return [b"".join(name).decode() for name in raw]


def _is_struct_array(group: h5py.Group) -> bool:
    """A v7.3 struct array stores each field as a reference array with no MATLAB_class.

    A scalar struct stores its fields directly (numeric datasets, sub-groups, or cells, which
    do carry ``MATLAB_class = "cell"``).
    """
    for name in _field_names(group):
        child = group.get(name)
        if isinstance(child, h5py.Dataset):
            return child.dtype == h5py.ref_dtype and "MATLAB_class" not in child.attrs
        return False
    return False


class V73File(MatFile):
    """v7.3 backend. Holds **no open handle**: every operation opens the file and closes it.

    HDF5 shares one underlying file object, and one metadata cache, between all handles to the
    same file in a process, and frees it only when the last handle closes. Walking 7,845
    references x 30 Morphframe fields while a reader kept a handle open grew memory from
    160 MB to 700 MB on Experiment 1. Opening the file is cheap (it reads the superblock only),
    so each call, and each iteration, uses a handle of its own.
    """

    format = V73

    def __init__(self, path: str | os.PathLike):
        self.path = os.fspath(path)
        with self._open():  # fail early if the file cannot be opened
            pass

    def _open(self) -> h5py.File:
        return h5py.File(self.path, "r")

    def variables(self) -> list[str]:
        with self._open() as f:
            return [k for k in f.keys() if not k.startswith("#")]

    # conversion -----------------------------------------------------------------------------

    @staticmethod
    def _shape(obj: h5py.HLObject) -> tuple[int, ...]:
        if isinstance(obj, h5py.Group):
            return (1, 1)
        if _is_empty(obj):
            dims = np.asarray(obj[()]).ravel()
            return tuple(int(d) for d in dims[::-1]) if dims.size else (0, 0)
        return tuple(reversed(obj.shape))

    def _convert(self, obj: h5py.HLObject) -> Any:
        if isinstance(obj, h5py.Group):
            if _is_struct_array(obj):
                raise ValueError(f"{obj.name} is a struct array; use iter_field")
            return {name: self._convert(obj[name]) for name in _field_names(obj)}
        cls = _attr_str(obj, "MATLAB_class")
        if _is_empty(obj):
            empty = np.zeros(self._shape(obj), dtype=object if cls == "cell" else float)
            return "" if cls == "char" else empty
        data = obj[()]
        if obj.dtype == h5py.ref_dtype:
            out = np.empty(data.shape, dtype=object)
            for idx, ref in np.ndenumerate(data):
                out[idx] = self._convert(obj.file[ref])
            return out.T
        if data.dtype.names and {"real", "imag"} <= set(data.dtype.names):
            data = data["real"] + 1j * data["imag"]
        data = np.atleast_2d(data).T
        if cls == "logical":
            return data.astype(bool)
        if cls == "char":
            # MATLAB char is UTF-16 code units: a character outside the BMP is two of them.
            # surrogatepass keeps a lone surrogate as it is instead of failing (fixed 2026-12-23
            # by Claude, Opus 5.5, as C, from Copilot's review of #71).
            units = np.asarray(data.ravel(order="F"), dtype="<u2")
            return units.tobytes().decode("utf-16-le", errors="surrogatepass")
        return data

    def _node(self, f: h5py.File, path: str) -> h5py.HLObject:
        try:
            return f[path]
        except KeyError as exc:
            raise KeyError(f"{self.path}: no {path!r}") from exc

    def _struct_group(self, f: h5py.File, path: str) -> h5py.Group:
        node = self._node(f, path)
        if not isinstance(node, h5py.Group) or _attr_str(node, "MATLAB_class") != "struct":
            raise ValueError(f"{path} is not a struct")
        return node

    def _field_refs(self, f: h5py.File, path: str, field: str) -> np.ndarray:
        group = self._struct_group(f, path)
        if not _is_struct_array(group):
            raise ValueError(f"{path} is a scalar struct; use read({path!r} + '/{field}')")
        # MATLAB 1 x n and n x 1 struct arrays both appear as a 2-D reference array; elements
        # are numbered in MATLAB's column-major order, which is h5py's row-major order reversed.
        return np.asarray(group[field][()]).T.ravel(order="F")

    def _cell_refs(self, f: h5py.File, path: str) -> np.ndarray:
        node = self._node(f, path)
        if not isinstance(node, h5py.Dataset) or _attr_str(node, "MATLAB_class") != "cell":
            raise ValueError(f"{path} is not a cell array")
        if _is_empty(node):
            return np.empty(0, dtype=object)
        return np.asarray(node[()]).T.ravel(order="F")

    # interface ------------------------------------------------------------------------------

    def read(self, path: str) -> Any:
        with self._open() as f:
            return self._convert(self._node(f, path))

    def struct_fields(self, path: str) -> list[str]:
        with self._open() as f:
            return _field_names(self._struct_group(f, path))

    def struct_length(self, path: str) -> int:
        with self._open() as f:
            group = self._struct_group(f, path)
            if not _is_struct_array(group):
                return 1
            return int(group[_field_names(group)[0]].size)

    def iter_field(
        self, path: str, field: str, indices: Iterable[int] | None = None
    ) -> Iterator[Any]:
        with self._open() as f:
            refs = self._field_refs(f, path, field)
            for i in range(refs.size) if indices is None else indices:
                yield self._convert(f[refs[i]])

    def scalar_field(self, path: str, field: str) -> np.ndarray:
        """As :meth:`MatFile.scalar_field`, about 3.5 times faster on Experiment 1 (C4).

        A 1 x 1 ``double`` element is read with h5py's low-level calls straight into a buffer,
        skipping the ``Dataset`` object and its two attribute reads; anything else (an empty
        element, ``single``, a larger array) goes through :meth:`_convert` as before.

        :param path: the struct array.
        :param field: the field.
        :returns: float64, one value per element; empty elements are NaN.
        :raises ValueError: if an element holds more than one value.
        """
        buf = np.empty((1, 1), dtype=np.float64)
        with self._open() as f:
            refs = self._field_refs(f, path, field)
            out = np.full(refs.size, np.nan)
            for i, ref in enumerate(refs):
                dataset = h5py.h5r.dereference(ref, f.id)
                if (
                    isinstance(dataset, h5py.h5d.DatasetID)
                    and dataset.shape == (1, 1)
                    and dataset.dtype == np.float64
                ):
                    dataset.read(h5py.h5s.ALL, h5py.h5s.ALL, buf)
                    out[i] = buf[0, 0]
                    continue
                value = self._convert(f[ref])
                if np.size(value) == 1:
                    out[i] = float(np.asarray(value).ravel()[0])
                elif np.size(value) != 0:
                    raise ValueError(f"{path}({i + 1}).{field} has {np.size(value)} values")
        return out

    def iter_cell(self, path: str) -> Iterator[Any]:
        with self._open() as f:
            for ref in self._cell_refs(f, path):
                yield self._convert(f[ref])

    def cell_length(self, path: str) -> int:
        with self._open() as f:
            return int(self._cell_refs(f, path).size)

    def iter_field_shapes(self, path: str, field: str) -> Iterator[tuple[tuple[int, ...], str]]:
        with self._open() as f:
            for ref in self._field_refs(f, path, field):
                obj = f[ref]
                yield self._shape(obj), _attr_str(obj, "MATLAB_class") or "struct"

    def describe(self) -> list[Entry]:
        entries: list[Entry] = []

        def walk(f: h5py.File, node: h5py.HLObject, path: str) -> None:
            if isinstance(node, h5py.Group):
                names = _field_names(node)
                if _is_struct_array(node):
                    n = int(node[names[0]].size)
                    entries.append(
                        Entry(path, "struct array", "struct", (n,), f"{len(names)} fields")
                    )
                    for name in names:
                        refs = np.asarray(node[name][()]).ravel()
                        first = f[refs[0]] if refs.size else None
                        cls = _attr_str(first, "MATLAB_class") if first is not None else ""
                        shape = self._shape(first) if first is not None else ()
                        entries.append(
                            Entry(f"{path}/{name}", "field", cls, shape, "first element")
                        )
                    return
                entries.append(Entry(path, "struct", "struct", (1, 1), f"{len(names)} fields"))
                for name in names:
                    walk(f, node[name], f"{path}/{name}")
                return
            cls = _attr_str(node, "MATLAB_class")
            kind = "cell" if cls == "cell" else "array"
            note = "empty" if _is_empty(node) else ""
            if node.dtype.names and {"real", "imag"} <= set(node.dtype.names):
                note = "complex"
            entries.append(Entry(path, kind, cls, self._shape(node), note))

        with self._open() as f:
            for name in f.keys():
                if not name.startswith("#"):
                    walk(f, f[name], name)
        return entries


# --------------------------------------------------------------------------------------------
# MATLAB 5 (scipy)


def _v5_convert(value: Any) -> Any:
    if isinstance(value, scipy.io.matlab.mat_struct):
        return {name: _v5_convert(getattr(value, name)) for name in value._fieldnames}
    if isinstance(value, np.ndarray):
        if value.dtype == object:
            if value.size == 1 and isinstance(value.flat[0], scipy.io.matlab.mat_struct):
                return _v5_convert(value.flat[0])
            out = np.empty(value.shape, dtype=object)
            for idx, item in np.ndenumerate(value):
                out[idx] = _v5_convert(item)
            return out
        if value.dtype.kind == "U":
            return "".join(value.ravel().tolist())
        return value
    return value


class V5File(MatFile):
    format = V5

    def __init__(self, path: str | os.PathLike):
        self.path = os.fspath(path)
        self._cache: dict[str, Any] = {}

    def variables(self) -> list[str]:
        return [name for name, _, _ in scipy.io.whosmat(self.path)]

    def _variable(self, name: str) -> Any:
        if name not in self._cache:
            data = scipy.io.loadmat(
                self.path, squeeze_me=False, struct_as_record=False, variable_names=[name]
            )
            if name not in data:
                raise KeyError(f"{self.path}: no {name!r}")
            self._cache[name] = data[name]
        return self._cache[name]

    def _node(self, path: str) -> Any:
        parts = path.split("/")
        node = self._variable(parts[0])
        for part in parts[1:]:
            if isinstance(node, np.ndarray) and node.size == 1 and node.dtype == object:
                node = node.flat[0]
            if not isinstance(node, scipy.io.matlab.mat_struct):
                raise KeyError(f"{self.path}: {path!r} goes through a non-struct")
            node = getattr(node, part)
        return node

    def _struct_elements(self, path: str) -> np.ndarray:
        node = self._node(path)
        if isinstance(node, scipy.io.matlab.mat_struct):
            node = np.array([[node]], dtype=object)
        if not (
            isinstance(node, np.ndarray)
            and node.dtype == object
            and node.size
            and isinstance(node.flat[0], scipy.io.matlab.mat_struct)
        ):
            raise ValueError(f"{path} is not a struct")
        return node.ravel(order="F")

    def read(self, path: str) -> Any:
        return _v5_convert(self._node(path))

    def struct_fields(self, path: str) -> list[str]:
        return list(self._struct_elements(path)[0]._fieldnames)

    def struct_length(self, path: str) -> int:
        return int(self._struct_elements(path).size)

    def iter_field(
        self, path: str, field: str, indices: Iterable[int] | None = None
    ) -> Iterator[Any]:
        elements = self._struct_elements(path)
        for i in range(elements.size) if indices is None else indices:
            yield _v5_convert(getattr(elements[i], field))

    def _cell(self, path: str) -> np.ndarray:
        node = self._node(path)
        if not (isinstance(node, np.ndarray) and node.dtype == object):
            raise ValueError(f"{path} is not a cell array")
        return node.ravel(order="F")

    def iter_cell(self, path: str) -> Iterator[Any]:
        for item in self._cell(path):
            yield _v5_convert(item)

    def cell_length(self, path: str) -> int:
        return int(self._cell(path).size)

    def iter_field_shapes(self, path: str, field: str) -> Iterator[tuple[tuple[int, ...], str]]:
        for element in self._struct_elements(path):
            value = getattr(element, field)
            yield np.shape(value), _v5_class(value)

    def describe(self) -> list[Entry]:
        entries: list[Entry] = []
        for name, shape, cls in scipy.io.whosmat(self.path):
            if cls == "struct":
                elements = self._struct_elements(name)
                fields = list(elements[0]._fieldnames)
                if elements.size == 1:
                    entries.append(
                        Entry(name, "struct", "struct", tuple(shape), f"{len(fields)} fields")
                    )
                    for field in fields:
                        value = getattr(elements[0], field)
                        entries.append(
                            Entry(f"{name}/{field}", "array", _v5_class(value), np.shape(value))
                        )
                else:
                    entries.append(
                        Entry(
                            name,
                            "struct array",
                            "struct",
                            (elements.size,),
                            f"{len(fields)} fields",
                        )
                    )
                    for field in fields:
                        value = getattr(elements[0], field)
                        entries.append(
                            Entry(
                                f"{name}/{field}",
                                "field",
                                _v5_class(value),
                                np.shape(value),
                                "first element",
                            )
                        )
            else:
                entries.append(Entry(name, "cell" if cls == "cell" else "array", cls, tuple(shape)))
        return entries


def _v5_class(value: Any) -> str:
    if isinstance(value, np.ndarray):
        if value.dtype == object:
            if value.size and isinstance(value.flat[0], scipy.io.matlab.mat_struct):
                return "struct"
            return "cell"
        return {
            "f8": "double",
            "f4": "single",
            "c16": "double",
            "c8": "single",
            "b1": "logical",
            "u1": "uint8",
            "u2": "uint16",
            "u4": "uint32",
            "u8": "uint64",
            "i1": "int8",
            "i2": "int16",
            "i4": "int32",
            "i8": "int64",
        }.get(value.dtype.str[1:], "char" if value.dtype.kind == "U" else value.dtype.str)
    if isinstance(value, scipy.io.matlab.mat_struct):
        return "struct"
    return type(value).__name__
