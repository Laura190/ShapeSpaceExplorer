"""Bundle writer (ticket C3): an analysis folder in, a format-1 bundle out.

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-22 (ticket C3).
Updated 2026-12-23 by Claude (Opus 5.5, ``claude-opus-5-5``) as C (ticket F6):
``Options.subset_tracks`` writes only some whole tracks, for the fixture bundle.
Updated 2026-12-23 by Claude (Opus 5.5, ``claude-opus-5-5``) as C (week 5, P1 versioning): the
manifest's ``converter`` records the commit too, when known (:mod:`sse_convert.buildinfo`).

The format is ``web/schema/BUNDLE_FORMAT.md``. Layers are written in this order: points,
features, groups, shapes, tracks. Then the §11 checks run (:func:`sse_convert.bundle.check_bundle`)
on the files and the manifest about to be written, and only if they pass is the manifest
written.

Writing is done in ``<out>.tmp`` beside the output folder, which is then swapped in by renames,
so other people reading ``<out>`` (the team reads the shared bundles folder all week) never see a
half-written bundle. ``<out>`` is replaced only if it is already a bundle or an empty folder.

Besides the §11 checks, the writer refuses data the format cannot hold faithfully: non-finite
scores, ``point(i).SCORE`` differing from ``set.SCORE`` (§5), a track of 65,536 frames or more
(§5), contours that are not whole numbers or do not fit Int16, a frame of 65,536 points or more
(§7.2), overlapping groups (§9), and stack labels outside UInt16.

Memory: the largest item is the outline table as Float32, N x 512 x 2 (155 MB for Experiment
3's 37,818 shapes), held so that chunks can be cut in Hilbert order; every file is written in
one pass and hashed as it is written.
"""

from __future__ import annotations

import glob
import logging
import os
import re
import shutil
import time
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import numpy as np

from .buildinfo import build_info
from .bundle import (
    FORMAT,
    FORMAT_VERSION,
    BundleError,
    FileWriter,
    check_bundle,
    check_groups,
    read_manifest,
    record_bytes,
    write_manifest,
)
from .hilbert import hilbert_order
from .inspection import check_analysis_folder, peak_rss_mb
from .model import Group, Model, build_model
from .poly2mask import track_centres
from .readers import (
    CELL_ARRAY_FILE,
    MED_SHAPE_FILE,
    MORPH_FILE,
    OUTLINE_POINTS,
    SHAPE_FILE,
    TRACK_FILE,
    CellArrayData,
    MorphData,
    ShapeData,
)

log = logging.getLogger(__name__)

#: Every layer, in the order they are written. ``points`` is always written.
LAYERS = ("points", "features", "groups", "shapes", "tracks")

#: Kind, unit and optional period of each known ``Morphframe`` feature (§8). Units come from
#: ``3-ShapeFeatures/Morph_Props.m``; see ``web/schema/SOURCE_FIELDS.md``.
FEATURE_KINDS: dict[str, tuple[str, str, float | None]] = {
    **{name: ("area", "px^2", None) for name in ("Area", "ConvexArea", "FilledArea")},
    **{
        name: ("length", "px", None)
        for name in (
            "MajorAxisLength",
            "MinorAxisLength",
            "EquivDiameter",
            "Perimeter",
            "Dist_max",
            "Dist_min",
        )
    },
    "Orientation": ("angle", "deg", 180.0),
    **{
        name: ("ratio", "", None)
        for name in (
            "Eccentricity",
            "Solidity",
            "Extent",
            "Circularity",
            "Dist_ratio",
            "Symmetry",
            "Irregularity",
            "Irregularity2",
        )
    },
    "EulerNumber": ("count", "", None),
}

#: ``Morphframe`` fields that are deliberately not features: dropped by the client
#: (PerimeterOld, Centroid, BoundingBox) or not scalar (images, pixel lists, hulls).
NOT_FEATURES = frozenset(
    {
        "PerimeterOld",
        "Centroid",
        "BoundingBox",
        "SubarrayIdx",
        "ConvexHull",
        "ConvexImage",
        "Image",
        "FilledImage",
        "Extrema",
        "PixelIdxList",
        "PixelList",
    }
)

DATASET_ID = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")
MARKER = ".sse-convert-incomplete"

#: Raw track blocks hold whole tracks: a new block starts at 100 tracks or 1 MB (§7.2).
BLOCK_TRACKS = 100
BLOCK_BYTES = 1 << 20

U16_LIMIT = 1 << 16


class ConvertError(ValueError):
    """The input cannot be converted faithfully, or the options are wrong."""


