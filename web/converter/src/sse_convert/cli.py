"""Command line: ``sse-convert``.

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-21 (ticket C1).

Only ``inspect`` exists so far; conversion arrives with C3.
"""

from __future__ import annotations

import argparse
import sys

from . import __version__
from .inspection import inspect_folder, print_report, write_json


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="sse-convert", description=__doc__.splitlines()[0])
    parser.add_argument("--version", action="version", version=f"%(prog)s {__version__}")
    sub = parser.add_subparsers(dest="command", required=True)

    p = sub.add_parser("inspect", help="describe an analysis folder and check its consistency")
    p.add_argument("folder", help="analysis folder with CellShapeData_slim.mat and friends")
    p.add_argument("--json", metavar="FILE", help="also write the report as JSON")
    p.add_argument(
        "--skip-med",
        action="store_true",
        help="do not compare CellShapeData_med.mat with _slim (slow on large data)",
    )
    p.add_argument(
        "--skip-morph", action="store_true", help="do not classify every Morphframe element"
    )

    args = parser.parse_args(argv)
    if args.command == "inspect":
        report = inspect_folder(
            args.folder, compare_med=not args.skip_med, classify_morph=not args.skip_morph
        )
        print_report(report)
        if args.json:
            write_json(report, args.json)
        return 0 if report.ok else 1
    return 2


if __name__ == "__main__":
    sys.exit(main())
