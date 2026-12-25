"""Make the docs site's bundle-format page from ``web/schema/BUNDLE_FORMAT.md`` (ticket P3).

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as C, 2026-12-25.

The format spec has one source, ``web/schema/BUNDLE_FORMAT.md``. This script makes the docs
site's copy of it, so the two can't drift apart unnoticed::

    python3 web/tools/build_format_page.py            # write the page and the downloads
    python3 web/tools/build_format_page.py --check    # exit 1 if they are out of date

It writes:

- ``docs/converter_format.markdown``: the spec, under the "Web Viewer Converter" section. The
  text is unchanged, except that:

  - each heading gets the id GitHub gives it, so links such as ``#10-versions`` work on both
    (kramdown, Jekyll's Markdown reader, makes other ids). The id goes on a line of its own after
    the heading (``{: #10-versions}``), the only form in which kramdown accepts an id starting
    with a digit;
  - links to the schemas and to the example point to the site's downloads, and links to other
    files in the repository point to them on GitHub;
  - the line ``<!-- example: examples/read_bundle.py -->`` becomes that file's code.

- ``docs/assets/schema/``: the three JSON schemas and the example script, to download.

CI's docs job runs ``--check``. To change the page, edit ``BUNDLE_FORMAT.md`` (or a schema, or
the example) and run this script. Only the standard library is used.

Exit status: 0 when everything is written or up to date, 1 when ``--check`` finds a difference.
"""

from __future__ import annotations

import argparse
import re
import sys
from collections.abc import Iterator
from pathlib import Path
from typing import NamedTuple

REPO = Path(__file__).resolve().parents[2]
SCHEMA_DIR = REPO / "web" / "schema"
SPEC = SCHEMA_DIR / "BUNDLE_FORMAT.md"
PAGE = REPO / "docs" / "converter_format.markdown"
ASSETS = REPO / "docs" / "assets" / "schema"

DOWNLOADS = (
    "manifest.schema.json",
    "tracks-index.schema.json",
    "groups.schema.json",
    "examples/read_bundle.py",
)
"""Files under ``web/schema/`` copied to the site, by their path relative to ``web/schema/``."""

GITHUB_BLOB = "https://github.com/Laura190/ShapeSpaceExplorer/blob/master/web/schema/"
"""Where links to other files under ``web/schema/`` point."""

ASSETS_FROM_PAGE = "../../assets/schema/"
"""The downloads folder, relative to the page's URL (``<base>/converter/format/``)."""

FRONT_MATTER = """\
---
layout: default
title: Bundle format
parent: Web Viewer Converter
permalink: /converter/format/
nav_order: 4
---

<!-- Made by web/tools/build_format_page.py from web/schema/BUNDLE_FORMAT.md: do not edit this
     file. Edit BUNDLE_FORMAT.md and run the script; CI's docs job fails if they differ. -->

> This page is for people writing their own converter, or reading a bundle in their own code. To
> convert an analysis folder, see
> [Convert an analysis folder]({{ site.baseurl }}/converter/convert/). Downloads: the schemas
> [manifest.schema.json]({{ site.baseurl }}/assets/schema/manifest.schema.json),
> [tracks-index.schema.json]({{ site.baseurl }}/assets/schema/tracks-index.schema.json),
> [groups.schema.json]({{ site.baseurl }}/assets/schema/groups.schema.json) (JSON Schema
> draft-07), and the example [read_bundle.py]({{ site.baseurl }}/assets/schema/read_bundle.py).

"""

EXAMPLE_MARKER = re.compile(r"^<!-- example: (\S+) -->$")
LINK = re.compile(r"\]\(([^)\s]+)\)")
HEADING = re.compile(r"^(#{1,6}) (.+?)\s*$")
FENCE = re.compile(r"^\s*(```|~~~)")


class Output(NamedTuple):
    """One file this script writes."""

    path: Path
    """Where it goes."""
    content: bytes
    """What it holds."""


def github_slug(text: str, seen: dict[str, int]) -> str:
    """Return the id GitHub gives a heading, as its Markdown renderer does.

    Lowercase; every character that is not a letter, digit, ``-``, ``_`` or space is removed;
    spaces become ``-``. A repeated id gets ``-1``, ``-2`` and so on.

    :param text: the heading's text, as written in Markdown.
    :param seen: the ids given so far in the document, updated here.
    :returns: the id.
    """
    slug = re.sub(r"[^\w\- ]", "", text.lower().replace("`", "")).replace(" ", "-")
    count = seen.get(slug, 0)
    seen[slug] = count + 1
    return slug if count == 0 else f"{slug}-{count}"


