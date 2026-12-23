"""Tests for the bundle writer (ticket C3) on the synthetic folders of ``conftest.py``.

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-22 (ticket C3).

Every test converts the nine-shape synthetic folder (three format mixes) and reads the bundle
back. They cover the round trip, the JSON schemas, the §11 checks, the refusals the spec puts
outside §11, and how the output folder is replaced.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import jsonschema
import numpy as np
import pytest
from conftest import CELL_INDICES, STACKS, N, Synthetic

from sse_convert import writer
from sse_convert.bundle import (
    BundleError,
    cast,
    check_bundle,
    check_groups,
    read_array,
    read_json,
    read_manifest,
    track_record,
)
from sse_convert.cli import main
from sse_convert.model import Group
from sse_convert.poly2mask import track_centres
from sse_convert.writer import ConvertError, Options, convert

SCHEMA_DIR = Path(__file__).resolve().parents[2] / "schema"
DATASET = {"id": "test-data", "revision": "1", "title": "Synthetic", "licence": "CC-BY-4.0"}
# Track ids are BigCellDataStruct entries: entries 1 and 3 have no frames.
TRACK_OF_SHAPE = [0, 0, 0, 2, 2, 2, 2, 4, 4]
FRAME_OF_SHAPE = [0, 1, 2, 0, 1, 2, 3, 0, 1]


def options(**kw) -> Options:
    """Options for the synthetic folder: small chunks, two groups, a calibration."""
    base = {
        "dataset": dict(DATASET),
        "calibration": {"pixel_size_um": 0.322, "frame_interval_min": 5.0},
        "groups": [Group("early", [1, 2]), Group("late", [46])],
        "chunk_size": 4,
        "created": "2026-12-22T10:00:00Z",
    }
    return Options(**(base | kw))


@pytest.fixture
def bundle(synthetic: Synthetic, tmp_path: Path) -> tuple[Synthetic, Path, dict]:
    out = tmp_path / "bundle"
    manifest = convert(synthetic.folder, out, options())
    return synthetic, out, manifest


def schema(name: str) -> dict:
    return json.loads((SCHEMA_DIR / name).read_text(encoding="utf-8"))


def test_round_trip(bundle):
    syn, out, m = bundle
    pts = m["layers"]["points"]["files"]
    np.testing.assert_array_equal(read_array(out, pts["score"]), syn.score)
    assert read_array(out, pts["stack"]).tolist() == STACKS
    assert read_array(out, pts["piece"]).tolist() == CELL_INDICES
    assert read_array(out, pts["track"]).tolist() == TRACK_OF_SHAPE
    assert read_array(out, pts["frame"]).tolist() == FRAME_OF_SHAPE

    # Outlines: find each shape through points.chunk / points.slot.
    chunk, slot = read_array(out, pts["chunk"]), read_array(out, pts["slot"])
    chunks = [read_array(out, c["outlines"]) for c in m["layers"]["shapes"]["chunks"]]
    for i in range(N):
        stored = chunks[chunk[i]][slot[i]]
        np.testing.assert_array_equal(stored[:, 0], syn.outlines[i].real.astype(np.float32))
        np.testing.assert_array_equal(stored[:, 1], syn.outlines[i].imag.astype(np.float32))

    # Features: Area as written; Solidity has one empty element.
    items = {f["name"]: f for f in m["layers"]["features"]["items"]}
    assert list(items) == ["Area", "Solidity"]
    assert items["Area"]["kind"] == "area" and items["Area"]["unit"] == "px^2"
    np.testing.assert_array_equal(
        read_array(out, items["Area"]["file"]), syn.area.astype(np.float32)
    )
    assert items["Solidity"]["missing"] == 1
    assert np.isnan(read_array(out, items["Solidity"]["file"])[4])

    # Tracks: contours exactly, centres of mass as computed from them.
    records = read_json(out, m["layers"]["tracks"]["index"])["tracks"]
    assert [r["id"] for r in records] == [0, 2, 4]
    assert [r["cells"] for r in records] == [[1], [2, 5], [1]]
    assert [r["pieces"] for r in records] == [[1], [2, 3], [4]]
    blocks = [(out / b["path"]).read_bytes() for b in m["layers"]["tracks"]["blocks"]]
    for r in records:
        rec = track_record(blocks[r["raw"]["block"]], r["raw"]["offset"], r["n_frames"])
        expect = syn.contours[r["first_shape"] : r["first_shape"] + r["n_frames"]]
        for got, want in zip(rec["contours"], expect, strict=True):
            np.testing.assert_array_equal(got, want)
        centres, _ = track_centres([c.astype(np.int64) for c in expect])
        np.testing.assert_array_equal(rec["com"], centres.astype(np.float32))

    groups = read_json(out, m["layers"]["groups"]["file"])["groups"]
    assert groups == [{"name": "early", "stacks": [1, 2]}, {"name": "late", "stacks": [46]}]


def test_manifest_contents(bundle):
    _, out, m = bundle
    assert m == read_manifest(out)
    assert m["counts"] == {"shapes": 9, "stacks": 3, "chunks": 3, "tracks": 3}
    assert m["dataset"] == DATASET
    assert m["calibration"] == {"pixel_size_um": 0.322, "frame_interval_min": 5.0}
    assert m["converter"]["dropped_entries"] == [
        {"entry": 1, "stack": None},
        {"entry": 3, "stack": 3},
    ]
    assert m["converter"]["options"]["groups"] == {"early": "1-2", "late": "46"}
    assert [c["count"] for c in m["layers"]["shapes"]["chunks"]] == [4, 4, 1]
    assert not (out.parent / "bundle.tmp").exists()
    assert not (out / writer.MARKER).exists()


def test_chunks_follow_the_hilbert_order(bundle):
    syn, out, m = bundle
    from sse_convert.hilbert import hilbert_order

    order = hilbert_order(syn.score)
    idx = np.concatenate([read_array(out, c["index"]) for c in m["layers"]["shapes"]["chunks"]])
    np.testing.assert_array_equal(idx, order)
    for c in m["layers"]["shapes"]["chunks"]:
        xy = syn.score[read_array(out, c["index"])][:, :2]
        assert c["bbox"] == [*xy.min(axis=0).tolist(), *xy.max(axis=0).tolist()]


def test_schemas(bundle):
    _, out, m = bundle
    jsonschema.Draft7Validator(schema("manifest.schema.json")).validate(m)
    tracks = read_json(out, m["layers"]["tracks"]["index"])
    jsonschema.Draft7Validator(schema("tracks-index.schema.json")).validate(tracks)
    groups = read_json(out, m["layers"]["groups"]["file"])
    jsonschema.Draft7Validator(schema("groups.schema.json")).validate(groups)


def test_section_11_checks_pass(bundle):
    _, out, _ = bundle
    assert check_bundle(out) == []


def test_checks_catch_damage(bundle):
    _, out, m = bundle
    path = out / m["layers"]["points"]["files"]["score"]["path"]
    data = bytearray(path.read_bytes())
    data[0] ^= 1
    path.write_bytes(bytes(data))
    assert check_bundle(out) == ["points.score: sha256 differs"]
    assert check_bundle(out, verify_hashes=False) == []  # the size still matches

    m2 = json.loads(json.dumps(m))
    m2["counts"]["tracks"] = 4
    m2["layers"]["shapes"]["chunks"][0]["id"] = 1
    problems = check_bundle(out, m2, verify_hashes=False)
    assert "counts.tracks 4, index has 3" in problems
    assert "chunk at position 0 has id 1" in problems


def test_points_only_bundle(synthetic, tmp_path):
    """A development bundle with --layers points: no track/frame columns (§4.2)."""
    out = tmp_path / "points"
    m = convert(synthetic.folder, out, options(layers=["points"]))
    assert set(m["layers"]) == {"points"}
    assert set(m["layers"]["points"]["files"]) == {"score", "stack", "piece"}
    assert m["counts"] == {"shapes": 9, "stacks": 3}
    assert check_bundle(out) == []
    jsonschema.Draft7Validator(schema("manifest.schema.json")).validate(m)


def test_unknown_fields_are_named_not_silently_dropped(synthetic, tmp_path, monkeypatch, caplog):
    """A field with no known kind is skipped, logged by name and listed in the manifest (A)."""
    kinds = {k: v for k, v in writer.FEATURE_KINDS.items() if k != "Solidity"}
    monkeypatch.setattr(writer, "FEATURE_KINDS", kinds)
    m = convert(synthetic.folder, tmp_path / "b", options())
    assert [f["name"] for f in m["layers"]["features"]["items"]] == ["Area"]
    assert m["converter"]["skipped_fields"] == ["Solidity"]
    assert "Morphframe field Solidity has no known kind or unit: not written" in caplog.text
    jsonschema.Draft7Validator(schema("manifest.schema.json")).validate(m)


def test_no_skipped_fields_key_when_nothing_is_skipped(bundle):
    assert "skipped_fields" not in bundle[2]["converter"]


def test_no_groups_no_groups_file(synthetic, tmp_path):
    m = convert(synthetic.folder, tmp_path / "b", options(groups=[]))
    assert "groups" not in m["layers"]
    assert not (tmp_path / "b" / "groups.json").exists()


# --------------------------------------------------------------------------------------------
# Refusals outside §11


def test_refuses_non_finite_score(synthetic, tmp_path, monkeypatch):
    real = writer.ShapeData.score

    def score_with_nan(self):
        s = real(self)
        s[2, 1] = np.nan
        return s

    monkeypatch.setattr(writer.ShapeData, "score", score_with_nan)
    with pytest.raises(ConvertError, match="non-finite"):
        # check_med off: the model's _med check reads the same (patched) score and would fail first
        convert(synthetic.folder, tmp_path / "b", options(check_med=False))
    assert not (tmp_path / "b").exists()


def test_refuses_point_score_differing_from_set_score(synthetic, tmp_path, monkeypatch):
    real = writer.ShapeData.iter_point_scores

    def shifted(self):
        for i, s in enumerate(real(self)):
            yield s + (1e-12 if i == 5 else 0)

    monkeypatch.setattr(writer.ShapeData, "iter_point_scores", shifted)
    with pytest.raises(ConvertError, match=r"point\(6\).SCORE differs"):
        convert(synthetic.folder, tmp_path / "b", options())


def test_refuses_long_tracks(synthetic, tmp_path, monkeypatch):
    monkeypatch.setattr(writer, "U16_LIMIT", 3)
    with pytest.raises(ConvertError, match="track 0 has 3 frames"):
        convert(synthetic.folder, tmp_path / "b", options(chunk_size=2, layers=["tracks"]))


@pytest.mark.parametrize(
    ("curve", "message"),
    [
        (np.array([[1.0, 2.0], [1.5, 2.0]]), "non-integer"),
        (np.array([[1.0, 2.0], [40000.0, 2.0]]), "Int16"),
        (np.zeros((0, 2)), "expected P x 2"),
    ],
)
def test_refuses_contours_int16_cannot_hold(curve, message):
    with pytest.raises(ConvertError, match=message):
        writer._contour(curve, 0)


def test_refuses_overlapping_groups(synthetic, tmp_path):
    groups = [Group("a", [1, 2]), Group("b", [2, 46])]
    with pytest.raises(ConvertError, match="stack 2 is in groups 'a' and 'b'"):
        convert(synthetic.folder, tmp_path / "b", options(groups=groups))


# Group names, as the viewer's checkGroups (U6, #68) checks them. Added 2026-12-23 by Claude
# (Opus 5.5, ``claude-opus-5-5``) as C, from A's review of #68 (passed on by B).


@pytest.mark.parametrize(
    ("groups", "problem"),
    [
        ([("a", [1]), (" a ", [2])], "group name 'a' is used twice (groups 1 and 2)"),
        ([("a", [1]), ("  ", [2])], "group 2 has an empty name"),
        ([("a", [1, 2]), ("a", [2, 3])], "stack 2 is in groups 'a' and 'a' (groups 1 and 2)"),
        ([("a", [2, 1])], "group 'a': stacks are not increasing without repeats"),
    ],
)
def test_check_groups(groups, problem):
    assert problem in check_groups([{"name": n, "stacks": s} for n, s in groups])


def test_check_groups_accepts_distinct_names_and_one_owner_per_stack():
    assert check_groups([{"name": "a", "stacks": [1, 2]}, {"name": "b", "stacks": [3]}]) == []


@pytest.mark.parametrize("names", [("a", " a"), ("a", "")])
def test_refuses_repeated_or_empty_group_names(synthetic, tmp_path, names):
    groups = [Group(names[0], [1]), Group(names[1], [2])]
    with pytest.raises(ConvertError, match=r"group names repeat: 'a'|a group has an empty name"):
        convert(synthetic.folder, tmp_path / "b", options(groups=groups))


@pytest.mark.parametrize(
    ("change", "message"),
    [
        ({"dataset": {**DATASET, "id": "Bad Id"}}, "dataset id"),
        ({"dataset": {**DATASET, "title": ""}}, "dataset title is required"),
        ({"layers": ["points", "clusters"]}, "unknown layers"),
        ({"chunk_size": 65536}, "chunk size"),
    ],
)
def test_refuses_bad_options(synthetic, tmp_path, change, message):
    with pytest.raises(ConvertError, match=message):
        convert(synthetic.folder, tmp_path / "b", options(**change))


def test_cast_refuses_lossy_integers():
    with pytest.raises(BundleError, match="do not fit u16"):
        cast(np.array([1, 70000]), "u16", "stack labels")
    with pytest.raises(BundleError, match="non-integer"):
        cast(np.array([1.5]), "u32", "x")


# --------------------------------------------------------------------------------------------
# Output folder


def test_replaces_an_existing_bundle(bundle):
    syn, out, _ = bundle
    m = convert(syn.folder, out, options(layers=["points"]))
    assert set(m["layers"]) == {"points"}
    assert not (out / "shapes").exists()  # nothing of the old bundle is left
    leftovers = [p.name for p in out.parent.iterdir() if p.name.startswith("bundle.")]
    assert leftovers == []  # no bundle.tmp or bundle.old


def test_refuses_a_folder_that_is_not_a_bundle(synthetic, tmp_path):
    out = tmp_path / "notes"
    out.mkdir()
    (out / "keep.txt").write_text("mine")
    with pytest.raises(ConvertError, match="is not a bundle"):
        convert(synthetic.folder, out, options())
    assert (out / "keep.txt").read_text() == "mine"


def test_refuses_an_old_folder_that_is_not_a_bundle_before_converting(synthetic, tmp_path):
    """A's review: a stray <out>.old would only fail the final swap, after all the work."""
    old = tmp_path / "b.old"
    old.mkdir()
    (old / "keep.txt").write_text("mine")
    with pytest.raises(ConvertError, match=r"b\.old exists and is not a bundle"):
        convert(synthetic.folder, tmp_path / "b", options())
    assert (old / "keep.txt").read_text() == "mine"
    assert not (tmp_path / "b.tmp").exists()  # refused before anything was written


