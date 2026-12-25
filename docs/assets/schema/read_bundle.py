"""Read a ShapeSpaceExplorer bundle with numpy: the points and one feature column.

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as C, 2026-12-25 (ticket P3).

An example for anyone reading a bundle outside the web viewer. It follows the bundle format,
version 1 (``web/schema/BUNDLE_FORMAT.md``). It needs Python 3.10 or later and numpy, nothing
else. Usage::

    python read_bundle.py BUNDLE_FOLDER [FEATURE]

FEATURE defaults to ``Area``. The script prints the counts, the first point's coordinates and the
feature's range. It stops with an error if a file's size or sha256 differs from the manifest.
"""

from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

import numpy as np

# The format's dtype names (section 1), as little-endian numpy dtypes.
DTYPES = {"f64": "<f8", "f32": "<f4", "u32": "<u4", "u16": "<u2", "i16": "<i2", "u8": "u1"}


def read_array(bundle: Path, ref: dict) -> np.ndarray:
    """Read one array file, after checking its size and sha256 against the manifest.

    :param bundle: the bundle folder.
    :param ref: the file's reference in the manifest (``path``, ``dtype``, ``shape``,
        ``bytes``, ``sha256``).
    :returns: the array, with the manifest's shape.
    :raises ValueError: if the file's size or sha256 is not the manifest's.
    """
    data = (bundle / ref["path"]).read_bytes()
    if len(data) != ref["bytes"]:
        raise ValueError(f"{ref['path']}: {len(data)} bytes, the manifest says {ref['bytes']}")
    digest = hashlib.sha256(data).hexdigest()
    if digest != ref["sha256"]:
        raise ValueError(f"{ref['path']}: sha256 is {digest}, the manifest says {ref['sha256']}")
    return np.frombuffer(data, dtype=DTYPES[ref["dtype"]]).reshape(ref["shape"])


def main(argv: list[str]) -> int:
    """Open a bundle and print a summary of its points and one feature.

    :param argv: the bundle folder, then optionally a feature name.
    :returns: 0 on success, 1 if the bundle can't be read.
    """
    bundle = Path(argv[0])
    feature_name = argv[1] if len(argv) > 1 else "Area"
    manifest = json.loads((bundle / "manifest.json").read_text(encoding="utf-8"))
    if manifest.get("format") != "sse-bundle" or manifest.get("format_version") != 1:
        print("error: not a version 1 sse-bundle", file=sys.stderr)
        return 1

    points = manifest["layers"]["points"]["files"]
    try:
        score = read_array(bundle, points["score"])  # N x D, float64
        stack = read_array(bundle, points["stack"])  # N, stack labels
        items = manifest["layers"].get("features", {}).get("items", [])
        item = next((i for i in items if i["name"] == feature_name), None)
        if item is None:
            print(f"error: the bundle has no feature {feature_name!r}", file=sys.stderr)
            return 1
        values = read_array(bundle, item["file"])  # N, float32, NaN where missing
    except ValueError as error:
        print(f"error: {error}", file=sys.stderr)
        return 1

    n, d = score.shape
    print(f"{manifest['dataset']['title']}")
    print(f"{n} shapes, {d} score dimensions, {len(np.unique(stack))} stacks")
    print(f"shape 0: stack {stack[0]}, score {np.array2string(score[0], precision=6)}")
    unit = f" {item['unit']}" if item["unit"] else ""
    missing = int(np.isnan(values).sum())
    print(
        f"{feature_name}: {np.nanmin(values):g} to {np.nanmax(values):g}{unit}, {missing} missing"
    )
    return 0


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(2)
    sys.exit(main(sys.argv[1:]))