@dataclass
class Options:
    """Everything a conversion needs besides the input and output folders.

    :param dataset: the manifest's ``dataset`` object: ``id``, ``revision``, ``title`` and
        ``licence`` are required; ``description`` and ``source`` (``doi``, ``url``,
        ``citation``) are optional.
    :param calibration: the manifest's ``calibration``: any of ``pixel_size_um``,
        ``frame_interval_min`` and ``image_size_px``. Empty means no calibration is written.
    :param groups: named groups of stacks; written to ``groups.json`` when not empty.
    :param layers: the layers to write. ``points`` is always included.
    :param chunk_size: shapes per outline chunk, 1 to 65,535.
    :param check_contours: check ``BigCellDataStruct`` contours against ``BigCellArray`` (C2).
    :param check_med: check ``CellShapeData_med.mat`` against ``_slim`` when it exists (C2).
    :param created: the manifest's ``created`` time; defaults to now (UTC).
    :param subset_tracks: write only these tracks (0-based ``BigCellDataStruct`` entries, the
        ids of ``tracks/index.json``) and their shapes, for a small bundle such as F6's
        fixture; ``None`` writes everything. Recorded in ``converter.options``. Added
        2026-12-22 by Claude (Opus 5.5, ``claude-opus-5-5``) as C (ticket F6).
    :param groups_mat: the name of the MATLAB ``groups.mat`` the groups were read from, if any;
        recorded in ``converter.options`` (the name only, not the path). Added 2026-12-23 by
        Claude (Opus 5.5, ``claude-opus-5-5``) as C (week 4, ``--groups-mat``).
    """

    dataset: dict[str, Any]
    calibration: dict[str, Any] = field(default_factory=dict)
    groups: list[Group] = field(default_factory=list)
    layers: Iterable[str] = LAYERS
    chunk_size: int = 1024
    check_contours: bool = True
    check_med: bool = True
    created: str | None = None
    subset_tracks: list[int] | None = None
    groups_mat: str | None = None

    def validate(self) -> None:
        """Check the options before any work starts.

        :raises ConvertError: naming the first problem.
        """
        unknown = set(self.layers) - set(LAYERS)
        if unknown:
            raise ConvertError(f"unknown layers {sorted(unknown)}; choose from {list(LAYERS)}")
        for key in ("id", "revision", "title", "licence"):
            if not str(self.dataset.get(key) or "").strip():
                raise ConvertError(f"dataset {key} is required")
        if not DATASET_ID.fullmatch(self.dataset["id"]):
            raise ConvertError(
                f"dataset id {self.dataset['id']!r}: use lowercase letters, digits and '-'"
            )
        if not 1 <= self.chunk_size < U16_LIMIT:
            raise ConvertError(f"chunk size {self.chunk_size}: must be 1 to 65,535")
        # Names are compared without surrounding spaces, as the viewer does (U6).
        names = [g.name.strip() for g in self.groups]
        if not all(names):
            raise ConvertError("a group has an empty name")
        repeated = sorted({n for n in names if names.count(n) > 1})
        if repeated:
            raise ConvertError(f"group names repeat: {', '.join(map(repr, repeated))}")
        overlap = check_groups([{"name": g.name, "stacks": g.stacks} for g in self.groups])
        if overlap:
            raise ConvertError("groups overlap: " + "; ".join(overlap))


class _Stage:
    """Log the start, duration and peak memory of a step.

    :param name: the step, for the log.
    """

    def __init__(self, name: str):
        self.name = name

    def __enter__(self) -> _Stage:
        log.info("%s ...", self.name)
        self.t0 = time.perf_counter()
        return self

    def __exit__(self, *exc: object) -> None:
        mb = peak_rss_mb()
        log.info(
            "%s done in %.1f s (peak memory %s MB)",
            self.name,
            time.perf_counter() - self.t0,
            "?" if mb is None else round(mb),
        )


