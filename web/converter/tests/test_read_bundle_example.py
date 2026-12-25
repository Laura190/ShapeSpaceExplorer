"""The format spec's Python example (``web/schema/examples/read_bundle.py``) reads real bundles.

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as C, 2026-12-25 (ticket P3).

The example is published on the docs site (``BUNDLE_FORMAT.md`` §12), so it must keep working as
the converter changes. It runs on a bundle the converter writes from the synthetic folder, and on
the Experiment 1 bundle when ``SSE_EXAMPLE_DATA`` is set.
"""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

import numpy as np
import pytest
from conftest import N, Synthetic
from test_writer import options

from sse_convert.writer import convert

EXAMPLE = Path(__file__).resolve().parents[2] / "schema" / "examples" / "read_bundle.py"


def run(*args: str | Path) -> subprocess.CompletedProcess[str]:
    """Run the example as a user would, with this Python."""
    return subprocess.run(
        [sys.executable, str(EXAMPLE), *map(str, args)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=False,
    )


@pytest.fixture
def bundle(synthetic: Synthetic, tmp_path: Path) -> tuple[Path, dict]:
    out = tmp_path / "bundle"
    return out, convert(synthetic.folder, out, options())


def test_reads_points_and_a_feature(bundle):
    folder, manifest = bundle
    item = next(i for i in manifest["layers"]["features"]["items"] if i["name"] == "Area")
    result = run(folder)
    assert result.returncode == 0, result.stderr
    lines = result.stdout.splitlines()
    assert lines[0] == manifest["dataset"]["title"]
    assert lines[1] == f"{N} shapes, 5 score dimensions, {manifest['counts']['stacks']} stacks"
    assert lines[3] == f"Area: {item['min']:g} to {item['max']:g} px^2, {item['missing']} missing"


def test_another_feature_with_a_missing_value(bundle):
    """Solidity is a ratio (no unit), and one shape has no value (NaN)."""
    folder, _ = bundle
    result = run(folder, "Solidity")
    assert result.returncode == 0, result.stderr
    assert result.stdout.splitlines()[3] == "Solidity: 0.9 to 0.9, 1 missing"


def test_unknown_feature(bundle):
    folder, _ = bundle
    result = run(folder, "NoSuchFeature")
    assert result.returncode == 1
    assert "no feature 'NoSuchFeature'" in result.stderr


def test_a_changed_byte_is_caught_by_sha256(bundle):
    """The same size, one byte different: only the hash can tell."""
    folder, _ = bundle
    path = folder / "features" / "Area.f32"
    data = bytearray(path.read_bytes())
    data[0] ^= 0xFF
    path.write_bytes(bytes(data))
    result = run(folder)
    assert result.returncode == 1
    assert "features/Area.f32: sha256 is" in result.stderr


def test_a_short_file_is_caught(bundle):
    folder, _ = bundle
    path = folder / "points" / "score.f64"
    path.write_bytes(path.read_bytes()[:-8])
    result = run(folder)
    assert result.returncode == 1
    assert f"points/score.f64: {N * 5 * 8 - 8} bytes" in result.stderr


@pytest.mark.skipif(not os.environ.get("SSE_EXAMPLE_DATA"), reason="SSE_EXAMPLE_DATA not set")
def test_experiment_1_bundle():
    """The output printed in BUNDLE_FORMAT.md §12 is the real output."""
    folder = Path(os.environ["SSE_EXAMPLE_DATA"]) / "bundles" / "exp1"
    if not (folder / "manifest.json").exists():
        pytest.skip(f"no bundle at {folder}")
    result = run(folder)
    assert result.returncode == 0, result.stderr
    spec = (EXAMPLE.parents[1] / "BUNDLE_FORMAT.md").read_text(encoding="utf-8")
    assert result.stdout in spec
    # And the numbers are the bundle's own, read independently.
    area = np.fromfile(folder / "features" / "Area.f32", dtype="<f4")
    assert f"Area: {area.min():g} to {area.max():g} px^2" in result.stdout
