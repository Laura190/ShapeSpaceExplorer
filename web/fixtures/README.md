# Test fixtures

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as A. **Date:** 2026-12-21 (ticket F2).
- **Updated 2026-12-23** by Claude (Opus 5.5, `claude-opus-5-5`), working as C (ticket F6): the first fixture, `exp1-subset/`.

Small bundles that the converter and viewer tests read.

This is the only folder where files over 5 MB may be committed (CI's large-file guard, ticket F3,
skips it). Keep fixtures as small as the tests allow, and never put `.mat` files or full datasets
here.

## `exp1-subset/`: 18 tracks of Experiment 1

A real converter bundle (format 1, every layer) of a small part of Experiment 1: 18 whole tracks, 132 shapes, 12 stacks, both groups (siKif1C, stacks 1-45: 9 tracks, 74 shapes; siControl, stacks 46-88: 9 tracks, 58 shapes). Outlines are in 3 chunks of up to 64 shapes. It has 36 files, 914,426 bytes in all.

**Source and licence.** The data is from *ShapeSpaceExplorer example data*, Zenodo, [doi:10.5281/zenodo.14999396](https://doi.org/10.5281/zenodo.14999396), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The bundle is a subset, converted to another format. The manifest records the DOI and licence (`dataset.source`, `dataset.licence`). The rest of this repository is GPL-2.0-or-later; this folder's data stays CC BY 4.0.

**Why 132 shapes, not 200.** Every shape in a bundle belongs to exactly one track record (BUNDLE_FORMAT §11, check 6), so a subset has to be made of whole tracks. Each Experiment 1 frame costs about 4.2 KB of outline and per-shape columns, plus about 2.7 KB of raw contour (its pixel outline averages about 670 points). At about 7 KB a shape, 200 shapes would be about 1.4 MB. The tracks were chosen as the cheapest ones, alternating between the two groups, until the bundle would pass about 940 KB. The list is in [`exp1-subset.tracks.txt`](exp1-subset.tracks.txt). Track 49 has merged cell ids (6+7).

**How it was made.** From `web/converter`, with the Experiment 1 analysis folder in `$EXP1`:

```bash
sse-convert convert "$EXP1" ../fixtures/exp1-subset \
  --subset-tracks ../fixtures/exp1-subset.tracks.txt --chunk-size 64 \
  --dataset-id sse-experiment-1-subset --dataset-revision 1 \
  --title "ShapeSpaceExplorer example data, Experiment 1: 18-track test subset" \
  --description "Test fixture (ticket F6): 18 whole tracks, 132 shapes, of Experiment 1, both groups. Not for analysis." \
  --licence CC-BY-4.0 --doi 10.5281/zenodo.14999396 --source-url https://zenodo.org/records/14999396 \
  --pixel-size-um 0.322 --frame-interval-min 5 --image-size-px 1024 1024 --experiment1-groups
```

`--subset-tracks` keeps only the listed tracks and their shapes in every layer. The cross-file checks still run on the whole input, and the scores of the kept shapes are what the Hilbert order and the chunk `bbox` are computed from (§6).

**What tests it.**
- `web/converter/tests/test_fixture.py`: every §11 check with hashes, the three JSON schemas, under 1 MB, nothing on disk that the manifest does not list. When Experiment 1 is on disk (or `SSE_EXPERIMENT1` points to it), a last test converts it again with the options the manifest records and compares every file byte for byte. CI skips that test.
- `web/viewer/src/data/contract.test.ts`: the viewer's own reader opens it (`folderFromFileList`, `parseManifest`, `readPoints`) and checks every size and sha256. CI's `contract` job runs the same test on bundles the converter has just written from its synthetic folders.

**When the format changes,** rebuild the fixture with the command above, run both test files, and commit the new bundle together with the format change.