def convert(folder: str | Path, out: str | Path, options: Options) -> dict[str, Any]:
    """Convert an analysis folder into a bundle.

    :param folder: the analysis folder (``CellShapeData_slim.mat``, ``BigCellDataStruct.mat``,
        ``Bigcellarrayandindex.mat``, ``Morphframe.mat``).
    :param out: the bundle folder to create or replace.
    :param options: the conversion options.
    :returns: the manifest written.
    :raises ConvertError: if the options are wrong, the output folder is not safe to replace,
        or the data cannot be stored faithfully.
    :raises sse_convert.model.ModelError: if the input files do not fit together.
    """
    options.validate()
    folder, out = Path(folder), Path(out)
    check_analysis_folder(folder)
    layers = {"points", *options.layers}
    tmp = _prepare_tmp(out)

    # A run that stops before the swap removes its own <out>.tmp (also on Ctrl-C, and when
    # the disk is full, which frees the space again). Added 2026-12-23 by Claude (Opus 5.5,
    # ``claude-opus-5-5``) as C (week 4, P1 groundwork); it used to stay until the next run.
    try:
        t0 = time.perf_counter()
        with _Stage("model"):
            full = build_model(
                folder, check_contours=options.check_contours, check_med=options.check_med
            )
            if options.subset_tracks is None:
                model, keep = full, None
            else:
                model, keep = full.subset(options.subset_tracks)
                log.info(
                    "subset: %d of %d tracks, %d of %d shapes",
                    len(model.tracks),
                    len(full.tracks),
                    model.n_shapes,
                    full.n_shapes,
                )
        files = FileWriter(tmp)
        manifest_layers: dict[str, Any] = {}
        counts: dict[str, int] = {"shapes": model.n_shapes}

        with _Stage("points"):
            score, points = _write_points(folder, model, files, keep)
            counts["stacks"] = int(np.unique(model.stack).size)
            manifest_layers["points"] = {"score_dims": int(score.shape[1]), "files": points}

        skipped_fields: list[str] = []
        if "features" in layers:
            with _Stage("features"):
                items, skipped_fields = _write_features(folder, files, keep)
                manifest_layers["features"] = {"items": items}

        if "groups" in layers and options.groups:
            with _Stage("groups"):
                groups = [{"name": g.name, "stacks": g.stacks} for g in options.groups]
                manifest_layers["groups"] = {"file": files.json("groups.json", {"groups": groups})}
                for g, n in model.group_counts(options.groups).items():
                    log.info("group %s: %d shapes", g, n)
                _warn_missing_stacks(options.groups, full)

        if "shapes" in layers:
            with _Stage("shapes"):
                manifest_layers["shapes"] = _write_shapes(
                    folder, score, options.chunk_size, files, keep=keep
                )
                points["chunk"], points["slot"] = manifest_layers["shapes"].pop("_columns")
                counts["chunks"] = len(manifest_layers["shapes"]["chunks"])

        if "tracks" in layers:
            with _Stage("tracks"):
                manifest_layers["tracks"] = _write_tracks(folder, full, model, files)
                points["track"] = files.array("points/track.u32", model.track, "u32", "track id")
                points["frame"] = files.array("points/frame.u16", model.frame, "u16", "frame")
                counts["tracks"] = len(model.tracks)

        manifest = {
            "format": FORMAT,
            "format_version": FORMAT_VERSION,
            "dataset": options.dataset,
            "created": options.created
            or datetime.now(UTC).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
            "converter": {
                "name": "sse-convert",
                # version, and the commit when known (P1 versioning, BUNDLE_FORMAT §4).
                **build_info().manifest_fields(),
                "options": _recorded_options(options, layers),
                "source_files": _source_files(folder, options),
                "dropped_entries": [{"entry": e.index, "stack": e.stack} for e in model.dropped],
                **({"skipped_fields": skipped_fields} if skipped_fields else {}),
            },
            "counts": counts,
            **({"calibration": options.calibration} if options.calibration else {}),
            "layers": manifest_layers,
        }

        with _Stage("checks (BUNDLE_FORMAT section 11)"):
            problems = check_bundle(tmp, manifest, verify_hashes=False)
        if problems:
            raise BundleError("the bundle fails its checks:\n  " + "\n  ".join(problems))
        write_manifest(tmp, manifest)
    except BaseException:
        # The cleanup only logs: its own failure must not replace the error that stopped the
        # run (Ctrl-C's exit 130, or a bug's traceback; A's review of #72).
        log.info("removing %s: the conversion did not finish", tmp.name)
        try:
            _discard(tmp, out)
        except Exception as exc:
            log.warning("could not remove %s (%s); the next run clears it", tmp.name, exc)
        raise
    _swap_in(tmp, out)
    log.info(
        "wrote %s: %s layers, %.1f MB, in %.0f s",
        out,
        "+".join(manifest_layers),
        _folder_bytes(out) / 1e6,
        time.perf_counter() - t0,
    )
    return manifest


# --------------------------------------------------------------------------------------------
# Output folder handling