def test_too_many_chunks_refused_before_writing_any(synthetic, tmp_path, monkeypatch):
    """A's review: the chunk count is known from N, so check it before writing chunks."""
    monkeypatch.setattr(writer, "U16_LIMIT", 3)
    with pytest.raises(ConvertError, match="9 shapes in chunks of 2 make 5 chunks"):
        convert(synthetic.folder, tmp_path / "b", options(chunk_size=2, layers=["shapes"]))
    assert not (tmp_path / "b.tmp" / "shapes").exists()


def test_cleans_up_after_an_interrupted_run(synthetic, tmp_path):
    tmp = tmp_path / "b.tmp"
    tmp.mkdir()
    (tmp / writer.MARKER).write_text("")
    (tmp / "half.f64").write_bytes(b"x")
    convert(synthetic.folder, tmp_path / "b", options())
    assert not tmp.exists()


def test_refuses_a_tmp_folder_it_did_not_make(synthetic, tmp_path):
    (tmp_path / "b.tmp").mkdir()
    with pytest.raises(ConvertError, match="not left by sse-convert"):
        convert(synthetic.folder, tmp_path / "b", options())


def test_failed_conversion_leaves_the_old_bundle(bundle, monkeypatch):
    syn, out, m = bundle
    monkeypatch.setattr(writer, "U16_LIMIT", 3)
    with pytest.raises(ConvertError):
        convert(syn.folder, out, options(chunk_size=2, layers=["tracks"]))
    assert read_manifest(out) == m


