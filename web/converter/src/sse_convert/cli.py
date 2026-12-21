"""Command line: ``sse-convert``.

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-21 (tickets C1,
C2).

``inspect`` describes an analysis folder; ``model`` builds the shape-to-stack/track/frame
mapping and checks the files agree. Conversion to a bundle arrives with C3.
"""

from __future__ import annotations

import argparse
import json
import logging
import sys
from pathlib import Path

from . import __version__
from .inspection import inspect_folder, peak_rss_mb, print_report, write_json
from .model import EXPERIMENT1_GROUPS, Group, ModelError, build_model


def _run_model(args: argparse.Namespace) -> int:
    # Our own handler, not logging.basicConfig: basicConfig does nothing when the root logger
    # already has a handler (as under pytest or when embedded), and the log is part of the output.
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(logging.Formatter("%(levelname)s %(message)s"))
    logger = logging.getLogger("sse_convert")
    logger.addHandler(handler)
    logger.setLevel(logging.INFO)
    try:
        return _run_model_logged(args)
    finally:
        logger.removeHandler(handler)


def _run_model_logged(args: argparse.Namespace) -> int:
    groups = [Group.parse(spec) for spec in args.group]
    if args.experiment1_groups:
        groups += list(EXPERIMENT1_GROUPS)
    try:
        model = build_model(
            args.folder, check_contours=not args.skip_contours, check_med=not args.skip_med
        )
    except ModelError as exc:
        print(f"ERROR {exc}")
        return 1

    summary = {
        "shapes": model.n_shapes,
        "BigCellDataStruct entries": model.n_entries,
        "dropped empty entries": len(model.dropped),
        **model.notes,
        "checks": model.checks,
        "group counts": model.group_counts(groups),
        "peak memory (MB)": None if (mb := peak_rss_mb()) is None else round(mb),
    }
    print("\n== Model")
    for key, value in summary.items():
        if key == "checks":
            for name, ok in value.items():
                print(f"  [{'ok' if ok else 'FAIL'}] {name}")
        elif key == "group counts":
            for name, count in value.items():
                print(f"  group {name:<45} {count:,}")
        else:
            print(f"  {key:<70} {value if not isinstance(value, int) else f'{value:,}'}")
    if args.json:
        summary["dropped"] = [{"entry": e.index + 1, "stack": e.stack} for e in model.dropped]
        Path(args.json).write_text(json.dumps(summary, indent=2) + "\n")
    return 0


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

    m = sub.add_parser("model", help="map shapes to stacks, tracks and frames, and check the files")
    m.add_argument("folder", help="analysis folder with CellShapeData_slim.mat and friends")
    m.add_argument(
        "--group",
        action="append",
        default=[],
        metavar="NAME=RANGES",
        help="a group of stacks, for example siKif1C=1-45 (repeatable)",
    )
    m.add_argument(
        "--experiment1-groups",
        action="store_true",
        help="add Experiment 1's groups: siKif1C=1-45, siControl=46-88",
    )
    m.add_argument(
        "--skip-contours", action="store_true", help="do not check Contours against BigCellArray"
    )
    m.add_argument(
        "--skip-med", action="store_true", help="do not compare CellShapeData_med.mat with _slim"
    )
    m.add_argument("--json", metavar="FILE", help="also write the summary as JSON")

    args = parser.parse_args(argv)
    if args.command == "inspect":
        report = inspect_folder(
            args.folder, compare_med=not args.skip_med, classify_morph=not args.skip_morph
        )
        print_report(report)
        if args.json:
            write_json(report, args.json)
        return 0 if report.ok else 1
    if args.command == "model":
        return _run_model(args)
    return 2


if __name__ == "__main__":
    sys.exit(main())
