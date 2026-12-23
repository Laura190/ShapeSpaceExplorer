"""Bundle files: writing them with sizes and hashes, reading them back, and the cross-file checks.

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-22 (ticket C3).

The format is ``web/schema/BUNDLE_FORMAT.md`` (version 1). This module knows the file rules
(§1) and the checks a writer guarantees (§11); :mod:`sse_convert.writer` decides what goes in a
bundle. The same :func:`check_bundle` runs inside the writer, before the manifest is written,
and in the tests on a finished bundle, so the two cannot drift apart.
"""

from __future__ import annotations

import hashlib
import itertools
import json
import math
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import numpy as np

#: Value of the manifest's ``format`` key.
FORMAT = "sse-bundle"
#: The format version this module reads and writes (§10).
FORMAT_VERSION = 1

#: Bundle dtype names (§1) and their little-endian numpy types.
DTYPES: dict[str, str] = {
    "f64": "<f8",
    "f32": "<f4",
    "u32": "<u4",
    "u16": "<u2",
    "i16": "<i2",
    "u8": "u1",
}


class BundleError(ValueError):
    """A bundle breaks a rule of the format, or data cannot be stored in it losslessly."""


# --------------------------------------------------------------------------------------------
# Writing


def cast(values: np.ndarray, dtype: str, what: str) -> np.ndarray:
    """Convert values to a bundle dtype, refusing integers that would not survive.

    Floating-point targets are converted as they are (Float64 to Float32 rounds, which the
    format accepts). Integer targets must receive whole, finite values within their range.

    :param values: the values to store.
    :param dtype: a bundle dtype name, a key of :data:`DTYPES`.
    :param what: a name for the values, used in error messages.
    :returns: a C-contiguous little-endian array of the target type.
    :raises BundleError: if an integer target would lose or change a value.
    """
    target = np.dtype(DTYPES[dtype])
    arr = np.asarray(values)
    if target.kind in "iu" and arr.size:
        if not np.issubdtype(arr.dtype, np.integer):
            if not np.all(np.isfinite(arr)) or np.any(arr != np.round(arr)):
                raise BundleError(f"{what}: non-integer values cannot be stored as {dtype}")
        info = np.iinfo(target)
        if arr.min() < info.min or arr.max() > info.max:
            raise BundleError(
                f"{what}: values {arr.min()}..{arr.max()} do not fit {dtype} "
                f"({info.min}..{info.max})"
            )
    return np.ascontiguousarray(arr, dtype=target)


