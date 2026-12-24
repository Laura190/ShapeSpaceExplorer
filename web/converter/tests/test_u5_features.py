"""Tests on the U5 reference values ``web/fixtures/u5-features/u5-features.json`` (ticket U5).

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-24 (week 6).

The reference holds MATLAB's values of the client's four priority features (``Dist_ratio``,
Solidity, Eccentricity, Orientation) for 50 Experiment 3 shapes, read from ``Morphframe.mat``
with h5py by ``scripts/u5_reference.py``, not through ``sse_convert``.

- The file's own consistency is checked always, so CI tests it.
- With an Experiment 3 bundle on disk, the bundle's ``features/`` layer must hold exactly those
  values, rounded to Float32 (the format's type for features). Skipped without it.
- With Experiment 3's ``Morphframe.mat`` on disk, the values are read again from it. Skipped
  without it. This reading uses the same h5py method as the script, so it shows that the file
  still matches the ``.mat`` file, not that the script read it correctly. The bundle test is the
  independent check: it compares the script's reading with what the converter wrote.

*Updated 2026-12-24 by Claude (Opus 5.5, ``claude-opus-5-5``), working as C:* A's review of #100.
A NaN read from the ``.mat`` file now compares with the file's ``null``; the paragraph above.

The bundle is read with numpy from the manifest, and the ``.mat`` file with h5py: neither
through the converter's own readers.
"""

from __future__ import annotations

import json
import os
from pathlib import Path

import h5py
import numpy as np
import pytest

WEB = Path(__file__).resolve().parents[2]
REFERENCE = WEB / "fixtures" / "u5-features" / "u5-features.json"
DATA = Path(os.environ.get("SSE_DATA", Path.home() / "Documents" / "sse_example_data"))
BUNDLE = Path(os.environ.get("SSE_EXPERIMENT3_BUNDLE", DATA / "bundles" / "exp3"))
EXP3 = Path(os.environ.get("SSE_EXPERIMENT3", DATA / "experiment 3" / "extracted"))
FEATURES = ["Dist_ratio", "Solidity", "Eccentricity", "Orientation"]


@pytest.fixture(scope="module")
def reference() -> dict:
    """The reference file, parsed.

    :returns: its contents.
    """
    return json.loads(REFERENCE.read_text(encoding="utf-8"))


def expected(reference: dict, name: str) -> np.ndarray:
    """One feature's reference values, in the file's shape order, NaN where missing.

    :param reference: the parsed reference.
    :param name: the feature.
    :returns: float64 values.
    """
    return np.array([np.nan if s[name] is None else s[name] for s in reference["shapes"]])


def test_reference_is_well_formed(reference):
    shapes = reference["shapes"]
    indices = [s["index"] for s in shapes]
    assert reference["features"] == FEATURES
    assert len(shapes) == 50
    assert indices == sorted(set(indices))
    assert 0 == indices[0] and indices[-1] == reference["source"]["shapes"] - 1
    assert all(s["why"] for s in shapes)


def test_reference_holds_the_edge_cases(reference):
    shapes = reference["shapes"]
    for name in FEATURES:
        values = expected(reference, name)
        low, high = reference["range_in_source"][name]
        assert np.nanmin(values) == low and np.nanmax(values) == high, name
    orientation = expected(reference, "Orientation")
    assert (orientation > 89.95).sum() >= 5 and (orientation < -89.95).sum() >= 5
    # Experiment 3 has no missing values; if a new source had some, they would be in the file.
    missing = sum(reference["missing_in_source"][name] for name in FEATURES)
    held = sum(any(s[name] is None for name in FEATURES) for s in shapes)
    assert held == min(missing, 10)


def test_dist_ratio_is_dist_min_over_dist_max(reference):
    # Morph_Props.m:30 computes Dist_ratio = Dist_min / Dist_max in double precision.
    for s in reference["shapes"]:
        assert s["Dist_ratio"] == s["Dist_min"] / s["Dist_max"], s["index"]
    check = reference["dist_ratio_check"]
    assert check["exactly_equal"] == check["compared"] == check["shapes"]


@pytest.mark.skipif(
    not (BUNDLE / "manifest.json").is_file(),
    reason=f"no Experiment 3 bundle at {BUNDLE} (set SSE_EXPERIMENT3_BUNDLE)",
)
def test_bundle_features_equal_the_reference(reference):
    manifest = json.loads((BUNDLE / "manifest.json").read_text(encoding="utf-8"))
    assert manifest["dataset"]["id"] == reference["dataset"]
    items = {item["name"]: item for item in manifest["layers"]["features"]["items"]}
    indices = [s["index"] for s in reference["shapes"]]
    for name in FEATURES:
        ref = items[name]["file"]
        assert ref["dtype"] == "f32" and ref["shape"] == [reference["source"]["shapes"]]
        column = np.fromfile(BUNDLE / ref["path"], dtype="<f4")
        assert column.size == reference["source"]["shapes"]
        want = expected(reference, name).astype(np.float32)
        np.testing.assert_array_equal(column[indices], want, err_msg=name)


@pytest.mark.skipif(
    not (EXP3 / "Morphframe.mat").is_file(),
    reason=f"no Experiment 3 Morphframe.mat in {EXP3} (set SSE_EXPERIMENT3)",
)
def test_reference_comes_from_morphframe(reference):
    # Not independent of the script (the same h5py reading): see the module docstring.
    path = EXP3 / "Morphframe.mat"
    assert path.stat().st_size == reference["source"]["bytes"]
    names = [*FEATURES, "Dist_min", "Dist_max"]
    with h5py.File(path, "r") as f:
        group = f[reference["source"]["variable"]]
        for name in names:
            refs = group[name][()].reshape(-1)
            assert refs.size == reference["source"]["shapes"]
            for s in reference["shapes"]:
                element = np.asarray(f[refs[s["index"]]][()]).reshape(-1)
                # Missing is NaN or empty here and null in the file, as the script writes it.
                value = float(element[0]) if element.size == 1 else None
                if value is not None and np.isnan(value):
                    value = None
                assert value == s[name], (name, s["index"])
