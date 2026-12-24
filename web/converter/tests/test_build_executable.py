"""Tests of the archive check in ``packaging/build_executable.py`` (P1, week 7).

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-24 (week 7).

Nothing is built here, and PyInstaller isn't needed: the names are the kind the archive reader
gives on each system (taken from local and CI builds). The check on a real executable runs in the
executables workflow, after every build.
"""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "packaging"))
import build_executable as build

#: Entries of a clean Linux build (``c18-archive-check``, 2026-12-24), and their kinds on Windows
#: and macOS.
CLEAN = [
    "h5py.libs/libhdf5-9e18f0c6.so.320.0.0",
    "libpython3.12.so.1.0",
    "libstdc++.so.6",
    "numpy-2.5.5.dist-info/licenses/LICENSE.txt",
    "python3.12/lib-dynload/termios.cpython-312-x86_64-linux-gnu.so",
    "scipy/io/matlab/_mio5_utils.cpython-312-x86_64-linux-gnu.so",
    "scipy.libs/libquadmath-2284e583.so.0.0.0",
    "base_library.zip",
    "re/_parser.pyc",
    "scipy.io.matlab",
    "sse_convert.cli",
    "pyi_rth_pkgutil",
    "h5py\\h5t.cp312-win_amd64.pyd",
    "python312.dll",
    "Python.framework/Versions/3.12/Python",
    # Neighbours of forbidden names that must not match.
    "pilot",
    "readlines_helper",
    "scipy.io.readline",
    "packaging.version",
    "numpy/py.typed",
    "pydoc",
    "py_compile",
    "pyexpat.cpython-312-x86_64-linux-gnu.so",
    "pyimod02_importers",
]

#: One entry for each way an excluded package has been seen, or could come back.
DIRTY = [
    "PIL.Image",
    "PIL/_imaging.cpython-312-x86_64-linux-gnu.so",
    "PIL\\_imaging.cp312-win_amd64.pyd",
    "PIL/.dylibs/libjpeg.62.dylib",
    "pillow.libs/libjpeg-a1b2c3.so.62.4.0",
    "pillow-13.0.0.dist-info/METADATA",
    "python3.12/lib-dynload/readline.cpython-312-x86_64-linux-gnu.so",
    "readline",
    "libreadline.so.8",
    "libtinfo.so.6",
    "setuptools._vendor.packaging",
    "pkg_resources",
    "_distutils_hack",
    "pluggy._hooks",
    "skimage.measure",
    "scikit_image-0.26.0.dist-info/RECORD",
    "tkinter",
    "_tkinter.cpython-312-x86_64-linux-gnu.so",
    "pytest",
    "_pytest.config.findpaths",
    "pygments.lexers.python",
    "iniconfig._parse",
    "py",
]


def test_a_clean_archive_has_nothing_forbidden():
    assert build.forbidden_entries(CLEAN) == []


@pytest.mark.parametrize("entry", DIRTY)
def test_each_excluded_package_is_found(entry):
    assert build.forbidden_entries([*CLEAN, entry]) == [entry]


def test_every_excluded_module_is_forbidden():
    """An exclusion added to the build is checked too, without a second list to keep in step."""
    assert set(build.EXCLUDED) <= set(build.FORBIDDEN)
    for module in build.EXCLUDED:
        assert build.forbidden_entries([f"{module}.sub"]) == [f"{module}.sub"]


def test_check_archive_fails_and_names_the_entries(monkeypatch, tmp_path, capsys):
    monkeypatch.setattr(build, "archive_names", lambda exe: [*CLEAN, "PIL.Image", "pluggy"])
    assert build.check_archive(tmp_path / "sse-convert") == 1
    err = capsys.readouterr().err
    assert "must leave out" in err
    assert "PIL.Image" in err
    assert "pluggy" in err


def test_check_archive_passes_a_clean_archive(monkeypatch, tmp_path, capsys):
    monkeypatch.setattr(build, "archive_names", lambda exe: CLEAN)
    assert build.check_archive(tmp_path / "sse-convert") == 0
    assert f"checked {len(CLEAN)} archive entries" in capsys.readouterr().out


def test_check_only_needs_no_dist(monkeypatch, tmp_path):
    seen = []
    monkeypatch.setattr(build, "check_archive", lambda exe: seen.append(exe) or 0)
    assert build.main(["--check-only", str(tmp_path / "x")]) == 0
    assert seen == [tmp_path / "x"]


def test_a_build_needs_dist():
    with pytest.raises(SystemExit):
        build.main([])


def test_archive_names_reads_a_real_executable_when_one_is_given():
    """Set ``SSE_EXECUTABLE`` to a built file to run the reader on it (skipped otherwise)."""
    import os

    exe = os.environ.get("SSE_EXECUTABLE")
    if not exe:
        pytest.skip("SSE_EXECUTABLE not set")
    pytest.importorskip("PyInstaller")
    names = build.archive_names(Path(exe))
    assert any(name.startswith("sse_convert") for name in names)
    assert "base_library.zip" in names
    assert any(name.endswith(".pyc") for name in names)
