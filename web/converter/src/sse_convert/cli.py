"""Command line: ``sse-convert``.

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-21 (tickets C1,
C2).

``inspect`` describes an analysis folder; ``model`` builds the shape-to-stack/track/frame
mapping and checks the files agree; ``convert`` writes a bundle and ``check`` re-runs a bundle's
cross-file checks (C3, updated 2026-12-22). ``--version`` names the commit too (P1
versioning, 2026-12-23).
"""

from __future__ import annotations

import argparse
import errno
import json
import logging
import sys
from collections.abc import Callable
from pathlib import Path

from .buildinfo import build_info
from .bundle import BundleError, check_bundle, check_groups
from .groupsfile import GROUPS_FILE, read_groups_mat
from .inspection import (
    FolderError,
    check_analysis_folder,
    inspect_folder,
    peak_rss_mb,
    print_report,
    write_json,
)
from .model import EXPERIMENT1_GROUPS, Group, ModelError, build_model
from .writer import LAYERS, ConvertError, Options, convert


def _logged(run: Callable[[argparse.Namespace], int], args: argparse.Namespace) -> int:
    """Run a command with the package log printed to stdout.

    Our own handler, not ``logging.basicConfig``: basicConfig does nothing when the root logger
    already has a handler (as under pytest or when embedded), and the log is part of the output.

    :param run: the command.
    :param args: its parsed arguments.
    :returns: the command's exit code.
    """
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(logging.Formatter("%(levelname)s %(message)s"))
    logger = logging.getLogger("sse_convert")
    logger.addHandler(handler)
    logger.setLevel(logging.INFO)
    try:
        return run(args)
    finally:
        logger.removeHandler(handler)


def _groups(args: argparse.Namespace) -> list[Group]:
    """The groups from ``--groups-mat``, ``--group`` and ``--experiment1-groups``, in that order.

    Updated 2026-12-23 by Claude (Opus 5.5, ``claude-opus-5-5``) as C (week 4): ``--groups-mat``.

    :param args: parsed arguments.
    :returns: the groups, in the order given.
    :raises sse_convert.groupsfile.GroupsFileError: if the ``groups.mat`` cannot be used.
    :raises ValueError: if the groups together repeat a name or share a stack.
    """
    groups = []
    if args.groups_mat is not None:
        groups += read_groups_mat(args.groups_mat or Path(args.folder) / GROUPS_FILE)
    groups += [Group.parse(spec) for spec in args.group]
    if args.experiment1_groups:
        groups += list(EXPERIMENT1_GROUPS)
    # The combined groups are checked here, for `model` as well as `convert` (Copilot's review
    # of #71: `model` keyed its counts by name, so a repeated name silently replaced a count).
    problems = check_groups([{"name": g.name, "stacks": g.stacks} for g in groups])
    if problems:
        more = f"; and {len(problems) - 3} more" if len(problems) > 3 else ""
        raise ValueError("the groups conflict: " + "; ".join(problems[:3]) + more)
    return groups


def _run_convert(args: argparse.Namespace) -> int:
    """``sse-convert convert``: write a bundle.

    :param args: parsed arguments.
    :returns: 0 on success, 1 when the input or options are refused.
    """
    source = {
        k: v
        for k, v in (("doi", args.doi), ("url", args.source_url), ("citation", args.citation))
        if v
    }
    dataset = {
        "id": args.dataset_id,
        "revision": args.dataset_revision,
        "title": args.title,
        "licence": args.licence,
        **({"description": args.description} if args.description else {}),
        **({"source": source} if source else {}),
    }
    calibration = {
        k: v
        for k, v in (
            ("pixel_size_um", args.pixel_size_um),
            ("frame_interval_min", args.frame_interval_min),
            ("image_size_px", args.image_size_px),
        )
        if v is not None
    }
    try:
        # The folder first: a wrong folder must not be reported as a missing groups.mat in it
        # (A's review of #72).
        check_analysis_folder(args.folder)
        options = Options(
            dataset=dataset,
            calibration=calibration,
            groups=_groups(args),
            groups_mat=None
            if args.groups_mat is None
            else Path(args.groups_mat or GROUPS_FILE).name,
            layers=[s.strip() for s in args.layers.split(",") if s.strip()],
            chunk_size=args.chunk_size,
            check_contours=not args.skip_contours,
            check_med=not args.skip_med,
            subset_tracks=None if args.subset_tracks is None else read_ids(args.subset_tracks),
        )
        convert(args.folder, args.out, options)
    except (ConvertError, BundleError, ModelError, ValueError) as exc:
        print(f"ERROR {exc}")
        return 1
    return 0