def rewrite_link(target: str) -> str:
    """Point a link in the spec where it works on the docs site.

    :param target: the link's target as written in ``BUNDLE_FORMAT.md``.
    :returns: the target for the page: unchanged for anchors and absolute URLs; the download for
        a file in ``DOWNLOADS``; GitHub for any other file.
    """
    if target.startswith(("#", "http://", "https://", "mailto:")):
        return target
    path, _, anchor = target.partition("#")
    if path in DOWNLOADS:
        new = ASSETS_FROM_PAGE + Path(path).name
    else:
        new = GITHUB_BLOB + path
    return new + (f"#{anchor}" if anchor else "")


def lines_outside_code(lines: list[str]) -> Iterator[tuple[int, bool]]:
    """Say, for each line, whether it is inside a fenced code block.

    :param lines: the document's lines.
    :returns: an iterator of (line number, inside a code block), with fence lines counted as
        inside.
    """
    fence: str | None = None
    for number, line in enumerate(lines):
        match = FENCE.match(line)
        if fence is None and match:
            fence = match.group(1)
            yield number, True
        elif fence is not None:
            if match and match.group(1) == fence and line.strip() == fence:
                fence = None
            yield number, True
        else:
            yield number, False


def build_page(spec: str, schema_dir: Path) -> str:
    """Make the page's Markdown from the spec.

    :param spec: the text of ``BUNDLE_FORMAT.md``.
    :param schema_dir: the folder the spec's relative paths start from (for the example).
    :returns: the page, front matter included.
    :raises ValueError: if an example marker names a file that is not in ``DOWNLOADS``.
    """
    lines = spec.splitlines()
    out: list[str] = []
    seen: dict[str, int] = {}
    for number, in_code in lines_outside_code(lines):
        line = lines[number]
        if in_code:
            out.append(line)
            continue
        marker = EXAMPLE_MARKER.match(line)
        if marker:
            name = marker.group(1)
            if name not in DOWNLOADS:
                raise ValueError(f"the example {name} is not one of the downloads")
            code = (schema_dir / name).read_text(encoding="utf-8").rstrip("\n")
            out.extend(["```python", *code.splitlines(), "```"])
            continue
        heading = HEADING.match(line)
        if heading:
            slug = github_slug(heading.group(2), seen)
            # A block attribute line, not "## Title {#id}": kramdown ignores an id there that
            # starts with a digit, and most of the spec's headings do ("10. Versions").
            out.extend(
                [LINK.sub(lambda m: f"]({rewrite_link(m.group(1))})", line), f"{{: #{slug}}}"]
            )
            continue
        out.append(LINK.sub(lambda m: f"]({rewrite_link(m.group(1))})", line))
    # {% raw %} stops Liquid (Jekyll's template language) from reading the spec's braces.
    body = "\n".join(out)
    return f"{FRONT_MATTER}{{% raw %}}\n{body}\n{{% endraw %}}\n"


def outputs() -> list[Output]:
    """List every file this script makes, with its content.

    :returns: the page, then the downloads.
    """
    page = build_page(SPEC.read_text(encoding="utf-8"), SCHEMA_DIR)
    files = [Output(PAGE, page.encode("utf-8"))]
    for name in DOWNLOADS:
        files.append(Output(ASSETS / Path(name).name, (SCHEMA_DIR / name).read_bytes()))
    return files


def main(argv: list[str] | None = None) -> int:
    """Write the page and the downloads, or check that they are up to date.

    :param argv: the command-line arguments (``--check``), or None for ``sys.argv``.
    :returns: the exit status.
    """
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument(
        "--check", action="store_true", help="change nothing; exit 1 if a file is out of date"
    )
    args = parser.parse_args(argv)
    stale = []
    for output in outputs():
        current = output.path.read_bytes() if output.path.exists() else None
        if current == output.content:
            continue
        stale.append(output.path.relative_to(REPO).as_posix())
        if not args.check:
            output.path.parent.mkdir(parents=True, exist_ok=True)
            output.path.write_bytes(output.content)
    if args.check and stale:
        for path in stale:
            print(f"out of date: {path}")
        print(
            "web/schema/ changed but the docs site's copy did not. "
            "Run: python3 web/tools/build_format_page.py"
        )
        return 1
    for path in stale:
        print(f"wrote {path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
