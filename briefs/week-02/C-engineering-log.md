# Engineering log: C, data / Python developer, week 2

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as developer C on [the week-2 brief](C-data-developer.md) (as revised on 2026-12-22, branch `week-02-briefs`).
- **Started:** 2026-12-22.
- **What this is:** a running record of what was done, measured and decided, newest entries at the bottom of each day. Any change to the brief or the plans is listed under "Changes to the brief and plans".

## Changes to the brief and plans

| Date | Change | Decided by | Documents edited |
|---|---|---|---|
| 2026-12-22 | **Full bundles on day 2, not points-only.** Every layer was written and tested by the end of day 2, so the bundles in the shared folder have all five layers from the start. A and B can still read only the points layer. | C | None (the brief's targets are met early) |
| 2026-12-22 | **New command `sse-convert check <bundle>`**: re-runs the §11 checks, with hashes, on a finished bundle. Not asked for; useful to A (V1) and B (L1) for a bundle they were handed. | C | None; for the P3 converter guide |
| 2026-12-22 | **`Morphframe` fields with no known kind are skipped, logged by name, and listed in the new optional manifest key `converter.skipped_fields`.** §8 needs a `kind` and `unit` for every feature and does not say what to do with an unknown one. Experiments 1 and 3 have none, so their bundles are unchanged. P1 may add an option for other datasets. | C; A agreed and asked that nothing disappear silently (2026-12-22); A raises it formally in the review | `BUNDLE_FORMAT.md` §4.1 and §8; `manifest.schema.json` |
| 2026-12-22 | **Converter version 0.1.0** (was 0.0.1), as in the §4 example manifest. | C | `pyproject.toml`, `sse_convert/__init__.py` |

The brief itself is not edited here: its revision is on `week-02-briefs`, which is not merged yet, so editing it on `c3-writer` would conflict.

## 2026-12-22 (day 2)

### Starting state
- Branch `c3-writer` from `origin/master` at `5787369`, in C's worktree `.claude/worktrees/c-data` (the main checkout is shared with A's and B's sessions).
- The worktree's git metadata is read-only in Claude Code's sandbox, so `git switch` and `git commit` ran outside it. Bundles are written outside the sandbox too, because `/home/camdu/Documents/sse_example_data/bundles/` is outside its write area.

### C3 writer (commits `6cd02d3`, `ef3d3e2`, local only)
- **New modules in `web/converter/src/sse_convert/`:**
  - `bundle.py`: writes files with size and sha256 computed in the same pass, reads them back, and holds the §11 checks (`check_bundle`). The writer runs them on the files and the manifest about to be written, so it never writes a manifest that fails them. The tests and `sse-convert check` run the same function, so the two cannot drift apart.
  - `hilbert.py`: §6 quantisation and vectorised `xy2d`. It matches the `bits` = 2 test vector, and the corner at 16 bits is 2³² − 1.
  - `poly2mask.py`: a port of MATLAB's `poly2mask` (`poly2edgelist` with `intline` on a 5× grid, then `edgelist2mask`'s parity fill), with MATLAB's round-half-away-from-zero. The centre of mass fills only the window the edges touch, not the whole image.
  - `writer.py`: `convert(folder, out, Options)`. Layers are written in this order: points, features, groups, shapes, tracks. Then the checks run and the manifest is written.
