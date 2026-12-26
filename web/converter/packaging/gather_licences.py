"""Write the THIRD-PARTY-LICENCES.txt that ships beside an executable (P5 preparation).

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as C, 2026-12-25 (week 8).

An executable carries Python, numpy, SciPy, h5py with HDF5, their native libraries and
PyInstaller's bootloader. Their licences ask for their texts to go with it. This script puts every
text into one file, in the order of ``SECTIONS``:

- texts that are in the build environment (the wheels' ``dist-info`` folders) are copied from
  there, so they match what was built;
- texts that are not (Python's, libaec's, the GCC runtime's, ...) come from ``licences/`` beside
  this script, where ``licences/README.md`` says where each was fetched.

Run it in the build environment, after the build::

    python packaging/gather_licences.py --out dist/THIRD-PARTY-LICENCES.txt

``--system``, ``--site-packages`` and ``--python-version`` default to the running Python's. Giving
them makes a draft for another system, from that system's wheels unpacked into a folder.

What each executable contains, and why each section is there:
``docs/executable-licences.md``. Shipping the file is P5's work; this script only writes it.
Only the standard library is used.

``--release`` also fails while any section still holds a note saying "TO BE CHECKED" (the
Microsoft runtime's, on Windows), so a placeholder can't reach a release. The executables
workflow runs without it, since its artifacts are not releases; P5's release job runs with it.

Exit status: 0 when the file is written, 1 when a text is missing (or, with ``--release``, a
note is still to be checked).

*Updated 2026-12-26 by Claude (Opus 5.5, ``claude-opus-5-5``), working as C (week 9, P5):
``--release``, and the workflow writes the file into each artifact.*
"""

from __future__ import annotations

import argparse
import platform
import sys
import sysconfig
from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path

HERE = Path(__file__).resolve().parent
KEPT = HERE / "licences"
"""Texts that are not in the build environment (``licences/README.md``)."""
REPO_LICENSE = HERE.parents[2] / "LICENSE"
"""The repository's licence, which is the converter's."""

SYSTEMS = ("linux", "windows", "macos")
RULE = "=" * 78


@dataclass(frozen=True)
class Kept:
    """A text kept in ``licences/``. ``{python}`` in the name is the Python version."""

    name: str


@dataclass(frozen=True)
class Wheel:
    """The licence files of an installed package: its ``dist-info`` ``licenses/`` folder, or the
    ``LICENSE*`` and ``COPYING*`` files at the top of ``dist-info`` if it has none."""

    package: str


@dataclass(frozen=True)
class Note:
    """Words in place of a text that can't be shipped from here."""

    text: str


@dataclass(frozen=True)
class Section:
    """One component of the executables, and where its text comes from."""

    title: str
    """The component, as the file's contents list names it."""
    licence: str
    """Its licence, as an SPDX expression or in words."""
    systems: tuple[str, ...]
    """The systems whose executables contain it."""
    sources: tuple[Kept | Wheel | Note | Path, ...]
    """Where the text comes from, in order."""


