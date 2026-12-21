"""Fail when a file committed to git is larger than the project's limit (CI's large-file guard).

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as A, 2026-12-21 (ticket F3).

Usage, from anywhere inside the repository::

    python3 web/tools/check_file_sizes.py            # checks HEAD
    python3 web/tools/check_file_sizes.py --ref origin/master

It reads the sizes git stores for the commit (``git ls-tree -l``), not the files on disk, so
untracked and ignored files never count. Files under ``web/fixtures/`` are allowed to be larger
(ticket F6 puts test bundles there), and so are the few large files listed in ``EXEMPT_FILES``,
which were committed before the web viewer work began. Only the standard library is used.

Exit status: 0 when every file is within the limit, 1 when any is not.
"""

from __future__ import annotations

import argparse
import subprocess
import sys
from collections.abc import Iterable, Iterator
from pathlib import Path
from typing import NamedTuple

LIMIT_BYTES = 5_000_000
"""The size limit: 5 MB (5,000,000 bytes), as set in week-1 brief A."""

EXEMPT_PREFIXES = ("web/fixtures/",)
"""Folders whose files may exceed the limit."""

EXEMPT_FILES = {
    "Utilities/imreadBF/loci_tools.jar": (
        "Bio-Formats reader used by the original MATLAB tool (9.7 MB); committed long before "
        "the web viewer work."
    ),
}
"""Individual files allowed to exceed the limit, each with the reason."""


class CommittedFile(NamedTuple):
    """A file in a git commit.

    :param path: path relative to the repository root, with ``/`` separators.
    :param size: size in bytes, as stored by git.
    """

    path: str
    size: int


def committed_files(ref: str = "HEAD", repo: Path | None = None) -> Iterator[CommittedFile]:
    """List every file in a commit with its size.

    Submodule entries are skipped: they are commits, not files.

    :param ref: the commit to read, anything ``git ls-tree`` accepts.
    :param repo: a folder inside the repository; the current folder if ``None``.
    :returns: one :class:`CommittedFile` per file.
    :raises subprocess.CalledProcessError: if git fails, for example on an unknown ``ref``.
    """
    listing = subprocess.run(
        ["git", "ls-tree", "-r", "-l", "-z", "--full-tree", ref],
        cwd=repo,
        capture_output=True,
        check=True,
    ).stdout
    for record in listing.split(b"\0"):
        if not record:
            continue
        info, path = record.split(b"\t", 1)
        _mode, kind, _object, size = info.split()
        if kind == b"blob":
            yield CommittedFile(path.decode("utf-8", "surrogateescape"), int(size))


def is_exempt(path: str) -> bool:
    """Tell whether a file may exceed the limit.

    :param path: repository-relative path with ``/`` separators.
    :returns: ``True`` for files under an exempt folder or listed in :data:`EXEMPT_FILES`.
    """
    return path.startswith(EXEMPT_PREFIXES) or path in EXEMPT_FILES


def oversized_files(
    files: Iterable[CommittedFile], limit: int = LIMIT_BYTES
) -> list[CommittedFile]:
    """Pick out the files that break the limit, largest first.

    :param files: the files to check.
    :param limit: the largest allowed size in bytes.
    :returns: files larger than ``limit`` that are not exempt.
    """
    too_big = [f for f in files if f.size > limit and not is_exempt(f.path)]
    return sorted(too_big, key=lambda f: f.size, reverse=True)


def main(argv: list[str] | None = None) -> int:
    """Run the check and print the result.

    :param argv: command-line arguments without the program name; ``sys.argv[1:]`` if ``None``.
    :returns: the exit status, 0 or 1.
    """
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--ref", default="HEAD", help="commit to check (default: HEAD)")
    parser.add_argument(
        "--limit-bytes", type=int, default=LIMIT_BYTES, help=f"size limit (default: {LIMIT_BYTES})"
    )
    args = parser.parse_args(argv)

    files = list(committed_files(args.ref))
    too_big = oversized_files(files, args.limit_bytes)
    print(f"Checked {len(files)} committed files against a limit of {args.limit_bytes:,} bytes.")
    for path, reason in EXEMPT_FILES.items():
        print(f"Exempt: {path} ({reason})")
    if not too_big:
        print("No file is over the limit.")
        return 0
    print(f"\n{len(too_big)} file(s) over the limit:")
    for f in too_big:
        print(f"  {f.size:>12,}  {f.path}")
    print(
        "\nKeep data out of git: bundles and .mat files belong in the team data folder. Small test "
        "bundles go in web/fixtures/."
    )
    return 1


if __name__ == "__main__":
    sys.exit(main())