- **CLI:** `sse-convert convert <folder> <out> --dataset-id --dataset-revision --title --licence [--doi --source-url --citation --description] [--pixel-size-um --frame-interval-min --image-size-px W H] [--group NAME=RANGES]... [--experiment1-groups] [--layers ...] [--chunk-size 1024] [--skip-contours] [--skip-med]`, and `sse-convert check <bundle> [--no-hashes]`.
- **Refusals outside §11**, each with a test: non-finite scores, `point(i).SCORE` differing from `set.SCORE`, a track of 65,536 frames or more, contours that are not whole numbers or do not fit Int16 or have 65,536 points or more, overlapping or repeated groups, stack labels outside UInt16, and bad options (dataset id pattern, empty required fields, unknown layers, chunk size).
- **Replacing a shared bundle:** the writer works in `<out>.tmp` (marked "incomplete" until done), then renames the old bundle to `<out>.old`, renames the new one into place, and deletes the old one. Readers see the old bundle or the new one, except during the moment between two renames. It replaces only an existing bundle or an empty folder, and a failed run leaves the old bundle untouched (tested).
- **Points columns:** `track` and `frame` are written with the tracks layer, and `chunk` and `slot` with the shapes layer (§4.2). A `--layers points` bundle has only `score`, `stack` and `piece` (tested).
- **Track blocks:** a new block starts when the current one holds 100 tracks or the next record would take it past 1 MB (1,048,576 bytes), so a block exceeds 1 MB only if one track does.
- **Docstrings** are reStructuredText (`:param:`, `:returns:`, `:raises:`), at the project owner's request.
- **Tests:** 157 pass (57 before C3, 100 new), and ruff is clean. They cover the round trip on the three synthetic format mixes, the three JSON schemas, the §11 checks on good and damaged bundles, every refusal, the output-folder rules, both CLI commands, Hilbert order and `bbox`, and the `poly2mask` port.
- **Golden test (MATLAB):** on Experiment 1's real contours, the port gives MATLAB's mask pixel count for **every frame** of the three golden tracks (30, 5 and 71 frames) and the same centres of mass within 1e-9 (about 1e-13 in practice; the difference is summation order). The test is skipped when the data folder is missing, so CI skips it.
- **Development dependency:** `jsonschema` 4.26.0 (MIT) and five transitive packages (`attrs`, `jsonschema-specifications`, `referencing`, `rpds-py`: MIT; `typing-extensions`: PSF-2.0), pinned in `requirements-dev.txt`. The converter itself does not import it. `check_licences.py python` passes.

### Experiment 1 and 3 bundles (`bundles/exp1/`, `bundles/exp3/`)
Both with licence CC-BY-4.0, DOI 10.5281/zenodo.14999396 (both experiments are in this record), and calibration 0.322 µm/px, 5 min and 1024 × 1024 px. Dataset ids are `sse-experiment-1` and `sse-experiment-3`, revision 1. Experiment 1 adds `--experiment1-groups`; Experiment 3 has no groups.

| | Experiment 1 | Experiment 3 |
|---|---|---|
| Shapes; stacks; tracks; chunks | 7,845; 78; 169; 8 | 37,818; 112; 836; 37 |
| Dropped empty entries | 17 | 6 |
| Group counts siKif1C / siControl | **5,009 / 2,836** | (no groups) |
| Features | 19, none missing; Orientation period 180 | 19, none missing; Orientation period 180 |
| Frames whose filled contour covers no pixel | 0 | 0 |
| Track blocks; most tracks in one; largest | 23; 15; 1.04 MB | 57; 25; 1.05 MB |
| Outlines | 32.2 MB | 155.1 MB |
| Raw tracks | 21.1 MB | 55.5 MB |
| Points (all columns), features, manifest | 1.0 MB | 5.1 MB |
| **Total** (plan §10.3 estimate) | **54.3 MB** (about 54) | **215.6 MB** (about 215) |
| Model; points; features; shapes; tracks | 21; 3; **59**; 5; 19 s | 51; 15; **272**; 22; 37 s |
| Total time; peak memory | 1 min 50 s; **181 MB** | 6 min 39 s; **564 MB** (target < 2 GB) |

