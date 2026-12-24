"""Check that the MATLAB functions copied into the validation scripts match their sources.

``export_golden.m`` (and, for four functions, ``average_selection.m``) contains copies of
ShapeSpaceExplorer functions so that it runs without the repository on the MATLAB path. Each
copy may differ from its source only by an added first comment line naming the source, an
added ``end`` closing the function, and removed progress-bar lines. This script removes those
allowed differences and compares the rest line by line, so a copy cannot drift unnoticed.

Run from the repository root::

    python3 web/validation/matlab/check_copied_functions.py

It prints ``IDENTICAL`` or the differing lines for each function, and exits with
status 1 if any copy differs.

:Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer A, 2026-12-21.
:Ticket: F5 (issue #7).
:Updated: 2026-12-24 by Claude (Opus 5.5, ``claude-opus-5-5``), working as A (ticket U2):
    also checks the four functions copied into ``average_selection.m``.
"""

from __future__ import annotations

import difflib
import re
import sys
from pathlib import Path
from typing import NamedTuple

REPO_ROOT = Path(__file__).resolve().parents[3]
GOLDEN_SCRIPT = REPO_ROOT / "web" / "validation" / "matlab" / "export_golden.m"
SELECTION_SCRIPT = REPO_ROOT / "web" / "validation" / "matlab" / "average_selection.m"
#: The functions ``average_selection.m`` copies (U2's client check).
SELECTION_FUNCTIONS = ("shapemean", "BAM", "getCenterCoordinate", "getScoreFrom")

#: Comment lines added to the copies (source references), which the comparison ignores.
ADDED_COMMENT = re.compile(
    r"\s*% (From |InteractiveShapeSlicer\.m lines 366|\(progress bar\)|it assigns every)"
)
#: Lines removed from calculateGravityTrackFrom on purpose (the waitbar progress bar).
REMOVED_FROM_SOURCE = re.compile(
    r"\s*(h=waitbar|msg =\['prepare shape track|waitbar\(i/N|close\(h\);)"
)


class CopiedFunction(NamedTuple):
    """Where a function copied into ``export_golden.m`` comes from.

    :param name: Function name, as declared in both files.
    :param source: Source file, relative to the repository root.
    :param first_line: First line of the function in the source (1-based).
    :param last_line: Last line of the function in the source (1-based, inclusive).
    """

    name: str
    source: str
    first_line: int
    last_line: int


COPIED_FUNCTIONS = [
    CopiedFunction("shapemean", "4-Shape_Averaging/shapemean.m", 1, 33),
    CopiedFunction("BAM", "4-Shape_Averaging/shapemean.m", 36, 49),
    CopiedFunction("getCenterCoordinate", "4-Shape_Averaging/SpaceSlicer.m", 195, 211),
    CopiedFunction("getScoreFrom", "4-Shape_Averaging/InteractiveShapeSlicer.m", 236, 245),
    CopiedFunction("slicey_magoo", "4-Shape_Averaging/SpaceSlicer.m", 457, 499),
    CopiedFunction("compSliceGrouping", "4-Shape_Averaging/SpaceSlicer.m", 501, 514),
    CopiedFunction("calculateAllHistos", "4-Shape_Averaging/SpaceSlicer.m", 431, 452),
    CopiedFunction("calculateGravityTrackFrom", "3-ShapeFeatures/CellTrackViewer.m", 151, 170),
    CopiedFunction("getIndicesForGroup", "Utilities/getIndicesForGroup.m", 2, 6),
    CopiedFunction("getStackIndices", "Utilities/getIndicesForGroup.m", 8, 19),
    CopiedFunction("getAllIndicesFor", "Utilities/getIndicesForGroup.m", 22, 28),
]


def strip_trailing_blank_lines(lines: list[str]) -> list[str]:
    """Return ``lines`` without trailing whitespace on each line or blank lines at the end.

    :param lines: Lines of MATLAB code.
    :returns: The cleaned lines.
    """
    cleaned = [line.rstrip() for line in lines]
    while cleaned and not cleaned[-1]:
        cleaned.pop()
    return cleaned


def copy_in_golden_script(script_lines: list[str], name: str) -> list[str]:
    """Extract one copied function from ``export_golden.m``, minus its added comment lines.

    The function runs from its ``function`` line to the line before the next
    top-level ``function`` line (or the end of the file).

    :param script_lines: All lines of ``export_golden.m``.
    :param name: Name of the copied function.
    :returns: The function's lines, without the added source-reference comments.
    :raises ValueError: If the function is not in the script.
    """
    declaration = re.compile(rf"\s*function\b.*\b{re.escape(name)}\s*\(")
    start = next((i for i, line in enumerate(script_lines) if declaration.match(line)), None)
    if start is None:
        raise ValueError(f"function {name} not found in {GOLDEN_SCRIPT.name}")
    end = next(
        (i for i in range(start + 1, len(script_lines)) if script_lines[i].startswith("function")),
        len(script_lines),
    )
    body = [line for line in script_lines[start:end] if not ADDED_COMMENT.match(line)]
    return strip_trailing_blank_lines(body)


def source_lines(copied: CopiedFunction) -> list[str]:
    """Read the source lines of a copied function, minus the lines removed on purpose.

    :param copied: Where the function comes from.
    :returns: The source lines, without the progress-bar lines the copy leaves out.
    """
    lines = (REPO_ROOT / copied.source).read_text(encoding="utf-8").splitlines()
    selected = lines[copied.first_line - 1 : copied.last_line]
    return strip_trailing_blank_lines(
        [line for line in selected if not REMOVED_FROM_SOURCE.match(line)]
    )


def differences(copied: CopiedFunction, script_lines: list[str]) -> list[str]:
    """List the lines that differ between a copy and its source, ignoring an added ``end``.

    :param copied: Where the function comes from.
    :param script_lines: All lines of ``export_golden.m``.
    :returns: Unified-diff lines (``-`` source, ``+`` copy); empty if they match.
    """
    original = source_lines(copied)
    copy = copy_in_golden_script(script_lines, copied.name)
    diff = _diff(original, copy)
    if diff and copy and copy[-1].strip() == "end":
        without_added_end = _diff(original, strip_trailing_blank_lines(copy[:-1]))
        if not without_added_end:
            return []
    return diff


def _diff(original: list[str], copy: list[str]) -> list[str]:
    """Unified-diff lines between two line lists, without headers or context.

    :param original: Source lines.
    :param copy: Copied lines.
    :returns: The ``-`` and ``+`` lines; empty if the lists are equal.
    """
    diff = difflib.unified_diff(original, copy, lineterm="", n=0)
    return [line for line in diff if not line.startswith(("---", "+++", "@@"))]


def main() -> int:
    """Compare every copied function with its source and print the result.

    :returns: Exit status: 0 if all copies match, 1 otherwise.
    """
    failed = 0
    for script, names in ((GOLDEN_SCRIPT, None), (SELECTION_SCRIPT, SELECTION_FUNCTIONS)):
        script_lines = script.read_text(encoding="utf-8").splitlines()
        print(f"{script.name}:")
        for copied in COPIED_FUNCTIONS:
            if names is not None and copied.name not in names:
                continue
            diff = differences(copied, script_lines)
            status = "IDENTICAL" if not diff else f"{len(diff)} differing lines"
            where = f"{copied.source}:{copied.first_line}-{copied.last_line}"
            print(f"  {copied.name} ({where}): {status}")
            for line in diff:
                print(f"    {line}")
            failed += bool(diff)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