def _is_bundle(path: Path) -> bool:
    """Whether a folder holds a bundle, judged by its manifest's ``format``.

    :param path: the folder.
    :returns: ``True`` if ``manifest.json`` exists and says ``"sse-bundle"``.
    """
    try:
        return read_manifest(path).get("format") == FORMAT
    except (OSError, ValueError):
        return False


def _prepare_tmp(out: Path) -> Path:
    """Create ``<out>.tmp`` with an "incomplete" marker, after checking ``out`` may be replaced.

    *Updated 2026-12-23 by Claude (Opus 5.5, ``claude-opus-5-5``) as C, after A's review of CI
    gap 1:* a ``<out>.old`` bundle with no ``<out>`` beside it is the only copy (a run died
    between the two renames of :func:`_swap_in`), so it is renamed back to ``<out>``, never
    deleted. Folders are deleted through a trash folder (:func:`_discard`), and trash left by
    an earlier run is cleared first.

    :param out: the final bundle folder.
    :returns: the temporary folder, empty except for the marker.
    :raises ConvertError: if ``out`` exists and is neither a bundle nor empty, if
        ``<out>.old`` exists and is not a bundle (the swap at the end would fail on it, after
        the whole conversion; A's review), if ``<out>.tmp`` exists without the marker (so it
        is not a converter's leftover), or if a folder that must move cannot.
    """
    _clear_trash(out)
    old = out.with_name(out.name + ".old")
    if old.exists() and not (old.is_dir() and _is_bundle(old)):
        raise ConvertError(f"{old} exists and is not a bundle; remove it first")
    if old.exists() and not out.exists():
        _retry(lambda: old.rename(out), f"restore {out} from {old.name}")
        log.warning("restored %s from %s, left by a run that stopped while swapping", out, old)
    if out.exists() and not (out.is_dir() and (_is_bundle(out) or not any(out.iterdir()))):
        raise ConvertError(f"{out} exists and is not a bundle; choose another output folder")
    if old.exists():
        # A bundle a swap could not delete, beside a newer <out>. Discard it now, not after the
        # whole conversion: on Windows that fails while another program has a file in it open.
        _discard(old, out)
        if old.exists():
            raise ConvertError(f"cannot clear {old}; close any program using it and try again")
    tmp = out.with_name(out.name + ".tmp")
    if tmp.exists():
        if not (tmp / MARKER).is_file():
            raise ConvertError(f"{tmp} exists and was not left by sse-convert; remove it first")
        log.info("removing %s, left by an earlier run that did not finish", tmp)
        _discard(tmp, out)
        if tmp.exists():
            raise ConvertError(f"cannot clear {tmp}; close any program using it and try again")
    tmp.mkdir(parents=True)
    try:
        (tmp / MARKER).write_text("sse-convert is writing this folder\n")
    except BaseException:
        # Without its marker, the next run would refuse this folder as not ours (A's review
        # of #72: a full disk here). It is empty apart from a partial marker, so remove it.
        shutil.rmtree(tmp, ignore_errors=True)
        raise
    return tmp


#: Attempts and first wait for a rename or delete that the system refuses (CI gap 1). Windows
#: refuses while any program, such as an antivirus scan or a browser that opened the bundle,
#: has a file in the folder open; scans usually let go within a second or two.
RETRIES = 5
RETRY_WAIT_S = 0.2

#: Folders being deleted are first renamed ``<out>.trash-<pid>-<n>``, so that a delete that
#: stops half-way never leaves a damaged ``.old`` or ``.tmp`` behind; only these names are
#: deleted without a manifest or marker to check.
TRASH = ".trash-"


def _retry(action: Callable[[], object], what: str) -> None:
    """Run a file-system action, retrying on ``PermissionError`` with a doubling wait.

    Added 2026-12-23 by Claude (Opus 5.5, ``claude-opus-5-5``) as C (CI gap 1). Each retry is
    logged as a warning, so the user sees why the run paused (about 3 s in all).

    :param action: the action, called with no arguments.
    :param what: what it does, for the message.
    :raises ConvertError: if the last attempt is refused too, saying what to close.
    """
    wait = RETRY_WAIT_S
    for attempt in range(RETRIES):
        try:
            action()
            return
        except PermissionError as exc:
            if attempt + 1 == RETRIES:
                raise ConvertError(
                    f"cannot {what}: {exc}. Another program probably has a file in it open "
                    "(the viewer in a browser tab, a file browser, an antivirus scan); close it "
                    "and run sse-convert again"
                ) from exc
            log.warning("cannot %s yet (%s); retrying in %.1f s", what, exc, wait)
            time.sleep(wait)
            wait *= 2


