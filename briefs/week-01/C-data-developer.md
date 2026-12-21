# Week 1 brief: C, data / Python developer (half-time)

**Your week in one line:** make the toolchain reproducible, agree the bundle format with A, and get Python reading every input file of both experiments.

Tickets: **F1**, **F4** (with A), and the first half of **C1**. These are defined in `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6 (M0, M1). That is about 2.5 days of your time; C1 finishes in week 2.

## Where things are

| What | Location |
|---|---|
| Repo | `https://github.com/Laura190/ShapeSpaceExplorer`. A merges the plans to the fork's `master` on day 1; work on a feature branch per ticket with a PR to `master` |
| Plans | `WEB_VIEWER_PLAN.md` §2 (data facts, verified counts) and §3.1; `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §2 (G1-G8), §5 (bundle format), §6 (tickets) |
| Your code | `web/converter/` (A scaffolds it on day 2: package `sse_convert`, CLI `sse-convert`) |
| How MATLAB maps shapes to stacks | `Utilities/getIndicesForGroup.m` (walk `BigCellDataStruct` entries in order, giving each shape its entry's `Stack_number`) |
| How MATLAB loads the files | `3-ShapeFeatures/CellTrackViewer.m` (`open_ClickedCallback`, line 261 onwards); `3-ShapeFeatures/generateShapeFeature.m` |
| Experiment 1 (development set) | CAMDU development machine: `/home/camdu/Documents/sse_example_data/experiment1/extracted/` |
| Experiment 3 (scale target) | CAMDU development machine: `/home/camdu/Documents/sse_example_data/experiment 3/extracted/` (the folder name has a space; quote it) |
| Public source of both | `https://zenodo.org/records/14999396` (CC BY 4.0): `experiment1_SSEresults.zip` 1.9 GB, md5 `fc039a4b47539447d47140d90a62da62`; `experiment3_SSEresults.zip` 19.2 GB, md5 `eb9a5a165166c0ec05fd6c01d9e26430`. Both zips have been deleted from the development machine |

### The input files

| File | Experiment 1 | Experiment 3 | Read with |
|---|---|---|---|
| `CellShapeData_slim.mat` | v7.3 (HDF5), 303 MB | v7.3 (HDF5), 5.7 GB | `h5py` |
| `CellShapeData_med.mat` | v7.3, 442 MB | not extracted | `h5py` (only to compare with slim) |
| `CellShapeData.mat` | v7.3, 1.1 GB | deleted | not needed |
| `BigCellDataStruct.mat` | v7.3, 54 MB | **MATLAB 5.0**, 14 MB | `h5py` / `scipy.io.loadmat` |
| `Bigcellarrayandindex.mat` | v7.3, 54 MB | **MATLAB 5.0**, 14 MB | `h5py` / `scipy.io.loadmat` |
| `Morphframe.mat` | v7.3, 495 MB, 30 fields | v7.3, 1.7 GB, 29 fields | `h5py` |

Detect the format from the first bytes of each file: the header text starts with `MATLAB 7.3 MAT-file` or `MATLAB 5.0 MAT-file`. `h5py.is_hdf5()` also works.

## Constraints on the development machine
- **Disk:** about 5.9 GB free. Never extract more of Experiment 3, never write intermediate copies, and use `pip install --no-cache-dir`.
- **RAM:** 7 GB. **Never read `set.Long_D`.** It holds 715,081,653 values in Experiment 3 (about 5.7 GB). Open the file lazily with `h5py` and read only the datasets you need. Target peak RSS: under 2 GB on Experiment 3. Measure it with `/usr/bin/time -v` or `tracemalloc`.
- The machine has Python 3.10.12 and **no Node.js and no h5py** yet (that is F1).

## Day by day

### Day 1 (half day): F1 toolchain
- Install Node 20 LTS (for example with `nvm`, in your user account, with no system changes).
- Create a Python 3.10 venv at `web/converter/.venv` with `numpy`, `h5py`, `scipy`, `scikit-image`, `pytest`, `ruff`. Record the exact versions in `web/converter/requirements-dev.txt`. A moves them into `pyproject.toml` in F2.
- Write the "Set-up" section of `web/README.md`: from a fresh clone to running tests, on Linux, macOS and Windows.
- **Done when:** someone else can follow the README from a fresh clone. Ask A to try it.

### Day 2 (half day): start C1, the Experiment 1 readers
Start in a scratch module until A's scaffold lands, then move it into `sse_convert/readers.py`.
- **v7.3 struct arrays:** in HDF5, MATLAB stores per-element fields of a struct array as object references into `#refs#`. Write one helper that dereferences a struct-array field to a list of numpy arrays. `coords_comp` is complex: MATLAB stores it as a compound type with `real` and `imag` members.
- **Read from `CellShapeData_slim.mat`:** `set.SCORE` (5 × N) and `point.coords_comp` (512 complex values per shape). Do not touch `set.Long_D`, and do not read the FFT fields: the browser recomputes them.

### Day 3 (half day): F4 with A
Write `web/schema/BUNDLE_FORMAT.md` together, from implementation plan §5. Your job in this session is to say, for each bundle field, which source field it comes from and whether that field exists in both experiments. Raise any gap.

### Days 4-5 (one day): C1 continued
- **MATLAB 5 readers (Experiment 3 index files):** `scipy.io.loadmat(path, squeeze_me=True, struct_as_record=False)`. Read `BigCellDataStruct` (`Stack_number`, `Cell_number`, `Contours`, `BadFrames`) and `Bigcellarrayandindex` (`BigCellArray`, `cell_indices`).
- **v7.3 versions of the same files (Experiment 1):** the same fields through `h5py`.
- **`Morphframe.mat`:** list its fields, and mark which are scalar per shape (keep these) and which are images, pixel lists or hulls (skip these).
- Add `sse-convert inspect <analysis-folder>`. It prints each file's format, every field with its dtype and shape, the counts below, and the peak memory used.

**Counts to check** (already measured; your readers must reproduce them):

| Check | Experiment 1 | Experiment 3 |
|---|---|---|
| Shapes (`set.SCORE` columns, `BigCellArray` length) | 7,845 | 37,818 |
| `BigCellDataStruct` entries | 186 | 842 |
| Entries with no shapes (placeholders) | 17 (`Stack_number` 0, `Cell_number` 0, 2 frames each) | 0 placeholders; 6 entries with no frames |
| Total frames in `Contours` | 7,879 (7,845 plus 34 placeholder frames) | 37,818 |
| Distinct `Stack_number` values | 79 (labels 1-88) | 112 (labels 1-114) |
| Distinct `cell_indices` values | 169 | 880 |
| Shapes in stacks 1-45 / 46-88 | 5,009 / 2,836 | (no groups) |
| `Morphframe` fields | 30 | 29 |

Also check (and keep these as converter assertions for C2): concatenating every entry's `Contours` in order reproduces `BigCellArray` exactly. On Experiment 1, check whether `CellShapeData_med.mat` and `CellShapeData_slim.mat` have identical `SCORE` and `coords_comp`.

## End of week 1, you should have
- [ ] F1 merged: README set-up works from a fresh clone
- [ ] F4 spec merged, with A
- [ ] `sse-convert inspect` runs on both experiments and matches the counts table, or the differences are explained in the PR
- [ ] Peak memory on Experiment 3 recorded in the PR
- [ ] Any surprises in the data written down for A (they feed G1-G8 and the spec)