class FileWriter:
    """Write files under a bundle root and return their manifest file references (§4.1).

    Each file is written in one pass and hashed as it is written, so no file is read back.

    :param root: the bundle folder. Sub-folders are created as needed.
    """

    def __init__(self, root: Path):
        self.root = Path(root)

    def _write(self, rel: str, parts: list[bytes] | tuple[bytes, ...]) -> dict[str, Any]:
        """Write the parts in order to ``root/rel``.

        :returns: ``{"bytes": size, "sha256": lowercase hex digest}``.
        """
        path = self.root / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        digest = hashlib.sha256()
        size = 0
        with open(path, "wb") as f:
            for part in parts:
                f.write(part)
                digest.update(part)
                size += len(part)
        return {"bytes": size, "sha256": digest.hexdigest()}

    def array(self, rel: str, values: np.ndarray, dtype: str, what: str = "") -> dict[str, Any]:
        """Write a headerless little-endian array file in row-major order.

        :param rel: path inside the bundle, with ``/`` separators.
        :param values: the array; its shape becomes the reference's ``shape``.
        :param dtype: a bundle dtype name.
        :param what: a name for error messages; defaults to ``rel``.
        :returns: the file reference ``{path, dtype, shape, bytes, sha256}``.
        :raises BundleError: if the values do not fit the dtype (see :func:`cast`).
        """
        arr = cast(values, dtype, what or rel)
        size_hash = self._write(rel, (arr.tobytes(order="C"),))
        return {"path": rel, "dtype": dtype, "shape": list(arr.shape), **size_hash}

    def json(self, rel: str, obj: Any) -> dict[str, Any]:
        """Write a compact UTF-8 JSON file without a byte-order mark.

        :param rel: path inside the bundle.
        :param obj: a JSON-serialisable object.
        :returns: the file reference ``{path, dtype: "json", bytes, sha256}``.
        :raises ValueError: if the object holds NaN or infinity, which JSON cannot represent.
        """
        text = json.dumps(obj, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
        size_hash = self._write(rel, (text.encode("utf-8") + b"\n",))
        return {"path": rel, "dtype": "json", **size_hash}

    def binary(self, rel: str, parts: list[bytes]) -> dict[str, Any]:
        """Write a binary file with its own record layout, such as ``tracks/raw-0000.bin``.

        :param rel: path inside the bundle.
        :param parts: the file's bytes, in order.
        :returns: the file reference ``{path, dtype: "bin", bytes, sha256}``.
        """
        size_hash = self._write(rel, parts)
        return {"path": rel, "dtype": "bin", **size_hash}


def write_manifest(root: Path, manifest: dict[str, Any]) -> None:
    """Write ``manifest.json`` (indented UTF-8). The manifest itself is not hashed (§1).

    :param root: the bundle folder.
    :param manifest: the manifest object.
    """
    text = json.dumps(manifest, ensure_ascii=False, allow_nan=False, indent=2)
    (Path(root) / "manifest.json").write_text(text + "\n", encoding="utf-8")


# --------------------------------------------------------------------------------------------
# Reading


def read_manifest(root: Path) -> dict[str, Any]:
    """Read a bundle's ``manifest.json``.

    :param root: the bundle folder.
    :returns: the manifest object.
    """
    return json.loads((Path(root) / "manifest.json").read_text(encoding="utf-8"))


def read_array(root: Path, ref: dict[str, Any]) -> np.ndarray:
    """Read an array file with the dtype and shape its reference gives.

    :param root: the bundle folder.
    :param ref: an array file reference from the manifest.
    :returns: the array, in the file's little-endian type.
    """
    data = np.fromfile(Path(root) / ref["path"], dtype=DTYPES[ref["dtype"]])
    return data.reshape(ref["shape"])


def read_json(root: Path, ref: dict[str, Any]) -> Any:
    """Read a JSON file of the bundle.

    :param root: the bundle folder.
    :param ref: a ``json`` file reference from the manifest.
    :returns: the parsed object.
    :raises BundleError: if the file starts with a byte-order mark (§1 forbids one).
    """
    raw = (Path(root) / ref["path"]).read_bytes()
    if raw.startswith(b"\xef\xbb\xbf"):
        raise BundleError(f"{ref['path']}: starts with a byte-order mark")
    return json.loads(raw.decode("utf-8"))


def track_record(block: bytes, offset: int, n_frames: int) -> dict[str, Any]:
    """Parse one track record of a ``tracks/raw-NNNN.bin`` block (§7.2).

    :param block: the whole block file.
    :param offset: the record's ``raw.offset``.
    :param n_frames: the track's ``n_frames``.
    :returns: ``com`` (n x 2 float32, x and y), ``counts`` (n uint16 point counts) and
        ``contours`` (a list of n int16 arrays, each P x 2, x and y).
    """
    com = np.frombuffer(block, "<f4", n_frames * 2, offset).reshape(n_frames, 2)
    counts = np.frombuffer(block, "<u2", n_frames, offset + 8 * n_frames)
    total = int(counts.sum(dtype=np.int64))
    flat = np.frombuffer(block, "<i2", total * 2, offset + 10 * n_frames).reshape(-1, 2)
    contours = np.split(flat, np.cumsum(counts.astype(np.int64))[:-1])
    return {"com": com, "counts": counts, "contours": contours}


def record_bytes(n_frames: int, total_points: int) -> int:
    """Length of a §7.2 track record, padding to a multiple of 4 included.

    :param n_frames: frames in the track.
    :param total_points: contour points over all its frames.
    :returns: ``8n + 2n + 4·ΣP`` rounded up to a multiple of 4.
    """
    raw = 8 * n_frames + 2 * n_frames + 4 * total_points
    return raw + (-raw) % 4


# --------------------------------------------------------------------------------------------
# Checks (§1 and §11)


def iter_file_refs(manifest: dict[str, Any]) -> Iterator[tuple[str, dict[str, Any]]]:
    """Every file reference in a manifest.

    :param manifest: the manifest object.
    :returns: an iterator of ``(label, reference)`` pairs; the label names the file in messages.
    """
    layers = manifest.get("layers", {})
    for name, ref in layers.get("points", {}).get("files", {}).items():
        yield f"points.{name}", ref
    for chunk in layers.get("shapes", {}).get("chunks", []):
        yield f"shapes.chunks[{chunk.get('id')}].outlines", chunk["outlines"]
        yield f"shapes.chunks[{chunk.get('id')}].index", chunk["index"]
    if "tracks" in layers:
        yield "tracks.index", layers["tracks"]["index"]
        for i, ref in enumerate(layers["tracks"]["blocks"]):
            yield f"tracks.blocks[{i}]", ref
    for item in layers.get("features", {}).get("items", []):
        yield f"features.{item.get('name')}", item["file"]
    if "groups" in layers:
        yield "groups", layers["groups"]["file"]


def check_bundle(
    root: Path, manifest: dict[str, Any] | None = None, *, verify_hashes: bool = True
) -> list[str]:
    """Run the §11 checks, plus §1's file rules and §4.2's rule for layer columns.

    The JSON schemas check structure; these check that the files agree with the manifest and
    with each other. If any file is missing or has the wrong size or hash, only those problems
    are reported, because every later check would repeat them.

    :param root: the bundle folder.
    :param manifest: the manifest to check against. Defaults to the bundle's
        ``manifest.json``; the writer passes the manifest it is about to write.
    :param verify_hashes: also recompute every file's sha256.
    :returns: one message per problem found; empty when the bundle passes.
    """
    root = Path(root)
    m = read_manifest(root) if manifest is None else manifest
    problems: list[str] = []

    def need(ok: bool, message: str) -> bool:
        if not ok:
            problems.append(message)
        return ok

    need(m.get("format") == FORMAT, f"format is {m.get('format')!r}")
    need(m.get("format_version") == FORMAT_VERSION, f"format_version {m.get('format_version')}")

    # 1. File sizes, shapes and hashes.
    files_ok = True
    for label, ref in iter_file_refs(m):
        path = root / ref["path"]
        if not need(path.is_file(), f"{label}: {ref['path']} is missing"):
            files_ok = False
            continue
        size = path.stat().st_size
        files_ok &= need(size == ref["bytes"], f"{label}: {size} bytes, manifest {ref['bytes']}")
        if "shape" in ref:
            expect = math.prod(ref["shape"]) * np.dtype(DTYPES[ref["dtype"]]).itemsize
            files_ok &= need(size == expect, f"{label}: {size} bytes, shape gives {expect}")
        if verify_hashes:
            digest = hashlib.sha256(path.read_bytes()).hexdigest()
            files_ok &= need(digest == ref["sha256"], f"{label}: sha256 differs")
    if not files_ok:
        return problems

    layers = m["layers"]
    counts = m["counts"]
    pts = layers["points"]["files"]

    # 2. Point columns (and feature columns, which are per shape too).
    score_ref = pts["score"]
    n = score_ref["shape"][0]
    need(counts["shapes"] == n, f"counts.shapes {counts['shapes']}, score has {n} rows")
    need(
        layers["points"]["score_dims"] == score_ref["shape"][1],
        f"score_dims {layers['points']['score_dims']}, score has {score_ref['shape'][1]} columns",
    )
    for name, ref in pts.items():
        if name != "score":
            need(ref["shape"] == [n], f"points.{name} has shape {ref['shape']}, expected [{n}]")
    for item in layers.get("features", {}).get("items", []):
        need(item["file"]["shape"] == [n], f"feature {item['name']} has {item['file']['shape']}")

    # §4.2: a layer's extra point columns are present exactly when the layer is.
    for layer, cols in (("shapes", ("chunk", "slot")), ("tracks", ("track", "frame"))):
        for col in cols:
            need(
                (col in pts) == (layer in layers),
                f"points.{col} is {'present' if col in pts else 'absent'} but layer {layer} "
                f"is {'present' if layer in layers else 'absent'}",
            )
    if problems:
        return problems

    # 3. Stacks.
    stack = read_array(root, pts["stack"])
    n_stacks = int(np.unique(stack).size)
    need(counts["stacks"] == n_stacks, f"counts.stacks {counts['stacks']}, found {n_stacks}")

    # 4-5. Chunks.
    if "shapes" in layers:
        problems += _check_chunks(root, m, n)

    # 6-7. Tracks.
    if "tracks" in layers:
        problems += _check_tracks(root, m, n, stack)

    # 8. Features.
    for item in layers.get("features", {}).get("items", []):
        values = read_array(root, item["file"])
        missing = int(np.isnan(values).sum())
        need(item["missing"] == missing, f"feature {item['name']}: missing {item['missing']}")
        finite = values[~np.isnan(values)]
        lo = float(finite.min()) if finite.size else None
        hi = float(finite.max()) if finite.size else None
        need(item["min"] == lo and item["max"] == hi, f"feature {item['name']}: min/max differ")

    # 9. Groups.
    if "groups" in layers:
        problems += check_groups(read_json(root, layers["groups"]["file"])["groups"])

    return problems


def _check_chunks(root: Path, m: dict[str, Any], n: int) -> list[str]:
    """Checks 4 and 5: chunk ids, shapes and counts, and the chunk/slot columns.

    :param root: the bundle folder.
    :param m: the manifest.
    :param n: the number of shapes.
    :returns: the problems found.
    """
    problems: list[str] = []
    shapes = m["layers"]["shapes"]
    pts = m["layers"]["points"]["files"]
    chunks = shapes["chunks"]
    if m["counts"].get("chunks") != len(chunks):
        problems.append(f"counts.chunks {m['counts'].get('chunks')}, found {len(chunks)}")
    ppo = shapes["points_per_outline"]
    seen = np.zeros(n, dtype=np.int64)
    chunk_col = read_array(root, pts["chunk"]).astype(np.int64)
    slot_col = read_array(root, pts["slot"]).astype(np.int64)
    total = 0
    for pos, c in enumerate(chunks):
        if c["id"] != pos:
            problems.append(f"chunk at position {pos} has id {c['id']}")
        if c["outlines"]["shape"] != [c["count"], ppo, 2]:
            problems.append(f"chunk {pos}: outlines shape {c['outlines']['shape']}")
        if c["index"]["shape"] != [c["count"]]:
            problems.append(f"chunk {pos}: index shape {c['index']['shape']}")
        total += c["count"]
        idx = read_array(root, c["index"]).astype(np.int64)
        if np.any(idx >= n):
            problems.append(f"chunk {pos}: shape index out of range")
            continue
        np.add.at(seen, idx, 1)
        if not (np.all(chunk_col[idx] == pos) and np.all(slot_col[idx] == np.arange(idx.size))):
            problems.append(f"chunk {pos}: points.chunk / points.slot disagree with its index")
    if total != n:
        problems.append(f"chunk counts add up to {total}, not {n}")
    if np.any(seen != 1):
        problems.append(f"{int((seen != 1).sum())} shapes are in no chunk or in several")
    return problems


def _check_tracks(root: Path, m: dict[str, Any], n: int, stack: np.ndarray) -> list[str]:
    """Checks 6 and 7: track records against the point columns, and their raw byte ranges.

    :param root: the bundle folder.
    :param m: the manifest.
    :param n: the number of shapes.
    :param stack: the ``points.stack`` column.
    :returns: the problems found.
    """
    problems: list[str] = []
    layers = m["layers"]
    pts = layers["points"]["files"]
    records = read_json(root, layers["tracks"]["index"])["tracks"]
    track_col = read_array(root, pts["track"]).astype(np.int64)
    frame_col = read_array(root, pts["frame"]).astype(np.int64)
    blocks = [(root / ref["path"]).read_bytes() for ref in layers["tracks"]["blocks"]]

    if m["counts"].get("tracks") != len(records):
        problems.append(f"counts.tracks {m['counts'].get('tracks')}, index has {len(records)}")
    ids = [r["id"] for r in records]
    if any(b <= a for a, b in itertools.pairwise(ids)):
        problems.append("track records are not in increasing id")
    dropped = {d["entry"] for d in m["converter"].get("dropped_entries", [])}
    if dropped & set(ids):
        problems.append(f"dropped entries {sorted(dropped & set(ids))} are also track ids")

    covered = np.zeros(n, dtype=np.int64)
    for r in records:
        lo, hi = r["first_shape"], r["first_shape"] + r["n_frames"]
        if hi > n:
            problems.append(f"track {r['id']}: shapes {lo}..{hi - 1} beyond N")
            continue
        covered[lo:hi] += 1
        if not np.all(track_col[lo:hi] == r["id"]):
            problems.append(f"track {r['id']}: points.track differs inside its range")
        if not np.array_equal(frame_col[lo:hi], np.arange(r["n_frames"])):
            problems.append(f"track {r['id']}: points.frame does not run 0..n_frames-1")
        if not np.all(stack[lo:hi] == r["stack"]):
            problems.append(f"track {r['id']}: stack disagrees with points.stack")

        raw = r["raw"]
        if not 0 <= raw["block"] < len(blocks):
            problems.append(f"track {r['id']}: block {raw['block']} does not exist")
            continue
        block = blocks[raw["block"]]
        end = raw["offset"] + raw["bytes"]
        if raw["offset"] % 4 or end > len(block) or 10 * r["n_frames"] > raw["bytes"]:
            problems.append(f"track {r['id']}: raw range outside its block or misaligned")
            continue
        counts = np.frombuffer(block, "<u2", r["n_frames"], raw["offset"] + 8 * r["n_frames"])
        if raw["bytes"] != record_bytes(r["n_frames"], int(counts.sum(dtype=np.int64))):
            problems.append(f"track {r['id']}: raw.bytes does not match the record layout")

    if np.any(covered > 1):
        problems.append("track shape ranges overlap")
    # With no overlap, and each range holding only its own id, the ranges cover exactly the
    # shapes of each id once every shape is covered.
    if np.any(covered == 0):
        problems.append(f"{int((covered == 0).sum())} shapes are in no track record")
    return problems


def check_groups(groups: list[dict[str, Any]]) -> list[str]:
    """Check groups against §9: names, stacks increasing without repeats, each in one group.

    The converter refuses overlapping groups before writing (§9); this is also check 9 of §11.
    Updated 2026-12-23 by Claude (Opus 5.5, ``claude-opus-5-5``) as C, to match the viewer's
    ``checkGroups`` (U6, #68; A's review, passed on by B): a name must not be empty or used
    twice, comparing names without surrounding spaces, and overlaps are tracked by group, not
    by name, so two groups with the same name that share a stack are still reported.

    :param groups: the ``groups`` list of ``groups.json``.
    :returns: the problems found, naming any stack listed by two groups.
    """
    problems = []
    first_with_name: dict[str, int] = {}
    owner: dict[int, int] = {}  # stack -> index of the first group listing it
    for i, g in enumerate(groups):
        name = str(g["name"]).strip()
        if not name:
            problems.append(f"group {i + 1} has an empty name")
        elif name in first_with_name:
            first = first_with_name[name] + 1
            problems.append(f"group name {name!r} is used twice (groups {first} and {i + 1})")
        else:
            first_with_name[name] = i
        stacks = g["stacks"]
        if any(b <= a for a, b in itertools.pairwise(stacks)):
            problems.append(f"group {g['name']!r}: stacks are not increasing without repeats")
        for s in stacks:
            if s in owner and owner[s] != i:
                first = groups[owner[s]]["name"]
                # Same-named groups are told apart by number (A's review of #71).
                which = f" (groups {owner[s] + 1} and {i + 1})" if first == g["name"] else ""
                problems.append(f"stack {s} is in groups {first!r} and {g['name']!r}{which}")
            owner.setdefault(s, i)
    return problems
