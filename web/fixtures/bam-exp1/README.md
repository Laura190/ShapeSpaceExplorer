# E4 fixture: BAM and `shapemean` test data (Experiment 1)

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as A. **Date:** 2026-12-23 (ticket E4).
- **Read by:** `web/viewer/src/engine/bam.test.ts`, so CI checks the TypeScript port on every PR.

| File | Contents | Bytes |
|---|---|---|
| `vectors.json` | The numpy reference's results (`web/converter/scripts/bam_reference.py`, Float64), with 0-based indices. Three cases: golden set `first_50`; `near_tie`, the five shapes of set `all` closest to a different shift (7099, 4265, 3889, 987, 3500), with `all`'s reference; and `empty`. For each: reference, indices, shifts, angles, the smallest relative \|Xcorr\| gap, and the average. Also the lists of shapes in the two outline files. | 62,192 |
| `outlines.f64` | Float64 outlines of the shapes in `f64_shapes` (from `CellShapeData_med.mat`), interleaved (re, im), little-endian, 512 points each, in the list's order | 458,752 |
| `outlines.f32` | The Experiment 1 bundle's Float32 outlines of the shapes in `f32_shapes`: every shape and reference of golden sets `first_50`, `stack_1` and `random_500_seed_42`. Same layout as the bundle's chunks | 2,314,240 |

**Tests on it.**
- The port matches the reference's shifts exactly, and its angles and averages to 1e-12.
- The averages of the Float32 outlines are within plan §7.2's gate of MATLAB's golden means (`../golden-exp1/golden_exp1.subset.json.gz`).
- The two large sets (5,009 and 7,845 shapes) are checked from the bundle itself when `SSE_EXAMPLE_DATA` is set.

**How it was made.** From `web/converter`, with the example data:

```
.venv/bin/python scripts/bam_reference.py \
    $SSE_EXAMPLE_DATA/experiment1/extracted/CellShapeData_med.mat \
    $SSE_EXAMPLE_DATA/golden/golden_exp1.json --float32 \
    --fixture ../fixtures/bam-exp1 --bundle $SSE_EXAMPLE_DATA/bundles/exp1
```

The script first checks that the bundle's outlines are exactly the `.mat` outlines rounded to Float32. Running it again gives byte-identical files.

**Source and licence.** Derived from *ShapeSpaceExplorer example data* by Anne Straube (data manager), Laura Cooper (data curator) and Samuel Jeffreyes (data collector), Experiment 1, Zenodo, [doi:10.5281/zenodo.14999396](https://doi.org/10.5281/zenodo.14999396), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changes: a subset of shapes' outlines, and averages computed from them. This folder's data stays CC BY 4.0; the rest of the repository is GPL-2.0-or-later.