ALL = SYSTEMS
SECTIONS: tuple[Section, ...] = (
    Section(
        "sse-convert, the ShapeSpaceExplorer converter",
        "GPL-2.0-or-later",
        ALL,
        (REPO_LICENSE,),
    ),
    Section(
        "Python, its standard library, and the software built into it (expat, libmpdec, "
        "libffi, zlib, OpenSSL and others listed in the text)",
        "PSF-2.0, plus each piece's own licence (OpenSSL 3: Apache-2.0)",
        ALL,
        (Kept("python-{python}-license.rst"),),
    ),
    Section(
        "PyInstaller: the bootloader and loader (GPL-2.0-or-later WITH Bootloader-exception) "
        "and the run-time hooks pyi_rth_inspect, pyi_rth_multiprocessing, pyi_rth_pkgutil "
        "(Apache-2.0)",
        "GPL-2.0-or-later WITH Bootloader-exception AND Apache-2.0",
        ALL,
        (Wheel("pyinstaller"),),
    ),
    Section(
        "NumPy, with the code it vendors, and the libraries its wheel bundles (OpenBLAS, "
        "LAPACK, the GCC Fortran runtime; on Windows and Linux)",
        "BSD-3-Clause AND 0BSD AND MIT AND Zlib AND CC0-1.0, plus the bundled libraries' "
        "licences in the text",
        ALL,
        (Wheel("numpy"),),
    ),
    Section(
        "SciPy, and the libraries its wheel bundles (OpenBLAS, LAPACK, the GCC Fortran "
        "runtime, libquadmath)",
        "BSD-3-Clause, plus the bundled libraries' licences in the text",
        ALL,
        (Wheel("scipy"),),
    ),
    Section(
        "h5py, with the HDF5 library and the code it vendors (LZF, PyTables, Python, stdint), "
        "and zlib on Windows and macOS",
        "BSD-3-Clause, HDF5's BSD-style licence, and the vendored code's licences",
        ALL,
        (Wheel("h5py"),),
    ),
    Section(
        "libaec and libsz, HDF5's szip filter (in h5py's Linux wheel)",
        "BSD-2-Clause",
        ("linux",),
        (Kept("libaec-1.1.4-LICENSE.txt"),),
    ),
    Section(
        "libbzip2, for Python's bz2 module",
        "bzip2-1.0.6",
        ALL,
        (Kept("bzip2-1.0.8-LICENSE.txt"),),
    ),
    Section(
        "liblzma (XZ Utils), for Python's lzma module",
        "public domain (liblzma 5.2.5)",
        ALL,
        (Kept("xz-5.2.5-COPYING.txt"),),
    ),
    Section(
        "The GCC runtime libraries libstdc++ and libgcc_s (from the build system)",
        "GPL-3.0-or-later WITH GCC-exception-3.1",
        ("linux",),
        (Kept("gcc-COPYING3.txt"), Kept("gcc-COPYING.RUNTIME.txt")),
    ),
    Section(
        "libquadmath, the GCC quad-precision maths library (in SciPy's Linux wheel): the full "
        "text of the licence SciPy's text names",
        "LGPL-2.1-or-later",
        ("linux",),
        (Kept("gcc-COPYING.LIB.txt"),),
    ),
    Section(
        "The Microsoft Visual C++ runtime (VCRUNTIME140.dll, VCRUNTIME140_1.dll, msvcp140) "
        "and the Universal C Runtime (ucrtbase.dll, api-ms-win-*.dll)",
        "Microsoft's terms for redistributable code",
        ("windows",),
        (
            Note(
                "These files are Microsoft's, redistributed under the terms Microsoft sets for "
                "Visual Studio's redistributable code. They are not open-source software. "
                "TO BE CHECKED IN P5: the terms that apply, and what they ask to be shipped."
            ),
        ),
    ),
)


class MissingText(Exception):
    """A licence text that should be there is not."""


def current_system() -> str:
    """Name the system this Python runs on, as ``SYSTEMS`` does.

    :returns: ``linux``, ``windows`` or ``macos``.
    """
    return {"win32": "windows", "darwin": "macos"}.get(sys.platform, "linux")


def find_dist_info(package: str, site_packages: Sequence[Path]) -> Path:
    """Find an installed package's ``dist-info`` folder.

    :param package: the package's name, lowercase, as in its wheel's file name.
    :param site_packages: the folders to look in, in order.
    :returns: the first ``<package>-<version>.dist-info`` found.
    :raises MissingText: if none of the folders has the package.
    """
    for folder in site_packages:
        found = sorted(folder.glob(f"{package}-*.dist-info"))
        if found:
            return found[0]
    raise MissingText(f"{package} is not installed in {', '.join(map(str, site_packages))}")


def wheel_texts(dist_info: Path) -> list[Path]:
    """List a package's licence files, as ``Wheel`` describes.

    :param dist_info: the package's ``dist-info`` folder.
    :returns: the files, the top-level ``LICENSE*`` file first, then the rest in path order.
    :raises MissingText: if there are none.
    """
    licenses = dist_info / "licenses"
    if licenses.is_dir():
        files = sorted(p for p in licenses.rglob("*") if p.is_file())
    else:
        files = sorted(
            p
            for p in dist_info.iterdir()
            if p.is_file() and p.name.upper().startswith(("LICENSE", "LICENCE", "COPYING"))
        )
    if not files:
        raise MissingText(f"no licence files in {dist_info}")
    # The main text first: a LICENSE file directly in licenses/ (numpy's lists what it bundles).
    files.sort(key=lambda p: p.parent != licenses or not p.name.upper().startswith("LICENSE"))
    return files