- **Checked after writing**, independently of the writer: `sse-convert check` passes on both with hashes recomputed; every manifest, `tracks/index.json` and `groups.json` validates against its schema; and for Experiment 1, the three golden tracks' centres **as stored in the bundle** equal MATLAB's values rounded to Float32 exactly, with identical first contours.
- Experiment 3 logs the known warning from C2: for 829 tracks, MATLAB's Track Viewer would draw a different shape-space path, because `cell_indices` is not the entry index there.
- **Features are the slowest step** (68% of Experiment 3's time): 19 fields × 37,818 separate HDF5 reads. Reading each field in one go would help; for C4.
- **Disk:** 5.2 GB free after both bundles (8.4 GB this morning). The bundles take 270 MB, so about 3 GB went elsewhere today; not investigated (other sessions are working on this machine).

### Cross-check of A's test-bundle generator (for A)
At the project owner's request, C checked A's `web/viewer/scripts/make-test-bundle.mjs` (branch `test-bundle-generator`, `3d28c43`) against C's Python implementation of the spec. The script was run from a scratch copy; nothing of A's was edited.

| Bundle (generator options) | Schema | §11 checks (`check_bundle`, hashes on) | Shapes: Hilbert order and `bbox` vs `sse_convert.hilbert` |
|---|---|---|---|
| default (50 points); `--points 1`; `--stacks 1 --points 20`; `--dims 2` | pass | pass | (no shapes) |
| `--shapes` (50); `--shapes --points 3000` (1,024 + 1,024 + 952); `--shapes --points 100 --chunk-size 7`; `--shapes --points 40960` (40 × 4 MiB) | pass | pass | **identical** |
| `--broken bytes`; `--shapes --points 300 --broken bytes` | pass | fail as intended: `points.score: N bytes, manifest N+1` | — |
| `--broken version` | fails as intended (`format_version` must be 1) | fail as intended: `format_version 2` | — |

- Two independent implementations of §6 (A's JavaScript, C's Python) give the same chunk order and boxes, including partial last chunks and a chunk size of 7. `sse-convert check` exits 1 on both broken variants.
- No problem found. Scratch output (162 MB) deleted.

### A's review of C3: approved
- A approved C3 (full review in `briefs/week-02/A-reviews.md`, A's worktree, not yet committed). A checked independently in JavaScript, without C's Python: the schemas, sha256 and sizes, §11 checks 1-9, the §6 chunk order and `bbox`, every track record byte by byte, the feature summaries and group counts, and that no file on disk is missing from the manifest, on both real bundles. A also broke a copy of `exp1` three ways, and all three were caught. The golden centres (106 frames) equal MATLAB's rounded to f32. 151 tests pass on a clean copy.
- **Two suggestions, both made:**
  1. A stray `<out>.old` that is not a bundle made the final swap fail with a raw `OSError`, after the whole conversion. `_prepare_tmp` now refuses it up front, next to the `<out>.tmp` check.
  2. The 65,535-chunk limit was checked after every chunk was written. It is now checked first, from ⌈N / chunk_size⌉, with a message suggesting a larger `--chunk-size`.
- Two tests added (157 pass); ruff clean. The real bundles are unaffected (neither change alters what is written).
- **A's nit:** the main checkout's `.venv` lacks `jsonschema`, so its pytest fails at collection until `uv pip install -r requirements-dev.txt` is re-run. To be added to the PR description.

### CI review (project owner's request)
- C reviewed CI (F3) on 2026-12-22. It fits today's code (all runs pass, about a minute per job), but six gaps matter for later tickets. The biggest are: the converter is tested on Linux only (P1 needs Windows), the Jekyll docs aren't built (H1), and there's no converter-to-viewer contract test (F6). No CI change, per the project owner. The gaps are recorded in the implementation plan, §7.3 and the F3, F6, H1 and P1 rows (branch `plan-ci-gaps`, committed locally).

### Open items
- **Tell A and B** that both full bundles are in `/home/camdu/Documents/sse_example_data/bundles/` (the project owner relays the message). A's V1 needs only `points/score.f64` and `points/stack.u16`; `sse-convert check <bundle>` verifies a bundle.
- ~~For A: unknown `Morphframe` fields~~ settled: A agreed to skipping them, and they are now named in the log and in `converter.skipped_fields`.
- **B** reports both bundles pass L1's browser check (Chromium, Firefox, WebKit; all files present with the right sizes, a chunk's sha256 matches, no network requests). **A** points V1 at `bundles/exp3/`; V1's bake-off chose regl-scatterplot.
- ~~Licence report~~ done: `check_licences.py python` passes with the new packages (no policy change).
- C3's remaining "done when": the round trip on the fixture bundle comes with F6 (week 3).
