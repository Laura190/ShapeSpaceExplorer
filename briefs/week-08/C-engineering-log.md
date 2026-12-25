# Week 8 engineering log: C, data / Python developer

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as C. **Started:** 2026-12-25.
- **Brief:** `briefs/week-08/C-data-developer.md` (in PR #121, open when the week started). Branches: `c21-format-spec-page` (task 1, this log).

## Day 1, 2026-12-25

### Start
- `origin/master` at `d14c1f5`, as the brief says. The only open PR was #121 (the week-8 briefs), so there was nothing to review yet.
- Worked in `.claude/worktrees/c-data`, on `c21-format-spec-page` from `origin/master`. Branch creation and pushes ran outside the sandbox (brief, "Git").
- Disk: 3.4 GB free at the start.

### Task 1: the published format spec (P3)
- **How the page is made:** a script, `web/tools/build_format_page.py` (standard library only), writes `docs/converter_format.markdown` from `web/schema/BUNDLE_FORMAT.md`, and copies the three schemas and the example to `docs/assets/schema/`. `--check` changes nothing and exits 1 if any of the five files differs from its source. CI's docs job runs `--check` before the Jekyll build, so drift fails CI.
  - **Why a script and a committed copy,** not an include: Jekyll's `include_relative` refuses paths outside `docs/` (`../web/schema/…`), and GitHub's Pages builder ignores symlinks. A copy made only at build time would work, but it would have to be made in two workflows (`ci.yml` and `pages.yml`), and `jekyll serve` on a laptop would show no page. The committed copy is visible in the repository and the check keeps it honest.
  - The docs job runs on every PR, Markdown-only ones included, so a PR that changes only `BUNDLE_FORMAT.md` is checked too.
- **What the script changes in the text, and nothing else:**
  - **Heading ids.** kramdown (Jekyll's Markdown reader) makes different ids from GitHub's: it drops leading digits, so `## 10. Versions` became `#versions` and the spec's own links (`#10-versions`, `#decisions-reviewed-by-a`) would break. The script gives each heading GitHub's id.
  - **Found by building locally:** my first version wrote `## 10. Versions {#10-versions}`. kramdown only accepts that form when the id starts with a letter, and most of the spec's headings start with a digit. The heading text then became `1. Rules for every file {#1-rules…}` and the id was doubled. A block attribute line after the heading (`{: #10-versions}`) is accepted with any id. After the change, the built page has all 19 ids GitHub has, and every `#…` link on the page has a target (checked with a script on the built HTML).
  - **Links:** the schemas and the example point to the site's downloads (`../../assets/schema/…`), and `SOURCE_FIELDS.md` points to GitHub (`Laura190/ShapeSpaceExplorer`, `master`).
  - The body is wrapped in `{% raw %}`, so Liquid never reads the spec's braces.
  - A short note at the top says who the page is for, and lists the downloads.
- **The example:** `web/schema/examples/read_bundle.py`, needing only numpy. It checks `format` and `format_version`, reads `score` (N × D, f64), `stack` and one feature (default `Area`), and checks each file's byte count and sha256 against the manifest before using it. The spec's new **§12 "Reading a bundle in Python"** has a marker that the script replaces with the file's code, so the page shows the code and GitHub shows a link. §12 also says how to read the other layers.
- **Run on Experiment 1 as written** (`$SSE_EXAMPLE_DATA/bundles/exp1`, written by converter 0.1.0):

  ```
  ShapeSpaceExplorer example data, Experiment 1 (siKif1C and siControl)
  7845 shapes, 5 score dimensions, 78 stacks
  shape 0: stack 1, score [-2.800381e-08  5.647434e-08  1.320885e-07  3.420688e-08  7.591151e-08]
  Area: 4972 to 55514 px^2, 0 missing
  ```

  4972 and 55514 are the manifest's `min` and `max` for Area. `Orientation` gives −89.98 to 90.00 deg. An unknown feature exits 1 with one line.
- **The spec's status line was out of date** ("Nothing reads or writes this format yet"). On a published page that would mislead, so it now says the converter writes the format and the viewer reads it. Two more header lines say where the spec is published and how to change the page.
- **Tests:**
  - `web/tools/tests/test_build_format_page.py`, 18 tests: the committed page is up to date (the CI check); GitHub's ids, including repeats and non-ASCII; link rewriting; code fences left alone; the example marker; and `--check` failing on a changed spec and on a hand-edited download, then passing after writing.
  - `web/converter/tests/test_read_bundle_example.py`, 6 tests × the synthetic fixtures (16 runs): the example on a bundle the converter writes now (its title, counts and Area range equal the manifest's); Solidity, with one missing value; an unknown feature; **one changed byte, same size, caught only by sha256**; a short file caught by its size; and with `SSE_EXAMPLE_DATA`, the Experiment 1 output printed in §12 is the real output.
  - CI's ruff step now covers `web/schema` too (`ruff check . ../tools ../schema`).
- **Built locally with Jekyll** (bundler 2.4.22 and the `github-pages` gems in the scratchpad; Ruby 3.0 here, CI has 3.3). `bundle install` rewrote `docs/Gemfile.lock` for Ruby 3.0; I restored it and did not commit it. The page builds, the downloads are in `assets/schema/`, the nav shows "Bundle format" as the fourth page under "Web Viewer Converter", and the converter index page links to it (a new "For developers" section).
- **Found on the way: the docs site's search is broken, on `master` and on the live site.** The Pages site's `assets/js/search-data.json` is `{}` (fetched 2026-12-25). A local build of `master` gives the same empty file with a Liquid warning in the theme's `zzzz-search-data.json` (`"{{| split: }}" is not a valid expression`). `_config.yml` takes the theme from `remote_theme: pmarsceill/just-the-docs` with no version, so this is probably the theme's newer releases against `github-pages` 232's Liquid. Not part of P3's spec page, so not fixed here; passed to A (see below).

### Checks before the PR
- Converter tests with `SSE_EXAMPLE_DATA` set: **370 passed, 4 skipped** (3 Windows-only, and the `SSE_EXECUTABLE` test); 354 before, plus the 16 new runs. `check_converter_version.py origin/master`: no version change needed (no file users install changed). Tools tests: 64 passed (46 before). Ruff check and format clean over `web/converter`, `web/tools` and `web/schema`.

### Task 3: Experiment 3 with the executable (C4, P3's guide)
- **The executable:** run #30's Linux artifact (run 51721711300, `master` at `866f1cd`), downloaded with `gh run download` into the scratchpad. `sse-convert --version` says `0.2.0 (commit 866f1cd73170; Python 3.12.16 on Linux)`.
- **Command:** `sse-convert convert "<experiment 3>" <out> --dataset-id sse-experiment-3 --dataset-revision 1 --title "Experiment 3" --licence CC-BY-4.0 --pixel-size-um 0.322 --frame-interval-min 5 --image-size-px 1024 1024`, timed with `/usr/bin/time -v`.
- **Results, two runs:**

  | | Run 1 | Run 2 |
  |---|---:|---:|
  | Wall time | 5 min 21 s | **5 min 9 s** |
  | model / points / features / shapes / tracks | 72 / 21 / 125 / 39 / 63 s | 88 / 25 / 124 / 29 / 42 s |
  | Peak memory (`time -v`, max RSS) | 541 MB | 572 MB |
  | CPU share | 87% | 88% |

  - **Bundle:** 215.6 MB (215,658,941 bytes), 158 files. **Byte-identical** to the development converter's Experiment 3 bundle in `$SSE_EXAMPLE_DATA/bundles/exp3`: every file's sha256 is the same.
  - **`sse-convert check`:** passes, in 2.7 s and 118 MB.
- **Why slower than `size-report.md`'s 3 min 51 s:** the machine is shared with the other team sessions. The load average was 6-7 on 4 cores during both runs, and I was downloading wheels during run 1. The executable runs the same code, so a quiet-machine time should be near 3 min 51 s, plus a few seconds of unpacking. The guide says **"about 5 minutes"**, which holds either way, and keeps "a laptop may take two or three times as long".
- **Changed:** the guide's "What you should see" (`docs/converter_convert.markdown`: "a dataset of about 38,000 shapes (Experiment 3) takes about 5 minutes … about 600 MB of memory"), and the plan's C4 row.
- Both bundles were deleted the same day. The three executables stay in the scratchpad for task 2 until it's done.