# --------------------------------------------------------------------------------------------
# Command line


def test_cli_convert(synthetic, tmp_path, capsys):
    out = tmp_path / "cli"
    code = main(
        [
            "convert",
            str(synthetic.folder),
            str(out),
            "--dataset-id",
            "test-data",
            "--dataset-revision",
            "1",
            "--title",
            "Synthetic",
            "--licence",
            "CC-BY-4.0",
            "--doi",
            "10.5281/zenodo.14999396",
            "--pixel-size-um",
            "0.322",
            "--image-size-px",
            "1024",
            "1024",
            "--experiment1-groups",
            "--chunk-size",
            "4",
        ]
    )
    text = capsys.readouterr().out
    assert code == 0, text
    m = read_manifest(out)
    assert m["dataset"]["source"] == {"doi": "10.5281/zenodo.14999396"}
    assert m["calibration"] == {"pixel_size_um": 0.322, "image_size_px": [1024, 1024]}
    assert [g["name"] for g in read_json(out, m["layers"]["groups"]["file"])["groups"]] == [
        "siKif1C",
        "siControl",
    ]
    assert "point(i).SCORE equals set.SCORE for all 9 shapes" in text
    assert "group siKif1C: 7 shapes" in text
    assert check_bundle(out) == []


def test_cli_check(bundle, capsys):
    _, out, m = bundle
    assert main(["check", str(out)]) == 0
    assert "passes every check" in capsys.readouterr().out
    (out / m["layers"]["points"]["files"]["score"]["path"]).write_bytes(b"short")
    assert main(["check", str(out)]) == 1
    assert "FAIL points.score: 5 bytes" in capsys.readouterr().out


