"""Checks that the converter is installed with its command-line entry point (ticket F2).

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as A, 2026-12-21.
"""

from importlib.metadata import entry_points, version

import sse_convert


def test_installed_version_matches_package_version():
    """The installed distribution and ``sse_convert.__version__`` give the same version."""
    assert version("sse-convert") == sse_convert.__version__


def test_command_line_entry_point_is_registered():
    """Installing the package registers the ``sse-convert`` command."""
    commands = entry_points(group="console_scripts", name="sse-convert")
    assert [command.value for command in commands] == ["sse_convert.cli:main"]
