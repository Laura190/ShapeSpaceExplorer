# Week 1 brief: C, data / Python developer (half-time)

> **Updated 2026-12-21** by Claude (Opus 5.5, `claude-opus-5-5`), working as C: Node 24 LTS and Python 3.12 replace Node 20 and Python 3.10; Experiment 3 now has all six files; free disk was about 9.8 GB, and 8.5 GB later the same day. Reasons and the work done so far are in [C-engineering-log.md](C-engineering-log.md).

**Your week in one line:** make the toolchain reproducible, agree the bundle format with A, and get Python reading every input file of both experiments.

Tickets: **F1**, **F4** (with A), and the first half of **C1**. These are defined in `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6 (M0, M1). That is about 2.5 days of your time; C1 finishes in week 2.

## Where things are

| What | Location |
|---|---|
| Repo | `https://github.com/Laura190/ShapeSpaceExplorer`. A merges the plans to the fork's `master` on day 1; work on a feature branch per ticket with a PR to `master` |
| Plans | `WEB_VIEWER_PLAN.md` §2 (data facts, verified counts) and §3.1; `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §2 (G1-G8), §5 (bundle format), §6 (tickets) |
| Your code | `web/converter/`: package `sse_convert`, CLI `sse-convert`. C1 added the package; A's F2 scaffold (PR #22) replaced its packaging *(Updated 2026-12-21 by Claude (Opus 5.5, `claude-opus-5-5`), working as C.)* |
| How MATLAB maps shapes to stacks | `Utilities/getIndicesForGroup.m` (walk `BigCellDataStruct` entries in order, giving each shape its entry's `Stack_number`) |
| How MATLAB loads the files | `3-ShapeFeatures/CellTrackViewer.m` (`open_ClickedCallback`, line 261 onwards); `3-ShapeFeatures/generateShapeFeature.m` |
| Experiment 1 (development set) | CAMDU development machine: `/home/camdu/Documents/sse_example_data/experiment1/extracted/` |
| Experiment 3 (scale target) | CAMDU development machine: `/home/camdu/Documents/sse_example_data/experiment 3/extracted/` (the folder name has a space; quote it) |
| Public source of both | `https://zenodo.org/records/14999396` (CC BY 4.0): `experiment1_SSEresults.zip` 1.9 GB, md5 `fc039a4b47539447d47140d90a62da62`; `experiment3_SSEresults.zip` 19.2 GB, md5 `eb9a5a165166c0ec05fd6c01d9e26430`. Both zips have been deleted from the development machine; the extracted files remain |

### The input files

| File | Experiment 1 | Experiment 3 | Read with |
|---|---|---|---|
| `CellShapeData_slim.mat` | v7.3 (HDF5), 303 MB | v7.3 (HDF5), 5.7 GB | `h5py` |
| `CellShapeData_med.mat` | v7.3, 442 MB | v7.3, 6.4 GB (added 2026-12-21) | `h5py` (only to compare with slim) |
| `CellShapeData.mat` | v7.3, 1.1 GB | v7.3, 7.3 GB (added 2026-12-21) | not needed |
| `BigCellDataStruct.mat` | v7.3, 54 MB | **MATLAB 5.0**, 14 MB | `h5py` / `scipy.io.loadmat` |
| `Bigcellarrayandindex.mat` | v7.3, 54 MB | **MATLAB 5.0**, 14 MB | `h5py` / `scipy.io.loadmat` |
| `Morphframe.mat` | v7.3, 495 MB, 30 fields | v7.3, 1.7 GB, 29 fields | `h5py` |

Detect the format from the first bytes of each file: the header text starts with `MATLAB 7.3 MAT-file` or `MATLAB 5.0 MAT-file`. `h5py.is_hdf5()` also works.

## Constraints on the development machine
- **Disk:** about 8.5 GB free (2026-12-21, end of day 1). Never extract more of Experiment 3, never write intermediate copies, and install packages without a download cache (`uv ... --no-cache`).
- **RAM:** 7 GB. **Never read `set.Long_D`.** It holds 715,081,653 values in Experiment 3 (about 5.7 GB). Open the file lazily with `h5py` and read only the datasets you need. Target peak RSS: under 2 GB on Experiment 3. Measure it with `/usr/bin/time -v` or `tracemalloc`.
- The machine has system Python 3.10.12. F1 added Node 24 and Python 3.12 (with h5py) alongside it with `uv`, leaving the system Python untouched *(Updated 2026-12-21 by Claude (Opus 5.5, `claude-opus-5-5`), working as C.)*.

## Day by day