def test_cli_convert_reports_refusals(synthetic, tmp_path, capsys):
    code = main(
        [
            "convert",
            str(synthetic.folder),
            str(tmp_path / "b"),
            "--dataset-id",
            "test-data",
            "--dataset-revision",
            "1",
            "--title",
            "t",
            "--licence",
            "CC-BY-4.0",
            "--group",
            "a=1-2",
            "--group",
            "b=2",
        ]
    )
    assert code == 1
    assert "ERROR the groups conflict: stack 2 is in groups" in capsys.readouterr().out


# Subsets (ticket F6). Added 2026-12-22 by Claude (Opus 5.5, ``claude-opus-5-5``) as C.


def test_subset_keeps_whole_tracks_and_their_data(synthetic, tmp_path):
    """Tracks 0 and 4 (shapes 0-2 and 7-8): every layer holds those shapes, in file order."""
    out = tmp_path / "subset"
    m = convert(synthetic.folder, out, options(subset_tracks=[4, 0]))
    assert check_bundle(out) == []
    jsonschema.validate(m, schema("manifest.schema.json"))
    kept = [0, 1, 2, 7, 8]
    pts = m["layers"]["points"]["files"]
    assert m["counts"] == {"shapes": 5, "stacks": 2, "chunks": 2, "tracks": 2}
    assert m["converter"]["options"]["subset_tracks"] == [0, 4]
    np.testing.assert_array_equal(read_array(out, pts["score"]), synthetic.score[kept])
    assert read_array(out, pts["stack"]).tolist() == [STACKS[i] for i in kept]
    assert read_array(out, pts["piece"]).tolist() == [CELL_INDICES[i] for i in kept]
    assert read_array(out, pts["track"]).tolist() == [0, 0, 0, 4, 4]
    assert read_array(out, pts["frame"]).tolist() == [0, 1, 2, 0, 1]
    area = next(i for i in m["layers"]["features"]["items"] if i["name"] == "Area")
    np.testing.assert_array_equal(
        read_array(out, area["file"]), synthetic.area[kept].astype(np.float32)
    )
    chunk, slot = read_array(out, pts["chunk"]), read_array(out, pts["slot"])
    chunks = [read_array(out, c["outlines"]) for c in m["layers"]["shapes"]["chunks"]]
    for j, i in enumerate(kept):
        stored = chunks[chunk[j]][slot[j]]
        np.testing.assert_array_equal(stored[:, 0], synthetic.outlines[i].real.astype(np.float32))

    records = read_json(out, m["layers"]["tracks"]["index"])["tracks"]
    assert [(r["id"], r["first_shape"], r["n_frames"]) for r in records] == [(0, 0, 3), (4, 3, 2)]
    blocks = [(out / ref["path"]).read_bytes() for ref in m["layers"]["tracks"]["blocks"]]
    last = records[1]
    rec = track_record(blocks[last["raw"]["block"]], last["raw"]["offset"], last["n_frames"])
    for got, want in zip(rec["contours"], synthetic.contours[7:9], strict=True):
        np.testing.assert_array_equal(got, want)


