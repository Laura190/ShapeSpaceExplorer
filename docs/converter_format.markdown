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

{% raw %}
# Bundle format, version 1
{: #bundle-format-version-1}

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as developer C. **Date:** 2026-12-21.
- **Status:** **reviewed by A** (2026-12-21, PR #25), with A's six requested changes made the same day. The converter (`sse-convert`) writes it and the web viewer reads it. The decisions A confirmed are listed in [Decisions](#decisions-reviewed-by-a) at the end.
- **Sources:** implementation plan §5 (the sketch this replaces), architecture plan D3-D5, D13, D15 and D16, [SOURCE_FIELDS.md](https://github.com/Laura190/ShapeSpaceExplorer/blob/master/web/schema/SOURCE_FIELDS.md) (where every field comes from), and the client's answers of 2026-12-21.
- **Schemas:** [manifest.schema.json](../../assets/schema/manifest.schema.json), [tracks-index.schema.json](../../assets/schema/tracks-index.schema.json), [groups.schema.json](../../assets/schema/groups.schema.json) (JSON Schema draft-07).
- **Published** on the docs site as "Bundle format", under "Web Viewer Converter" (P3, 2026-12-25, C). The page is made from this file by `web/tools/build_format_page.py`, and CI fails if the two differ: edit this file, then run the script.
- **Reading a bundle in Python:** [§12](#12-reading-a-bundle-in-python).

A bundle is the converted form of one ShapeSpaceExplorer analysis folder. The converter (`sse-convert`, tickets C3 and P1) writes it once; the viewer reads it from a web server or from a folder on the user's computer. It is the contract between the two: either side may change freely as long as the bundle stays the same.

## 1. Rules for every file
{: #1-rules-for-every-file}

- A bundle is a folder. `manifest.json` is at its root; every other path in the manifest is relative to that root and uses `/`.
- **Binary files are little-endian, with no header.** Their element type (`dtype`) and dimensions (`shape`) are given in the manifest. Multi-dimensional arrays are **row-major** (the last dimension varies fastest).
- **dtypes:** `f64`, `f32`, `u32`, `u16`, `i16`, `u8`. A file's size in bytes is exactly the product of its `shape` times the dtype's size; readers check this.
- **JSON files** are UTF-8, with no byte-order mark.
- **Every file is listed in the manifest** with its byte size and its sha256 (lowercase hex). Readers may verify the hash (R3 does, to catch a corrupt chunk) and use it as a cache key. The manifest itself is not hashed.
- **Indices are 0-based** (shapes, tracks, frames, chunks, slots). Labels copied from the source are kept as they are: stack numbers, cell numbers and `cell_indices` values.
- **Missing values** in float arrays are `NaN`.

## 2. Indices
{: #2-indices}

- **Shape index** `i` (0 to N − 1) is the shape's position in `CellShapeData.point`. This is also its position in `BigCellArray` and `Morphframe`, and the order of the frames when `BigCellDataStruct` entries are walked in order (architecture §2.2; checked on both experiments by C2). **Every per-shape array in the bundle is in this order.** Outline chunks store shapes in another order but always carry each shape's index.
- **Track id** is the shape's `BigCellDataStruct` entry, as a **0-based** position in that struct array (MATLAB's `AbsIdx` minus 1). The client wants the Track Viewer to offer whole entries (decision 2). Entries with no frames are dropped and logged (17 in Experiment 1, 6 in Experiment 3), so **track ids have gaps**. A golden file's `entry_index` (1-based, from `export_golden.m`) is the track id plus 1.
- **Frame** is the shape's position within its track, from 0. Frames are in time order but **not evenly spaced**: frames removed during inspection leave gaps, and a track's first time point is not stored. The viewer shows "frame 12 of 41" and no time axis (client, question 7).
- **Piece** is the `cell_indices` value from `Bigcellarrayandindex.mat`, copied as it is. In Experiment 1 it equals the 1-based entry number; in Experiment 3 it splits 37 tracks further. It is kept "for later" (decision 2) and nothing in Release 1 uses it.

## 3. Layout
{: #3-layout}

```
<bundle>/
  manifest.json
  points/score.f64            N × D    diffusion coordinates (D = 5 in Experiments 1 and 3)
  points/stack.u16            N        stack label
  points/track.u32            N        track id (entry, 0-based)            [tracks layer]
  points/frame.u16            N        frame within the track (0-based)     [tracks layer]
  points/piece.u32            N        cell_indices value                   [optional]
  points/chunk.u16            N        outline chunk holding the shape      [shapes layer]
  points/slot.u16             N        position within that chunk           [shapes layer]
  shapes/chunk-0000.f32       K × 512 × 2   outlines: x, y interleaved
  shapes/chunk-0000.idx.u32   K        shape index of each slot
  tracks/index.json           one record per track
  tracks/raw-0000.bin         raw contours and centres of mass for a block of tracks
  features/<name>.f32         N        one scalar shape feature
  groups.json                 named groups of stacks                       [optional]
```

`chunk-0000` and `raw-0000` are numbered from 0 with four digits. The manifest lists every file, so readers never build a path themselves.

## 4. `manifest.json`
{: #4-manifestjson}

Example, for Experiment 1 (shortened: one chunk, one block and one feature shown; hashes cut). Because the hashes are cut to `"..."`, **the example does not pass the schema as printed**; with real 64-character hashes it does.

```json
{
  "format": "sse-bundle",
  "format_version": 1,
  "dataset": {
    "id": "sse-experiment-1",
    "revision": "1",
    "title": "ShapeSpaceExplorer example data, Experiment 1 (siKif1C and siControl)",
    "licence": "CC-BY-4.0",
    "source": {
      "doi": "10.5281/zenodo.14999396",
      "url": "https://zenodo.org/records/14999396",
      "citation": "..."
    }
  },
  "created": "2026-12-22T10:00:00Z",
  "converter": {
    "name": "sse-convert",
    "version": "0.2.0",
    "commit": "ff1792da3dd567cf687ece1e0887a72ed0afc86d",
    "options": { "chunk_size": 1024, "pixel_size_um": 0.322, "frame_interval_min": 5 },
    "source_files": [ { "name": "CellShapeData_slim.mat", "bytes": 1234567890 } ],
    "dropped_entries": [ { "entry": 12, "stack": null } ]
  },
  "counts": { "shapes": 7845, "tracks": 169, "stacks": 78, "chunks": 8 },
  "calibration": { "pixel_size_um": 0.322, "frame_interval_min": 5, "image_size_px": [1024, 1024] },
  "layers": {
    "points": {
      "score_dims": 5,
      "files": {
        "score": { "path": "points/score.f64", "dtype": "f64", "shape": [7845, 5], "bytes": 313800, "sha256": "..." },
        "stack": { "path": "points/stack.u16", "dtype": "u16", "shape": [7845], "bytes": 15690, "sha256": "..." },
        "track": { "path": "points/track.u32", "dtype": "u32", "shape": [7845], "bytes": 31380, "sha256": "..." },
        "frame": { "path": "points/frame.u16", "dtype": "u16", "shape": [7845], "bytes": 15690, "sha256": "..." },
        "piece": { "path": "points/piece.u32", "dtype": "u32", "shape": [7845], "bytes": 31380, "sha256": "..." },
        "chunk": { "path": "points/chunk.u16", "dtype": "u16", "shape": [7845], "bytes": 15690, "sha256": "..." },
        "slot":  { "path": "points/slot.u16",  "dtype": "u16", "shape": [7845], "bytes": 15690, "sha256": "..." }
      }
    },
    "shapes": {
      "points_per_outline": 512,
      "chunk_size": 1024,
      "ordering": { "curve": "hilbert", "bits": 16, "axes": [0, 1] },
      "chunks": [
        {
          "id": 0,
          "count": 1024,
          "bbox": [-0.0123, -0.0045, -0.0021, 0.0031],
          "outlines": { "path": "shapes/chunk-0000.f32", "dtype": "f32", "shape": [1024, 512, 2], "bytes": 4194304, "sha256": "..." },
          "index": { "path": "shapes/chunk-0000.idx.u32", "dtype": "u32", "shape": [1024], "bytes": 4096, "sha256": "..." }
        }
      ]
    },
    "tracks": {
      "index": { "path": "tracks/index.json", "dtype": "json", "bytes": 21000, "sha256": "..." },
      "blocks": [ { "path": "tracks/raw-0000.bin", "dtype": "bin", "bytes": 3500000, "sha256": "..." } ]
    },
    "features": {
      "items": [
        {
          "name": "Area",
          "kind": "area",
          "unit": "px^2",
          "min": 1234, "max": 56789, "missing": 0,
          "file": { "path": "features/Area.f32", "dtype": "f32", "shape": [7845], "bytes": 31380, "sha256": "..." }
        }
      ]
    },
    "groups": {
      "file": { "path": "groups.json", "dtype": "json", "bytes": 210, "sha256": "..." }
    }
  }
}
```

### 4.1 Top level
{: #41-top-level}

| Key | Required | Meaning |
|---|---|---|
| `format` | yes | Always `"sse-bundle"` |
| `format_version` | yes | Integer; this document describes `1`. See [§10 Versions](#10-versions) |
| `dataset` | yes | `id` (lowercase letters, digits and `-`; names the folder when hosted), `revision` (the data's own version, a string), `title`, `licence` (SPDX id). Optional: `description`, `source` (`doi`, `url`, `citation`) |
| `created` | yes | When the converter wrote the bundle (ISO 8601, UTC) |
| `converter` | yes | `name`, `version`, `options` (as given), `source_files` (name and byte size of each input file; not hashed, because the inputs are up to 7 GB). Optional: `commit` (the full git commit the converter was built from, when it knows it) and `uncommitted_changes` (`true`, present only when a developer's converter had changes not yet committed; *added 2026-12-23 by Claude (Opus 5.5, `claude-opus-5-5`) as C, P1 versioning:* two builds with the same `version` can then be told apart); `dropped_entries` (each dropped empty entry, 0-based, with its stack or `null`); `skipped_fields` (source fields left out because the converter does not know their kind and unit, §8; added 2026-12-22 at A's request, so that nothing disappears silently) |
| `counts` | yes | `shapes` (N) and `stacks` (distinct labels); `tracks` and `chunks` when those layers are present |
| `calibration` | no | `pixel_size_um`, `frame_interval_min`, `image_size_px` ([width, height]); each optional. Experiments 1 and 3: 0.322, 5, [1024, 1024] (client, 2026-12-21). From converter options only, never guessed. `frame_interval_min` describes the dataset; the viewer does not turn frames into times (§2) |
| `layers` | yes | The layers present. Only `points` is required |

A **file reference** is `{path, dtype, shape, bytes, sha256}`. `shape` is required for array dtypes and absent for `json` and `bin` (a binary file with its own record layout, §7).

### 4.2 Layers and what needs them
{: #42-layers-and-what-needs-them}

| Layer | Required | Viewer features that need it | If it is absent |
|---|---|---|---|
| `points` (`score`, `stack`) | yes | everything | not a bundle |
| `shapes` (plus `points.chunk`, `points.slot`) | no | average shapes, outline overlays, Space Slicer strips | those panels are disabled with a reason (R3) |
| `tracks` (plus `points.track`, `points.frame`) | no | Cell Track Viewer | tab disabled with a reason |
| `features` | no | colour by feature | the colour-by menu offers stack and group only |
| `groups` | no | group colours, Slicer group histograms | the user makes groups in the app (U6). Experiment 3 has none (client, 2026-12-21) |
| `points.piece` | no | nothing in Release 1 | nothing |

A layer's extra point columns are present exactly when the layer is.

## 5. `points`: the point table
{: #5-points-the-point-table}

Loaded whole at start (about 2-3 MB for Experiment 3, architecture R1).

| File | dtype, shape | Source | Notes |
|---|---|---|---|
| `score` | f64, N × D | `CellShapeData_slim` `set.SCORE` | Float64 so medoid and slicer reference choices match MATLAB's doubles exactly (plan §3). D = `score_dims`; the views use dimensions 0 and 1. MATLAB's Explorer reads `point(i).SCORE` (`getScoreFrom`) and its Slicer reads `set.SCORE`; **they are identical** in both experiments (C1's `inspect` compares them shape by shape, exactly; the golden file's `score_explorer_vs_slicer_max_abs_diff` is 0), so one copy serves both views. The converter repeats the check |
| `stack` | u16, N | `Stack_number` of the owning entry | Labels as in the files (1-88 and 1-114 in the examples) |
| `track` | u32, N | owning entry, 0-based | §2 |
| `frame` | u16, N | position within the entry | §2. The longest track must have under 65,536 frames; the converter checks |
| `piece` | u32, N | `cell_indices` | §2 |
| `chunk`, `slot` | u16, N | converter | Where the shape's outline is: `shapes.chunks[chunk]`, row `slot` |

## 6. `shapes`: outline chunks
{: #6-shapes-outline-chunks}

- **Content:** each shape's normalised outline, `CellShapeData_slim` `point(i).coords_comp`: 512 complex points, stored as `f32` pairs (real part = x, imaginary part = y), so a chunk is `count × 512 × 2`. Float32 keeps full fidelity for display and averaging within the tolerance of plan §7.2; Int16 or fewer points are a later option that needs validation (D3).
- **Order:** shapes are sorted along a Hilbert curve over `score` dimensions 0 and 1, so that a brush or a slice needs few chunks. Exact rule, so any writer gives the same chunks (readers do not depend on it; tests and rebuilt bundles do):
  1. **Quantise.** For each axis `a` in `ordering.axes` (`x` = the first, `y` = the second), in Float64: `q = floor((v − min) / (max − min) × (2^bits − 1))`, where `min` and `max` are over all N shapes. If `max == min`, `q = 0` for every shape. The maximum maps to exactly 2^`bits` − 1. The converter refuses non-finite `score` values.
  2. **Hilbert index** `d` of (`qx`, `qy`), with the standard iterative `xy2d` (n = 2^`bits`):
     ```
     d = 0
     for s = n/2, n/4, ..., 1:
         rx = 1 if (x AND s) > 0 else 0
         ry = 1 if (y AND s) > 0 else 0
         d = d + s·s·((3·rx) XOR ry)
         if ry == 0:
             if rx == 1: x = n − 1 − x;  y = n − 1 − y
             swap x and y
     ```
     At `bits` = 16, `d` is at most 2^32 − 1. Test vector for `bits` = 2, cells (x, y) in order of `d` = 0 to 15: (0,0) (1,0) (1,1) (0,1) (0,2) (0,3) (1,3) (1,2) (2,2) (2,3) (3,3) (3,2) (3,1) (2,1) (2,0) (3,0).
  3. **Chunks.** Sort shapes by (`d`, shape index) and cut the sorted list into chunks of `chunk_size`; the last chunk may be shorter.
- **`ordering`** records the rule (`curve`, `bits`, `axes`). Readers do not need it: `points.chunk` and `points.slot` say where every shape is.
- **`chunk_size`:** 1,024 by default (4 MB per chunk). The spike tunes it between 512 and 2,048 (C4). Under 65,536, so `slot` fits u16.
- **Per chunk:** `id` (its position in the list), `count`, `bbox` (min x, min y, max x, max y of `score` dimensions 0 and 1 over its shapes, so a view can skip chunks without reading the point table), the outlines file and the `index` file. `index[slot]` is the shape index, the inverse of `points.chunk` and `points.slot`; it lets a worker use a chunk on its own.
- **Not stored:** the BAM FFT fields (`sum_curve`, `fft_conj`, `fft_flip`). The engine recomputes them from the outline (G5, E4).

## 7. `tracks`: Cell Track Viewer data
{: #7-tracks-cell-track-viewer-data}

### 7.1 `tracks/index.json`
{: #71-tracksindexjson}

```json
{
  "tracks": [
    { "id": 0, "stack": 1, "cells": [1], "first_shape": 0, "n_frames": 41, "pieces": [1],
      "raw": { "block": 0, "offset": 0, "bytes": 18432 } },
    { "id": 2, "stack": 2, "cells": [2, 5], "first_shape": 41, "n_frames": 38, "pieces": [3],
      "raw": { "block": 0, "offset": 18432, "bytes": 16224 } }
  ]
}
```

| Key | Meaning |
|---|---|
| `id` | Track id (entry, 0-based). Records are in increasing `id` |
| `stack` | The entry's `Stack_number` |
| `cells` | The entry's `Cell_number`, always a list. A merged entry is one cell (client, decision 1); the viewer labels it "Cell 2+5" |
| `first_shape`, `n_frames` | The track's shapes are `first_shape` to `first_shape + n_frames − 1`, contiguous and in frame order (§2). `n_frames` ≥ 1 |
| `pieces` | Distinct `cell_indices` values in the track, in order. Present when `points.piece` is |
| `raw` | Where the track's contours are: block number (into `layers.tracks.blocks`), byte offset and length |

Two tracks can share a stack and a cell number (5 such pairs in Experiment 3). MATLAB's Track Viewer can only open the first of them; the viewer must tell them apart, for example by showing the entry number (U4).

### 7.2 `tracks/raw-NNNN.bin`
{: #72-tracksraw-nnnnbin}

Raw contours in image pixels, and each frame's centre of mass, for the Cell Track Viewer (G1: it draws image-space contours, not the normalised outlines). A block holds whole tracks, about 100 tracks or 1 MB, whichever comes first. Each track's record starts at its `raw.offset`, which is a multiple of 4, and is laid out as follows (n = `n_frames`, P_f = point count of frame f):

| Part | dtype | Length | Content |
|---|---|---|---|
| centres of mass | f32 | n × 2 | x, y per frame. `NaN` if the filled contour covers no pixel |
| point counts | u16 | n | P_f |
| contours | i16 | (P_0 + … + P_{n−1}) × 2 | x, y pairs, frame after frame |
| padding | u8 | 0-3 | zeros, to the next multiple of 4 |

So `raw.bytes` = 8n + 2n + 4 ΣP_f + padding, and a reader can make typed-array views on the record without copying.

- **Coordinates** are MATLAB's 1-based pixel coordinates as stored in `BigCellArray`: **column 1 is x, column 2 is y** (`CellTrackViewer.m` plots `curve(:,1), curve(:,2)`, checked in C2). MATLAB shows them on plot axes with y increasing **upwards**, and the viewer does the same so that its pictures match MATLAB's.
- **Contours are closed**: the last point repeats the first (true for every sampled contour in both experiments). They are traced pixel by pixel, so consecutive points differ by at most 1 in x and in y.
- **Range:** whole pixels, 3 to 1,022 in the examples, so i16 is lossless. The converter refuses a contour with non-integer values or values outside the i16 range, and a frame with 65,536 or more points (the examples have at most 2,261).
- **Centre of mass:** the mean column and mean row of the pixels inside the contour, filled with MATLAB `poly2mask` semantics, in the same 1-based coordinates (`CellTrackViewer.m`, `calculateGravityTrackFrom`). The converter computes it (G1); F5's golden file checks three tracks.

## 8. `features`: scalar shape features
{: #8-features-scalar-shape-features}

- One `f32` file of N values per feature, from the scalar fields of `Morphframe.mat` (D5). In Experiments 1 and 3 these are the 19 listed in `SOURCE_FIELDS.md`; `PerimeterOld`, `Centroid` and `BoundingBox` are dropped (client, 2026-12-21). Other datasets may have other features, so **the viewer must not hard-code feature names**. A field whose kind and unit the converter does not know is left out, logged by name and listed in `converter.skipped_fields` (none in Experiments 1 and 3; A, 2026-12-22).
- An empty MATLAB value becomes `NaN` and is counted in `missing`.
- Values are stored **in pixel units, as MATLAB computed them**. Each item says what it is, so the viewer can convert with `calibration.pixel_size_um` when the user asks:

| `kind` | `unit` | Features in the examples | Conversion with calibration p (µm/px) |
|---|---|---|---|
| `area` | `px^2` | Area, ConvexArea, FilledArea | × p² → µm² |
| `length` | `px` | MajorAxisLength, MinorAxisLength, EquivDiameter, Perimeter, Dist_max, Dist_min | × p → µm |
| `angle` | `deg` | Orientation | none |
| `ratio` | `""` | Eccentricity, Solidity, Extent, Circularity, Dist_ratio, Symmetry, Irregularity, Irregularity2 | none. Irregularity and Irregularity2 depend on pixel size (`Morph_Props.m` adds a constant pixel), but are still never rescaled |
| `count` | `""` | EulerNumber | none. Whole numbers, so a legend can use integer ticks |

- **`period`** (optional, in the feature's unit): the value wraps around after this much. Orientation is an axis angle from −90° to 90°, where both ends mean the same direction, so it has `"period": 180` and the viewer colours it with a cyclic colour map (U5).
- `min` and `max` ignore `NaN` (both are `null` if every value is missing). A reader **may** use them to set a scale before the column is loaded; the web viewer doesn't, because its default scale is a percentile clamp of the column itself (U5). *Changed 2026-12-24 by Claude (Opus 5.5, `claude-opus-5-5`) as A, after C's review of #113:* "may", not "they set".
- `missing` is the number of `NaN` values. The viewer counts them when it reads the column, and refuses a column whose count differs (the file is not the one the manifest describes).
- **File name:** `features/<name>.f32`, where `<name>` is the MATLAB field name (letters, digits and `_`).

## 9. `groups.json`
{: #9-groupsjson}

```json
{
  "groups": [
    { "name": "siKif1C", "stacks": [1, 2, 3] },
    { "name": "siControl", "stacks": [46, 47, 48], "colour": "#1b9e77" }
  ]
}
```

- A group is a name and a list of stack labels (MATLAB `groups.mat`, G7). A shape is in a group when its stack is in the list (`getIndicesForGroup.m`). Shapes in no group are shown as "no group".
- `name` is not empty, and **no two groups have the same name**, comparing names without surrounding spaces ("siKif1C" and " siKif1C " are the same); the legend and the group CSV header need them distinct. *Added 2026-12-23 by Claude (Opus 5.5, `claude-opus-5-5`) as C, from A's review of #68:* the converter (`check_groups`, check 9 of §11) and the viewer (`checkGroups`, U6) check it the same way.
- `stacks` are listed in increasing order, without repeats, and **a stack is in at most one group**. A stack listed that has no shapes is allowed (it counts 0). The converter refuses overlapping groups and names the stacks in more than one; the viewer's group editor and its import do the same (A, review).
- `colour` is optional (`#rrggbb`). The client has no preference for Experiment 1, so the converter leaves it out and the viewer picks a palette that is easy to tell apart, including for colour-blind users (U6).
- The converter writes this file only when given groups (`--groups-mat`, a user's MATLAB `groups.mat`, or `--group NAME=RANGES`; changed 2026-12-23, C). The Experiment 1 bundle gets siKif1C = stacks 1-45 and siControl = stacks 46-88. Experiment 3 has no groups.
- The viewer's group editor exports and imports this same format (U6), so a user can save groups and give them to the converter.

## 10. Versions
{: #10-versions}

- `format_version` is an integer. **Any change that an existing reader would misread** (a changed layout, dtype, meaning, index base, or a new required key or layer) **increases it**.
- Within a version, writers may **add** optional keys, optional layers and optional point columns. Readers **ignore keys they do not know**.
- A reader refuses a bundle with a higher `format_version` than it supports, with a message saying which version of the viewer is needed (R3). It may support several older versions.
- `dataset.revision` is the data's own version. Hosted bundles live at `<dataset.id>/<dataset.revision>/` and are served with `Cache-Control: immutable` (D13), so a changed dataset gets a new revision, never an overwrite. *Note 2026-12-21: Release 1 opens bundles from the user's disk only, where a bundle folder can have any name and location; this hosted layout applies from Phase 2b (implementation plan §10.3). No format change.*

## 11. Checks a writer guarantees and a reader may rely on
{: #11-checks-a-writer-guarantees-and-a-reader-may-rely-on}

The schemas check structure only. These cross-file rules are checked by the converter before it writes the manifest (C3), and by the test reader:

1. Every file's size equals its `bytes`, and equals the product of `shape` times the dtype size.
2. All point columns have N rows, and `counts.shapes` = N. `score_dims` equals `score.shape[1]`.
3. `counts.stacks` equals the number of distinct values in `points.stack`.
4. `counts.chunks` equals the number of chunks, and each chunk's `id` equals its position in the list. Each chunk's `outlines.shape` is `[count, points_per_outline, 2]` and its `index.shape` is `[count]`.
5. The chunks' `count`s add up to N; every shape index appears in exactly one chunk's `index`; `points.chunk` and `points.slot` agree with them.
6. `counts.tracks` equals the number of records in `tracks/index.json`. Track records are in increasing `id`; their shape ranges are contiguous and do not overlap, and cover exactly the shapes whose `track` is the record's `id`; `frame` runs 0 to `n_frames` − 1 within each; `stack` agrees with `points.stack`. No `converter.dropped_entries[].entry` is a track id.
7. Every track's `raw` range lies inside its block, starts at a multiple of 4, and has the length the record layout gives.
8. Each feature's `min`, `max` and `missing` agree with its file.
9. Group stacks are increasing and in at most one group.

## 12. Reading a bundle in Python
{: #12-reading-a-bundle-in-python}

*Added 2026-12-25 by Claude (Opus 5.5, `claude-opus-5-5`) as C, for P3.*

A bundle needs no special library: the manifest is JSON and every other file is a plain array. This example, [examples/read_bundle.py](../../assets/schema/read_bundle.py), needs only numpy. It reads the points and one feature column, and checks each file's size and sha256 against the manifest (§1) before using it. Run it as `python read_bundle.py BUNDLE_FOLDER [FEATURE]`; the converter's tests run it on every change.

```python
"""Read a ShapeSpaceExplorer bundle with numpy: the points and one feature column.

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as C, 2026-12-25 (ticket P3).

An example for anyone reading a bundle outside the web viewer. It follows the bundle format,
version 1 (``web/schema/BUNDLE_FORMAT.md``). It needs Python 3.10 or later and numpy, nothing
else. Usage::

    python read_bundle.py BUNDLE_FOLDER [FEATURE]

FEATURE defaults to ``Area``. The script prints the counts, the first point's coordinates and the
feature's range. It stops with an error if a file's size or sha256 differs from the manifest.
"""

from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

import numpy as np

# The format's dtype names (section 1), as little-endian numpy dtypes.
DTYPES = {"f64": "<f8", "f32": "<f4", "u32": "<u4", "u16": "<u2", "i16": "<i2", "u8": "u1"}


def read_array(bundle: Path, ref: dict) -> np.ndarray:
    """Read one array file, after checking its size and sha256 against the manifest.

    :param bundle: the bundle folder.
    :param ref: the file's reference in the manifest (``path``, ``dtype``, ``shape``,
        ``bytes``, ``sha256``).
    :returns: the array, with the manifest's shape.
    :raises ValueError: if the file's size or sha256 is not the manifest's.
    """
    data = (bundle / ref["path"]).read_bytes()
    if len(data) != ref["bytes"]:
        raise ValueError(f"{ref['path']}: {len(data)} bytes, the manifest says {ref['bytes']}")
    digest = hashlib.sha256(data).hexdigest()
    if digest != ref["sha256"]:
        raise ValueError(f"{ref['path']}: sha256 is {digest}, the manifest says {ref['sha256']}")
    return np.frombuffer(data, dtype=DTYPES[ref["dtype"]]).reshape(ref["shape"])


def main(argv: list[str]) -> int:
    """Open a bundle and print a summary of its points and one feature.

    :param argv: the bundle folder, then optionally a feature name.
    :returns: 0 on success, 1 if the bundle can't be read.
    """
    bundle = Path(argv[0])
    feature_name = argv[1] if len(argv) > 1 else "Area"
    manifest = json.loads((bundle / "manifest.json").read_text(encoding="utf-8"))
    if manifest.get("format") != "sse-bundle" or manifest.get("format_version") != 1:
        print("error: not a version 1 sse-bundle", file=sys.stderr)
        return 1

    points = manifest["layers"]["points"]["files"]
    try:
        score = read_array(bundle, points["score"])  # N x D, float64
        stack = read_array(bundle, points["stack"])  # N, stack labels
        items = manifest["layers"].get("features", {}).get("items", [])
        item = next((i for i in items if i["name"] == feature_name), None)
        if item is None:
            print(f"error: the bundle has no feature {feature_name!r}", file=sys.stderr)
            return 1
        values = read_array(bundle, item["file"])  # N, float32, NaN where missing
    except ValueError as error:
        print(f"error: {error}", file=sys.stderr)
        return 1

    n, d = score.shape
    print(f"{manifest['dataset']['title']}")
    print(f"{n} shapes, {d} score dimensions, {len(np.unique(stack))} stacks")
    print(f"shape 0: stack {stack[0]}, score {np.array2string(score[0], precision=6)}")
    unit = f" {item['unit']}" if item["unit"] else ""
    missing = int(np.isnan(values).sum())
    print(
        f"{feature_name}: {np.nanmin(values):g} to {np.nanmax(values):g}{unit}, {missing} missing"
    )
    return 0


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(2)
    sys.exit(main(sys.argv[1:]))
```

On the Experiment 1 bundle it prints:

```
ShapeSpaceExplorer example data, Experiment 1 (siKif1C and siControl)
7845 shapes, 5 score dimensions, 78 stacks
shape 0: stack 1, score [-2.800381e-08  5.647434e-08  1.320885e-07  3.420688e-08  7.591151e-08]
Area: 4972 to 55514 px^2, 0 missing
```

To read other layers, follow the same pattern: a chunk's outlines are `read_array(bundle, chunk["outlines"])`, shaped `count × 512 × 2` (§6), and `tracks/index.json` is JSON (§7.1). `tracks/raw-NNNN.bin` has its own record layout (§7.2): read a track's `raw.bytes` from its `raw.offset` and split the record into its parts.

## Decisions (reviewed by A)
{: #decisions-reviewed-by-a}

A reviewed the draft on 2026-12-21 (comment on PR #25; `briefs/week-01/A-review-F4.md`) and accepted all ten choices below. A's six requested changes are made: the exact Hilbert rule (§6), six more cross-file checks (§11), the `count` kind for EulerNumber (§8), the note that both SCORE sources are identical (§5), the note under the example manifest (§4), and CI on the PR.

1. **Feature list in the manifest** (`layers.features.items`) instead of a separate `features/index.json` (plan §5). Every file needs a manifest entry for its size and hash anyway, and this saves a request. `tracks/index.json` stays separate because it is larger (836 records in Experiment 3) and only the Track Viewer needs it.
2. **Track id = entry, 0-based, with gaps**, and `cell_indices` kept as the optional `piece` column (proposed in plan §5 after the client's answers).
3. **Raw track records with byte offsets** (§7.2), so one track can be fetched with a range request or `File.slice` instead of its whole block. The f32 centres of mass come first so every part is aligned.
4. **Contours as i16 only.** Contours move one pixel at a time, so a chain code would make them much smaller. If the size report (C4) shows it is worth it, it comes as a new optional layer or as `format_version` 2 (A).
5. **`bbox` per chunk**: optional, cheap, lets a view pick chunks for a slice without the point table.
6. **`score` with D dimensions**, not fixed at 5, for other datasets.
7. **Groups must not overlap.** The converter refuses overlapping groups and names the stacks; U6's editor and its import do the same (A).
8. **`format_version` as one integer**, with additions allowed within a version (§10).
9. **Schemas in draft-07.** The converter validates with Python's `jsonschema` (MIT), added to its development requirements in C3. The viewer's tools have ajv 8 as a development dependency, for tests only (*ESLint, which first brought it in, was replaced by oxlint on 2026-12-23*). If the viewer validates manifests at run time (R3), it needs a direct dependency (ajv 8, MIT, reads draft-07) or hand-written checks; decided in V1 (A).
10. **`dtype` names** (`f64`, `u16`, …) rather than numpy-style (`<f8`). Shorter, and they match the file suffixes.

### For C3 (from A's review)
{: #for-c3-from-as-review}

- The centre of mass must be tested against the three golden tracks in `golden_exp1.json`, not against scikit-image: `poly2mask`'s rules for edge pixels differ from scikit-image's polygon fill. MATLAB's running `xmax` and `ymax` always include the current frame, so its mask never clips a contour.
{% endraw %}
