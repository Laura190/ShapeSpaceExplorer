"""Tests of ``packaging/prune_build_env.py``, which empties CI's build environment of extras (P1).

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-24 (week 6).

No package is uninstalled here: the real environment is only listed.
"""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "packaging"))
import prune_build_env as prune


def test_closure_follows_requirements_and_ignores_unknown_names():
    graph = {"a": ["b"], "b": ["c", "missing"], "c": ["a"], "x": ["y"]}
    assert prune.closure(["a"], lambda n: graph.get(n, [])) == {"a", "b", "c", "missing"}


def test_required_evaluates_markers_and_drops_extras():
    dist = SimpleNamespace(
        requires=[
            "Numpy>=2",
            'colorama; sys_platform == "never"',
            'pytest; extra == "test"',
            'packaging; python_version >= "3"',
        ]
    )
    assert prune.required(dist) == ["numpy", "packaging"]


def test_keeps_what_the_executable_and_its_build_need():
    names = prune.unneeded()
    for kept in ("numpy", "h5py", "scipy", "pytest", "sse-convert"):
        assert kept not in names
    # The development environment has scikit-image for the tests; the executable doesn't need it.
    assert "scikit-image" in names


def test_lists_without_uninstalling(monkeypatch, capsys):
    def refuse(*args, **kwargs):
        raise AssertionError("pip must not run without --uninstall")

    monkeypatch.setattr(subprocess, "run", refuse)
    assert prune.main([]) == 0
    assert "not needed by the executable" in capsys.readouterr().out
