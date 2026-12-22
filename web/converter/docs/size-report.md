# C4: bundle size and conversion time, Experiments 1 and 3

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as developer C. **Date:** 2026-12-22 (ticket C4, #12).
- **Code:** `master` `b4496ff` (C3 as merged), plus this branch's faster feature read. Numbers come from `scripts/size_report.py`, which reads only finished bundles; the chunk lists for B are in [`size-report-chunks.json`](size-report-chunks.json).
- **Machine:** the CAMDU development machine (7 GB RAM, spinning disk, other sessions running). Times vary by about 10% between runs.
- **Purpose:** the numbers X0 needs for two decisions, chunk size and Int16 or not (implementation plan §6, X0), and the measured sizes for architecture §2.3.

## Summary for X0

1. **Size.** Experiment 1 is **54.3 MB** and Experiment 3 **215.6 MB**, as the plan estimated (§10.3: about 54 and 215). Outlines are 59% and 72% of each bundle; raw track contours are most of the rest. The point table is 0.4 and 1.7 MB.
2. **Time.** Experiment 3 now converts in **3 min 50 s** (was 6 min 35 s) with a peak memory of **561 MB** (target under 2 GB). Experiment 1 takes 65 s. The features step is 2.5 to 3 times faster after the change described in "Features" below. The output is byte-identical.
3. **Chunk size.** A Hilbert-ordered chunk helps only selections that are compact in shape space. An x slice reads 71, 75 or 88 MB at chunk size 512, 1,024 or 2,048, for 50 MB of outlines it needs. A stack (299 shapes, 1.2 MB of outlines) touches 88%, 95% or 100% of the chunks. 5,000 random shapes touch every chunk at all three sizes. So chunk size changes slice reads by about 20% and nothing else. **Recommendation: keep 1,024** unless B's read times show that per-file cost is high enough to favour 2,048, or low enough to favour 512. For the scattered selections (stacks, groups, samples), the bigger win is to read only the needed rows of a chunk. Each outline is a contiguous 4 KiB at `slot × 4096`, and `readRange` (`File.slice`) can fetch exactly that from a local folder. That is a reader change for E2, not a format change.
4. **Int16: not for Release 1.** It would save 77 MB on Experiment 3 (215.6 → 138.2 MB, −36%). But on every one of the 45,663 shapes, quantising to Int16 gives a worst-point error above the §7.2 gate of 1e-5 × the shape's size. The median is 1.8e-5 and the worst 3.9e-5. Even a box per shape cannot do better than 1.5e-5: 16 bits give 65,535 steps across about twice the shape's size. Whether averages still pass is untested. Release 1 reads local folders, where 77 MB of disk costs little. **Recommendation:** stay Float32, as D3's default says, and look again in Phase 2b when download size matters. That would need the gate re-agreed with S, as §7.2 says.

## 1. Bytes per layer

Each layer counts every file it writes. `points.chunk` and `points.slot` count under shapes, and `points.track` and `points.frame` under tracks (§4.2). Experiment 1 has 7,845 shapes and 169 tracks; Experiment 3 has 37,818 shapes and 836 tracks.

| Layer | Experiment 1 | Experiment 3 | Per shape (Exp. 3) |
|---|---:|---:|---:|
| points (`score` f64 × 5, `stack`, `piece`) | 360,870 B (0.4 MB) | 1,739,628 B (1.7 MB) | 46 B |
| features (19 × f32) | 596,220 B (0.6 MB) | 2,874,168 B (2.9 MB) | 76 B |
| groups | 330 B | none | |
| shapes (outlines 4,096 B, index 4 B, `chunk` and `slot` 4 B) | 32,195,880 B (32.2 MB) | 155,205,072 B (155.2 MB) | 4,104 B |
| tracks (raw contours, centres, index, `track` and `frame`) | 21,103,005 B (21.1 MB) | 55,763,399 B (55.8 MB) | 1,475 B |
| manifest | 25,788 B | 56,283 B | |
| **Total** | **54,282,093 B (54.3 MB)** | **215,638,550 B (215.6 MB)** | 5,702 B |

Architecture §2.3 estimated 40-80 B per shape for the point record. Measured, it is 46 B for `score`, `stack` and `piece`, and 58 B with `track`, `frame`, `chunk` and `slot`. Outlines were estimated at 152 MB and measured at 154.9 MB (37,818 × 4,096 B).

## 2. Conversion time per step

`sse-convert convert` with every layer and both cross-file checks. The two experiments were run one after another.

| Step | Exp. 1 before | Exp. 1 after | Exp. 3 before | Exp. 3 after |
|---|---:|---:|---:|---:|
| model (includes the contour and `_med` checks) | 22.3 s | 20.1 s | 46.7 s | 46.0 s |
| points (includes the `point(i).SCORE` check) | 3.0 s | 3.0 s | 15.0 s | 14.6 s |
| **features** | **56.9 s** | **18.6 s** | **275.9 s** | **108.6 s** |
| shapes | 4.6 s | 4.6 s | 21.9 s | 22.7 s |
| tracks (includes the `poly2mask` centres) | 17.4 s | 17.6 s | 35.0 s | 38.2 s |
| checks (§11) | 0.0 s | 0.0 s | 0.1 s | 0.1 s |
| **Total (wall clock)** | **1 min 45 s** | **1 min 5 s** | **6 min 35 s** | **3 min 51 s** |
| Peak memory | 181 MB | 181 MB | 561 MB | 561 MB |

"Before" is C3 as merged; "after" adds the faster feature read. The two bundles are byte-identical in every data file: `diff -r` of `points/`, `features/`, `shapes/` and `tracks/`. The manifests differ only in `created`.

### Features

Experiment 3 has 19 features × 37,818 shapes, each stored as its own HDF5 dataset behind a reference. C3 read each one through h5py's `Dataset` object, which also reads two attributes. `V73File.scalar_field` now dereferences each element with h5py's low-level calls and reads a 1 × 1 `double` straight into a buffer. Anything else, such as an empty element or a `single`, takes the old path. That is 3.5 times faster on one field of Experiment 1, and 2.5 times faster over Experiment 3's whole step. Reading a whole field in one call is not possible: MATLAB stores each element as a separate dataset. A new test covers the fast path and the generic path, with `single` and empty elements, on both file formats. 159 tests pass on this branch.

The chunk-size variants (points and shapes only, cross-file checks skipped) took 39-51 s each, and peaked at 357-362 MB.

## 3. Chunk size: what four selections touch

Experiment 3 was written with `--layers shapes` at three chunk sizes, into `sse_example_data/bundles/exp3-c512/`, `exp3-c1024/` and `exp3-c2048/` (157 MB each; all pass `sse-convert check`). The counts come from each bundle's own `points.chunk`. "Read" is the outline bytes of the chunks touched. "Needed" is 4,096 B × the shapes selected. Index files add 0.1% and are left out.

The selections:
- **Stack 15:** the median-sized stack, 299 shapes; ties are broken by the lower label.
- **x slice 3 of 5:** on `score[:, 0]`, with the Space Slicer's rule (`matlab-behaviour.md` S10). numpy's `linspace` can differ from MATLAB R2024a's in the last bit of an inner bound, which does not change chunk counts.
- **5,000 random:** `numpy.random.default_rng(42).choice(37818, 5000, replace=False)`. The indices are in the JSON file.
- **All:** every shape.

| Chunk size | Chunks | Stack 15 (299) | x slice 3 of 5 (12,122) | 5,000 random | All (37,818) |
|---:|---:|---|---|---|---|
| 512 | 74 | 65 chunks, 136.0 MB | 34 chunks, 71.0 MB | 74 chunks, 154.9 MB | 74, 154.9 MB |
| 1,024 | 37 | 35 chunks, 146.5 MB | 18 chunks, 75.2 MB | 37 chunks, 154.9 MB | 37, 154.9 MB |
| 2,048 | 19 | 19 chunks, 154.9 MB | 11 chunks, 87.8 MB | 19 chunks, 154.9 MB | 19, 154.9 MB |
| needed | | 1.2 MB | 49.7 MB | 20.5 MB | 154.9 MB |

What this means:
- The Hilbert order works for its intended case. A slice is a band of shape space, and its chunks are 46-58% of the total for 32% of the shapes.
- A stack's cells spread over the whole of shape space, so whole-chunk reads fetch 110-130 times the bytes needed. Groups are unions of stacks, so they behave the same. Random samples, such as the sampled averages of §3.5, behave the same too.
- Plan §3.5's example, 5,000 outlines needing "up to 20 MB but more if scattered", is 155 MB in practice: all of Experiment 3.
- For B's read times (X0), the chunk ids of each selection are in `size-report-chunks.json`, along with the bytes read and needed.

## 4. Int16 estimate

Nothing was written in Int16. `size_report.py int16` reads the Float32 chunks and, for each chunk, maps x and y separately onto −32,768 … 32,767 over the chunk's own outline bounding box, rounds, and maps back. Here the bounding box is that of the outline coordinates; the manifest's `bbox` is in score space. A shape's error is its largest |dequantised − Float32| over its 512 points and both axes. The size it is compared against is its `max |point|`, the quantity §7.2's gate uses.

| | Experiment 1 | Experiment 3 |
|---|---:|---:|
| Outlines at Float32 | 32.1 MB | 154.9 MB |
| Outlines at Int16 | 16.1 MB | 77.5 MB |
| Bundle total at Int16 | 38.2 MB (−30%) | 138.2 MB (−36%) |
| Worst error, box per chunk (1,024) | 2.6e-5 | 3.9e-5 |
| Median error, box per chunk | 1.8e-5 | 1.8e-5 |
| Worst error, box per shape (16 B more per shape) | 1.5e-5 | 1.5e-5 |
| Shapes over the gate's 1e-5 | 7,845 of 7,845 | 37,818 of 37,818 |

The per-shape figure is a floor for any linear Int16 quantisation. The worst rounding is half a step, range / 65,535 / 2, and a centred outline's range is about twice its `max |point|`, which gives 1.53e-5. §7.2's gate is on golden *averages*, where independent rounding errors partly cancel, so averages could still pass. Showing that needs golden data (E5), and the plan already asks for overlays with S, not only numbers. For Release 1 the saving is disk space on the user's own computer, not download time, so it does not justify the extra validation.

## 5. Reproducing

From `web/converter`, with `D` the analysis folder and `B` the bundles folder:

```bash
sse-convert convert "$D" "$B/exp3-c1024" --dataset-id sse-experiment-3 --dataset-revision 1 \
  --title "…" --licence CC-BY-4.0 --layers shapes --chunk-size 1024 --skip-contours --skip-med
.venv/bin/python scripts/size_report.py layers "$B/exp1" "$B/exp3"
.venv/bin/python scripts/size_report.py chunks "$B"/exp3-c512 "$B"/exp3-c1024 "$B"/exp3-c2048 \
  --json docs/size-report-chunks.json
.venv/bin/python scripts/size_report.py int16 "$B/exp1" "$B/exp3"
```

Times come from the converter's own log (`<step> done in … s`) and `/usr/bin/time -v`.
