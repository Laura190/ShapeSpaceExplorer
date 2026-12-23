"""Make the golden-file fixture that lets CI run E6's golden checks.

Writes ``web/fixtures/golden-exp1/`` from the example data on the development machine:

- ``score_xy.f64``: columns 1-2 of Experiment 1's ``points/score.f64``, as ``[n, 2]`` little-endian
  float64, row by row (the two columns every slicer and medoid rule uses);
- ``stack.u16``: Experiment 1's ``points/stack.u16``, unchanged (the group rule needs each shape's
  stack);
- ``golden_exp1.subset.json.gz``: the ``slicer``, ``index_sets`` and ``groups`` sections of
  ``golden_exp1.json`` (ticket F5), with ``format``, ``format_version`` and part of ``meta``. The
  ``fft`` and ``tracks`` sections are left out (E4 and E7 use them, not E6). Every number is
  written back with Python's shortest round-trip form, so each double is unchanged;
- ``4_Table_Group_Histograms.csv``: the client's MATLAB Space Slicer table of group counts per grid
  square (Experiment 1, 5 x 5, siKif1C and siControl; Q11), copied unchanged from
  ``golden/slicer_exp1_5x5_received_2026-12-23/``. U6 and E7 compare the viewer's counts with it.

Run from the repository root, with the example data in ``$SSE_EXAMPLE_DATA``::

    python web/validation/make_golden_fixture.py "$SSE_EXAMPLE_DATA" web/fixtures/golden-exp1

``web/viewer/src/engine/golden.test.ts`` reads the fixture. When ``SSE_EXAMPLE_DATA`` is set, it
also checks that the fixture still equals the full files.

Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (E6 golden checks in CI).
Updated by Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23: copies the client's group
histogram table (ticket U6).
"""

from __future__ import annotations

import argparse
import gzip
import json
from pathlib import Path

import numpy as np

SECTIONS = ("format", "format_version", "slicer", "index_sets", "groups")
META_KEYS = ("script", "script_version", "created", "analysis_folder", "index_base", "notes")
ENV_KEYS = ("matlab_version", "matlab_release", "input_files")
#: The client's Space Slicer run that Q11 checked, and the table U6 compares with.
SLICER_RUN = "slicer_exp1_5x5_received_2026-12-23"
GROUP_TABLE = "4_Table_Group_Histograms.csv"


def golden_subset(golden: dict) -> dict:
    """Keep the parts of the golden file that E6's checks read.

    :param golden: The parsed ``golden_exp1.json``.
    :returns: A smaller dictionary with the same values.
    """
    subset = {key: golden[key] for key in SECTIONS}
    meta = {key: golden["meta"][key] for key in META_KEYS}
    meta["environment"] = {key: golden["meta"]["environment"][key] for key in ENV_KEYS}
    meta["subset_of"] = "golden_exp1.json: slicer, index_sets and groups only (fixture for CI)"
    subset["meta"] = meta
    return subset


def main() -> None:
    """Write the fixture.

    :raises ValueError: If the bundle's score file isn't ``[n, d]`` float64 with ``d >= 2``.
    """
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("data", type=Path, help="the example data folder (holds golden/ and bundles/)")
    parser.add_argument("out", type=Path, help="the fixture folder to write")
    args = parser.parse_args()

    bundle = args.data / "bundles" / "exp1"
    manifest = json.loads((bundle / "manifest.json").read_text(encoding="utf-8"))
    files = manifest["layers"]["points"]["files"]
    score_file = files["score"]
    if score_file["dtype"] != "f64" or len(score_file["shape"]) != 2 or score_file["shape"][1] < 2:
        raise ValueError(f"unexpected score file: {score_file}")
    n, dims = score_file["shape"]
    score = np.fromfile(bundle / score_file["path"], dtype="<f8").reshape(n, dims)

    args.out.mkdir(parents=True, exist_ok=True)
    np.ascontiguousarray(score[:, :2]).astype("<f8").tofile(args.out / "score_xy.f64")
    (args.out / "stack.u16").write_bytes((bundle / files["stack"]["path"]).read_bytes())

    golden = json.loads((args.data / "golden" / "golden_exp1.json").read_text(encoding="utf-8"))
    text = json.dumps(golden_subset(golden), separators=(",", ":"), allow_nan=False)
    # mtime=0 keeps the file byte-identical from one run to the next.
    (args.out / "golden_exp1.subset.json.gz").write_bytes(gzip.compress(text.encode(), 9, mtime=0))
    table = args.data / "golden" / SLICER_RUN / GROUP_TABLE
    (args.out / GROUP_TABLE).write_bytes(table.read_bytes())


if __name__ == "__main__":
    main()