### Day 1 (half day): F1 toolchain
- Install Node 24 LTS in your user account, with no system changes: the official tarball checked against `SHASUMS256.txt`, or `nvm`. (Changed from Node 20 on 2026-12-21; Node 20 is past end of life.)
- Install Python 3.12 with `uv` (`uv python install 3.12`). Create a Python 3.12 venv at `web/converter/.venv` (changed from 3.10 on 2026-12-21) with `numpy`, `h5py`, `scipy`, `scikit-image`, `pytest`, `ruff`. Record the exact versions in `web/converter/requirements-dev.txt`. A moves them into `pyproject.toml` in F2.
- Write the "Set-up" section of `web/README.md`: from a fresh clone to running tests, on Linux, macOS and Windows.
- **Done when:** someone else can follow the README from a fresh clone. Ask A to try it.

### Day 2 (half day): start C1, the Experiment 1 readers
Start in a scratch module until A's scaffold lands, then move it into `sse_convert/readers.py`.
- **v7.3 struct arrays:** in HDF5, MATLAB stores per-element fields of a struct array as object references into `#refs#`. Write one helper that dereferences a struct-array field to a list of numpy arrays. `coords_comp` is complex: MATLAB stores it as a compound type with `real` and `imag` members.
- **Read from `CellShapeData_slim.mat`:** `set.SCORE` (5 × N) and `point.coords_comp` (512 complex values per shape). Do not touch `set.Long_D`, and do not read the FFT fields: the browser recomputes them.

### Day 3 (half day): F4 with A
Write `web/schema/BUNDLE_FORMAT.md` together, from implementation plan §5. *(In practice C wrote a full draft, PR #25, and A reviewed it; updated 2026-12-21.)* Your job in this session is to say, for each bundle field, which source field it comes from and whether that field exists in both experiments. Raise any gap.

### Days 4-5 (one day): C1 continued
- **MATLAB 5 readers (Experiment 3 index files):** `scipy.io.loadmat(path, squeeze_me=True, struct_as_record=False)`. *(C1 uses `squeeze_me=False`, so both file formats return arrays in MATLAB's orientation; see the engineering log.)* Read `BigCellDataStruct` (`Stack_number`, `Cell_number`, `Contours`, `BadFrames`) and `Bigcellarrayandindex` (`BigCellArray`, `cell_indices`).
- **v7.3 versions of the same files (Experiment 1):** the same fields through `h5py`.
- **`Morphframe.mat`:** list its fields, and mark which are scalar per shape (keep these) and which are images, pixel lists or hulls (skip these).
- Add `sse-convert inspect <analysis-folder>`. It prints each file's format, every field with its dtype and shape, the counts below, and the peak memory used.

**Counts to check** (already measured; your readers must reproduce them). *Corrected 2026-12-21:* the first version of this table said Experiment 1's empty entries had `Stack_number` 0, `Cell_number` 0 and 2 frames each, giving 7,879 frames. That was v7.3's encoding of an empty array read as data. See the engineering log.

| Check | Experiment 1 | Experiment 3 |
|---|---|---|
| Shapes (`set.SCORE` columns, `BigCellArray` length) | 7,845 | 37,818 |
| `BigCellDataStruct` entries | 186 | 842 |
| Entries with no shapes | 17, with every field empty (`[]`) | 6, with a `Stack_number` but no frames |
| Total frames in `Contours` | 7,845 | 37,818 |
| Distinct `Stack_number` values | 78 (labels 1-88; corrected from 79 on 2026-12-21) | 112 (labels 1-114) |
| Distinct `cell_indices` values | 169 | 880 |
| Shapes in stacks 1-45 / 46-88 | 5,009 / 2,836 | (no groups) |
| `Morphframe` fields | 30 | 29 |

Also check (and keep these as converter assertions for C2): concatenating every entry's `Contours` in order reproduces `BigCellArray` exactly. Check whether `CellShapeData_med.mat` and `CellShapeData_slim.mat` have identical `SCORE` and `coords_comp`, on Experiment 1 and (now that its `_med` file exists) on Experiment 3.

## End of week 1, you should have
*Status updated 2026-12-21 by Claude (Opus 5.5, `claude-opus-5-5`), working as C.*
- [x] F1 merged: README set-up works from a fresh clone (PR #17; Linux steps tested by A, macOS and Windows not yet)
- [ ] F4 spec merged, with A (C's source-field map is in `web/schema/SOURCE_FIELDS.md`, merged with PR #20; a full draft, `web/schema/BUNDLE_FORMAT.md` with three schemas, is PR #25; A reviewed it 2026-12-21 and its six requested changes are made, awaiting merge)
- [x] `sse-convert inspect` runs on both experiments and matches the counts table, or the differences are explained (PR #20; the differences were errors in this brief, corrected above and explained in the engineering log)
- [x] Peak memory on Experiment 3 recorded: 340 MB (engineering log; PR #20 has no description)
- [x] Any surprises in the data written down for A (engineering log, `SOURCE_FIELDS.md`, plans)
- [x] Ahead of plan: C1 merged (PR #20, closes #9) and C2, the model build, merged (PR #21, closes #10), both on 2026-12-21. C1 and C2 were planned to run into week 2.
