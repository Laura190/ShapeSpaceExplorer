"""Tests for ``build_format_page.py``, the docs site's copy of the bundle format (P3).

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as C, 2026-12-25.
"""

from __future__ import annotations

from pathlib import Path

import pytest

import build_format_page as bfp


def test_the_committed_page_is_up_to_date():
    """The same check as CI's docs job: the repository's page matches BUNDLE_FORMAT.md."""
    assert bfp.main(["--check"]) == 0


@pytest.mark.parametrize(
    ("heading", "slug"),
    [
        ("10. Versions", "10-versions"),
        ("4. `manifest.json`", "4-manifestjson"),
        ("5. `points`: the point table", "5-points-the-point-table"),
        ("7.2 `tracks/raw-NNNN.bin`", "72-tracksraw-nnnnbin"),
        ("Decisions (reviewed by A)", "decisions-reviewed-by-a"),
        ("For C3 (from A's review)", "for-c3-from-as-review"),
        ("Größe_und Form", "größe_und-form"),
    ],
)
def test_github_slug(heading, slug):
    assert bfp.github_slug(heading, {}) == slug


def test_repeated_headings_are_numbered():
    seen: dict[str, int] = {}
    assert [bfp.github_slug("Notes", seen) for _ in range(3)] == ["notes", "notes-1", "notes-2"]


@pytest.mark.parametrize(
    ("target", "expected"),
    [
        ("#10-versions", "#10-versions"),
        ("https://zenodo.org/records/14999396", "https://zenodo.org/records/14999396"),
        ("manifest.schema.json", "../../assets/schema/manifest.schema.json"),
        ("examples/read_bundle.py", "../../assets/schema/read_bundle.py"),
        ("SOURCE_FIELDS.md", bfp.GITHUB_BLOB + "SOURCE_FIELDS.md"),
        ("SOURCE_FIELDS.md#morphframe", bfp.GITHUB_BLOB + "SOURCE_FIELDS.md#morphframe"),
    ],
)
def test_rewrite_link(target, expected):
    assert bfp.rewrite_link(target) == expected


def test_build_page(tmp_path: Path):
    (tmp_path / "examples").mkdir()
    (tmp_path / "examples" / "read_bundle.py").write_text("print('hi')\n", encoding="utf-8")
    spec = "\n".join(
        [
            "# Title",
            "See [the schema](manifest.schema.json) and [§2](#2-two).",
            "```",
            "# not a heading [x](manifest.schema.json)",
            "```",
            "## 2. Two",
            "<!-- example: examples/read_bundle.py -->",
            "Braces {{ stay }}.",
        ]
    )
    page = bfp.build_page(spec, tmp_path)
    assert page.startswith(bfp.FRONT_MATTER)
    body = page.removeprefix(bfp.FRONT_MATTER).splitlines()
    assert body == [
        "{% raw %}",
        "# Title",
        "{: #title}",
        "See [the schema](../../assets/schema/manifest.schema.json) and [§2](#2-two).",
        "```",
        "# not a heading [x](manifest.schema.json)",
        "```",
        "## 2. Two",
        "{: #2-two}",
        "```python",
        "print('hi')",
        "```",
        "Braces {{ stay }}.",
        "{% endraw %}",
    ]


def test_an_example_must_be_a_download(tmp_path: Path):
    with pytest.raises(ValueError, match=r"other\.py"):
        bfp.build_page("<!-- example: examples/other.py -->", tmp_path)


def test_check_finds_drift_and_writing_fixes_it(tmp_path: Path, monkeypatch, capsys):
    """A changed spec makes --check fail, naming the page; writing makes it pass again."""
    schema = tmp_path / "web" / "schema"
    (schema / "examples").mkdir(parents=True)
    for name in bfp.DOWNLOADS:
        (schema / name).write_text(f"{name}\n", encoding="utf-8")
    spec = schema / "BUNDLE_FORMAT.md"
    spec.write_text("# Format\n", encoding="utf-8")
    monkeypatch.setattr(bfp, "REPO", tmp_path)
    monkeypatch.setattr(bfp, "SCHEMA_DIR", schema)
    monkeypatch.setattr(bfp, "SPEC", spec)
    monkeypatch.setattr(bfp, "PAGE", tmp_path / "docs" / "converter_format.markdown")
    monkeypatch.setattr(bfp, "ASSETS", tmp_path / "docs" / "assets" / "schema")

    assert bfp.main(["--check"]) == 1  # nothing written yet
    assert not bfp.PAGE.exists()
    assert bfp.main([]) == 0
    assert bfp.main(["--check"]) == 0
    assert (bfp.ASSETS / "read_bundle.py").read_text(encoding="utf-8") == (
        "examples/read_bundle.py\n"
    )
    capsys.readouterr()

    spec.write_text("# Format\n\nA new rule.\n", encoding="utf-8")
    assert bfp.main(["--check"]) == 1
    assert "out of date: docs/converter_format.markdown" in capsys.readouterr().out

    (schema / "groups.schema.json").write_text("changed\n", encoding="utf-8")
    bfp.main([])
    (bfp.ASSETS / "groups.schema.json").write_text("edited by hand\n", encoding="utf-8")
    assert bfp.main(["--check"]) == 1
    assert "out of date: docs/assets/schema/groups.schema.json" in capsys.readouterr().out
