# Q11: the client's MATLAB Space Slicer tables (check)

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-22. **Updated 2026-12-23:** the client's re-run matches (next section).
- **Received 2026-12-22,** via the project owner: `4_Table_Square_Histograms.csv` and `4_Table_Group_Histograms.csv` (Experiment 1, 5 × 5, groups siKif1C and siControl). `groups.mat` was not included.
- **Stored as received** (outside git) in `/home/camdu/Documents/sse_example_data/golden/slicer_exp1_5x5_received_2026-12-22/`, with `SHA256SUMS`:
  - `1e6bd52e…c081e` for `4_Table_Square_Histograms.csv`;
  - `603fb4b2…8efd` for `4_Table_Group_Histograms.csv`.

## Update 2026-12-23: the re-run matches; this is U3's reference

The client reported **a bug in `compSliceGrouping`**, fixed it in their local copy, and re-ran the Slicer. Their zip `Slicer_5x_5y.zip` holds the two CSVs and 21 figure files (`.fig` and `.eps`). It has no code and no `groups.mat`.

- **Stored** (outside git) in `/home/camdu/Documents/sse_example_data/golden/slicer_exp1_5x5_received_2026-12-23/`, with `SHA256SUMS`. The zip as received is next to it.
  - `4_Table_Square_Histograms.csv`: sha256 `22c8847e…95a7`.
  - `4_Table_Group_Histograms.csv`: sha256 `9458a3c3…7e97`.
- **The 2026-12-22 folder** now holds a `README.txt` saying it is not a reference.

**Checks, all passing:**
- **Square counts:** they total 7,845 and equal `golden_exp1.json` `slicer.squares.counts` in all 25 cells.
- **Group counts:** they total 5,009 (siKif1C) and 2,836 (siControl), the same as the golden groups. They equal the Python port cell for cell, and add up to the square counts in every cell.
- **Square names:** `y_1_x_1` to `y_5_x_5`, in MATLAB's order.

**These two CSVs are U3's reference** for "both CSVs diff clean against MATLAB output".

### The client's fix: we need to see it

The `compSliceGrouping` in this repository gives the right counts as it stands. Its body is the same in:
- every version of `SpaceSlicer.m` in the fork's history;
- the canonical `cmcb-warwick/ShapeSpaceExplorer` `master` (`5a01eef`);
- the copy inside `export_golden.m`.

That copy ran in the client's own MATLAB R2024a for the golden file and counted all 7,845 shapes. So the fault was in the copy of the code that produced the first run, not in the code in this repository.

**Asked of the client:**
1. **The change:** a diff, or the file before and after the fix, and where that copy came from. *Answered 2026-12-23* (below).
2. ~~**`groups.mat`**~~ **Received 2026-12-23** (see below).

### The client's answer (2026-12-23): lines 514-527 commented out

The client's copy **came from pulling the repository**. The fix was to **comment out lines 514-527 of `SpaceSlicer.m`**.

In every published copy, those lines are not extra code:

| Copy | Commit | Lines 514-527 |
|---|---|---|
| Fork `master` | `36cbfe1` | 514 `end` of `compSliceGrouping`; 515-519 blank; 520-527 the start of `plotFigureGrid` (`function [h, p] = plotFigureGrid(…)`, `figure`, `h=gcf`, …, `p(idx)=[];`) |
| Fork `python-port`, `shape_set` | `23d41c0`, `146b16e` | the same |
| Canonical `cmcb-warwick` `master`, `pr-7` | `5a01eef`, `04d6eed` | the same |

Commenting out those lines in a published copy would remove the end of `compSliceGrouping` and the header of `plotFigureGrid`. MATLAB would then refuse the file, or fail on undefined `x_slices`. It would not change the counts. So **the client's copy had about 14 lines inside `compSliceGrouping` that no published version has**, most likely an uncommitted local edit in their clone. They would sit between `idx(proj>bounds(i))=i; end` and the function's `end`, where they could reset `idx` for every shape above the midpoint of the projection.

**Conclusion:**
- **The repository's code is correct.** No upstream report is needed and no MATLAB code changes.
- **The first run's 928 came from a local modification.** The re-run, with those lines commented out, is the right reference. That is also the evidence: its counts equal the golden file's, which ran the published function.
- **Optional, to close the record:** the commented-out lines themselves (a copy of lines 510-530 of their file), or `git status` and `git diff 4-Shape_Averaging/SpaceSlicer.m` in their clone. Not needed for U3.

### `groups.mat` (received 2026-12-23)

- **Stored** with the re-run, `slicer_exp1_5x5_received_2026-12-23/groups.mat`, sha256 `a0e0f034…cbdd`, added to `SHA256SUMS`.
- **Contents:** a MATLAB v7.3 (HDF5) file, written on PCWIN64 on 2026-12-22 at 21:50. One variable, `groups`: a 2 × 1 cell of structs with the fields `name` (a cell holding a char array) and `tracks` (a 1 × n double of stack numbers). This is what `SpaceSlicer.m` reads as `items{i}.name` and `item.tracks`.

