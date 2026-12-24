# U5 reference: four priority features of Experiment 3

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as C. **Date:** 2026-12-24 (week 6, ticket U5).
- **Read by:** `web/converter/tests/test_u5_features.py` now; U5's viewer tests (A, week 7).

U5's "done when" checks the client's four priority features against MATLAB's values (plan §6 U5): `Dist_ratio` ("min/max ratio"), Solidity, Eccentricity and Orientation. `u5-features.json` holds MATLAB's values of those four, plus `Dist_min` and `Dist_max`, for 50 Experiment 3 shapes. They were read **straight from MATLAB's `Morphframe.mat` with h5py, not through `sse_convert`**, so a test against them doesn't depend on the converter's own reader.

## The file

| Key | Contents |
|---|---|
| `source` | `Morphframe.mat`'s name, size, sha256 and number of shapes (37,818), and the variable read (`morphframe`) |
| `index` | how shapes are numbered: **0-based** positions in `morphframe` (MATLAB's index minus 1). That is also the shape's row in a bundle, in `points/` and in every `features/*.f32` file |
| `missing_in_source` | NaN or empty values per feature, over all 37,818 shapes: **none** in Experiment 3 |
| `range_in_source` | each feature's smallest and largest value over all shapes |
| `dist_ratio_check` | `Dist_ratio` against `Dist_min / Dist_max` (`Morph_Props.m:30`) over all shapes: **all 37,818 equal exactly**, in double precision |
| `shapes` | 50 entries: `index`, `why` (the rules that chose it), and the six values as MATLAB stored them (double precision; `null` would mean missing) |

The values are JSON numbers written with Python's `repr`, so each reads back as exactly the double MATLAB stored. A bundle stores features as Float32, so compare a bundle against `Math.fround(value)` (TypeScript) or `numpy.float32(value)`, not the double.

## How the 50 shapes were chosen

Fixed rules, in this order (`web/converter/scripts/u5_reference.py`), so running the script again chooses the same shapes:

1. the smallest and the largest value of each of the four features (8 entries, all distinct here);
2. **Orientation near the ends:** the five shapes closest to +90° and the five closest to −90°. Orientation is an axis angle, so +89.99° and −89.99° are nearly the same direction and must get nearly the same colour (U5's cyclic colour map). The range in Experiment 3 is −89.998° (shape 4011) to +89.992° (shape 2265). Also the shape closest to 0° (12417, −0.0025°);
3. shapes with a missing value: **none exist in Experiment 3**, so U5's missing-value colour needs a synthetic test;
4. the largest difference between `Dist_ratio` and `Dist_min / Dist_max`: none, since all are equal;
5. the first shape (0) and the last (37817);
6. evenly spaced shapes (31 of them) until there are 50.

Extremes worth knowing: the smallest `Dist_ratio`, 0.00035 (shape 11851), has a `Dist_min` of 0.07 px, so its centroid nearly touches its outline. Shapes 12457 and 14973 (largest Eccentricity, smallest Solidity) also have `Dist_ratio` under 0.025.

## How it was made

From `web/converter`, with the example data on the development machine (about a minute):

```bash
.venv/bin/python scripts/u5_reference.py \
    "$SSE_DATA/experiment 3/extracted/Morphframe.mat" ../fixtures/u5-features/u5-features.json
```

Running it again gives a byte-identical file.

## Tests on it

`web/converter/tests/test_u5_features.py`:
- always (and so in CI): 50 shapes with distinct indices, the first and last shape, every feature's extremes, five shapes past ±89.95°, and `Dist_ratio == Dist_min / Dist_max` for each entry;
- with an Experiment 3 bundle (`$SSE_DATA/bundles/exp3`, or `SSE_EXPERIMENT3_BUNDLE`): the bundle's `features/` files hold exactly these values rounded to Float32. The bundle is read with numpy from its manifest. Skipped without it;
- with Experiment 3's `Morphframe.mat` (`$SSE_DATA/experiment 3/extracted`, or `SSE_EXPERIMENT3`): the 50 entries are read again from it with h5py. Skipped without it. It uses the script's own way of reading, so the bundle test is the independent check.

## Source and licence

Derived from *ShapeSpaceExplorer example data* by Anne Straube (data manager), Laura Cooper (data curator) and Samuel Jeffreyes (data collector), Experiment 3, Zenodo, [doi:10.5281/zenodo.14999396](https://doi.org/10.5281/zenodo.14999396), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changes: six features of 50 shapes, copied out of `Morphframe.mat`. This folder's data stays CC BY 4.0; the rest of the repository is GPL-2.0-or-later.
