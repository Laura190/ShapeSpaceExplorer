"""Tests for ``packaging/gather_licences.py``, the executables' THIRD-PARTY-LICENCES.txt.

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as C, 2026-12-25 (week 8, P5
preparation).

The fake wheels made here stand in for the build environment's packages, so the tests need no
PyInstaller and no particular wheels.
"""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "packaging"))
import gather_licences as gl

PYTHON = "3.13.17"


def fake_site_packages(root: Path) -> Path:
    """Make dist-info folders laid out as the real wheels' are (numpy and h5py use licenses/,
    SciPy has LICENSE.txt at the top, PyInstaller has licenses/COPYING.txt)."""
    site = root / "site-packages"
    files = {
        "numpy-2.5.5.dist-info/licenses/LICENSE.txt": "numpy main\r\nwith CRLF\r\n",
        "numpy-2.5.5.dist-info/licenses/numpy/random/LICENSE.md": "numpy random\n",
        "numpy-2.5.5.dist-info/licenses/numpy/fft/pocketfft/LICENSE.md": "pocketfft\n",
        "numpy-2.5.5.dist-info/METADATA": "not a licence\n",
        "scipy-1.18.1.dist-info/LICENSE.txt": "scipy main\n\n\n",
        "scipy-1.18.1.dist-info/RECORD": "not a licence\n",
        "h5py-3.16.0.dist-info/licenses/LICENSE": "h5py main\n",
        "h5py-3.16.0.dist-info/licenses/licenses/hdf5.txt": "hdf5\n",
        "pyinstaller-6.22.3.dist-info/licenses/COPYING.txt": "pyinstaller copying\n",
    }
    for name, text in files.items():
        path = site / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(text.encode())
    return site


@pytest.mark.parametrize("system", gl.SYSTEMS)
def test_every_system_gathers_with_the_kept_texts(tmp_path, system):
    """Every kept text that a section names is in the repository, for each system."""
    text = gl.gather(system, [fake_site_packages(tmp_path)], PYTHON)
    assert text.startswith("Third-party software in sse-convert")
    assert f"({system} executable, Python {PYTHON})" in text
    assert "GNU GENERAL PUBLIC LICENSE" in text  # the repository's LICENSE
    assert "PYTHON SOFTWARE FOUNDATION LICENSE VERSION 2" in text
    for marker in ("numpy main", "scipy main", "h5py main", "hdf5", "pyinstaller copying"):
        assert marker in text
    assert "not a licence" not in text
    assert "\r" not in text


def test_system_specific_sections(tmp_path):
    site = [fake_site_packages(tmp_path)]
    linux = gl.gather("linux", site, PYTHON)
    windows = gl.gather("windows", site, PYTHON)
    macos = gl.gather("macos", site, PYTHON)
    assert "libaec" in linux and "libaec" not in windows and "libaec" not in macos
    assert "GCC RUNTIME LIBRARY EXCEPTION" in linux
    assert "GNU LESSER GENERAL PUBLIC LICENSE" in linux
    assert "TO BE CHECKED IN P5" in windows and "TO BE CHECKED IN P5" not in linux
    for text in (linux, windows, macos):
        assert "bzip2" in text and "XZ Utils" in text


def test_main_text_first_then_the_rest_in_path_order(tmp_path):
    dist_info = fake_site_packages(tmp_path) / "numpy-2.5.5.dist-info"
    names = [p.relative_to(dist_info).as_posix() for p in gl.wheel_texts(dist_info)]
    assert names == [
        "licenses/LICENSE.txt",
        "licenses/numpy/fft/pocketfft/LICENSE.md",
        "licenses/numpy/random/LICENSE.md",
    ]


def test_contents_and_section_numbers_agree(tmp_path):
    text = gl.gather("windows", [fake_site_packages(tmp_path)], PYTHON)
    sections = [s for s in gl.SECTIONS if "windows" in s.systems]
    for number, section in enumerate(sections, 1):
        assert f"  {number}. {section.title}\n" in text
        assert f"{gl.RULE}\n{number}. {section.title}\nLicence: {section.licence}\n" in text


def test_a_missing_package_is_an_error(tmp_path):
    site = fake_site_packages(tmp_path)
    for path in sorted((site / "h5py-3.16.0.dist-info").rglob("*"), reverse=True):
        path.rmdir() if path.is_dir() else path.unlink()
    (site / "h5py-3.16.0.dist-info").rmdir()
    with pytest.raises(gl.MissingText, match="h5py is not installed"):
        gl.gather("linux", [site], PYTHON)


def test_a_package_without_licence_files_is_an_error(tmp_path):
    site = fake_site_packages(tmp_path)
    (site / "scipy-1.18.1.dist-info" / "LICENSE.txt").unlink()
    with pytest.raises(gl.MissingText, match="no licence files"):
        gl.gather("macos", [site], PYTHON)


def test_another_python_needs_its_text_fetched(tmp_path, capsys):
    """A changed Python pin fails until its licence text is kept too."""
    site = fake_site_packages(tmp_path)
    out = tmp_path / "out.txt"
    argv = ["--out", str(out), "--system", "linux", "--site-packages", str(site)]
    assert gl.main([*argv, "--python-version", "3.13.99"]) == 1
    assert "python-3.13.99-license.rst is missing" in capsys.readouterr().err
    assert not out.exists()
    assert gl.main([*argv, "--python-version", PYTHON]) == 0
    assert out.read_text(encoding="utf-8").startswith("Third-party software")


def test_every_kept_text_is_used_and_documented():
    """licences/ holds exactly the texts the sections name, and its README lists each."""
    # One Python text per version the executables carry: 3.13.17 on all three since week 9 (P5).
    pythons = sorted(p.name.split("-")[1] for p in gl.KEPT.glob("python-*-license.rst"))
    assert pythons == ["3.13.17"]
    named = {
        source.name.format(python=version)
        for section in gl.SECTIONS
        for source in section.sources
        if isinstance(source, gl.Kept)
        for version in pythons
    }
    kept = {p.name for p in gl.KEPT.iterdir() if p.is_file() and not p.name.startswith(".")}
    kept -= {"README.md"}
    assert kept == named
    readme = (gl.KEPT / "README.md").read_text(encoding="utf-8")
    for name in named:
        assert f"`{name}`" in readme


def test_release_refuses_a_note_still_to_be_checked(tmp_path, capsys):
    """--release fails on Windows while the Microsoft runtime's note says TO BE CHECKED; the
    other systems have no such note. Added 2026-12-26 by Claude (Opus 5.5, claude-opus-5-5) as
    C (week 9, P5)."""
    site = fake_site_packages(tmp_path)
    out = tmp_path / "out.txt"
    base = ["--out", str(out), "--site-packages", str(site), "--python-version", PYTHON]
    assert gl.main([*base, "--system", "windows"]) == 0
    assert gl.main([*base, "--system", "windows", "--release"]) == 1
    assert "still to be checked" in capsys.readouterr().err
    assert gl.main([*base, "--system", "linux", "--release"]) == 0