@pytest.mark.parametrize(
    ("ids", "message"), [([1], r"do not exist: \[1\]"), ([], "names no tracks")]
)
def test_subset_refuses_unknown_or_no_tracks(synthetic, tmp_path, ids, message):
    """Entry 1 is empty, so it is not a track."""
    with pytest.raises(ValueError, match=message):
        convert(synthetic.folder, tmp_path / "out", options(subset_tracks=ids))


def test_cli_subset_tracks(synthetic, tmp_path, capsys):
    ids = tmp_path / "tracks.txt"
    ids.write_text("# the first and last tracks\n0,\n4  # last\n")
    out = tmp_path / "out"
    args = ["convert", str(synthetic.folder), str(out), "--dataset-id", "t", "--title", "T"]
    args += ["--dataset-revision", "1", "--licence", "CC-BY-4.0", "--subset-tracks", str(ids)]
    assert main(args) == 0
    assert read_manifest(out)["counts"]["shapes"] == 5
    ids.write_text("0 x\n")
    assert main([*args[:2], str(tmp_path / "other"), *args[3:]]) == 1
    assert "'x' is not a track id" in capsys.readouterr().out


# The folder swap when the system refuses a rename or delete, as Windows does while a file inside
# is open (CI gap 1). Added 2026-12-23 by Claude (Opus 5.5, ``claude-opus-5-5``) as C; reworked
# the same day after A's review (an only copy restored, never deleted; deletes via a trash name).

