"""Write converter bundles for the viewer's contract test (CI gap 3, ticket F6).

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-22 (ticket F6).

Builds ``conftest.py``'s synthetic analysis folder in each of its three format mixes, converts
each with every layer, and leaves the bundles in ``OUT/<mix>/``, each with
``OUT/<mix>.expected.json``: values read from the source files (``expected_values.py``) that the
viewer must find in the bundle (added 2026-12-23 after A's review). The viewer's
``src/data/contract.test.ts`` then opens each one with the viewer's own reader. So a change to
the format on either side fails CI, not only the side that changed. Run from ``web/converter``::

    python tests/make_contract_bundles.py "$RUNNER_TEMP/contract"

With ``--exe EXECUTABLE``, a built executable converts the folders instead of this environment's
code, with the same options on its command line, so the viewer's contract test can be run on an
executable (P5: the Python 3.13 build). *Added 2026-12-26 by Claude (Opus 5.5,
``claude-opus-5-5``), working as C (week 9).*
"""

from __future__ import annotations

import argparse
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # conftest, matwriter

from conftest import build
from expected_values import expected_values, write_expected

from sse_convert.bundle import check_bundle
from sse_convert.model import Group
from sse_convert.writer import Options, convert

#: The three mixes of ``conftest.py``: (index files, large files).
MIXES = {"all-v73": ("7.3", "7.3"), "v5-index": ("5", "7.3"), "all-v5": ("5", "5")}


def main(argv: list[str] | None = None) -> int:
    """Write the bundles.

    :param argv: arguments (default ``sys.argv[1:]``): the output folder.
    :returns: 0, or 1 if a bundle fails its own checks.
    """
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("out", type=Path, help="folder to hold one bundle per format mix")
    p.add_argument("--exe", type=Path, help="convert with this built executable instead")
    args = p.parse_args(argv)
    out = args.out
    out.mkdir(parents=True, exist_ok=True)
    for name, (index_fmt, big_fmt) in MIXES.items():
        with tempfile.TemporaryDirectory() as folder:
            build(Path(folder), index_fmt, big_fmt)
            options = Options(
                dataset={
                    "id": f"contract-{name}",
                    "revision": "1",
                    "title": f"Synthetic contract bundle ({name})",
                    "licence": "CC0-1.0",
                },
                calibration={"pixel_size_um": 0.322, "frame_interval_min": 5.0},
                groups=[Group("early", [1, 2]), Group("late", [46])],
                chunk_size=4,
            )
            if args.exe:
                subprocess.run(
                    [
                        str(args.exe.resolve()),
                        "convert",
                        folder,
                        str(out / name),
                        "--dataset-id",
                        options.dataset["id"],
                        "--dataset-revision",
                        "1",
                        "--title",
                        options.dataset["title"],
                        "--licence",
                        "CC0-1.0",
                        "--pixel-size-um",
                        "0.322",
                        "--frame-interval-min",
                        "5",
                        "--group",
                        "early=1-2",
                        "--group",
                        "late=46",
                        "--chunk-size",
                        "4",
                    ],
                    check=True,
                )
            else:
                convert(folder, out / name, options)
            write_expected(out / f"{name}.expected.json", expected_values(folder))
        problems = check_bundle(out / name, verify_hashes=True)
        print(f"{name}: {'ok' if not problems else problems}")
        if problems:
            return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
