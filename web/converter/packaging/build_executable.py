"""Build the converter as one executable file with PyInstaller (P1).

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-23 (week 5).

Usage, from ``web/converter`` with the build environment active
(``pip install -r requirements-dev.txt -r packaging/requirements-build.txt``)::

    python packaging/build_executable.py --dist DIR [--commit SHA] [--work DIR]
    python packaging/build_executable.py --check-only EXE

It writes ``src/sse_convert/_build.py`` with the commit (so that ``--version`` and the manifest
name it, :mod:`sse_convert.buildinfo`), runs PyInstaller in one-file mode, and removes
``_build.py`` again, whatever happens. The commit defaults to ``git rev-parse HEAD``. The result
is ``DIR/sse-convert`` (``sse-convert.exe`` on Windows).

Only what the converter imports is bundled: numpy, h5py and ``scipy.io``. scikit-image is a
dependency of the package for its tests' reference values, but ``src/`` never imports it, so it
is left out (``--exclude-module``), as well as uninstalled from CI's build environment
(``packaging/prune_build_env.py``).
*Updated 2026-12-24 by Claude (Opus 5.5, ``claude-opus-5-5``), working as C (week 6):* Pillow,
``readline``, setuptools and pluggy are left out too (:data:`EXCLUDED`), so that the executables
carry fewer licences (``docs/executable-licences.md``). In week 7, pytest, Pygments, iniconfig
and ``py`` joined them.

*Updated 2026-12-24 by Claude (Opus 5.5, ``claude-opus-5-5``), working as C (week 7):*
PyInstaller drops an excluded module silently, so a new import could bring one back without a
warning. After building, the script lists the executable's archive with PyInstaller's own reader:
the bundled files, the modules in the embedded ``PYZ`` and the files in ``base_library.zip``. It
**fails** (exit code 1) if any entry belongs to :data:`FORBIDDEN`: the excluded modules,
scikit-image and tkinter, and the native libraries and wheel folders they bring (Pillow's
``pillow.libs``, ``libreadline``, ``libtinfo``). ``--check-only EXE`` runs the same check on an
executable that is already built, such as one downloaded from a workflow run, without building.

In order, a build:

1. writes ``_build.py`` with the commit;
2. runs PyInstaller (one file, with the exclusions in :func:`pyinstaller_args`);
3. removes ``_build.py``, whatever happened;
4. checks the archive, and fails if anything in :data:`FORBIDDEN` is in it.
"""

from __future__ import annotations

import argparse
import io
import re
import subprocess
import sys
import zipfile
from collections.abc import Iterable
from pathlib import Path

HERE = Path(__file__).resolve().parent
CONVERTER = HERE.parent
BUILD_MODULE = CONVERTER / "src" / "sse_convert" / "_build.py"
#: Modules in the build environment that the converter never imports, left out of the executable
#: (besides scikit-image and tkinter, above). See :func:`pyinstaller_args`.
EXCLUDED = (
    "PIL",
    "readline",
    "setuptools",
    "pkg_resources",
    "_distutils_hack",
    "pluggy",
    # pytest and what it brings, reached only through SciPy's function-level imports
    # (scipy._lib._array_api, _testutils), which the converter never calls. Added 2026-12-24 by
    # Claude (Opus 5.5, claude-opus-5-5), working as C (week 7), with the project owner's yes.
    "pytest",
    "_pytest",
    "pygments",
    "iniconfig",
    "py",
)
#: What must not be in the executable, checked after every build (:func:`forbidden_entries`): the
#: excluded modules, and what they bring with them (wheel folders such as ``pillow.libs`` and
#: ``scikit_image-*.dist-info``, and the native libraries GNU readline and ncurses' ``libtinfo``).
#: Added 2026-12-24 by Claude (Opus 5.5, claude-opus-5-5), working as C (week 7).
#: Path parts that look like a forbidden name but are not one (see :func:`forbidden_entries`).
NOT_MODULES = frozenset({"py.typed"})
FORBIDDEN = (
    *EXCLUDED,
    "skimage",
    "scikit_image",
    "tkinter",
    "_tkinter",
    "pillow",
    "libreadline",
    "libtinfo",
)


def head_commit() -> str:
    """The commit checked out.

    :returns: the full hash.
    :raises subprocess.CalledProcessError: when git cannot say.
    """
    done = subprocess.run(
        ["git", "-C", str(CONVERTER), "rev-parse", "--verify", "HEAD"],
        capture_output=True,
        text=True,
        check=True,
    )
    return done.stdout.strip()


def pyinstaller_args(dist: Path, work: Path) -> list[str]:
    """PyInstaller's command line.

    :param dist: where the executable goes.
    :param work: PyInstaller's working folder (and where it writes its spec file).
    :returns: the arguments.
    """
    return [
        str(HERE / "sse-convert.py"),
        "--onefile",
        "--console",
        "--name",
        "sse-convert",
        "--distpath",
        str(dist),
        "--workpath",
        str(work / "build"),
        "--specpath",
        str(work),
        "--paths",
        str(CONVERTER / "src"),
        # Not imported by src/ (see the module docstring); keeps 30+ MB out.
        "--exclude-module",
        "skimage",
        "--exclude-module",
        "tkinter",
        # Also not used, but found in the build environment, and each one is a licence to ship
        # (docs/executable-licences.md): Pillow and its 18 native libraries (scikit-image needs
        # it for the tests), GNU readline (GPL-3.0, through Python's readline module, on Linux),
        # setuptools and pytest's pluggy. Added 2026-12-24 by Claude (Opus 5.5,
        # claude-opus-5-5), working as C (week 6). pytest, with Pygments, iniconfig and py, added
        # in week 7 (see EXCLUDED).
        *(arg for module in EXCLUDED for arg in ("--exclude-module", module)),
        "--noconfirm",
        "--clean",
        "--log-level",
        "WARN",
    ]