def read_ids(path: str) -> list[int]:
    """Read track ids from a text file: integers separated by spaces, commas or new lines.

    Added 2026-12-22 by Claude (Opus 5.5, ``claude-opus-5-5``) as C (ticket F6), for
    ``convert --subset-tracks``. Text after ``#`` on a line is a comment.

    :param path: the file.
    :returns: the ids, in file order.
    :raises ValueError: if a word is not a non-negative integer.
    """
    ids = []
    for line in Path(path).read_text(encoding="utf-8").splitlines():
        for word in line.split("#", 1)[0].replace(",", " ").split():
            if not word.isdigit():
                raise ValueError(f"{path}: {word!r} is not a track id")
            ids.append(int(word))
    return ids


def _run_check(args: argparse.Namespace) -> int:
    """``sse-convert check``: the §11 checks on a finished bundle.

    :param args: parsed arguments.
    :returns: 0 if the bundle passes, 1 if not.
    """
    try:
        problems = check_bundle(Path(args.bundle), verify_hashes=not args.no_hashes)
    except (OSError, ValueError, KeyError) as exc:
        print(f"ERROR cannot read the bundle: {exc}")
        return 1
    for problem in problems:
        print(f"FAIL {problem}")
    if not problems:
        print(f"ok   {args.bundle} passes every check" + (" (hashes not checked)" * args.no_hashes))
    return 1 if problems else 0


def _run_model(args: argparse.Namespace) -> int:
    """``sse-convert model``: build the mapping and print a summary.

    :param args: parsed arguments.
    :returns: 0 on success, 1 when the files do not fit together.
    """
    try:
        check_analysis_folder(args.folder)
        groups = _groups(args)
        model = build_model(
            args.folder, check_contours=not args.skip_contours, check_med=not args.skip_med
        )
    except (ModelError, ValueError) as exc:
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


def _add_group_options(parser: argparse.ArgumentParser) -> None:
    """``--groups-mat``, ``--group`` and ``--experiment1-groups``, shared by two commands.

    :param parser: the ``model`` or ``convert`` parser.
    """
    parser.add_argument(
        "--groups-mat",
        nargs="?",
        const="",
        metavar="FILE",
        help=f"read the groups from MATLAB's {GROUPS_FILE}; without FILE, the one in the "
        "analysis folder. Put it after the folders, or write --groups-mat=FILE",
    )
    parser.add_argument(
        "--group",
        action="append",
        default=[],
        metavar="NAME=RANGES",
        help="a group of stacks, for example siKif1C=1-45 (repeatable)",
    )
    parser.add_argument(
        "--experiment1-groups",
        action="store_true",
        help="add Experiment 1's groups: siKif1C=1-45, siControl=46-88",
    )


def describe_os_error(exc: OSError) -> str:
    """Say in plain words what a refused file operation means for the user.

    Added 2026-12-23 by Claude (Opus 5.5, ``claude-opus-5-5``) as C (week 4, P1 groundwork).

    :param exc: the error, as raised by the system (or by h5py, which keeps ``errno``).
    :returns: one sentence, naming the file when the error does.
    """
    where = f" ({exc.filename})" if exc.filename else ""
    if exc.errno in (errno.ENOSPC, getattr(errno, "EDQUOT", errno.ENOSPC)):
        return f"the disk is full{where}. Free some space, or write to another disk, and run again"
    if exc.errno in (errno.EACCES, errno.EPERM):
        return (
            f"permission denied{where}. Choose an output folder you can write to, and check "
            "that you can read the analysis folder"
        )
    if exc.errno == errno.EROFS:
        return f"the disk is read-only{where}. Choose an output folder on another disk"
    if exc.errno == errno.ENOENT:
        return f"no such file or folder{where}"
    return str(exc)


def main(argv: list[str] | None = None) -> int:
    """Run ``sse-convert``.

    Updated 2026-12-23 by Claude (Opus 5.5, ``claude-opus-5-5``) as C (week 4, P1 groundwork):
    a refused file operation and Ctrl-C give one line, not a traceback. Other errors are bugs
    and keep their traceback, so that they can be reported.

    :param argv: the arguments, without the program name; ``sys.argv[1:]`` by default.
    :returns: the exit code: 0 success, 1 refused or failed, 2 bad usage, 130 stopped.
    """
    # A Windows console's code page cannot show every character (a group name in another
    # script, or an emoji): show a stand-in rather than fail (A's review of #72).
    reconfigure = getattr(sys.stdout, "reconfigure", None)
    if reconfigure is not None:
        reconfigure(errors="backslashreplace")
    try:
        return _main(argv)
    except KeyboardInterrupt:
        print("Stopped.")
        return 130
    except OSError as exc:
        print(f"ERROR {describe_os_error(exc)}")
        return 1