def _discard(path: Path, out: Path) -> None:
    """Delete a folder by renaming it to a trash name first, then deleting the trash.

    The rename is retried (:func:`_retry`); if it is still refused, the folder is left whole
    and a warning says so. If the delete stops half-way, the half-deleted folder has a trash
    name, which the next run clears (:func:`_clear_trash`).

    :param path: the folder, beside ``out``.
    :param out: the bundle folder, whose name the trash name starts with.
    """
    n = 0
    while (trash := out.with_name(f"{out.name}{TRASH}{os.getpid()}-{n}")).exists():
        n += 1
    try:
        _retry(lambda: path.rename(trash), f"move {path.name} to the trash")
    except ConvertError as exc:
        log.warning("%s; %s is left as it is, and a later run deletes it", exc, path.name)
        return
    try:
        _retry(lambda: shutil.rmtree(trash), f"delete {trash.name}")
    except ConvertError as exc:
        log.warning("%s; a later run deletes it", exc)


def _clear_trash(out: Path) -> None:
    """Delete trash folders an earlier run left beside ``out``; failures are only logged.

    :param out: the bundle folder.
    """
    if not out.parent.is_dir():
        return
    for trash in out.parent.glob(f"{glob.escape(out.name)}{TRASH}*"):
        if trash.is_dir():
            try:
                shutil.rmtree(trash)
            except OSError as exc:
                log.warning("cannot delete %s yet (%s)", trash, exc)


def _swap_in(tmp: Path, out: Path) -> None:
    """Replace ``out`` with ``tmp`` by two renames, then discard the old bundle.

    Readers see either the old bundle or the new one, except for the moment between the two
    renames, when ``out`` is absent.

    *Updated 2026-12-23 by Claude (Opus 5.5, ``claude-opus-5-5``) as C (CI gap 1, then A's
    review):* each step retries while the system refuses it (:func:`_retry`), as Windows does
    when a file inside is open.

    - If ``out`` cannot be moved aside, nothing has changed, and ``tmp`` keeps its
      "incomplete" marker, so the next run clears it.
    - If ``tmp`` cannot be moved in, the old bundle is put back. If even that is refused, the
      error says where the old bundle is, and the next run puts it back
      (:func:`_prepare_tmp`).
    - The marker is removed only once the new bundle is in place.
    - The old bundle is discarded through the trash (:func:`_discard`); if that is refused,
      it stays whole as ``<out>.old`` and the next run discards it.

    :param tmp: the finished bundle, with the marker.
    :param out: the folder to replace.
    :raises ConvertError: if ``out`` cannot be moved aside or ``tmp`` cannot be moved in.
    """
    old = out.with_name(out.name + ".old")
    if old.exists():
        _discard(old, out)
    if old.exists():
        raise ConvertError(f"cannot clear {old}; close any program using it and try again")
    moved = out.exists()
    if moved:
        _retry(lambda: out.rename(old), f"move {out} aside to {old.name}")
    try:
        _retry(lambda: tmp.rename(out), f"rename {tmp.name} to {out.name}")
    except ConvertError as exc:
        if moved:
            try:
                _retry(lambda: old.rename(out), f"put {old.name} back as {out.name}")
            except ConvertError as back:
                raise ConvertError(
                    f"{exc}\nThe previous bundle is in {old} and could not be put back "
                    f"({back}); the next run of sse-convert restores it, or rename it to "
                    f"{out.name} yourself"
                ) from exc
        raise
    try:
        _retry(lambda: (out / MARKER).unlink(), f"remove {MARKER} from {out}")
    except ConvertError as exc:
        log.warning("%s; delete that file yourself (the viewer reports it as unlisted)", exc)
    if moved:
        _discard(old, out)


def _folder_bytes(path: Path) -> int:
    """Total size of the files under a folder.

    :param path: the folder.
    :returns: bytes.
    """
    return sum(p.stat().st_size for p in path.rglob("*") if p.is_file())


def _recorded_options(options: Options, layers: set[str]) -> dict[str, Any]:
    """The options as given, for the manifest's ``converter.options``.

    :param options: the conversion options.
    :param layers: the layers written.
    :returns: a JSON-ready dict.
    """
    recorded: dict[str, Any] = {
        "layers": [name for name in LAYERS if name in layers],
        "chunk_size": options.chunk_size,
        "check_contours": options.check_contours,
        "check_med": options.check_med,
        **options.calibration,
    }
    if options.groups:
        recorded["groups"] = {g.name: _ranges(g.stacks) for g in options.groups}
    if options.groups_mat is not None:
        recorded["groups_mat"] = options.groups_mat
    if options.subset_tracks is not None:
        recorded["subset_tracks"] = sorted(set(options.subset_tracks))
    return recorded


