"""Write the synthetic analysis folder, with a ``groups.mat``, for CI's installed-command check.

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-23 (week 4, P1
groundwork).

CI installs the converter with pipx, in an environment of its own, and runs the installed
``sse-convert`` on this folder. The folder is ``conftest.py``'s, in its all-v7.3 mix (like
Experiment 1). The ``groups.mat`` is laid out as MATLAB's group set-up saves it. Run from
``web/converter`` with the development environment (it needs h5py, scipy and pytest)::

    python tests/make_synthetic_folder.py "$RUNNER_TEMP/analysis"
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))  # conftest, matwriter

from conftest import build
from matwriter import Cell, write


def main(argv: list[str] | None = None) -> int:
    """Write the folder.

    :param argv: arguments (default ``sys.argv[1:]``): the folder to create.
    :returns: 0.
    """
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("folder", type=Path, help="folder to create (must not exist)")
    folder = p.parse_args(argv).folder
    folder.mkdir(parents=True)
    build(folder, "7.3", "7.3")
    groups = [("early", [1.0, 2.0]), ("late", [46.0])]
    write(
        folder / "groups.mat",
        {
            "groups": Cell(
                [
                    {"name": Cell([name], shape=(1, 1)), "tracks": np.array(stacks)[:, None]}
                    for name, stacks in groups
                ]
            )
        },
        "7.3",
    )
    print(f"wrote {folder}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
