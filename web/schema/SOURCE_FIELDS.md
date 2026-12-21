# Bundle format v1: where each field comes from

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as developer C. **Date:** 2026-12-21.
- **Purpose:** C's input to ticket F4 (the bundle format spec, written with A). For every field in implementation plan §5 it gives the source file and field, whether that source exists in Experiment 1 and Experiment 3, and the gaps the spec must settle.
- **How it was checked:** the files were opened with h5py (v7.3) and `scipy.io.loadmat` (MATLAB 5) on the CAMDU development machine. Details and commands are in `briefs/week-01/C-engineering-log.md`. The C1 readers will turn these checks into tests and `sse-convert inspect` output.

## Conventions in the sources

- **Dimensions.** h5py shows a v7.3 array with its dimensions reversed. MATLAB's `SCORE` is N × 5, so h5py shows `(5, N)`; a MATLAB `Contours{i}` of size P × 2 shows as `(2, P)`. `scipy.io.loadmat` keeps MATLAB's order. The readers always return MATLAB's orientation.
- **Empty values.** v7.3 stores an empty array (`[]`) as a `uint64` dataset `[0 0]` with the attribute `MATLAB_empty = 1`. Read naively, it looks like the value 0 with length 2. The readers must test `MATLAB_empty`.
- **Indices.** MATLAB is 1-based. The bundle is 0-based for shape, frame and slot. Stack labels and `cell_indices` values are copied as they are (architecture §2.1).
- **Struct arrays (v7.3).** Each field of a struct array is a `(n, 1)` dataset of object references into `#refs#`, one per element. Nested cells (`Contours`, `BadFrames`) are references to further reference arrays.

## Files per experiment

| File | Experiment 1 | Experiment 3 |
|---|---|---|
| `CellShapeData_slim.mat` | v7.3. `point`: `SCORE`, `coords_comp`. `set`: `SCORE`, `Long_D` | v7.3, same fields |
| `CellShapeData_med.mat` | v7.3. `point` adds `sum_curve`, `fft_conj`, `fft_flip` | v7.3, same as Experiment 1 |
| `CellShapeData.mat` | v7.3. `point` adds `coords`, `coords_interp`, `coords_interp_trans`, `original_curve_length`; `set` adds `Val`, `Vect`, `sig_sq` | v7.3, same as Experiment 1 |
| `BigCellDataStruct.mat` | v7.3, 186 entries | MATLAB 5, 842 entries |
| `Bigcellarrayandindex.mat` | v7.3. `cell_indices` is double | MATLAB 5. `cell_indices` is uint16 |
| `Morphframe.mat` | v7.3, struct `morphframe`, 30 fields | v7.3, 29 fields (no `PerimeterOld`) |

**Correction to the plans:** the BAM FFT fields are **not** in Experiment 1's `_slim` file. Only `_med` and the full file have them, in both experiments. The browser recomputes them anyway (G5). Golden case 5 of F5 should compare against `_med`.

## Bundle field → source