OLD_CREATED = "2026-12-22T10:00:00Z"  # the ``bundle`` fixture's
NEW_CREATED = "2026-12-23T00:00:00Z"


def refuse(monkeypatch, match, times: int, op: str = "rename") -> list[str]:
    """Make ``Path.rename`` (or ``shutil.rmtree``) refuse ``times`` times for some folders.

    :param match: a folder name, or a function of the name that says whether to refuse.
    :returns: a list that records each refusal.
    """
    wanted = match if callable(match) else (lambda name: name == match)
    refused: list[str] = []

    def check(path) -> None:
        name = Path(path).name
        if wanted(name) and len(refused) < times:
            refused.append(name)
            raise PermissionError(13, "The process cannot access the file", str(path))

    if op == "rename":
        real = Path.rename

        def fake(self, target):
            check(self)
            return real(self, target)

        monkeypatch.setattr(Path, "rename", fake)
    else:
        real_rmtree = writer.shutil.rmtree

        def fake_rmtree(path, *a, **kw):
            check(path)
            return real_rmtree(path, *a, **kw)

        monkeypatch.setattr(writer.shutil, "rmtree", fake_rmtree)
    monkeypatch.setattr(writer.time, "sleep", lambda s: None)
    return refused


def siblings(out: Path) -> list[str]:
    """Names of the folders beside ``out`` that start with its name."""
    return sorted(p.name for p in out.parent.iterdir() if p.name.startswith(out.name))


def created(path: Path) -> str:
    return read_manifest(path)["created"]


def test_swap_retries_a_refused_rename(bundle, monkeypatch):
    syn, out, _ = bundle
    refused = refuse(monkeypatch, "bundle", writer.RETRIES - 1)
    convert(syn.folder, out, options(created=NEW_CREATED))
    assert len(refused) == writer.RETRIES - 1
    assert created(out) == NEW_CREATED
    assert siblings(out) == ["bundle"]
    assert not (out / writer.MARKER).exists()


def test_swap_gives_up_leaving_the_old_bundle_and_a_clearable_tmp(bundle, monkeypatch):
    syn, out, _ = bundle
    refuse(monkeypatch, "bundle", writer.RETRIES)
    with pytest.raises(ConvertError, match="Another program probably has a file in it open"):
        convert(syn.folder, out, options(created=NEW_CREATED))
    assert created(out) == OLD_CREATED and check_bundle(out) == []
    assert (out.with_name("bundle.tmp") / writer.MARKER).is_file()
    monkeypatch.undo()
    convert(syn.folder, out, options(created=NEW_CREATED))
    assert created(out) == NEW_CREATED and siblings(out) == ["bundle"]


def test_swap_puts_the_old_bundle_back_if_the_new_one_cannot_move_in(bundle, monkeypatch):
    syn, out, _ = bundle
    refuse(monkeypatch, "bundle.tmp", writer.RETRIES)
    with pytest.raises(ConvertError, match=r"rename bundle\.tmp to bundle"):
        convert(syn.folder, out, options(created=NEW_CREATED))
    assert created(out) == OLD_CREATED
    assert siblings(out) == ["bundle", "bundle.tmp"]
    assert (out.with_name("bundle.tmp") / writer.MARKER).is_file()