def _warn_missing_stacks(groups: list[Group], model: Model) -> None:
    """Report group stacks that own no shapes in the folder.

    Added 2026-12-23 by Claude (Opus 5.5, ``claude-opus-5-5``) as C (week 4); it applies to
    ``--group`` and ``--groups-mat`` alike. A gap inside the folder's range of stacks is normal
    (Experiment 1 has no shapes in 10 of stacks 1-88: an empty stack, or one whose entries were
    all dropped), so it is only logged. A stack above the folder's largest one is likely a typo or
    another folder's numbering, and a group with no shapes at all is surely a mistake: both are
    warnings. Neither stops the conversion.

    :param groups: the groups being written.
    :param model: the whole folder's model (not a subset), so a subset does not warn.
    """
    present = set(np.unique(model.stack).tolist())
    # The largest stack the folder knows, including entries dropped because they have no frames
    # (Copilot's review of #71): a group listing such a stack gets INFO, not a false warning.
    known = present | {e.stack for e in model.dropped if e.stack is not None}
    top = max(known, default=0)
    for g in groups:
        missing = [s for s in g.stacks if s not in present]
        beyond = [s for s in missing if s > top]
        if len(missing) == len(g.stacks):
            log.warning("group %s: none of its stacks has shapes in this folder", g.name)
        elif beyond:
            log.warning(
                "group %s: stacks %s are above this folder's largest stack (%d)",
                g.name,
                _ranges(beyond),
                top,
            )
        if missing and len(missing) < len(g.stacks):
            log.info("group %s: stacks %s have no shapes in this folder", g.name, _ranges(missing))


def _ranges(stacks: list[int]) -> str:
    """Write sorted stack labels as ranges, the form ``--group`` takes.

    :param stacks: sorted labels without repeats, for example ``[1, 2, 3, 7]``.
    :returns: the ranges, for example ``"1-3,7"``.
    """
    parts, start = [], None
    for i, s in enumerate(stacks):
        if start is None:
            start = s
        if i + 1 == len(stacks) or stacks[i + 1] != s + 1:
            parts.append(str(s) if s == start else f"{start}-{s}")
            start = None
    return ",".join(parts)


def _source_files(folder: Path, options: Options) -> list[dict[str, Any]]:
    """Name and size of every input file read (§4.1: not hashed; the inputs reach 7 GB).

    :param folder: the analysis folder.
    :param options: the options; ``check_med`` decides whether ``_med`` was read.
    :returns: ``[{"name", "bytes"}, ...]``.
    """
    names = [SHAPE_FILE, TRACK_FILE, CELL_ARRAY_FILE, MORPH_FILE]
    if options.check_med and (folder / MED_SHAPE_FILE).is_file():
        names.insert(1, MED_SHAPE_FILE)
    return [{"name": n, "bytes": (folder / n).stat().st_size} for n in names]


# --------------------------------------------------------------------------------------------
# Layers


def _write_points(
    folder: Path, model: Model, files: FileWriter, keep: np.ndarray | None = None
) -> tuple[np.ndarray, dict[str, Any]]:
    """Write ``score``, ``stack`` and ``piece`` (§5).

    ``track`` and ``frame`` belong to the tracks layer, and ``chunk`` and ``slot`` to the shapes
    layer (§4.2), so they are written there.

    :param keep: for a subset, which of the file's shapes to write (``model`` is already the
        subset); ``None`` for all. The score checks run on every shape either way.
    :returns: the score table (N x D float64) and the points file references.
    :raises ConvertError: if a score is not finite, or ``point(i).SCORE`` differs from
        ``set.SCORE``.
    """
    with ShapeData(folder / SHAPE_FILE) as sd:
        score = sd.score()
        n_file = model.n_shapes if keep is None else keep.size
        if score.shape[0] != n_file:
            raise ConvertError(f"set.SCORE has {score.shape[0]} rows, not {n_file}")
        bad = ~np.isfinite(score)
        if bad.any():
            rows = np.flatnonzero(bad.any(axis=1))
            raise ConvertError(f"{rows.size} shapes have non-finite scores, first {rows[0]}")
        for i, point_score in enumerate(sd.iter_point_scores()):
            if not np.array_equal(point_score, score[i]):
                raise ConvertError(f"point({i + 1}).SCORE differs from set.SCORE row {i + 1}")
    log.info("point(i).SCORE equals set.SCORE for all %d shapes", n_file)
    if keep is not None:
        score = score[keep]
    refs = {
        "score": files.array("points/score.f64", score, "f64", "score"),
        "stack": files.array("points/stack.u16", model.stack, "u16", "stack labels"),
        "piece": files.array("points/piece.u32", model.piece, "u32", "cell_indices"),
    }
    return score, refs


