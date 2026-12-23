"""Tests on the committed fixture bundle ``web/fixtures/exp1-subset/`` (ticket F6).

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-22 (ticket F6).

The fixture is a converter output that is committed, so CI can test it without the real data:
it must pass every §11 check with hashes, match the schemas and stay under 1 MB. With the real
Experiment 1 folder present, the last test converts it again with the options the manifest
records and compares every file byte for byte, which shows that the fixture is what the
converter writes today. Without the folder (in CI) that test is skipped.
"""

from __future__ import annotations

import json
import os
from pathlib import Path

import jsonschema
import pytest

from sse_convert.bundle import check_bundle, iter_file_refs, read_json, read_manifest
from sse_convert.cli import read_ids
from sse_convert.model import Group, parse_ranges
from sse_convert.writer import Options, convert

WEB = Path(__file__).resolve().parents[2]
FIXTURE = WEB / "fixtures" / "exp1-subset"
TRACKS = WEB / "fixtures" / "exp1-subset.tracks.txt"
EXPECTED = WEB / "fixtures" / "exp1-subset.expected.json"
EXP1 = Path(
    os.environ.get(
        "SSE_EXPERIMENT1",
        Path.home() / "Documents" / "sse_example_data" / "experiment1" / "extracted",
    )
)
LIMIT = 1_000_000


def schema(name: str) -> dict:
    """Load one of ``web/schema/*.schema.json``.

    :param name: the file name.
    :returns: the schema.
    """
    return json.loads((WEB / "schema" / name).read_text(encoding="utf-8"))


def test_fixture_passes_every_check_with_hashes():
    assert check_bundle(FIXTURE, verify_hashes=True) == []


def test_fixture_matches_the_schemas():
    m = read_manifest(FIXTURE)
    jsonschema.validate(m, schema("manifest.schema.json"))
    jsonschema.validate(
        read_json(FIXTURE, m["layers"]["tracks"]["index"]), schema("tracks-index.schema.json")
    )
    jsonschema.validate(
        read_json(FIXTURE, m["layers"]["groups"]["file"]), schema("groups.schema.json")
    )


def test_fixture_is_small_and_complete():
    """Under 1 MB; every layer, several chunks, both groups; no file the manifest does not list."""
    files = sorted(p.relative_to(FIXTURE).as_posix() for p in FIXTURE.rglob("*") if p.is_file())
    assert sum((FIXTURE / f).stat().st_size for f in files) < LIMIT
    m = read_manifest(FIXTURE)
    assert files == sorted(["manifest.json", *(ref["path"] for _, ref in iter_file_refs(m))])
    assert set(m["layers"]) == {"points", "features", "groups", "shapes", "tracks"}
    assert len(m["layers"]["shapes"]["chunks"]) > 1
    assert m["converter"]["options"]["subset_tracks"] == sorted(read_ids(str(TRACKS)))
    stacks = {r["stack"] for r in read_json(FIXTURE, m["layers"]["tracks"]["index"])["tracks"]}
    groups = read_json(FIXTURE, m["layers"]["groups"]["file"])["groups"]
    assert all(stacks & set(g["stacks"]) for g in groups) and len(groups) == 2


@pytest.mark.skipif(
    not EXP1.is_dir(), reason=f"Experiment 1 is not at {EXP1} (set SSE_EXPERIMENT1)"
)
def test_fixture_is_what_the_converter_writes(tmp_path):
    """Convert Experiment 1 again with the recorded options; every file must be identical."""
    m = read_manifest(FIXTURE)
    recorded = m["converter"]["options"]
    out = tmp_path / "exp1-subset"
    convert(
        EXP1,
        out,
        Options(
            dataset=m["dataset"],
            calibration=m["calibration"],
            groups=[Group(name, parse_ranges(r)) for name, r in recorded["groups"].items()],
            layers=recorded["layers"],
            chunk_size=recorded["chunk_size"],
            check_contours=recorded["check_contours"],
            check_med=recorded["check_med"],
            created=m["created"],
            subset_tracks=read_ids(str(TRACKS)),
        ),
    )
    for p in sorted(FIXTURE.rglob("*")):
        if p.is_file() and p.name != "manifest.json":
            rel = p.relative_to(FIXTURE)
            assert (out / rel).read_bytes() == p.read_bytes(), f"{rel} differs"
    # The manifest too, except which build wrote it: the version is raised on every converter
    # change and the commit differs every time, so neither may make the fixture stale (P1
    # versioning; updated 2026-12-23 by Claude (Opus 5.5, ``claude-opus-5-5``) as C).
    assert without_build(read_manifest(out)) == without_build(m)


def without_build(manifest: dict) -> dict:
    """A manifest without the fields that say which converter build wrote it.

    :param manifest: a manifest.
    :returns: a copy without ``converter.version``, ``commit`` and ``uncommitted_changes``.
    """
    copy = json.loads(json.dumps(manifest))
    for key in ("version", "commit", "uncommitted_changes"):
        copy["converter"].pop(key, None)
    return copy


@pytest.mark.skipif(
    not EXP1.is_dir(), reason=f"Experiment 1 is not at {EXP1} (set SSE_EXPERIMENT1)"
)
def test_fixture_expected_values_come_from_the_source_files():
    """The values the contract test checks in the fixture, read again from Experiment 1.

    Added 2026-12-23 after A's review. To rebuild the file after a deliberate change, run
    ``write_expected(EXPECTED, expected_values(EXP1, read_ids(str(TRACKS))))``.
    """
    from expected_values import expected_values

    got = expected_values(EXP1, read_ids(str(TRACKS)))
    assert json.loads(EXPECTED.read_text(encoding="utf-8")) == json.loads(json.dumps(got))
