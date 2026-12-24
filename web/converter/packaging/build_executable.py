"""Build the converter as one executable file with PyInstaller (P1).

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-23 (week 5).

Usage, from ``web/converter`` with the build environment active
(``pip install -r requirements-dev.txt -r packaging/requirements-build.txt``)::

    python packaging/build_executable.py --dist DIR [--commit SHA] [--work DIR]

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
carry fewer licences (``docs/executable-licences.md``).
"""

from __future__ import annotations

import argparse
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
CONVERTER = HERE.parent
BUILD_MODULE = CONVERTER / "src" / "sse_convert" / "_build.py"
#: Modules in the build environment that the converter never imports, left out of the executable
#: (besides scikit-image and tkinter, above). See :func:`pyinstaller_args`.
EXCLUDED = ("PIL", "readline", "setuptools", "pkg_resources", "_distutils_hack", "pluggy")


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
        # claude-opus-5-5), working as C (week 6).
        *(arg for module in EXCLUDED for arg in ("--exclude-module", module)),
        "--noconfirm",
        "--clean",
        "--log-level",
        "WARN",
    ]


def main(argv: list[str] | None = None) -> int:
    """Build the executable.

    :param argv: the command line (default: ``sys.argv[1:]``).
    :returns: 0 on success.
    """
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--dist", type=Path, required=True, help="folder for the executable")
    parser.add_argument("--work", type=Path, help="PyInstaller's working folder")
    parser.add_argument("--commit", help="the commit to name (default: git rev-parse HEAD)")
    args = parser.parse_args(argv)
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
    return 0


if __name__ == "__main__":
    sys.exit(main())