def _write_features(
    folder: Path, files: FileWriter, keep: np.ndarray | None = None
) -> tuple[list[dict[str, Any]], list[str]]:
    """Write one Float32 file per known scalar ``Morphframe`` feature (§8).

    Features are listed in the file's field order. Fields that are neither known features nor
    known non-features are left out, because their kind and unit are unknown; each one is
    logged by name and returned, so the manifest can list it (A, 2026-12-22: nothing may
    disappear silently).

    :param keep: for a subset, which shapes to write; ``None`` for all.
    :returns: the ``features.items`` list, and the names of the fields left out.
    :raises ConvertError: if a feature holds an infinite value.
    """
    items = []
    with MorphData(folder / MORPH_FILE) as md:
        fields = md.fields
        unknown = [f for f in fields if f not in FEATURE_KINDS and f not in NOT_FEATURES]
        for name in unknown:
            log.warning("Morphframe field %s has no known kind or unit: not written", name)
        for name in fields:
            if name not in FEATURE_KINDS:
                continue
            kind, unit, period = FEATURE_KINDS[name]
            values = md.read_scalar(name).astype(np.float32)
            if keep is not None:
                values = values[keep]
            if np.isinf(values).any():
                raise ConvertError(f"feature {name}: infinite values")
            finite = values[~np.isnan(values)]
            item: dict[str, Any] = {"name": name, "kind": kind, "unit": unit}
            if period is not None:
                item["period"] = period
            item |= {
                "min": float(finite.min()) if finite.size else None,
                "max": float(finite.max()) if finite.size else None,
                "missing": int(values.size - finite.size),
                "file": files.array(f"features/{name}.f32", values, "f32", name),
            }
            items.append(item)
    log.info("%d features: %s", len(items), ", ".join(i["name"] for i in items))
    return items, unknown


