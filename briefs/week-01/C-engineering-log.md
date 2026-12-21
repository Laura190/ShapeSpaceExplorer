# Engineering log: C, data / Python developer, week 1

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as developer C on [the week-1 brief](C-data-developer.md).
- **Started:** 2026-12-21.
- **What this is:** a running record of what was done, measured and decided, newest entries at the bottom of each day. Any change to the brief or the plans is listed under "Changes to the brief and plans", and the documents themselves are edited to match.

## Changes to the brief and plans

| Date | Change | Decided by | Documents edited |
|---|---|---|---|
| 2026-12-21 | **Node.js 24 LTS instead of Node 20 LTS.** Node 20 reached end of life on 2026-04-30; 24 ("Krypton") is the current LTS. | Project owner, on C's recommendation | Implementation plan §3 and F1; briefs A and C; `web/README.md` |
| 2026-12-21 | **Python 3.12 instead of 3.10.** Python 3.10 reached end of life in October 2026, and current numpy (2.3+) and scipy (1.16+) no longer support it. 3.12 is installed per user with [uv](https://docs.astral.sh/uv/), so the system Python 3.10.12 is untouched. CI (F3) and the packaging (F2, P1) should target 3.12. | Project owner | Implementation plan §3 and F1; briefs A and C; `web/README.md` |
| 2026-12-21 | **Node is installed from the official tarball, not with nvm.** The tarball is checked against nodejs.org's `SHASUMS256.txt`, which avoids running nvm's install script. The README lists nvm and the installers as alternatives. | C | Brief C (day 1); `web/README.md` |
| 2026-12-21 | **Experiment 3 now has all six files.** `CellShapeData.mat` (7.3 GB, v7.3) and `CellShapeData_med.mat` (6.4 GB, v7.3) were put into `experiment 3/extracted/` on 2026-12-21 between 11:18 and 11:22. The brief said `CellShapeData.mat` was deleted and `_med` was not extracted. The `_med`/`_slim` check can therefore run on Experiment 3 too. | Project owner supplied the files | Architecture plan §2; implementation plan G8; briefs A and C |
| 2026-12-21 | **Experiment 1's empty entries were misdescribed.** They have every field empty (`[]`), not `Stack_number` 0, `Cell_number` 0 and 2 frames. Total frames are 7,845, not 7,879. The old figures came from reading v7.3's empty-array encoding (`uint64 [0 0]` with `MATLAB_empty = 1`) as data. | Measured | Architecture plan §2.1; brief C counts table |
| 2026-12-21 | **Experiment 3 has 6 empty entries to drop, not 0.** They have a `Stack_number` but no frames. C2's "done when" now expects 17 and 6. | Measured | Implementation plan C2 |
| 2026-12-21 | **The BAM FFT fields are not in Experiment 1's slim file** (the plans said they were). They are in `_med` and the full file, in both experiments. | Measured | Architecture plan §2; implementation plan G5; brief A (F5) |
| 2026-12-21 | **`Cell_number` can be a list** (merged cell ids): 46 of 186 entries in Exp. 1 (first counted as 63, which wrongly included the 17 empty entries), 165 of 842 in Exp. 3. The spec's `tracks/index.json` `cell` must become a list. This is raised for F4, not decided. | Measured; spec decision for A + C | Architecture plan §2.1; `web/schema/SOURCE_FIELDS.md` |
| 2026-12-21 | **A track is a whole `BigCellDataStruct` entry, not a `cell_indices` value.** The client wants the Track Viewer to offer whole entries; `cell_indices` is kept as an optional `piece` id. A merged `Cell_number` list is one cell (`cells: [int]`). Proposed for F4. | Client (answers 1-2) | Implementation plan §5 note and Q8; architecture plan §2.2; `SOURCE_FIELDS.md` |
| 2026-12-21 | **Calibration:** 0.322 µm/px, 5 min between frames, 1024 × 1024 px images, for Experiments 1 and 3 (may differ elsewhere). Optional in the manifest; features stay in pixels and get a unit kind each. | Client (answer 3); unit kinds from `Morph_Props.m` (C) | Same |
| 2026-12-21 | **Features:** the same 19 in both experiments (PerimeterOld, Centroid and BoundingBox dropped). Bad frames and empty tracks left out. | Client (answers 4-6) | Same |
| 2026-12-21 | **Frame position is not time.** Frames removed during inspection (`BadFrames`) leave gaps, and a track's start time point is not stored. This adds to Q1's "frames are in time order". The client agreed (question 7): the Track Viewer shows "frame 12 of 41", with no time axis. | Measured (C); client decided | Implementation plan Q1; architecture plan §2.2; `C-client-questions.md` |
| 2026-12-21 | **Free disk is 9.8 GB** after those files arrived (it was 24 GB at 11:15 the same day; the briefs said 5.9 GB). The rules stay the same: no more extraction and no intermediate copies. | Measured | Architecture plan §2 and §5; implementation plan G8 and §9.3; briefs A and C |

## 2026-12-21 (day 1)

### Starting state
- Branch `web-viewer-plan` at `9eb90ed`; `master` does not yet contain the plans (A's day-1 task). `web/` does not exist, so A's F2 scaffold has not landed.
- Machine: Python 3.10.12 (system), no numpy, h5py, Node or nvm. RAM 7.7 GiB. `curl` and `wget` are present. x86_64.
- Order of work, as the client asked ("do the things A needs first"): F1 (A reviews it on day 1 and builds F2 on it), then the source-field table for the F4 session with A, then C1.

### F1 toolchain (branch `f1-toolchain`)
- **Node:** v24.24.0 (released 2026-12-07, the latest v24), `node-v24.24.0-linux-x64.tar.xz`, sha256 checked against `SHASUMS256.txt` (OK). Unpacked to `~/.local/opt/node-v24.24.0-linux-x64`, with links in `~/.local/bin` for `node`, `npm`, `npx` and `corepack`. npm 11.21.3.
- **uv:** 0.14.0, `python3 -m pip install --user --no-cache-dir uv`.
- **Python:** `uv python install 3.12` gave CPython 3.12.16 in `~/.local/share/uv/python/`.
- **venv:** `uv venv --no-cache --python 3.12 web/converter/.venv`, then the six packages from the brief installed with `uv pip install --no-cache`. Exact versions are in `web/converter/requirements-dev.txt`: h5py 3.16.0 (HDF5 bundled in the wheel), numpy 2.5.5, scipy 1.18.1, scikit-image 0.26.0, pytest 9.2.0, ruff 0.17.8, plus nine transitive packages.
- `.gitignore`: added the list from A's brief (`*.mat`, `bundles/`, `node_modules/`, `.venv/`, `web/viewer/dist/`, `playwright-report/`, `test-results/`), so nothing large can be committed before F2 lands. The lines are identical to A's, so the merge should be clean.
- `web/converter/tests/test_environment.py`: two tests (Python ≥ 3.12, and the scientific stack imports), so that "fresh clone to running tests" has something to run before F2's placeholder tests exist. `pytest`: 2 passed. `ruff check`: clean.
- `web/README.md`: Set-up section for Linux, macOS and Windows.
- Note for whoever repeats this on the dev machine: Claude Code's sandbox blocks writes to `~/.local`, so the Node and uv installs ran outside it. This has no effect on the result.
- **Fresh-clone check of the README (Linux):** cloned `f1-toolchain` into a scratch folder and followed steps 4-5 exactly (`uv venv --python 3.12 .venv`, `uv pip install --python .venv -r requirements-dev.txt`, with `--no-cache`). 2 tests passed, ruff clean, venv 272 MB; the clone was then deleted. macOS and Windows steps are written from the tools' documentation and are **not yet tested**: F1's "done when" still needs someone else (A) to follow the README.
- Committed F1 as `5c98d06` on `f1-toolchain` (local only).

### F4 preparation: source fields (branch `c1-readers`, from `f1-toolchain`)
Opened every file in both experiments without reading data (h5py layout and attributes; `scipy.io.loadmat` for Experiment 3's index files). The scratch scripts are throwaway and not committed; the checks become C1 code and tests. Result: `web/schema/SOURCE_FIELDS.md`, for the F4 session with A.

Findings (the corrections are also in the table at the top):
- **Layout.** `CellShapeData/point/{SCORE,coords_comp}` are `(N,1)` reference arrays; `point(i).SCORE` is `(5,1)` and `coords_comp` is `(1,512)` compound `{real,imag}` float64. `set.SCORE` is `(5,N)` in h5py (MATLAB N × 5) and gzip-chunked. `#refs#` holds 15,691 members in Experiment 1's slim file and 75,637 in Experiment 3's.
- **`BigCellDataStruct`** (v7.3, Exp. 1): fields `Stack_number`, `Cell_number`, `Contours` (cell of frames, each MATLAB P × 2 double), `BadFrames` (cell). Exp. 3 (MATLAB 5) has the same fields; `loadmat(squeeze_me=True, struct_as_record=False)` gives an `(842,)` array of `mat_struct`.
- **Empty entries:** v7.3 stores `[]` as `uint64 [0 0]` with `MATLAB_empty = 1`. This explains the old "Stack_number 0, 2 frames" description. `CellTrackViewer.m:382` skips entries with `isempty(tmp.Contours)`.
- **Merged cells:** `Cell_number` is a vector for 46/186 (Exp. 1; my first count of 63 included the 17 empty entries, whose `[0 0]` looked like two values) and 165/842 (Exp. 3) entries. Ids are merged in `1-ImageSegmentationFull/Inspect_Shapes.m` (`getCellFrameData`, `mergeInfo`). MATLAB's Track Viewer matches with `any(tmp.Cell_number==currentCellId)` (`CellTrackViewer.m:143`) and labels with `sprintf('Cell Id %d', tmp.Cell_number)`, which repeats the label for each id.
- **Tracks vs entries:** in Exp. 1, each of the 169 non-empty entries holds exactly one `cell_indices` value, and that value is the entry's 1-based index (for example entry 12 gives track 12). In Exp. 3, `cell_indices` is a separate numbering, and 145 entries have a different number of tracks than cell ids (for example entry 42, 1-based, has cells `[2 6 8 10 12]` and tracks `43 44 45`).
- **Contours** are whole pixels in both experiments (0 non-integer contours), with values up to 1,021 / 1,022 and 274-2,261 / 137-1,139 points per frame. The spec's Int16 coordinates and u16 point count are lossless.
- **Morphframe:** Exp. 1 has 30 fields, Exp. 3 has 29 (no `PerimeterOld`). 20 / 19 are scalar per shape (checked on 3 elements each; C1 checks all of them). `Centroid` and `BoundingBox` are small vectors, and the rest are images, pixel lists or hulls.
- **`cell_indices` dtype:** double in Exp. 1, uint16 in Exp. 3.
- **Memory:** reading both Exp. 3 MATLAB 5 index files with every contour peaked at 134 MB RSS; Exp. 1's v7.3 equivalent peaked at 176 MB.
- **Experiment 3's `CellShapeData_med.mat`** has the same `point` fields as Experiment 1's (`SCORE`, `coords_comp`, `sum_curve`, `fft_conj`, `fft_flip`). The full file adds `coords`, `coords_interp`, `coords_interp_trans` and `original_curve_length`, plus `set.Val`, `set.Vect` and `set.sig_sq`.

### Coordination with A's session
- At about 11:45, another Claude session working as A (worktree `.claude/worktrees/a-tech-lead`) switched the shared main checkout from `c1-readers` to `master`, then to `f1-toolchain`, to review F1. To avoid further collisions, C's work moved to its own worktree, `.claude/worktrees/c-data`, on `c1-readers`, with its own venv. The uncommitted C1 files (all new) were moved across intact, and the main checkout was left on `f1-toolchain`.

### F1 complete
- A reviewed `f1-toolchain` (`5c98d06`), reproduced the acceptance test on a fresh clone (README steps 4-5: pytest 2 passed, ruff clean), and approved with three non-blocking comments: no `__pycache__/` in `.gitignore` (added on `c1-readers`), no hashes in `requirements-dev.txt` (a lock file can come with P1), and a stale row in brief A (fixed by A).
- The project owner merged **PR #17** at 11:57, and A closed **issue #3** at 12:01. Checked: `5c98d06` is an ancestor of `origin/master`.
- Not covered: the README's macOS and Windows steps have not been run by anyone. Worth a check when someone on those systems joins (B, or the client in P1).

### C1 readers and `sse-convert inspect` (branch `c1-readers`)
- **Package:** `web/converter/src/sse_convert/` with a minimal `pyproject.toml` (setuptools, `sse-convert` entry point, ruff and pytest settings). **A's F2 should replace the pyproject and keep `src/sse_convert`.**
  - `matfile.py`: one interface over h5py (v7.3) and scipy (MATLAB 5), with the format detected from the header.
  - `readers.py`: `ShapeData`, `TrackData`, `CellArrayData`, `MorphData` and `stack_per_shape`.
  - `inspection.py` and `cli.py`: `sse-convert inspect <folder> [--json FILE] [--skip-med] [--skip-morph]`.
- **Memory bug found and fixed.** The first Experiment 1 run peaked at 704 MB, all of the growth while classifying `Morphframe` fields. Short-lived h5py handles did not help, because HDF5 shares one file object and metadata cache between all handles to the same file and frees it only when the last one closes; the reader's long-lived handle kept it alive. The fix: the v7.3 backend holds no handle and opens one per operation or iteration. Experiment 1's peak fell to 160 MB.
- **Tests:** 40 pass, and `ruff check` and `ruff format` are clean.
  - `tests/matwriter.py` writes synthetic MATLAB 5 files (scipy) and v7.3 files (h5py, copying MATLAB's encoding: 512-byte header, transposed arrays, `{real,imag}` compound, `MATLAB_empty`, reference arrays).
  - `tests/conftest.py` builds a 9-shape folder in three format mixes, with both kinds of empty entry, a merged `Cell_number` and a track split inside an entry.
  - One known difference between backends, documented in `matfile.py`: scipy returns MATLAB 5 `logical` as `uint8`.
- `*.egg-info/` was committed by mistake, then removed by amending the local commit. It is now in `.gitignore`, with `__pycache__/`.
- **Results on the real data.** Both runs exit 0 with every check `ok`. Peak RSS from `/usr/bin/time -v`.

| | Experiment 1 | Experiment 3 |
|---|---|---|
| Shapes (`set.SCORE` rows = `point` elements = `BigCellArray` = `cell_indices` = `morphframe`) | 7,845 | 37,818 |
| `BigCellDataStruct` entries | 186 | 842 |
| Entries with no frames | 17 (no `Stack_number`) | 6 (with `Stack_number` 52, 62, 63, 79, 79, 101) |
| Entries with merged `Cell_number` | 46 | 165 |
| Total frames in `Contours` | 7,845 | 37,818 |
| Distinct stack labels over shapes (range) | **78** (1-88; 10 labels unused) | 112 (1-114; 2 unused) |
| Distinct `cell_indices` | 169 | 880 |
| `cell_indices` boundaries inside entries | 0 | 44 |
| Shapes in stacks 1-45 / 46-88 | 5,009 / 2,836 | (no groups) |
| `Morphframe` fields / scalar fields | 30 / 20 | 29 / 19 |
| `point(i).SCORE` = `set.SCORE(i,:)` | yes | yes |
| `_med` `SCORE` and `coords_comp` identical to `_slim` | yes | yes |
| `Contours` concatenated = `BigCellArray` | yes | yes |
| Contours whole pixels; max coordinate; points per contour | yes; 1,021; 274-2,261 | yes; 1,022; 137-1,139 |
| **Peak memory** | **161 MB** | **340 MB** (target < 2 GB) |
| Wall time | 82 s | 6 min 8 s (5 min of it classifying all 1.1 M `Morphframe` elements; `--skip-morph` skips it) |

- Every count in the brief's table is reproduced except the two it had wrong, now corrected: 78 stacks (not 79), and 17 empty entries with 7,845 frames (not 7,879).

### Client questions
- Drafted six questions only the client can answer: [C-client-questions.md](C-client-questions.md). They cover merged cell numbers, how Experiment 3 tracks relate to cells, units, which measurements to offer, bad frames, and empty tracks. Each has a default, so nothing is blocked. The project owner sends it, or A adds it to the day-5 check-in.

### Open items
- **F4:** the gaps in `web/schema/SOURCE_FIELDS.md`. Questions 1 and 2 to the client decide the `tracks/index.json` shape.
- **F5 dry run:** A's brief suggests a 200-shape subset "built with C". Not done. `tests/matwriter.py` can write both formats, so it is a small job when A wants it.
- **C2** can start from `stack_per_shape`, `TrackData.entries()` and `CellArrayData.cell_indices()`; the checks in `inspection.py` become converter assertions.
- **`c1-readers` is based on `5c98d06`.** `master` has since gained A's PR #18, which also edits brief A and the plans, so rebase onto `origin/master` before the PR.
- **Disk:** 9.8 GB free. The two Experiment 3 files added today (13.7 GB together) were needed only for the `_med` check, which now passes. Removing them is the project owner's decision.

### Client's answers (later on 2026-12-21)
- The client answered questions 1-6 (recorded in [C-client-questions.md](C-client-questions.md)). Their consequences are written into `web/schema/SOURCE_FIELDS.md` ("Decisions", "Feature units", "Time along a track"), implementation plan §5 (note), Q1 and a new Q8, and architecture plan §2.2.
- **Feature units** come from `3-ShapeFeatures/Morph_Props.m`. Every feature is computed from a pixel mask of the contour: 3 are areas (px²), 6 lengths (px), Orientation is in degrees, and 9 are unitless. Two of the unitless ones, Irregularity and Irregularity2, add a constant 1 pixel in their formula, so they must not be rescaled. Contours reach coordinate 1,022, which fits the client's 1024 × 1024 px images.
- MATLAB's feature picker (`UiComponents/ShapeFeatures.m:64`) offers 17 features, leaving out EulerNumber and FilledArea. We keep both, because the client only asked to drop PerimeterOld. Noted in `SOURCE_FIELDS.md` in case the client wants to match MATLAB.
- **Bad frames and time.** In `Inspect_Shapes.m` (`getContourInfo`), bad frames are dropped from `Contours`, and `BadFrames` keeps their original frame numbers. Counted with the readers: 29 non-empty entries in Experiment 1 have bad frames (403 frame numbers), and 269 in Experiment 3 (7,320). Example: Experiment 3 entry 10 (0-based) has 21 frames, and its bad frames are 57-64, so the track starts well into the movie. The start time point is not in the files, so `frame × 5 min` would mislead. The default is to show the frame position. Follow-up question 7 is drafted, not sent.
- **Question 7 answered (2026-12-21):** the client is happy for the Track Viewer to show just "frame 12 of 41". Recorded in `C-client-questions.md`, `SOURCE_FIELDS.md` (decision 7), implementation plan Q1 and Q8, and architecture plan §2.2. No time axis in U4; the frame interval stays in the manifest calibration as dataset information.

### C1 merged
- `c1-readers` was rebased onto `master` after A's F5 merge (PR #19). There were no conflicts and the 40 tests still pass. It was pushed and merged as **PR #20** (2026-12-21 13:07 UTC). GitHub deleted the remote branch, and the local branch was deleted too.
- PR #20's description is empty, so it did not close **issue #9 (C1)**: still open at the time of writing. Results for the issue: every inspect check passes on both experiments, and peak memory is 161 MB (Exp. 1) and 340 MB (Exp. 3).
- One difference from the brief, not recorded before: the MATLAB 5 reader calls `scipy.io.loadmat` with `squeeze_me=False`, not the brief's `squeeze_me=True`. It keeps MATLAB's 2-D shapes, so both backends return values in the same orientation (`matfile.py`).
- Brief C's end-of-week checklist is now ticked, except F4.

### C2 model build started (branch `c2-model`, from `c-week1-notes`)
- **Module `sse_convert/model.py`:** `build_model(folder)` returns, per shape, `stack`, `track` (0-based `BigCellDataStruct` entry, following client decision 2), `frame` (0-based position in the track) and `piece` (`cell_indices`). It also returns one `Track` per non-empty entry (`cells` list, `label` "Cell 2+5", first shape, frame count, pieces) and the dropped empty entries, each one logged.
  - Errors (`ModelError`) when the shape counts of the files disagree, when `cell_indices` decreases or spans two entries, when contours differ from `BigCellArray`, or when `_med` differs from `_slim`. The last two checks stream the large files and can be skipped.
  - `Group` and `parse_ranges` handle names plus stack ranges (`siKif1C=1-45`). Group membership is "stack in list", as in `getIndicesForGroup.m`. `EXPERIMENT1_GROUPS` is a preset, not applied automatically.
  - `compare.first_difference` is now shared with `inspect`.
- **CLI:** `sse-convert model <folder> [--group NAME=RANGES]... [--experiment1-groups] [--skip-contours] [--skip-med] [--json FILE]`. The log goes to stdout through the CLI's own handler, because `logging.basicConfig` does nothing when a handler already exists (which a test caught).
- **Contour axes:** column 1 is x and column 2 is y (`CellTrackViewer.m` plot and `poly2mask` calls). Recorded in `SOURCE_FIELDS.md`.
- **Tests:** 15 new, 55 in total, all passing, and ruff is clean. They cover the mapping in three format mixes, both kinds of empty entry and their log lines, the diagnostics, group counts, range parsing, three error cases, and the CLI including its JSON and error output.
- **Ruff and sandbox placeholders:** `ruff format .` run from `web/converter` exits 2, because Claude Code's sandbox places unreadable placeholder files (`.claude/`, `.mcp.json`) there. Run `ruff format src tests` instead. The placeholders are not ours and are never staged.

| `sse-convert model` | Experiment 1 | Experiment 3 |
|---|---|---|
| Entries; dropped empty (logged one by one) | 186; **17** | 842; **6** |
| Tracks (non-empty entries) | 169 | 836 |
| Tracks with merged cell ids | 46 | 164 (165 entries, one of them empty) |
| Tracks split into several `cell_indices` pieces | 0 | 37 |
| (stack, cell id) pairs listed by more than one entry | 0 | 5 |
| Tracks whose MATLAB shape-space path differs | 0 | **829** |
| Group counts siKif1C / siControl | **5,009 / 2,836** | (no groups) |
| All checks (counts, pieces, contours, `_med`) | ok | ok |
| Time; peak memory | 24 s; 137 MB | 50 s; 419 MB |

- **C2's "done when" is met:** 17 and 6 empty entries dropped and logged, and group counts of 5,009 / 2,836.
- **MATLAB's Track Viewer is wrong for Experiment 3.** It finds a track's points in shape space with `find(cell_indices == AbsIdx)` (`CellTrackViewer.m:211`). That assumes `cell_indices` is the 1-based entry index, which holds in Experiment 1 but not in Experiment 3, where 829 of 836 paths would not match the contours shown. Recorded in implementation plan §2 as a known difference. F5 is unaffected because it uses Experiment 1 only. **For A, and possibly the client.**
- **Duplicate labels:** 5 (stack, cell id) pairs in Experiment 3 belong to two entries. MATLAB always opens the first (`getHandlesStruc`), so the second track cannot be reached there. The web viewer must tell them apart, for example by entry number. **For B (U4).** Recorded in `SOURCE_FIELDS.md`.

### C2 merged
- `c2-model` was rebased onto `master` after the client's upload of `web/validation/matlab/golden_exp1.json` (no conflicts; 55 tests pass). It was pushed and merged as **PR #21** (2026-12-21 14:21 UTC), which closed **issue #10** automatically. Issue #9 (C1) was closed by hand.
- Local branches `c2-model` and `c-week1-notes` deleted (the second held only the pre-rebase copy of a commit now in `master`). Notes continue on `c-notes`.
- **Running the converter from the main folder:** its virtual environment (from F1) has no `sse-convert`, because the package was only installed in this worktree's environment. Install it with `uv pip install --python web/converter/.venv -e web/converter`, or call this worktree's `.venv/bin/sse-convert` by its full path. F2 should cover this in the README.
- **Next for C:** F4 (the bundle format spec, with A) is still not started and blocks C3, the writer. C4 (size report) also waits on C3.

### Client's answers to the S-brief check-in questions (received in writing)
Recorded at the user's request, although the check-in belongs to A. The answers are in the S-brief (task 4), and in the notes table of `A-client-checkin-day5.md`, which they make mostly unnecessary.

| # | Question | Answer | Plan changes |
|---|---|---|---|
| 1 | Mac for Safari testing | Yes, the client has one | Q4 closed; §3 Browsers; B brief (book it for L1 and R4) |
| 2 | Current and previous major browser versions | Yes | Q4 closed; §3 Browsers; dropped from X0's decision list |
| 3 | Experiment 1 groups | Names correct; no colour preference | G7. B chooses a colour-blind-safe palette (U6) |
| 4 | Experiment 3 groups | None | G7: Experiment 3 has no `groups.json`; users define groups in U6. The converter needs no group option for it |
| 5 | Features to test first | min/max ratio, solidity, eccentricity, orientation | U5. "min/max ratio" read as `Dist_ratio` (`Morph_Props.m`: `Dist_min/Dist_max`, the only stored ratio); the client is asked to correct this if wrong. Orientation (-90° to 90°, an axis angle) needs a cyclic colour map |
| 6 | Hosting account owner | The client | Q3 closed; contact them before week 9 (P2) |
| 7 | Future datasets | Some public, some local to the user's computer | Q5 closed; architecture §6 and D13: no access control; private data uses local mode (D15) |

- I did not edit `A-tech-lead.md` or `A-engineering-log.md`: A's branch `f3-ci` changes both and is not merged, so editing them here would make A's merge conflict. A's checklist item "check-in notes written into the implementation plan" is A's to tick.
- Feature priorities affect C3 and C4 only in which features to check by hand first. All 19 features are still converted.

### c-notes merged; F4 draft
- `c-notes` (the C2 merge record and the client's check-in answers) was merged as **PR #23** (2026-12-21 14:52 UTC). The local branch was deleted.
- **F4 drafted** on branch `f4-bundle-spec`, at the user's request, for A to review: `web/schema/BUNDLE_FORMAT.md`, `manifest.schema.json`, `tracks-index.schema.json` and `groups.schema.json`. It follows plan §5, the client's answers and `SOURCE_FIELDS.md`. Ten choices for A are listed at the end of the spec.
- **New facts checked for the spec** (every 50th contour, both experiments, 157 and 757 contours): every contour is **closed** (the last point equals the first), traced pixel by pixel (consecutive points differ by at most 1 in x and y), and whole-pixel between 3 and 1,022. So i16 is lossless, and a chain code could shrink the raw contours a lot (to measure in C4).
- **Golden file:** `export_golden.m` identifies tracks by 1-based `entry_index`, so the bundle's 0-based entry id is `entry_index − 1`. Shape indices in the golden file are also 1-based.
- **Schema checks:** draft-07, because the ajv in the viewer's tools is 6.15 (draft-07) and Python's `jsonschema` reads it too. A scratch script loaded that ajv from A's worktree (read only) and checked the spec's three JSON examples plus 15 broken or edge variants: all 18 behaved as expected. C3 should add `jsonschema` (MIT) to the converter's development requirements and turn this into a test.
- I did not edit A's brief: A's branch `f3-ci` changes it.

### F4: A's review answered
- A reviewed PR #25 on 2026-12-21: a comment on the PR, also `briefs/week-01/A-review-F4.md` on A's branch `a-week1-close`. Verdict: approve after six small changes; all ten choices accepted.
- **Changes made** (on `f4-bundle-spec`, not pushed, at the user's request):
  1. **Exact Hilbert rule (§6):** the Float64 quantisation formula, `q = 0` when `max == min`, the standard iterative `xy2d` with axis 0 as x, and a test vector for `bits` = 2. A scratch script checked that this `xy2d` visits every cell once with unit steps for bits 1-5, and that `d` < 2^32 at 16 bits.
  2. **Six more cross-file checks (§11):** `score_dims`, `counts.stacks`, `counts.chunks` and chunk ids, chunk file shapes, `counts.tracks`, and dropped entries never reused as track ids.
  3. **New feature kind `count`** for EulerNumber (§8 and the schema).
  4. **§5:** `point.SCORE` (Explorer) and `set.SCORE` (Slicer) are identical. This was already checked on **both** experiments: C1's `inspect` compares them exactly, shape by shape ("compare point(i).SCORE with set.SCORE", ok on both). A's golden file agrees for Experiment 1.
  5. **Note under the example manifest** that its cut hashes do not pass the schema as printed.
  6. **CI:** `master` merged into the branch so CI runs when it is next pushed.
- The spec's "For review" list became "Decisions (reviewed by A)", with A's notes on choices 4, 7 and 9 and a C3 note: test the centre of mass against the golden tracks, not scikit-image.
- Schema checks rerun with two more cases for `count`: all 20 as expected.
- Brief C's out-of-date lines fixed: disk now 8.5 GB, F2 done, Node and h5py installed, the day-3 session, and `squeeze_me`.