def forbidden_entries(names: Iterable[str]) -> list[str]:
    """The archive entries that belong to something in :data:`FORBIDDEN`.

    An entry belongs to a forbidden name when any part of its path (split at ``/`` and ``\\``)
    is that name, or starts with it followed by ``.`` or ``-``, ignoring case. So ``PIL.Image``,
    ``PIL/_imaging.cpython-312-x86_64-linux-gnu.so``,
    ``python3.12/lib-dynload/readline.cpython-312-x86_64-linux-gnu.so``, ``libreadline.so.8`` and
    ``pillow.libs/libjpeg-1a2b.so`` all match; ``scipy.io.readline`` would not, because only a
    path part's start counts, and a dotted module name is one part. A ``py.typed`` file (a typing
    marker that any package may ship, :pep:`561`) is not the ``py`` module, so it never matches.

    :param names: entry names, as :func:`archive_names` gives them.
    :returns: the matching names, sorted and without repeats.
    """
    pattern = re.compile(
        "^(?:" + "|".join(re.escape(name) for name in FORBIDDEN) + r")(?:[.\-]|$)", re.IGNORECASE
    )
    return sorted(
        {
            name
            for name in names
            if any(
                pattern.match(part) and part.lower() not in NOT_MODULES
                for part in re.split(r"[/\\]", name)
            )
        }
    )


def archive_names(exe: Path) -> list[str]:
    """Every name in a one-file executable's archive, read with PyInstaller's own reader.

    That is each entry of the outer archive (the bundled native libraries, extension modules and
    data files), each module in the embedded ``PYZ`` archive, and each file in
    ``base_library.zip`` (the part of the standard library that Python needs to start).

    :param exe: the executable PyInstaller built.
    :returns: the names, the outer archive's first.
    :raises PyInstaller.archive.readers.ArchiveReadError: when ``exe`` has no PyInstaller archive.
    """
    from PyInstaller.archive.readers import PKG_ITEM_PYZ, CArchiveReader

    archive = CArchiveReader(str(exe))
    names = list(archive.toc)
    for name, entry in archive.toc.items():
        if entry[-1] == PKG_ITEM_PYZ:
            names.extend(archive.open_embedded_archive(name).toc)
        elif name.endswith(".zip"):
            with zipfile.ZipFile(io.BytesIO(archive.extract(name))) as inner:
                names.extend(inner.namelist())
    return names


def check_archive(exe: Path) -> int:
    """Check that the executable leaves out everything in :data:`FORBIDDEN`, and say so.

    :param exe: the executable to check.
    :returns: 0 if nothing forbidden is in it, 1 if something is (each entry is printed to
        standard error).
    """
    names = archive_names(exe)
    found = forbidden_entries(names)
    if found:
        print(
            f"error: {exe} contains {len(found)} entries that it must leave out "
            "(build_executable.FORBIDDEN):",
            *found,
            sep="\n  ",
            file=sys.stderr,
        )
        return 1
    print(f"checked {len(names)} archive entries of {exe.name}: none of {', '.join(FORBIDDEN)}")
    return 0


def main(argv: list[str] | None = None) -> int:
    """Build the executable and check its archive, or with ``--check-only`` only check.

    :param argv: the command line (default: ``sys.argv[1:]``).
    :returns: 0 on success, 1 if the archive holds something in :data:`FORBIDDEN`.
    """
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--dist", type=Path, help="folder for the executable")
    parser.add_argument("--work", type=Path, help="PyInstaller's working folder")
    parser.add_argument("--commit", help="the commit to name (default: git rev-parse HEAD)")
    parser.add_argument(
        "--check-only",
        type=Path,
        metavar="EXE",
        help="don't build: check this executable's archive for what it must leave out",
    )
    args = parser.parse_args(argv)
    if args.check_only is not None:
        return check_archive(args.check_only)
    if args.dist is None:
        parser.error("--dist is required, unless --check-only is given")
    work = args.work or args.dist.parent / "pyinstaller-work"
    commit = args.commit or head_commit()

    import PyInstaller.__main__

    BUILD_MODULE.write_text(
        '"""Written by packaging/build_executable.py for one build; not in git."""\n\n'
        f'COMMIT = "{commit}"\n',
        encoding="utf-8",
    )
    try:
        PyInstaller.__main__.run(pyinstaller_args(args.dist, work))
    finally:
        BUILD_MODULE.unlink(missing_ok=True)
    exe = args.dist / ("sse-convert.exe" if sys.platform == "win32" else "sse-convert")
    print(f"built {exe} ({exe.stat().st_size / 1e6:.1f} MB) from commit {commit}")
    return check_archive(exe)


if __name__ == "__main__":
    sys.exit(main())