def _write_shapes(
    folder: Path,
    score: np.ndarray,
    chunk_size: int,
    files: FileWriter,
    *,
    keep: np.ndarray | None = None,
    bits: int = 16,
) -> dict[str, Any]:
    """Write the outline chunks in Hilbert order (§6), plus ``points.chunk`` and ``points.slot``.

    :param score: the scores of the shapes written (the subset's, for a subset).
    :param keep: for a subset, which of the file's shapes to write; ``None`` for all.

    :returns: the ``shapes`` layer, with an extra ``_columns`` key holding the two point
        column references (the caller moves them into ``points``).
    :raises ConvertError: if the chunks would not fit ``points.chunk`` (u16), checked before
        anything is read or written (A's review).
    """
    n = score.shape[0]
    n_chunks = -(-n // chunk_size)
    if n_chunks >= U16_LIMIT:
        raise ConvertError(
            f"{n:,} shapes in chunks of {chunk_size:,} make {n_chunks:,} chunks, more than "
            "points.chunk (u16) can number; use a larger --chunk-size"
        )
    outlines = np.empty((n, OUTLINE_POINTS, 2), dtype=np.float32)
    with ShapeData(folder / SHAPE_FILE) as sd:
        kept = sd.iter_outlines()
        if keep is not None:
            kept = (o for o, k in zip(kept, keep, strict=True) if k)
        for i, outline in enumerate(kept):
            outlines[i, :, 0] = outline.real
            outlines[i, :, 1] = outline.imag
    order = hilbert_order(score, (0, 1), bits)
    chunk_col = np.empty(n, dtype=np.int64)
    slot_col = np.empty(n, dtype=np.int64)
    chunks = []
    for cid, start in enumerate(range(0, n, chunk_size)):
        idx = order[start : start + chunk_size]
        chunk_col[idx] = cid
        slot_col[idx] = np.arange(idx.size)
        xy = score[idx][:, :2]
        chunks.append(
            {
                "id": cid,
                "count": int(idx.size),
                "bbox": [float(v) for v in (*xy.min(axis=0), *xy.max(axis=0))],
                "outlines": files.array(f"shapes/chunk-{cid:04d}.f32", outlines[idx], "f32"),
                "index": files.array(f"shapes/chunk-{cid:04d}.idx.u32", idx, "u32"),
            }
        )
    log.info("%d chunks of up to %d shapes", len(chunks), chunk_size)
    return {
        "points_per_outline": OUTLINE_POINTS,
        "chunk_size": chunk_size,
        "ordering": {"curve": "hilbert", "bits": bits, "axes": [0, 1]},
        "chunks": chunks,
        "_columns": (
            files.array("points/chunk.u16", chunk_col, "u16", "chunk"),
            files.array("points/slot.u16", slot_col, "u16", "slot"),
        ),
    }


def _contour(curve: np.ndarray, shape: int) -> np.ndarray:
    """One frame's contour as Int16, refusing what §7.2 cannot hold.

    :param curve: P x 2 pixel coordinates from ``BigCellArray``.
    :param shape: the shape index, for messages.
    :returns: the contour, P x 2 int16 (x, y).
    :raises ConvertError: if the values are not whole numbers or outside Int16, or P is 65,536
        or more.
    """
    if curve.ndim != 2 or curve.shape[1] != 2 or curve.shape[0] == 0:
        raise ConvertError(f"shape {shape}: contour has shape {curve.shape}, expected P x 2")
    if curve.shape[0] >= U16_LIMIT:
        raise ConvertError(f"shape {shape}: contour has {curve.shape[0]} points (limit 65,535)")
    if not np.all(np.isfinite(curve)) or np.any(curve != np.round(curve)):
        raise ConvertError(f"shape {shape}: contour has non-integer coordinates")
    if curve.min() < -32768 or curve.max() > 32767:
        raise ConvertError(f"shape {shape}: contour coordinates outside the Int16 range")
    return curve.astype("<i2")


def _write_tracks(folder: Path, full: Model, model: Model, files: FileWriter) -> dict[str, Any]:
    """Write ``tracks/index.json`` and the raw blocks (§7), with centres of mass.

    :param full: the model of the whole folder, whose tracks the contours are read through.
    :param model: the tracks to write: ``full`` itself, or a subset of it.
    :returns: the ``tracks`` layer.
    :raises ConvertError: if a track has 65,536 frames or more, or a contour cannot be stored.
    """
    records: list[dict[str, Any]] = []
    blocks: list[dict[str, Any]] = []
    parts: list[bytes] = []
    block_size = block_tracks = empty_masks = 0

    def flush() -> None:
        nonlocal parts, block_size, block_tracks
        if parts:
            blocks.append(files.binary(f"tracks/raw-{len(blocks):04d}.bin", parts))
        parts, block_size, block_tracks = [], 0, 0

    with CellArrayData(folder / CELL_ARRAY_FILE) as ca:
        contours_iter = ca.iter_contours()
        wanted = {t.id: t for t in model.tracks}
        for source in full.tracks:
            if source.id not in wanted:
                for _ in range(source.n_frames):
                    next(contours_iter)
                continue
            t = wanted[source.id]
            if t.n_frames >= U16_LIMIT:
                raise ConvertError(f"track {t.id} has {t.n_frames} frames (limit 65,535)")
            contours = [
                _contour(next(contours_iter), source.first_shape + f) for f in range(t.n_frames)
            ]
            centres, pixels = track_centres([c.astype(np.int64) for c in contours])
            empty_masks += int((pixels == 0).sum())
            point_counts = np.array([c.shape[0] for c in contours], dtype="<u2")
            body = (
                centres.astype("<f4").tobytes()
                + point_counts.tobytes()
                + np.concatenate(contours).tobytes()
            )
            size = record_bytes(t.n_frames, int(point_counts.sum(dtype=np.int64)))
            body += b"\0" * (size - len(body))
            if block_tracks and (block_tracks >= BLOCK_TRACKS or block_size + size > BLOCK_BYTES):
                flush()
            records.append(
                {
                    "id": t.id,
                    "stack": t.stack,
                    "cells": t.cells,
                    "first_shape": t.first_shape,
                    "n_frames": t.n_frames,
                    "pieces": t.pieces,
                    "raw": {"block": len(blocks), "offset": block_size, "bytes": size},
                }
            )
            parts.append(body)
            block_size += size
            block_tracks += 1
        if next(contours_iter, None) is not None:
            raise ConvertError("BigCellArray has more contours than the tracks hold")
    flush()
    log.info("%d tracks in %d blocks", len(records), len(blocks))
    if empty_masks:
        log.warning("%d frames cover no pixel when filled: centre of mass NaN", empty_masks)
    return {"index": files.json("tracks/index.json", {"tracks": records}), "blocks": blocks}