| # | `name` | `tracks` |
|---|---|---|
| 1 | siKif1C | 1-45, all 45, contiguous |
| 2 | siControl | 46-88, all 43, contiguous |

- **This matches** the converter's `--experiment1-groups`, the golden file's groups and the groups behind the Python check. So the group CSV's reference is confirmed.
- **For U6 and P1:** a user's own `groups.mat` is v7.3 and needs h5py, not `scipy.io`. Its group order sets MATLAB's colour order (`jet`, flipped). If the converter ever reads `groups.mat` directly, this file is a test case.

If the change shows a real fault that the repository's code also has, it is recorded here and in `web/viewer/docs/matlab-behaviour.md`, and upstream is told. Until then, **nothing in the MATLAB code is changed.**

## First run (2026-12-22): the tables count only 928 of Experiment 1's 7,845 shapes

**Not a reference** (superseded by the re-run above). Rows 1 and 2 agree with the golden file exactly. Row 3 is low, and rows 4 and 5 are all zeros:

| Row (y slice) | Client's CSV | `golden_exp1.json` `slicer.squares.counts` | Python, from the bundle |
|---|---|---|---|
| y_1 | 0, 9, 32, 6, 0 | 0, 9, 32, 6, 0 | same as golden |
| y_2 | 1, 189, 114, 64, 1 | 1, 189, 114, 64, 1 | same as golden |
| y_3 | 21, 238, 186, 66, 1 | 142, 572, 483, 236, 22 | same as golden |
| y_4 | 0, 0, 0, 0, 0 | 867, 1,039, 1,077, 576, 375 | same as golden |
| y_5 | 0, 0, 0, 0, 0 | 445, 478, 667, 311, 139 | same as golden |
| **Total** | **928** | **7,845** | **7,845** |

The two client tables agree with each other: the group columns add up to the square counts in every cell.

### What the 928 are

These are exactly the 928 shapes whose `SCORE(:,2)` lies below the **midpoint of the y range**. That means everything below a cut-off of about −6.057e-7 (min −2.192e-6, max 9.807e-7), which runs through the middle of row 3. Counting only those shapes, with the full data's slice bounds, reproduces **every cell of both CSVs exactly**:

- squares: rows 1-3 as in the client's table, with rows 4-5 zero;
- siKif1C rows 1-3: `0 1 1 0 0`, `1 119 25 3 0`, `17 144 59 12 0`;
- siControl rows 1-3: `0 8 31 6 0`, `0 70 89 61 1`, `4 94 127 54 1`.

The check is a Python port of `compSliceGrouping` and `calculateAllHistos`, with groups by stack: 1-45 and 46-88. It ran on `bundles/exp1/points/score.f64` and `stack.u16`. On the full data the same port gives the golden counts exactly.

### What it is not

- **Not the code in this repository.** `compSliceGrouping` is identical in every version of `SpaceSlicer.m` in the fork's history (2015-2019). It bins every shape, so it cannot leave shapes out. MATLAB's own golden run (`export_golden.m`, R2024a) gives the full 7,845.
- **Not different input data.** The golden run used `CellShapeData_med.mat` (md5 `baf5dd70…74fc`), the file `Run_SpaceSlicer` loads. A different SCORE would move the slice bounds, and rows 1 and 2 would not match exactly.
- **Not a cut-off file.** The rows that are missing are present, as zeros. And the cut-off falls at a value of y, not at a row.

The cause has to be on the client's side, in how this run was set up or which code ran. We can't tell which from here.

## Asked of the client on 2026-12-22 (answered by the re-run, except `groups.mat`)

1. Does the figure `4_ShapeSlicer_combined.fig` (or `.eps`) in the same folder show the whole cloud of points, with points above the middle horizontal line? Please send it.
2. Which copy of ShapeSpaceExplorer ran: the folder, and its version or download date? Was anything changed in `SpaceSlicer.m` or `Run_SpaceSlicer.m`?
3. Which analysis folder and MATLAB version? Is the folder's `CellShapeData_med.mat` the same file as before (md5 `baf5dd70a738579ed8bccdd963b274fc`)?
4. Please send `groups.mat`.
5. Please run it once more with the same settings and send both CSVs.

## Effect on the plan (2026-12-22; superseded: Q11 resolved 2026-12-23)
- **Q11 stays open.** Needed by week 6. It blocks only U3's CSV comparison, not U3's development.
- U3 can be built and tested against `golden_exp1.json` (`slicer.squares.counts`, which gives all 7,845 shapes) in the meantime. If the client's second run still shows 928, that is a MATLAB behaviour to understand before U3 copies anything from it.
