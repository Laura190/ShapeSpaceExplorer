"""Which build of the converter is running: its version and, when known, its git commit (P1).

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-23 (week 5,
P1 versioning).

The version is ``sse_convert.__version__``, raised by hand on every change a user would notice
(the scheme and its reasons are in ``web/converter/docs/versioning.md``). The commit tells apart
two builds with the same version, for bug reports and in a bundle's manifest. It is found in
the first of these that has it:

1. ``sse_convert._build``, a module the executable build writes before PyInstaller runs (it is
   not in git);
2. pip's record of where it installed the package from (``direct_url.json``, PEP 610): an
   install from a git URL, as the guide's ``pipx install "git+https://…"``, records the commit;
3. for an editable install (developers, CI), git itself, run in the source folder, which also
   says whether the converter's files have uncommitted changes.

Otherwise the commit is unknown, for example after ``pipx install .`` from a folder: pip
records only the folder, which may have changed since.
"""

from __future__ import annotations

import json
import platform
import subprocess
import sys
from dataclasses import dataclass
from functools import cache
from importlib import metadata
from pathlib import Path

from . import __version__

#: The distribution name pip knows the converter by.
DISTRIBUTION = "sse-convert"


@dataclass(frozen=True)
class BuildInfo:
    """One build of the converter.

    :param version: the converter's version.
    :param commit: the full git commit it was built from, or ``None`` when unknown.
    :param uncommitted_changes: ``True`` when the converter's files differed from ``commit``
        (an editable install with local changes).
    """

    version: str
    commit: str | None = None
    uncommitted_changes: bool = False

    def manifest_fields(self) -> dict[str, object]:
        """The fields this build adds to a manifest's ``converter`` object.

        :returns: ``version``, then ``commit`` and ``uncommitted_changes`` only when known and
            true (BUNDLE_FORMAT §4).
        """
        fields: dict[str, object] = {"version": self.version}
        if self.commit:
            fields["commit"] = self.commit
            if self.uncommitted_changes:
                fields["uncommitted_changes"] = True
        return fields

    def describe(self) -> str:
        """One line for ``sse-convert --version`` and bug reports.

        :returns: for example ``sse-convert 0.2.0 (commit 1a2b3c4d5e6f; Python 3.12.16 on
            Windows)``.
        """
        parts = []
        if self.commit:
            changed = " with uncommitted changes" if self.uncommitted_changes else ""
            parts.append(f"commit {self.commit[:12]}{changed}")
        else:
            parts.append("commit unknown")
        parts.append(f"Python {platform.python_version()} on {platform.system() or 'unknown'}")
        return f"{DISTRIBUTION} {self.version} ({'; '.join(parts)})"


def _baked_commit() -> str | None:
    """The commit the executable build wrote into ``sse_convert._build``, if any.

    :returns: the commit, or ``None`` when the module does not exist.
    """
    try:
        from . import _build  # type: ignore[attr-defined]
    except ImportError:
        return None
    return getattr(_build, "COMMIT", None) or None


def _direct_url() -> dict[str, object] | None:
    """pip's ``direct_url.json`` for the installed converter (PEP 610).

    :returns: the parsed file, or ``None`` when the converter was installed from an index, is
        not installed (run from a source tree), or the file cannot be read.
    """
    try:
        text = metadata.distribution(DISTRIBUTION).read_text("direct_url.json")
        return json.loads(text) if text else None
    except (metadata.PackageNotFoundError, ValueError, OSError):
        return None


def _git(folder: Path, *args: str) -> str | None:
    """Run git in ``folder``.

    :param folder: where to run it.
    :param args: git's arguments.
    :returns: its output without surrounding white space, or ``None`` when git is missing, the
        folder is not in a repository, or git fails or takes over 5 s.
    """
    try:
        done = subprocess.run(
            ["git", "-C", str(folder), *args],
            capture_output=True,
            text=True,
            timeout=5,
            check=False,
        )
    except (OSError, subprocess.SubprocessError):
        return None
    return done.stdout.strip() if done.returncode == 0 else None


def _checkout_commit(folder: Path) -> tuple[str | None, bool]:
    """The commit checked out in the repository holding ``folder``, and whether the converter's
    files differ from it.

    :param folder: the package's source folder.
    :returns: the commit (``None`` when git cannot say) and the uncommitted-changes flag. Only
        tracked files under the converter's folder count, so another team member's work
        elsewhere in the repository, or an untracked scratch file, does not mark the build.
    """
    commit = _git(folder, "rev-parse", "--verify", "HEAD")
    if not commit:
        return None, False
    converter = folder.parents[1]  # src/sse_convert -> web/converter
    status = _git(folder, "status", "--porcelain", "--untracked-files=no", "--", str(converter))
    return commit, bool(status)


@cache
def build_info() -> BuildInfo:
    """Find this build's version and commit (see the module docstring for the order).

    :returns: the build. Cached: a run asks once, so ``--version`` and the manifest agree.
    """
    commit = _baked_commit()
    if commit:
        return BuildInfo(__version__, commit)
    if getattr(sys, "frozen", False):
        return BuildInfo(__version__)
    direct = _direct_url()
    if direct:
        vcs = direct.get("vcs_info")
        if isinstance(vcs, dict) and isinstance(vcs.get("commit_id"), str):
            return BuildInfo(__version__, vcs["commit_id"])
        dir_info = direct.get("dir_info")
        if isinstance(dir_info, dict) and dir_info.get("editable"):
            commit, changed = _checkout_commit(Path(__file__).resolve().parent)
            return BuildInfo(__version__, commit, changed)
    return BuildInfo(__version__)