def read_text(path: Path) -> str:
    """Read a text file, with ``\\n`` line ends and no trailing blank lines.

    :param path: the file.
    :returns: its text.
    """
    return path.read_bytes().decode("utf-8").replace("\r\n", "\n").rstrip() + "\n"


def section_text(
    section: Section, number: int, site_packages: Sequence[Path], python_version: str
) -> str:
    """Write one section: a heading, then every text it names.

    :param section: the section.
    :param number: its number in the file.
    :param site_packages: where installed packages are.
    :param python_version: the Python version the executable carries (``3.13.17``).
    :returns: the section's text.
    :raises MissingText: if a text is missing.
    """
    parts = [f"{RULE}\n{number}. {section.title}\nLicence: {section.licence}\n{RULE}\n"]
    for source in section.sources:
        if isinstance(source, Note):
            parts.append(source.text + "\n")
            continue
        if isinstance(source, Wheel):
            dist_info = find_dist_info(source.package, site_packages)
            for path in wheel_texts(dist_info):
                parts.append(f"--- {dist_info.name}/{path.relative_to(dist_info).as_posix()}\n")
                parts.append(read_text(path))
            continue
        path = (
            KEPT / source.name.format(python=python_version) if isinstance(source, Kept) else source
        )
        if not path.is_file():
            raise MissingText(f"{section.title.split(',')[0]}: {path} is missing")
        parts.append(f"--- {path.name}\n")
        parts.append(read_text(path))
    return "\n".join(parts)


def gather(system: str, site_packages: Sequence[Path], python_version: str) -> str:
    """Write the whole file for one system.

    :param system: one of ``SYSTEMS``.
    :param site_packages: where installed packages are.
    :param python_version: the Python version the executable carries.
    :returns: the file's text.
    :raises MissingText: if a text is missing.
    """
    sections = [s for s in SECTIONS if system in s.systems]
    contents = "\n".join(f"  {i}. {s.title}" for i, s in enumerate(sections, 1))
    head = (
        "Third-party software in sse-convert, the ShapeSpaceExplorer converter\n"
        f"({system} executable, Python {python_version})\n\n"
        "This executable contains the converter and the software below. Each section gives\n"
        "the component, its licence, and the full licence texts that apply to it.\n\n"
        f"Contents:\n{contents}\n"
    )
    body = [section_text(s, i, site_packages, python_version) for i, s in enumerate(sections, 1)]
    return head + "\n" + "\n".join(body)


def main(argv: list[str] | None = None) -> int:
    """Write the file.

    :param argv: the command-line arguments, or None for ``sys.argv``.
    :returns: the exit status.
    """
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--out", type=Path, required=True, help="the file to write")
    parser.add_argument("--system", choices=SYSTEMS, default=current_system())
    parser.add_argument(
        "--site-packages",
        type=Path,
        action="append",
        help="where the packages are (repeatable); default: this Python's",
    )
    parser.add_argument("--python-version", default=platform.python_version())
    parser.add_argument(
        "--release",
        action="store_true",
        help='fail while a note still says "TO BE CHECKED" (for a release, not an artifact)',
    )
    args = parser.parse_args(argv)
    site_packages = args.site_packages or [Path(sysconfig.get_paths()["purelib"])]
    try:
        text = gather(args.system, site_packages, args.python_version)
    except MissingText as error:
        print(f"ERROR {error}", file=sys.stderr)
        return 1
    if args.release:
        unchecked = [
            s.title.split(",")[0]
            for s in SECTIONS
            if args.system in s.systems
            and any(isinstance(n, Note) and "TO BE CHECKED" in n.text for n in s.sources)
        ]
        if unchecked:
            print(
                f"ERROR not ready for a release: still to be checked: {'; '.join(unchecked)}",
                file=sys.stderr,
            )
            return 1
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(text, encoding="utf-8", newline="\n")
    print(f"wrote {args.out} ({len(text.splitlines())} lines)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
