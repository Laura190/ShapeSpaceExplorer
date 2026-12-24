"""Uninstall from the build environment what the executable and its build don't need (P1).

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-24 (week 6).

The executables workflow installs the whole development environment (``requirements-dev.txt``)
plus PyInstaller, and a runner's Python can bring more of its own. Packages that the executable
doesn't need should neither stop the build nor reach the executable: before this, the licence
report on the build environment failed on Windows for two packages that only the runner had
(``colorama`` and ``argcomplete``, C's week-5 log), and scikit-image's Pillow ended up in the
Linux and macOS executables (``docs/executable-licences.md``). So the workflow runs this first,
then the licence report and the build on what is left.

Kept: :data:`ROOTS` and everything they require, following each distribution's requirements
(with environment markers evaluated here, and no extras). ``sse-convert`` itself is kept, but its
requirements are not followed, since they include scikit-image, which only the tests use.
Everything else is uninstalled with pip.

Usage, from ``web/converter`` in the build environment::

    python packaging/prune_build_env.py              # list what would go
    python packaging/prune_build_env.py --uninstall  # and remove it

Without ``--uninstall`` nothing is changed, so running it in a development environment by
mistake only prints a list.
"""

from __future__ import annotations

import argparse
import subprocess
import sys
from collections.abc import Callable, Iterable
from importlib import metadata

from packaging.requirements import Requirement
from packaging.utils import canonicalize_name

#: What the executable and its build need: the packages ``src/`` imports, PyInstaller, pytest
#: (``smoke_test.py`` writes its synthetic folder with ``tests/conftest.py``, which imports it)
#: and pip, which does the uninstalling.
ROOTS = ("numpy", "h5py", "scipy", "pyinstaller", "pytest", "pip")
#: Kept, but their own requirements are not followed.
KEEP_ONLY = ("sse-convert",)


def required(dist: metadata.Distribution) -> list[str]:
    """The names a distribution requires in this environment, without extras.

    :param dist: an installed distribution.
    :returns: canonical names of its requirements whose markers hold here.
    """
    names = []
    for line in dist.requires or []:
        requirement = Requirement(line)
        if requirement.marker is None or requirement.marker.evaluate({"extra": ""}):
            names.append(canonicalize_name(requirement.name))
    return names


def closure(roots: Iterable[str], requires: Callable[[str], Iterable[str]]) -> set[str]:
    """Every name reachable from ``roots`` through ``requires``.

    :param roots: the starting names (canonical).
    :param requires: a name's requirements; names that aren't installed give nothing.
    :returns: the roots and everything they need, directly or not.
    """
    seen: set[str] = set()
    todo = list(roots)
    while todo:
        name = todo.pop()
        if name not in seen:
            seen.add(name)
            todo.extend(requires(name))
    return seen


def unneeded() -> list[str]:
    """The installed distributions that neither the executable nor its build needs.

    :returns: their canonical names, sorted.
    """
    installed = {canonicalize_name(d.metadata["Name"]): d for d in metadata.distributions()}

    def requires(name: str) -> list[str]:
        dist = installed.get(name)
        return required(dist) if dist is not None else []

    keep = closure((canonicalize_name(r) for r in ROOTS), requires)
    keep |= {canonicalize_name(k) for k in KEEP_ONLY}
    return sorted(set(installed) - keep)


def main(argv: list[str] | None = None) -> int:
    """List, and with ``--uninstall`` remove, the unneeded distributions.

    :param argv: the command line (default: ``sys.argv[1:]``).
    :returns: pip's exit code, or 0.
    """
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--uninstall", action="store_true", help="remove them (default: list)")
    args = parser.parse_args(argv)
    names = unneeded()
    print(f"not needed by the executable ({len(names)}): {', '.join(names) or 'none'}")
    if not args.uninstall or not names:
        return 0
    return subprocess.run([sys.executable, "-m", "pip", "uninstall", "--yes", *names]).returncode


if __name__ == "__main__":
    sys.exit(main())