def test_a_refused_rollback_says_where_the_old_bundle_is_and_the_next_run_restores_it(
    bundle, monkeypatch
):
    """A's review, finding 3: the rollback rename is retried and its failure explained."""
    syn, out, _ = bundle
    refuse(monkeypatch, lambda n: n in ("bundle.tmp", "bundle.old"), 2 * writer.RETRIES)
    with pytest.raises(ConvertError, match=r"previous bundle is in .*bundle\.old"):
        convert(syn.folder, out, options(created=NEW_CREATED))
    assert not out.exists() and created(out.with_name("bundle.old")) == OLD_CREATED
    monkeypatch.undo()
    convert(syn.folder, out, options(created=NEW_CREATED))
    assert created(out) == NEW_CREATED and siblings(out) == ["bundle"]


def test_an_only_copy_left_as_old_is_restored_not_deleted(bundle, monkeypatch, caplog):
    """A's review, finding 1: a run that died between the two renames leaves only ``.old``.

    The next run must put it back, even if that run then fails.
    """
    syn, out, _ = bundle
    out.rename(out.with_name("bundle.old"))
    monkeypatch.setattr(writer, "build_model", lambda *a, **k: (_ for _ in ()).throw(OSError("x")))
    with pytest.raises(OSError):
        convert(syn.folder, out, options(created=NEW_CREATED))
    assert created(out) == OLD_CREATED and check_bundle(out) == []
    assert "restored" in caplog.text
    assert not out.with_name("bundle.old").exists()


def test_an_old_bundle_that_cannot_be_discarded_stays_whole(bundle, monkeypatch, caplog):
    syn, out, _ = bundle
    refuse(monkeypatch, "bundle.old", writer.RETRIES)
    convert(syn.folder, out, options(created=NEW_CREATED))
    assert created(out) == NEW_CREATED
    old = out.with_name("bundle.old")
    assert created(old) == OLD_CREATED and check_bundle(old) == []
    assert "a later run deletes it" in caplog.text
    monkeypatch.undo()
    convert(syn.folder, out, options())
    assert siblings(out) == ["bundle"]


def test_a_delete_that_stops_half_way_leaves_only_trash_which_the_next_run_clears(
    bundle, monkeypatch
):
    """A's review, finding 2: an interrupted delete must not leave a damaged ``.old``."""
    syn, out, _ = bundle
    real_unlink = Path.unlink
    calls = {"n": 0}

    def flaky_rmtree(path, *a, **kw):  # delete a few files, then fail, like a locked file
        for f in sorted(Path(path).rglob("*")):
            if f.is_file():
                calls["n"] += 1
                if calls["n"] > 3:
                    raise PermissionError(13, "locked", str(f))
                real_unlink(f)

    monkeypatch.setattr(writer.shutil, "rmtree", flaky_rmtree)
    monkeypatch.setattr(writer.time, "sleep", lambda s: None)
    convert(syn.folder, out, options(created=NEW_CREATED))
    assert created(out) == NEW_CREATED
    left = siblings(out)
    assert "bundle.old" not in left and any(writer.TRASH in n for n in left)
    monkeypatch.undo()
    convert(syn.folder, out, options())
    assert siblings(out) == ["bundle"]


@pytest.mark.skipif(sys.platform != "win32", reason="Windows file locking")
def test_a_real_windows_lock(bundle, monkeypatch):
    """A's review, finding 4: an open file in the old bundle stops the swap on Windows."""
    syn, out, m = bundle
    monkeypatch.setattr(writer.time, "sleep", lambda s: None)
    chunk = out / m["layers"]["shapes"]["chunks"][0]["outlines"]["path"]
    with open(chunk, "rb"):
        with pytest.raises(ConvertError, match="Another program probably has a file in it open"):
            convert(syn.folder, out, options(created=NEW_CREATED))
        assert created(out) == OLD_CREATED
    assert check_bundle(out) == []
    convert(syn.folder, out, options(created=NEW_CREATED))
    assert created(out) == NEW_CREATED and siblings(out) == ["bundle"]
