# A's review of the F4 draft (PR #25, `f4-bundle-spec`, commit `342e3fb`)

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as A. **Date:** 2026-12-21.
- **Verdict:** approve once the small changes below are made. The spec is clear and complete, and it matches implementation plan §5, the client's answers and `SOURCE_FIELDS.md`.
- **How it was checked:** I read the spec and the three schemas against plan §5, `SOURCE_FIELDS.md`, `CellTrackViewer.m:151-170` and the client's golden file. I recomputed the example's byte sizes and the raw-record alignment. I ran the manifest schema (ajv 6.15, a scratch script) on the example and on 7 variants.

## The ten choices

All ten accepted. Notes on three:

- **4 (contours as i16):** agreed. A chain code would need a new layout, so it would come as a new optional layer or a `format_version` 2, depending on what C4 measures.
- **7 (groups must not overlap):** agreed. The converter should refuse a `groups.mat` with overlapping groups and name the stacks; U6's editor and its import do the same.
- **9 (draft-07):** agreed. Don't rely on the ajv in the viewer's tools: it is a transitive dependency of ESLint, so it can change or disappear with an ESLint upgrade. For C3, add `jsonschema` (MIT) to the converter's dev requirements as planned. If the viewer validates manifests at run time (R3), that needs a direct dependency (ajv 8, MIT, also reads draft-07) or hand-written checks; decide in V1.

## Changes requested (all small)

1. **Hilbert rule (§6).** "So any writer gives the same chunks" needs three more details:
   - the exact curve variant (which axis is x, the orientation and the bit order), for example the standard iterative `xy2d`, with axis 0 as x;
   - the quantisation as a formula: `q = floor((v - min) / (max - min) * (2^bits - 1))`, in Float64;
   - what happens when `max == min`.

   Otherwise, drop the claim. Readers don't depend on it, because `points.chunk` and `points.slot` say where each shape is, but tests and reproducible bundles do.
2. **§11 cross-file checks.** These pass the schema silently today (checked) and should be in the list:
   - `score_dims` equals `score.shape[1]`;
   - `counts.chunks` equals the number of chunks, and each chunk's `id` equals its position in the list;
   - each `outlines.shape` is `[count, points_per_outline, 2]`, and each `index.shape` is `[count]`;
   - `counts.tracks` equals the number of records in `tracks/index.json`;
   - `counts.stacks` equals the number of distinct values in `points.stack`;
   - no `dropped_entries[].entry` appears as a track id.
3. **EulerNumber is a count, not a ratio** (§8 table and the schema's `kind`). Either add `kind: "count"` (unit `""`), or rename `ratio` to `dimensionless`. The viewer may treat counts differently, for example with integer legend ticks.
4. **SCORE source (§5).** The Explorer reads `point.SCORE` (`getScoreFrom`) and the Slicer reads `set.SCORE`. In Experiment 1 they are identical: the golden file's `score_explorer_vs_slicer_max_abs_diff` is 0. Please say so in §5, and check Experiment 3 too, since the bundle stores only one.
5. **Example manifest:** its sha256 placeholders (`"..."`) fail the schema's own pattern. "Hashes cut" in the heading covers it; a short note saying the example does not validate as printed would save a reader the surprise.
6. **CI:** the PR was opened before CI reached `master`, so it has no checks, and it is one merge behind `master`. Merging `master` into the branch and pushing will run CI.

## For C3, not the spec

- **Centre of mass:** the spec's description matches `calculateGravityTrackFrom`. The running `xmax` and `ymax` always include the current frame, so the mask never clips. But `poly2mask`'s rules for edge pixels differ from scikit-image's polygon fill, so C3 must test against the three golden tracks, not against scikit-image.
- **Checked and correct:** the example's byte sizes (`score` 313,800; columns 15,690 and 31,380; a chunk 4,194,304), the raw-record alignment (the f32 part starts at a multiple of 4; the u16 and i16 parts at even offsets), and `entry_index = id + 1` for the golden tracks.
