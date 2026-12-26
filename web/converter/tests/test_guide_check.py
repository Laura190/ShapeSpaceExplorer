"""Tests for ``packaging/guide_check.py``: the guide's commands are found on every system.

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-26 (week 9, P3).

The commands themselves run in ``executables.yml``'s guide job, on Windows, macOS and Linux.
These tests read the real guide pages, so a change that moves or splits a command fails here
too, on any system, before the executables are built.
"""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "packaging"))

import guide_check as gc


@pytest.mark.parametrize("system", ["Windows", "Darwin", "Linux"])
def test_every_command_is_found(system: str) -> None:
    """Each system gets its --version, convert and check commands, and the pipx steps."""
    guide = gc.Guide(system)
    assert "--version" in guide.exe_version
    assert gc.VERSION_LINE.match(guide.version_example)
    assert " convert " in guide.convert and guide.convert.endswith("--groups-mat")
    assert " check " in guide.check
    assert guide.check_example.startswith("ok ")
    assert any(gc.GIT_URL in c for c in guide.pipx_install)
    assert guide.pipx_upgrade == "pipx upgrade sse-convert"
    assert guide.pipx_uninstall == "pipx uninstall sse-convert"
    name, size = guide.artifact_zip()
    assert name.startswith("sse-convert-") and name.endswith(".zip") and size > 0


def test_each_system_has_its_own_commands() -> None:
    """Windows types PowerShell's commands, macOS removes the mark, Linux unpacks by hand."""
    win, mac, lin = gc.Guide("Windows"), gc.Guide("Darwin"), gc.Guide("Linux")
    assert win.exe_version.startswith(".\\sse-convert.exe")
    assert gc.WIN_ANALYSIS in win.convert and gc.WIN_BUNDLE in win.convert
    assert gc.WIN_BUNDLE in win.check
    assert win.get_pipx[0].startswith("py -m pip install")
    assert "py -m pipx" in win.pipx_fallback
    assert mac.unquarantine == "xattr -d com.apple.quarantine sse-convert"
    assert mac.no_xattr_message.startswith("No such xattr")
    assert mac.get_pipx[0] == "brew install pipx"
    assert lin.linux_block[0].startswith("unzip ") and lin.linux_block[-1] == lin.exe_version
    assert lin.get_pipx[0].startswith("sudo apt install")
    for guide in (mac, lin):
        assert gc.POSIX_ANALYSIS in guide.convert and gc.POSIX_BUNDLE in guide.convert
        assert gc.POSIX_BUNDLE in guide.check


def test_swap_quotes_posix_paths_and_names_the_pipx_command(tmp_path: Path) -> None:
    """A path with a space is quoted on macOS and Linux; pipx types ``sse-convert``."""
    guide = gc.Guide("Linux")
    swaps = {gc.POSIX_ANALYSIS: '"/a b/in"', gc.POSIX_BUNDLE: '"/a b/out"'}
    command = gc.swap(guide.convert, swaps, program="sse-convert")
    assert command.startswith('sse-convert convert "/a b/in" "/a b/out" --dataset-id')
    assert gc.swap(guide.check, swaps) == './sse-convert check "/a b/out"'


def test_sections_find_indented_blocks(tmp_path: Path) -> None:
    """A fence inside a numbered step is found, its indentation removed; headings repeat-checked."""
    page = tmp_path / "p.markdown"
    page.write_text(
        "# Title\n\n## One\n\n1. Step:\n\n   ```bash\n   echo hi\n   ```\n\n## Title\n",
        encoding="utf-8",
    )
    found = gc.sections(page)
    assert found["One"].blocks("bash") == ["echo hi"]
    page.write_text("## A\n\n## A\n", encoding="utf-8")
    with pytest.raises(LookupError, match="two headings"):
        gc.sections(page)


def test_a_zip_name_in_a_release_link_is_still_found(monkeypatch) -> None:
    """The table's zip name may become a link to a release page (A's review of #138)."""
    guide = gc.Guide("Windows")
    monkeypatch.setattr(
        guide,
        "download_table",
        [
            "| System | Zip file | Inside it | Size |",
            "|---|---|---|---|",
            "| Windows | [`sse-convert-Windows-X64.zip`](https://example.org/r/x.zip) "
            "| `sse-convert.exe` | 54 MB |",
        ],
    )
    assert guide.artifact_zip() == ("sse-convert-Windows-X64.zip", 54.0)


@pytest.mark.parametrize(("built", "note"), [(True, "this build has"), (False, "pipx's install")])
def test_only_the_download_compares_python_with_the_example(built: bool, note: str) -> None:
    """A pipx install runs on the Python pipx chose; only the executable's must match the guide.

    Added 2026-12-26 by Claude (Opus 5.5, ``claude-opus-5-5``) as C: run 51968247455 noted the
    pipx route's Python 3.12.10 against the download's 3.13.17 example.
    """
    from sse_convert import __version__

    guide = gc.Guide("Linux")
    commit = "0123456789ab" + "0" * 28
    line = f"sse-convert {__version__} (commit {commit[:12]}; Python 3.11.2 on Linux)"
    checks = gc.Checks("test")
    gc.check_version_line(
        checks, gc.Result("sse-convert --version", 0, line, 0.1), guide, commit, built=built
    )
    assert not checks.failures
    assert len(checks.notes) == 1 and note in checks.notes[0]
