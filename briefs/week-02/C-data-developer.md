# Week 2 brief: C, data / Python developer (half-time)

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-21. **Revised:** 2026-12-22 by Claude (Opus 5.5, `claude-opus-5-5`) after review: dataset and calibration options, memory budget instead of "never hold all outlines", `track`/`frame` moved to the tracks layer, the writer's refusals outside §11, safe rewriting of shared bundles, and "day" defined.
- **Your week in one line:** write the converter's bundle writer (C3), points layer first so A can build on it by day 2.

Ticket: **C3** (#11), about 2.5 days of your 2.5 this week. C3 finishes early in week 3, followed by **F6** (fixture bundle, #8) and **C4** (size report, #12) before the spike review. C1 and C2 are done (PRs #20, #21), so you are ahead of the plan.

## Where things are

| What | Location |
|---|---|
| Repo | `https://github.com/Laura190/ShapeSpaceExplorer`, `master` at `7a38547` or later. Branch per ticket, PR to `master`; the project owner pushes and opens PRs. Put `Closes #11` in the PR description |
| The spec you implement | `web/schema/BUNDLE_FORMAT.md`: §1 rules, §3 layout, §4 manifest, §5 points, §6 shapes (exact Hilbert rule and test vector), §7 tracks, §8 features, §9 groups, §11 checks; "For C3" notes at the end. Schemas: `web/schema/manifest.schema.json`, `tracks-index.schema.json`, `groups.schema.json`. Source fields: `web/schema/SOURCE_FIELDS.md` |
| Your code so far | `web/converter/src/sse_convert/`: `readers.py`, `model.py` (`build_model`, `Group`, `parse_ranges`, `EXPERIMENT1_GROUPS`), `cli.py`, `matfile.py` |
| Environment | `web/converter/.venv` (Python 3.12, `uv`); set-up in `web/README.md` step 4. Add `jsonschema` (MIT) to `requirements-dev.txt` for the schema test |
| Centre-of-mass reference | `/home/camdu/Documents/sse_example_data/golden/golden_exp1.json`, key `tracks.tracks`: per track `entry_index` (1-based; track id = `entry_index − 1`), `com_x`, `com_y`, `mask_pixels`, `points_per_frame`, `first_frame_contour`. MATLAB logic: `3-ShapeFeatures/CellTrackViewer.m:151-170` |
| Data | Experiment 1: `/home/camdu/Documents/sse_example_data/experiment1/extracted/`; Experiment 3: `/home/camdu/Documents/sse_example_data/experiment 3/extracted/` |
| **Where to write bundles** | `/home/camdu/Documents/sse_example_data/bundles/exp1/` and `.../bundles/exp3/` (outside git). A and B read them from there |
| Your log | `briefs/week-02/C-engineering-log.md` (create it; same format as week 1) |

Free disk is about 8.4 GB. The Experiment 3 bundle is about 215 MB.

**Memory:** peak under 2 GB on Experiment 3 (C1's target). Write every output file by streaming, hashing as you go. Holding all outlines in memory is fine: they are about 155 MB as f32 for Experiment 3 (310 MB while still complex128). The shapes layer needs them in Hilbert order, but `ShapeData.iter_outlines()` reads them in shape order, and the v7.3 backend opens the file once per operation. Reading one shape at a time in Hilbert order would therefore reopen the file 37,818 times.

**Rewriting a bundle that others are reading:** A (V1) and B (L1) read the bundles folder all week. Write each conversion to a sibling folder (`exp3.tmp/`), then rename it over the old one, so nobody sees a half-written bundle whose sizes and hashes disagree with its manifest. Tell A and B when a new layer lands.

## Order of work

"Day" means calendar day of the week, as in the week-1 brief: you work half-days, so day 2 is about one day of your time.

### 1. Points layer and manifest first (target: end of calendar day 2)
- `sse-convert convert <analysis-folder> <out-dir> --dataset-id ID --dataset-revision REV --title TEXT --licence SPDX [--doi DOI] [--source-url URL] [--citation TEXT] [--pixel-size-um P] [--frame-interval-min T] [--image-size-px W H] [--group NAME=RANGES]... [--experiment1-groups] [--layers points,shapes,tracks,features,groups]`. `--layers` is for development; the default writes everything.
  - The `dataset` keys are required by the manifest schema and come only from options (`SOURCE_FIELDS.md`). Calibration is optional and also comes only from options, never guessed (§4.1).
  - Values for the examples: ids `sse-experiment-1` and `sse-experiment-3`, revision `1`, licence `CC-BY-4.0`, DOI `10.5281/zenodo.14999396` (both experiments come from this record), calibration 0.322 µm/px, 5 min, 1024 × 1024 px (client, 2026-12-21). Titles as in the §4 example; for Experiment 3, "ShapeSpaceExplorer example data, Experiment 3 (untreated RPE cells)".
- Write `points/score.f64`, `stack.u16` and `piece.u32`, and the manifest (with `bytes` and `sha256` per file, `counts`, `dataset`, `calibration`, converter version and options). **Not `track.u32` or `frame.u16` yet:** §4.2 says a layer's extra point columns are present exactly when the layer is, so they come with the tracks layer (step 4). A's V1 needs only `score` and `stack`.
- Write Experiment 1 and 3 points bundles to the bundles folder and **tell A** (A's V1 uses them from day 3).

### 2. Features and groups
- `features/<name>.f32` for the 19 scalar features (PerimeterOld, Centroid and BoundingBox dropped; `SOURCE_FIELDS.md`), each with its `kind` and `unit` (§8 table), including `count` for EulerNumber, and `"period": 180` for Orientation. `min` and `max` ignore `NaN` (`null` if every value is missing); `missing` counts the `NaN`s.
- `groups.json` only when groups are given; Experiment 1 gets siKif1C = 1-45 and siControl = 46-88 with `--experiment1-groups`. Experiment 3 has none.

### 3. Shapes (outline chunks)
- Hilbert ordering exactly as §6, with the `bits` = 2 test vector as a unit test. `chunk_size` 1,024; per-chunk `bbox`; `points/chunk.u16` and `slot.u16`.

### 4. Tracks (may run into week 3)
- `points/track.u32` and `points/frame.u16`, with `counts.tracks`.
- `tracks/index.json` and `tracks/raw-NNNN.bin` exactly as §7.2 (centres of mass f32, point counts u16, contours i16, padding to 4 bytes), blocks of about 100 tracks or 1 MB.
- Centre of mass with MATLAB `poly2mask` semantics. **Test it against the golden file's three tracks** (A's review: test against the golden values, not against scikit-image).

## Tests (in `web/converter/tests/`)
- Round trip on the synthetic folders from `conftest.py`: write, read back, compare.
- The output validates against the three JSON schemas.
- Every §11 check, as an assertion in the writer and a test.
- The writer's refusals listed outside §11, each with a test that it refuses:
  - non-finite `score` values (§6);
  - `point(i).SCORE` differing from `set.SCORE` (§5: the converter repeats C1's check);
  - a track with 65,536 or more frames (§5);
  - a contour with non-integer values or values outside the i16 range, or a frame with 65,536 or more points (§7.2);
  - overlapping groups, with the stacks named (§9).
- A points-only bundle (`--layers points`) has no `track` or `frame` column and no `counts.tracks`.
- Golden centre of mass on the real Experiment 1 data: mark it so it is skipped when the data folder is missing (CI has no data).

## End of week 2, you should have
- [ ] Experiment 1 and 3 points bundles in the bundles folder by calendar day 2, and A told
- [ ] Features, groups and shapes layers written and tested
- [ ] Tracks layer started, or done
- [ ] Your log written; any change to the spec goes through a PR to `BUNDLE_FORMAT.md` (A reviews)