class _VersionAction(argparse.Action):
    """Print :meth:`BuildInfo.describe` on one line and exit.

    argparse's own ``version`` action wraps the text at the terminal's width, which splits the
    line a bug report should quote whole. The commit and Python tell apart two builds with the
    same version (P1 versioning). Added 2026-12-23 by Claude (Opus 5.5, ``claude-opus-5-5``) as C.
    """

    def __call__(self, parser, namespace, values, option_string=None):
        print(build_info().describe())
        parser.exit()


def _main(argv: list[str] | None) -> int:
    parser = argparse.ArgumentParser(prog="sse-convert", description=__doc__.splitlines()[0])
    parser.add_argument(
        "--version", action=_VersionAction, nargs=0, help="show the version and commit, and exit"
    )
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
    _add_group_options(m)
    m.add_argument(
        "--skip-contours", action="store_true", help="do not check Contours against BigCellArray"
    )
    m.add_argument(
        "--skip-med", action="store_true", help="do not compare CellShapeData_med.mat with _slim"
    )
    m.add_argument("--json", metavar="FILE", help="also write the summary as JSON")

    c = sub.add_parser("convert", help="write a bundle for the web viewer")
    c.add_argument("folder", help="analysis folder with CellShapeData_slim.mat and friends")
    c.add_argument("out", help="bundle folder to create, or a bundle to replace")
    d = c.add_argument_group("dataset (manifest 'dataset'; required)")
    d.add_argument("--dataset-id", required=True, help="for example sse-experiment-1")
    d.add_argument("--dataset-revision", required=True, help="the data's own version, e.g. 1")
    d.add_argument("--title", required=True)
    d.add_argument("--licence", required=True, help="SPDX id, for example CC-BY-4.0")
    d.add_argument("--description")
    d.add_argument("--doi", help="for example 10.5281/zenodo.14999396")
    d.add_argument("--source-url")
    d.add_argument("--citation")
    k = c.add_argument_group("calibration (optional; never guessed)")
    k.add_argument("--pixel-size-um", type=float, metavar="P")
    k.add_argument("--frame-interval-min", type=float, metavar="T")
    k.add_argument("--image-size-px", type=int, nargs=2, metavar=("W", "H"))
    _add_group_options(c)
    c.add_argument(
        "--layers",
        default=",".join(LAYERS),
        help=f"comma-separated layers to write (development); default {','.join(LAYERS)}",
    )
    c.add_argument("--chunk-size", type=int, default=1024, help="shapes per outline chunk")
    c.add_argument(
        "--skip-contours", action="store_true", help="do not check Contours against BigCellArray"
    )
    c.add_argument(
        "--skip-med", action="store_true", help="do not compare CellShapeData_med.mat with _slim"
    )
    c.add_argument(
        "--subset-tracks",
        metavar="FILE",
        help="write only the tracks listed in FILE (0-based track ids) and their shapes",
    )

    k = sub.add_parser("check", help="run BUNDLE_FORMAT's section 11 checks on a bundle")
    k.add_argument("bundle", help="bundle folder (with manifest.json)")
    k.add_argument("--no-hashes", action="store_true", help="skip recomputing sha256")

    try:
        args = parser.parse_args(argv)
    except SystemExit:
        given = list(sys.argv[1:] if argv is None else argv)
        # The note only when --groups-mat took a folder as its FILE (A's reviews of #71); when it
        # is last, or took a file, the error is about something else.
        at = given.index("--groups-mat") if "--groups-mat" in given else -1
        if 0 <= at < len(given) - 1 and Path(given[at + 1]).is_dir():
            print(
                "note: put --groups-mat after the folders, or write --groups-mat=FILE",
                file=sys.stderr,
            )
        raise
    if args.command == "check":
        return _run_check(args)
    if args.command == "inspect":
        try:
            report = inspect_folder(
                args.folder, compare_med=not args.skip_med, classify_morph=not args.skip_morph
            )
        except FolderError as exc:
            print(f"ERROR {exc}")
            return 1
        print_report(report)
        if args.json:
            write_json(report, args.json)
        return 0 if report.ok else 1
    if args.command == "model":
        return _logged(_run_model, args)
    if args.command == "convert":
        return _logged(_run_convert, args)
    return 2


if __name__ == "__main__":
    sys.exit(main())
