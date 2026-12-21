# Bundle format v1: where each field comes from

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as developer C. **Date:** 2026-12-21.
- **Purpose:** C's input to ticket F4 (the bundle format spec, written with A). For every field in implementation plan §5 it gives the source file and field, whether that source exists in Experiment 1 and Experiment 3, and the gaps the spec must settle.
- **Updated 2026-12-21** with the client's answers to [C-client-questions.md](../../briefs/week-01/C-client-questions.md): see "Decisions" below.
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
| `points/track.u32` | **proposed:** the owning `BigCellDataStruct` entry (0-based index), as derived for `stack` | yes | yes | The client wants the Track Viewer to offer whole entries (decision 2). 169 / 836 non-empty entries |
| `points/piece.u32` (proposed, new) | `Bigcellarrayandindex` `cell_indices` | yes | yes | Kept "for later" (decision 2). 169 / 880 distinct values. In Experiment 1 it equals the 1-based entry index; in Experiment 3 it splits 44 entries further |
| `points/frame.u16` | derived: position within the entry | yes | yes | Frames are in time order (Q1) but **not evenly spaced**: frames removed during inspection leave gaps, and a track can start part-way through the movie (see "Time along a track") |
| `points/chunk.u16`, `points/slot.u16` | derived by the converter (Hilbert order) | — | — | |
| `shapes/chunk-*.f32` | `CellShapeData_slim` `point(i).coords_comp`, 512 complex values | yes | yes | Stored as a compound `{real, imag}` of float64. Written as interleaved float32 |
| `shapes/chunk-*.idx.u32` | derived | — | — | |
| `tracks/index.json` `track` | entry index (as `points/track`) | yes | yes | One row per non-empty entry |
| `tracks/index.json` `stack` | `Stack_number` of the owning entry | yes | yes | Every `cell_indices` track lies inside one entry (architecture §2.2) |
| `tracks/index.json` `cells` | `BigCellDataStruct(k).Cell_number` | yes | yes | **A list** (decision 1). Label "Cell 1+3+8+9" |
| `tracks/index.json` `first_shape`, `n_frames` | derived | — | — | |
| `tracks/raw-*.bin` contours | `BigCellArray{i}` (P × 2), or the same contours in `BigCellDataStruct(k).Contours` | yes | yes | The two sources are identical (C1 checks this). Whole-pixel values up to 1,022, so Int16 is lossless. P is 274-2,261 (Exp. 1) and 137-1,139 (Exp. 3), so a u16 count fits. **Column 1 is x, column 2 is y**: `CellTrackViewer.m` plots `curve(:,1), curve(:,2)` and calls `poly2mask(curve(:,1), curve(:,2), ...)` (checked in C2). MATLAB draws them on ordinary plot axes, with y increasing upwards |
| `tracks/raw-*.bin` centre of mass | derived (poly2mask-style fill, G1) | — | — | |
| `features/<name>.f32` | `morphframe(i).<name>` for the scalar fields | yes | yes | The same 19 fields in both experiments; `PerimeterOld` dropped (decision 4). Stored in pixel units, as computed |
| `features/index.json` `unit` | `Morph_Props.m` and `regionprops` definitions (table below) | — | — | Not in the files. Each feature gets a pixel unit kind; the viewer converts with the manifest calibration (decision 3) |
| `manifest.calibration` (proposed, new) | converter options `--pixel-size-um`, `--frame-interval-min` | — | — | Not in the files. Experiments 1 and 3: 0.322 µm/px, 5 min, 1024 × 1024 px images (client, 2026-12-21). May differ for other data, so optional |
| `groups.json` | none (`groups.mat` is not in the data, G7) | — | — | Converter option. Experiment 1 default: siKif1C stacks 1-45, siControl stacks 46-88 |

### Morphframe fields