| Bundle field (plan §5) | Source | Exp. 1 | Exp. 3 | Notes |
|---|---|---|---|---|
| `manifest.counts.shapes` (N) | `CellShapeData_slim` `set.SCORE`, number of rows | yes | yes | 7,845 / 37,818. Must equal `length(BigCellArray)` and the number of `morphframe` elements |
| `manifest` dataset id, title, DOI, licence | none | — | — | Converter options. Zenodo DOI and CC BY 4.0 for both examples |
| `points/score.f64` (N × 5) | `CellShapeData_slim` `set.SCORE` (MATLAB N × 5) | yes | yes | Read with h5py as `(5, N)` and transpose. `point(i).SCORE` holds the same values per shape (C1 checks this). **Never read `set.Long_D`** |
| `points/stack.u16` | `BigCellDataStruct(k).Stack_number`, repeated for each frame in `Contours`, walking entries in order (as `Utilities/getIndicesForGroup.m` does) | yes | yes | Labels 1-88 / 1-114 fit u16. Skip entries whose `Contours` is empty |
| `points/track.u32` | `Bigcellarrayandindex` `cell_indices` | yes | yes | 169 / 880 distinct values. In Experiment 1 the value is the 1-based `BigCellDataStruct` entry index. In Experiment 3 it is a separate numbering that splits some entries (see gap 2) |
| `points/frame.u16` | derived: position within the run of equal `cell_indices` | yes | yes | `cell_indices` is non-decreasing, and frames are in time order (Q1) |
| `points/chunk.u16`, `points/slot.u16` | derived by the converter (Hilbert order) | — | — | |
| `shapes/chunk-*.f32` | `CellShapeData_slim` `point(i).coords_comp`, 512 complex values | yes | yes | Stored as a compound `{real, imag}` of float64. Written as interleaved float32 |
| `shapes/chunk-*.idx.u32` | derived | — | — | |
| `tracks/index.json` `track` | `cell_indices` value | yes | yes | |
| `tracks/index.json` `stack` | `Stack_number` of the owning entry | yes | yes | Every `cell_indices` track lies inside one entry (architecture §2.2) |
| `tracks/index.json` `cell` | `BigCellDataStruct(k).Cell_number` | yes | yes | **Not a scalar** (gap 1) |
| `tracks/index.json` `first_shape`, `n_frames` | derived | — | — | |
| `tracks/raw-*.bin` contours | `BigCellArray{i}` (P × 2), or the same contours in `BigCellDataStruct(k).Contours` | yes | yes | The two sources are identical (C1 checks this). Whole-pixel values up to 1,022, so Int16 is lossless. P is 274-2,261 (Exp. 1) and 137-1,139 (Exp. 3), so a u16 count fits. Which column is x must be fixed against `CellTrackViewer.m` (C2) |
| `tracks/raw-*.bin` centre of mass | derived (poly2mask-style fill, G1) | — | — | |
| `features/<name>.f32` | `morphframe(i).<name>` for the scalar fields | yes | yes | 20 scalar fields in Experiment 1, 19 in Experiment 3 (list below) |
| `features/index.json` `unit` | none | — | — | No pixel size in the files. Use "px", "px²" or none, unless a converter option supplies a calibration (gap 4) |
| `groups.json` | none (`groups.mat` is not in the data, G7) | — | — | Converter option. Experiment 1 default: siKif1C stacks 1-45, siControl stacks 46-88 |

### Morphframe fields

- **Scalar per shape (become features):** Area, MajorAxisLength, MinorAxisLength, Eccentricity, Orientation, ConvexArea, FilledArea, EulerNumber, EquivDiameter, Solidity, Extent, Perimeter, Circularity, Dist_max, Dist_min, Dist_ratio, Irregularity, Irregularity2, Symmetry. Experiment 1 also has **PerimeterOld**. C1 confirms that every element is 1 × 1.
- **Small vectors (decision for F4):** Centroid (1 × 2, image position) and BoundingBox (1 × 4). They could be split into `Centroid_x` and similar, or skipped. I suggest skipping them in v1, because they describe position in the image, not shape.
- **Skip (images, pixel lists, hulls):** SubarrayIdx, ConvexHull, ConvexImage, Image, FilledImage, Extrema, PixelIdxList, PixelList.

### Not carried into the bundle

- `BigCellDataStruct(k).BadFrames`: a cell per entry. `CellTrackViewer.m` does not use it. Keep it out of v1 unless S says the viewer should mark bad frames.
- `set.Long_D`, the FFT fields, and the full file's extra fields (D4, G5).

## Gaps for the spec

1. **`cell` must be a list.** `Cell_number` is a vector when cell ids were merged in `Inspect_Shapes.m`: 63 of 186 entries in Experiment 1 and 165 of 842 in Experiment 3. MATLAB's Track Viewer matches a cell with `any(Cell_number == id)` (`CellTrackViewer.m:143`). Proposal: `cells: [int]` plus `entry` (the 0-based `BigCellDataStruct` index).
2. **In Experiment 3, a track does not map to one cell id.** 145 entries hold a different number of distinct `cell_indices` values than they have `Cell_number` ids. For example, entry 41 (0-based; 42 in MATLAB) has cells `[2 6 8 10 12]` but tracks `43, 44, 45`. Proposal: each track carries its entry's full `cells` list. The Track Viewer picks by stack, then by entry, and shows the tracks inside it. To confirm with S.
3. **Empty entries differ between the experiments.** Experiment 1's 17 empty entries have empty `Stack_number`, `Cell_number`, `Contours` and `BadFrames`. Experiment 3's 6 empty entries have a `Stack_number` (52, 62, 63, 79, 79, 101) but no contours. Both kinds own no shapes, and the converter drops both and logs them.
4. **Units for features** are not recorded anywhere in the data.
5. **The feature list differs per dataset** (30 vs 29 `morphframe` fields). `features/index.json` must be per bundle, and the viewer must not hard-code names.
