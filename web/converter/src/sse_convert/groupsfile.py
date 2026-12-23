"""Read a user's own ``groups.mat``, the file MATLAB's group set-up writes.

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-23 (week 4,
``convert --groups-mat``).

What MATLAB writes (``3-ShapeFeatures/Run_GroupSetup.m``, ``UiComponents/GroupMaking.m``, and
``Run_GroupAnalysis.m`` / ``Run_GroupAnalysisNEW.m`` in ``5-Extended_Affinity_Propagation``):

* one variable, ``groups``: a 1 x n **cell** of scalar structs, always saved with ``-v7.3``
  (every ``save`` of it in the repository passes ``'-v7.3'``). A MATLAB 5 file is read too, through
  the same :mod:`sse_convert.matfile` layer, in case a user re-saved it;
* each struct has ``name`` (``strtrim(C(1))``: a 1 x 1 cell holding a char array) and ``tracks``
  (a column of doubles: stack numbers, despite the field's name, as ``SpaceSlicer.m`` and
  ``Utilities/getIndicesForGroup.m`` use them);
* the multi-folder set-up (``GroupMakingNEW.m``) adds ``path``, the analysis folder the group
  came from. This converter reads one folder, so ``path`` is only reported.

Groups keep the file's order, because MATLAB's group colours follow it. Within a group, stack
numbers are sorted and repeats removed, as ``--group`` does. A group with no stacks, a stack
number that is not a whole number from 0 to 65,535, a repeated name and two groups sharing a stack
are refused with :class:`GroupsFileError`, naming the file and the group. Stacks with no shapes
in the folder are a warning from the writer, as for ``--group``.
"""

from __future__ import annotations

import logging
import os
from pathlib import Path
from typing import Any

import numpy as np

from .bundle import check_groups
from .matfile import MatFormatError, open_mat
from .model import STACK_MAX, Group

log = logging.getLogger(__name__)

#: The file MATLAB's group set-up saves in the analysis folder.
GROUPS_FILE = "groups.mat"
_VARIABLE = "groups"


class GroupsFileError(ValueError):
    """A ``groups.mat`` that cannot be read as groups of stacks."""


def read_groups_mat(path: str | os.PathLike) -> list[Group]:
    """Read the groups of a MATLAB ``groups.mat``, in the file's order.

    :param path: the file.
    :returns: one :class:`~sse_convert.model.Group` per entry of the ``groups`` cell.
    :raises GroupsFileError: if the file is missing, is not a MATLAB file, has no ``groups``
        cell of structs with ``name`` and ``tracks``, or its groups are empty, repeat a name or
        share a stack.
    """
    path = Path(path)
    if not path.is_file():
        raise GroupsFileError(
            f"{path}: no such file. Make it with MATLAB's group set-up (Run_GroupSetup), "
            f"or give its path with --groups-mat FILE"
        )
    try:
        with open_mat(path) as mat:
            variables = mat.variables()
            if _VARIABLE not in variables:
                raise GroupsFileError(
                    f"{path}: no variable 'groups' (it has {', '.join(variables) or 'none'})"
                )
            try:
                items = list(mat.iter_cell(_VARIABLE))
            except (KeyError, TypeError, ValueError, AttributeError) as exc:
                raise GroupsFileError(
                    f"{path}: 'groups' is not a cell of groups, as MATLAB's group set-up writes"
                ) from exc
    except MatFormatError as exc:
        raise GroupsFileError(f"{path}: not a MATLAB .mat file") from exc
    except OSError as exc:
        raise GroupsFileError(f"{path}: cannot be read ({exc})") from exc

    if not items:
        raise GroupsFileError(f"{path}: the 'groups' cell is empty")
    groups = [_group(path, i, item) for i, item in enumerate(items, start=1)]

    # The multi-folder set-up (GroupMakingNEW.m) numbers every folder's stacks from 1, so its
    # groups usually share stack numbers. Say so first, or the user sees only "stack 1 is in
    # groups 'A' and 'B'" (A's review of #71).
    folders = {p for item in items if (p := _text(item.get("path"))) is not None}
    multi = (
        f" It was made by MATLAB's multi-folder group set-up, whose groups come from "
        f"{len(folders)} different analysis folders, each numbering its stacks from 1: "
        "this converter reads one folder, so make a groups.mat for it with Run_GroupSetup"
        if len(folders) > 1
        else ""
    )

    names = [g.name for g in groups]
    repeated = sorted({n for n in names if names.count(n) > 1})
    if repeated:
        raise GroupsFileError(
            f"{path}: group names repeat: {', '.join(map(repr, repeated))}.{multi}".rstrip(".")
        )
    overlap = check_groups([{"name": g.name, "stacks": g.stacks} for g in groups])
    if overlap:
        more = f"; and {len(overlap) - 3} more" if len(overlap) > 3 else ""
        raise GroupsFileError(
            f"{path}: groups overlap: "
            + "; ".join(overlap[:3])
            + more
            + (f".{multi}" if multi else "")
        )

    if folders:
        log.warning(
            "%s was made by the multi-folder group set-up (it names %d folder(s)); its stack "
            "numbers are read as this analysis folder's",
            path.name,
            len(folders),
        )
    log.info("read %d groups from %s: %s", len(groups), path.name, ", ".join(names))
    return groups


def _group(path: Path, number: int, item: Any) -> Group:
    """One entry of the ``groups`` cell as a :class:`Group`.

    :param path: the file, for messages.
    :param number: the entry's 1-based position, for messages.
    :param item: the converted entry (a dict for a scalar struct).
    :returns: the group.
    :raises GroupsFileError: if the entry is not a struct with a name and at least one stack,
        or a stack number is not a whole number of at least 1.
    """
    where = f"{path}: group {number}"
    if not isinstance(item, dict):
        raise GroupsFileError(f"{where} is not a struct with 'name' and 'tracks'")
    missing = [f for f in ("name", "tracks") if f not in item]
    if missing:
        raise GroupsFileError(f"{where} has no field {' or '.join(map(repr, missing))}")

    name = _text(item["name"])
    if not name:
        raise GroupsFileError(f"{where} has no name")
    where = f"{path}: group {number} ({name!r})"

    tracks = item["tracks"]
    if not isinstance(tracks, np.ndarray) or tracks.dtype.kind not in "iuf":
        raise GroupsFileError(f"{where}: 'tracks' is not a list of stack numbers")
    values = tracks.astype(float).ravel()
    if values.size == 0:
        raise GroupsFileError(f"{where} has no stacks")
    bad = values[
        ~np.isfinite(values) | (values != np.round(values)) | (values < 0) | (values > STACK_MAX)
    ]
    if bad.size:
        shown = ", ".join(f"{v:g}" for v in bad[:5])
        raise GroupsFileError(
            f"{where}: stack numbers must be whole numbers from 0 to {STACK_MAX:,} ({shown})"
        )
    return Group(name, sorted({int(v) for v in values}))


def _text(value: Any) -> str | None:
    """A char array, possibly wrapped in a 1 x 1 cell as ``strtrim(C(1))`` leaves it.

    :param value: the converted field value.
    :returns: the text without surrounding blanks, or ``None`` if it is not text.
    """
    while isinstance(value, np.ndarray) and value.dtype == object and value.size == 1:
        value = value.flat[0]
    return value.strip() if isinstance(value, str) else None