- **Features (19, both experiments):** Area, MajorAxisLength, MinorAxisLength, Eccentricity, Orientation, ConvexArea, FilledArea, EulerNumber, EquivDiameter, Solidity, Extent, Perimeter, Circularity, Dist_max, Dist_min, Dist_ratio, Irregularity, Irregularity2, Symmetry. C1 confirmed every element is 1 × 1 in both experiments.
- **Dropped** (client, 2026-12-21): PerimeterOld (Experiment 1 only), Centroid and BoundingBox (image position, not shape).
- **Skipped** (images, pixel lists, hulls): SubarrayIdx, ConvexHull, ConvexImage, Image, FilledImage, Extrema, PixelIdxList, PixelList.
- For comparison: MATLAB's own feature picker (`UiComponents/ShapeFeatures.m:64`) offers 17 of the 19. It leaves out EulerNumber and FilledArea. EulerNumber is 1 for a filled outline, and FilledArea equals Area when there are no holes, so neither says much about shape. The client asked for all except PerimeterOld, so both are kept.

### Feature units

Every feature is computed by `3-ShapeFeatures/Morph_Props.m` from a binary mask of the contour in image pixels (`regionprops` plus SSE's own measures). With the calibration (0.322 µm/px for Experiments 1 and 3):

| Kind | Features | Display |
|---|---|---|
| Area (px²) | Area, ConvexArea, FilledArea | × 0.322² = 0.103684 → µm² |
| Length (px) | MajorAxisLength, MinorAxisLength, EquivDiameter, Perimeter, Dist_max, Dist_min | × 0.322 → µm |
| Angle | Orientation | degrees, −90 to 90 (`regionprops`) |
| Unitless | Eccentricity, Solidity, Extent, Circularity, Dist_ratio, Symmetry, EulerNumber | as stored |
| Unitless, pixel-dependent | Irregularity, Irregularity2 | as stored. Their formula adds a constant 1 pixel (`(1 + √π·max r)/√Area − 1`, `Morph_Props.m:36, 41`), so they are not scale-free and must **not** be rescaled |

### Time along a track

The client gave 5 minutes between imaging time points. But frame position within a track is **not** time:

- `BadFrames` lists the original frame numbers removed from an entry's `Contours` during inspection (`Inspect_Shapes.m`, `getContourInfo`). 29 non-empty entries in Experiment 1 (403 frame numbers) and 269 in Experiment 3 (7,320) have some.
- Some lists show a track starting part-way through the movie. For example, Experiment 3 entry 10 (0-based) has 21 frames, and its bad frames are 57-64.
- The files do not store which time point an entry's first frame is.

So `frame × 5 min` would be wrong for those tracks. **Decided (client, 2026-12-21, question 7):** the Track Viewer shows the frame position within the track ("frame 12 of 41") and no time axis. The calibration's frame interval is kept in the manifest as information about the dataset only.

### Not carried into the bundle

- `BigCellDataStruct(k).BadFrames`: left out of v1 (client, 2026-12-21). See "Time along a track" for why it may matter later.
- `set.Long_D`, the FFT fields, and the full file's extra fields (D4, G5).

## Decisions (client, 2026-12-21)

1. **Merged `Cell_number` = one cell.** `tracks/index.json` carries `cells: [int]`, labelled "Cell 1+3+8+9". 46 of 186 entries in Experiment 1 and 165 of 842 in Experiment 3 are merged.
2. **The Track Viewer offers whole `BigCellDataStruct` entries,** as MATLAB's Cell Track Viewer does (`CellTrackViewer.m:142-143`). The proposal for F4 is that the track id is the entry. `cell_indices` is kept as an optional per-shape `piece` column, because in Experiment 3 it splits 44 entries further. In Experiment 1 the two are the same.
3. **Calibration:** 0.322 µm/px, 5 min between frames, 1024 × 1024 px images, for Experiments 1 and 3. It may differ for other data, so it is an optional converter option stored in the manifest. Features stay in pixels in the bundle, and the viewer converts them (table above).
4. **PerimeterOld dropped,** so both experiments have the same 19 features. Centroid and BoundingBox are dropped too.
5. **Bad frames are left out** for now.
6. **Empty entries are dropped** (17 in Experiment 1, 6 in Experiment 3), and the converter logs them.
7. **Time along a track:** show the frame position ("frame 12 of 41"), not minutes (follow-up question 7).

## Remaining gaps for the spec

- **The feature list can still differ per dataset** (other users' data), so `features/index.json` stays per bundle, and the viewer must not hard-code names.
- **Duplicate labels:** in Experiment 3, 5 (stack, cell id) pairs are listed by two entries, so two tracks in one stack can both be called "Cell 3". `tracks/index.json` must carry the entry id, and the Track Viewer must tell such tracks apart (U4).
