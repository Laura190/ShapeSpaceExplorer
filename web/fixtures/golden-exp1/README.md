# `golden-exp1/`: what E6's golden checks need, for CI

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as A. **Date:** 2026-12-23.
- **Why:** the project owner agreed on 2026-12-23 to commit this, so CI runs E6's golden checks
  (review of #44, finding 1). Before this, `web/viewer/src/engine/golden.test.ts` only ran on the
  development machine and was skipped everywhere else.

| File | What it is | Bytes |
|---|---|---|
| `score_xy.f64` | Score columns 1-2 of every Experiment 1 shape: `[7845, 2]` little-endian float64, row by row (from the Experiment 1 bundle's `points/score.f64`, `[7845, 5]`) | 125,520 |
| `stack.u16` | Each shape's stack number, unchanged from the bundle's `points/stack.u16` | 15,690 |
| `golden_exp1.subset.json.gz` | The `slicer`, `index_sets`, `groups` and `fft` sections of `golden_exp1.json` (MATLAB R2024a's output, ticket F5), with `format`, `format_version` and part of `meta`; gzip. *`fft` added 2026-12-23 by Claude (Opus 5.5, `claude-opus-5-5`) as A, for E7: the 10 shapes' `coords_comp` and MATLAB's computed and stored `sum_curve`, `fft_conj` and `fft_flip`; the other sections unchanged.* | 1,411,679 |
| `4_Table_Group_Histograms.csv` | The client's MATLAB Space Slicer table of group counts per grid square (Experiment 1, 5 × 5, siKif1C and siControl), unchanged from `golden/slicer_exp1_5x5_received_2026-12-23/` (Q11; sha256 `9458a3c3…bcc8`, as in the client's `SHA256SUMS`). *Added 2026-12-23 by Claude (Opus 5.5, `claude-opus-5-5`) as B, for U6.* | 403 |
| `slicer_outlines.f32`, `slicer_outlines.json` | The Experiment 1 bundle's Float32 outlines, unchanged and in its chunk layout (interleaved re, im, 512 points), of every Space Slicer strip and grid square of at most 64 shapes and of their references: y strip 1 and squares (1,2), (1,3), (1,4), (2,1), (2,4), (2,5), (3,5); 135 shapes. The JSON lists their 0-based indices in file order. E7 averages those strips and squares in CI. *Added 2026-12-23 by Claude (Opus 5.5, `claude-opus-5-5`) as B (E7, week 5).* | 552,960 and 1,297 |

Shapes are in MATLAB's order (`CellShapeData.point`), as in the bundle. The golden indices are
1-based. Every number is the same double as in the full files: `golden.test.ts` checks this when
`SSE_EXAMPLE_DATA` points to the example data.

**Source and licence.** Derived from *ShapeSpaceExplorer example data* by Anne Straube (data
manager), Laura Cooper (data curator) and Samuel Jeffreyes (data collector), Experiment 1, Zenodo,
[doi:10.5281/zenodo.14999396](https://doi.org/10.5281/zenodo.14999396), licensed
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changes: two of the five score columns
and the stack numbers, unchanged otherwise; the golden file is the output of this repository's
`export_golden.m` run on that data, cut to three sections; the CSV is the client's MATLAB Space
Slicer output on that data. This folder's data stays CC BY 4.0; the
rest of the repository is GPL-2.0-or-later.

**How it was made.** From the repository root, with the example data folder (it holds `golden/` and
`bundles/exp1/`) in `$SSE_EXAMPLE_DATA`:

```bash
python web/validation/make_golden_fixture.py "$SSE_EXAMPLE_DATA" web/fixtures/golden-exp1
```

The output is byte-identical from run to run (the gzip header has no time stamp). Rebuild it if
the golden file or the Experiment 1 bundle changes, then run
`SSE_EXAMPLE_DATA=... npx vitest run src/engine/golden.test.ts` in `web/viewer`.

**What reads it.** `web/viewer/src/engine/golden.test.ts`: slice bounds, bins, steps and centres;
every slice, square, index-set and group reference; the display steps. `web/viewer/src/data/groups.test.ts` (U6):
the group shape counts, and the group counts per grid square against the client's CSV, byte for
byte. `web/viewer/src/validate/` (E7): `npm run validate -- --fixture ../fixtures/golden-exp1`, from
`web/viewer` (npm runs scripts there), runs every golden case on it, in CI too, including the
slicer averages of the strips and squares in `slicer_outlines.f32` (`src/validate/averages.ts`), and the index-set
means and FFT fields (`src/validate/golden-averages.ts`), with E4's `../bam-exp1/outlines.f32`. The `tracks` section of
the golden file is in `golden_exp1.tracks.json.gz` (added for U4, below).

**`golden_exp1.tracks.json.gz`** (29 KB unzipped; gzipped like the subset, because `.gitignore` keeps out `golden_*.json`): the golden file's `tracks` section, copied whole, with `index_base`
(1). Three entries (1, 90 and 186: track ids 0, 89 and 185), each with its point counts, centres of mass
per frame and first contour. `web/viewer/src/tracks/reader.test.ts` checks track 89, which is in
`exp1-subset`, in CI; all three are checked on the real bundle when the example data is present.
*Added 2026-12-24 by Claude (Opus 5.5, `claude-opus-5-5`) as B (ticket U4).*
