# Week 1 brief: A, tech lead / front-end

> **Updated 2026-12-21** by Claude (Opus 5.5, `claude-opus-5-5`), working as C: the toolchain is now **Node 24 LTS and Python 3.12** (target these in F2 and F3); Experiment 3 now has all six files; free disk is about 9.8 GB. Reasons are in [C-engineering-log.md](C-engineering-log.md).

**Your week in one line:** get the repo ready for everyone to work in (scaffold and CI), agree the bundle format with C, and get the MATLAB reference script to the client by day 4.

Tickets: **F2**, **F3**, **F4** (with C), **F5**. These are defined in `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6 (M0). That is about 5.25 days of work in a 5-day week, so if anything slips, let the licence-report part of F3 move to week 2. F5 must not slip, because the client needs it on day 4.

## Where things are

| What | Location |
|---|---|
| Repo (all development happens here) | `https://github.com/Laura190/ShapeSpaceExplorer`, branch `master` (the plans were merged from `web-viewer-plan` on day 1; one feature branch per ticket) |
| Architecture plan (what and why) | `WEB_VIEWER_PLAN.md` at the repo root |
| Implementation plan (tickets, schedule) | `WEB_VIEWER_IMPLEMENTATION_PLAN.md` at the repo root; bundle format in §5, technical defaults in §3 |
| Existing Jekyll docs site (shares Pages with the viewer later) | `docs/`, config in `docs/_config.yml` (baseurl `/ShapeSpaceExplorer`) |
| Current `.gitignore` | `.gitignore` at the repo root. C's F1 added `*.mat`, `bundles/`, `node_modules/`, `.venv/`, `web/viewer/dist/`, `playwright-report/` and `test-results/` (updated 2026-12-21, see [A-engineering-log.md](A-engineering-log.md)) |
| MATLAB code F5 reuses | `4-Shape_Averaging/shapemean.m`; `4-Shape_Averaging/InteractiveShapeSlicer.m` (`getCenterCoordinate`, lines 366-380); `4-Shape_Averaging/SpaceSlicer.m` (`slicey_magoo` 457+, `compSliceGrouping` 501-513, `calculateAllHistos` 431-452, display normalisation 484-489); `3-ShapeFeatures/CellTrackViewer.m` (`calculateGravityTrackFrom`, 151-170); `Utilities/getIndicesForGroup.m`; FFT field formulas in `BAM/BAM_DM_frame.m` lines 11-15 |
| Experiment 1 data (development set, 7,845 shapes) | On the CAMDU development machine: `/home/camdu/Documents/sse_example_data/experiment1/extracted/` (all six `.mat` files, all MATLAB v7.3). Elsewhere: `experiment1_SSEresults.zip` from `https://zenodo.org/records/14999396` (1.9 GB, md5 `fc039a4b47539447d47140d90a62da62`) |
| Experiment 3 data (scale target, 37,818 shapes) | On the CAMDU development machine: `/home/camdu/Documents/sse_example_data/experiment 3/extracted/` (note the space in `experiment 3`). The zip has been deleted from that machine, but all six files are extracted (`CellShapeData.mat` and `CellShapeData_med.mat` were added on 2026-12-21); elsewhere: `experiment3_SSEresults.zip` from the same Zenodo record (19.2 GB) |

**Disk warning:** the development machine has about 9.8 GB free (2026-12-21). Do not extract or copy more data onto it.

## Day by day

### Day 1: get the team set up
- Merge `web-viewer-plan` into the fork's `master` (or push it, if that hasn't been done), so everyone works from one base and can read both plans. From then on: a feature branch per ticket, with a PR to the fork's `master`. Nothing goes to `cmcb-warwick` before ticket P6.
- Create the GitHub issues for M0 and M1 (F1-F6, C1-C4, V1, H1, L1, X0) in the fork, with one label per milestone. Paste each ticket's "Done when" into its issue as the acceptance criterion.
- Check that C has started F1 (toolchain); review it at the end of the day.
- Book a 30-minute check-in with the client for day 5.
- Set up a project shared folder (not git) for data the team exchanges, starting with the client's F5 output `golden_exp1.json`. Give access to B, C and the client.
- *Status 2026-12-21:* all done. Plans on the fork's `master` (pushed); issues #3-#16 created with labels `M0 Foundations` and `M1 Spike`; F1 reviewed and merged (PR #17, issue #3 closed); day-5 check-in booked; the team's data folder is the local folder `/home/camdu/Documents/sse_example_data/` on the CAMDU development machine (`golden_exp1.json` goes in its `golden/` subfolder; the client sends the file to A). Details in [A-engineering-log.md](A-engineering-log.md).

### Day 2: F2 scaffold
Create:
```
web/
  README.md                 (C writes the set-up part in F1)
  converter/                pyproject.toml (package `sse_convert`, CLI entry `sse-convert`),
                            src/sse_convert/__init__.py, tests/, ruff and pytest config
  viewer/                   Vite + TypeScript strict, ESLint, Vitest, Playwright
                            (projects: chromium, firefox, webkit), src/main.ts
  schema/                   (F4 lands here)
  validation/matlab/        (F5 lands here)
  fixtures/                 (F6, later)
```
- ~~Add to `.gitignore`: `*.mat`, `bundles/`, `node_modules/`, `.venv/`, `web/viewer/dist/`, `playwright-report/`, `test-results/`.~~ Done in F1 by C (2026-12-21). F2 adds only `__pycache__/`. *(C1 then added `__pycache__/` and `*.egg-info/`, so F2 changes nothing in `.gitignore`.)*
- **Done when:** `npm test` (in `web/viewer`) and `pytest` (in `web/converter`) both run, each with one placeholder test.
- *Status 2026-12-21:* done on branch `f2-scaffold`. `pytest`: 42 passed (C1's tests plus a new package check). `npm test`, `npm run lint`, `npm run typecheck` and `npm run build` pass. The Playwright smoke test passes in Chromium, Firefox and WebKit (WebKit after the project owner installed `libavif13`). **Changed:** C1 had already added `pyproject.toml` and `src/sse_convert/`, so F2 extends them. The exact versions stay in `requirements-dev.txt` (what developers and CI install, now including the converter itself); `pyproject.toml` declares the dependencies as minimums. Details in [A-engineering-log.md](A-engineering-log.md).

### Day 3: F3 CI, and F4 with C
- `.github/workflows/ci.yml`, triggered on PRs and on pushes to `master`, with four jobs:
  - **converter:** ruff and pytest on Python 3.12 (changed from 3.10 on 2026-12-21). Install the pinned versions from `web/converter/requirements-dev.txt` (*updated after F2:* it stays the install file and also installs the converter).
  - **viewer:** eslint, `tsc --noEmit`, Vitest, and Playwright on Chromium, Firefox and WebKit. *After F2:* `npm ci`, then `npm run lint`, `npm run typecheck` (runs `tsc --noEmit` on both tsconfig files), `npm test`, and `npx playwright install --with-deps` before `npm run test:e2e`.
  - **large-file guard:** fails if any tracked file is over 5 MB, except under `web/fixtures/`.
  - **licence report:** for example `license-checker` for npm and `pip-licenses` for Python. Allow-list: MIT, BSD-2-Clause, BSD-3-Clause, ISC, 0BSD, Apache-2.0, Python-2.0 / PSF, MPL-2.0. Anything else fails the job. This can move to week 2. *Found in F2:* two of the viewer's development tools (`minimatch` and `@isaacs/nonrecursive-glob-match`) are BlueOak-1.0.0, a permissive licence not on the allow-list. Decide in F3 whether to add it, or to check only what ships (the viewer has no runtime dependencies yet).
- No real data in CI, ever.
- **F4, with C (about half a day together):** write `web/schema/BUNDLE_FORMAT.md` from implementation plan §5, plus `web/schema/manifest.schema.json`. Decide together: field names, how the dtype and shape of each file are described, the chunk index format, and the version rule (any breaking change bumps `version`). C's readers (C1) show what the source data really contains, so check that each field in the spec has a source.
- **Done when (F3):** a PR shows red and green checks. **Done when (F4):** the spec is reviewed by C and merged.
- *F3 status 2026-12-21:* written on branch `f3-ci`, all four checks included (the licence report did not slip). Every job's commands pass locally; the guard's and licence report's failure paths are covered by tests and were also shown on real input. *On GitHub:* PR #24 7/7 green (run 50830946952); the red demo PR #26 (base `f3-ci`, never merged) red in exactly the four broken jobs (converter test, typecheck, large-file guard, npm licence) with the three browser jobs green (run 50831145468). F3's "Done when" is met. **Changed:** the guard exempts one existing file, `Utilities/imreadBF/loci_tools.jar` (9.7 MB, the original tool's Bio-Formats reader), by name; the browser tests run as one job per browser; the licence allow-list is unchanged, but `web/tools/licence_policy.toml` holds per-package exceptions with reasons (numpy: Zlib and CC0-1.0; pillow: MIT-CMU; minimatch and one helper: BlueOak-1.0.0) and corrections where metadata only says "BSD License" (scipy, scikit-image). The project owner accepted the exceptions on 2026-12-21. Details in [A-engineering-log.md](A-engineering-log.md).

### Days 3-4: F5 MATLAB reference script (the client runs it)
Write `web/validation/matlab/export_golden.m` plus `web/validation/matlab/RUN_GUIDE.md` (one page, written for a scientist, not a developer).

- **Interface:** `export_golden('<analysis folder>', '<out file .json>')`. The analysis folder is the Experiment 1 folder containing `CellShapeData_slim.mat`, `BigCellDataStruct.mat` and `Bigcellarrayandindex.mat`. **Changed:** the script reads `CellShapeData_med.mat` (the file the Space Slicer loads, and the only small one with the stored FFT fields) and `BigCellDataStruct.mat`; it falls back to `CellShapeData_slim.mat`, computing the FFT fields, if `_med` is missing. *(Updated 2026-12-21 by Claude (Opus 5.5, `claude-opus-5-5`), working as A; see [A-engineering-log.md](A-engineering-log.md).)*
- **First, check and record:** `ver`, the MATLAB release, and the presence of the Statistics and Machine Learning Toolbox (`pca`) and the Image Processing Toolbox (`poly2mask`). Stop with a clear message if either is missing.
- **Self-contained:** `getCenterCoordinate`, `slicey_magoo` and `compSliceGrouping` are *local functions* inside the GUI files and cannot be called from outside. Copy them into the script unchanged, with a comment giving the source file and line numbers. If `point.sum_curve`, `fft_conj` or `fft_flip` are missing, compute them with the formulas in `BAM/BAM_DM_frame.m:11-15`. *Corrected 2026-12-21:* neither experiment's slim file has them. They are in `CellShapeData_med.mat` and `CellShapeData.mat`. So the script will compute them from the slim file, and for golden case 5 it is worth also exporting the stored `_med` values, to check that the formulas reproduce them.
- **Cases to export** (all indices 1-based as in MATLAB; record that in the JSON):
  1. Five fixed index sets: shapes 1-50; all shapes in stack 1; 500 shapes from `rng(42); randperm(N,500)`; all siKif1C shapes (stacks 1-45, expect 5,009); all shapes (7,845). For each: the medoid reference index (`getCenterCoordinate` on SCORE(:,1:2)) and the `shapemean` result.
  2. Slicer 5 × 5 on all shapes: x and y bounds, per-shape bin membership, each slice's raw `shapemean` and the display-normalised shape (PCA, sign flip, 45°, scale), and the `calculateAllHistos` square counts. **Added** (project owner, 2026-12-21): each grid square's average as `writeAvgShape` makes it (reference: the shape with the smallest |x| in the square; conjugate, PCA, sign flip, 45°, no scaling).
  3. Group counts using `getIndicesForGroup` with siKif1C = stacks 1-45 and siControl = stacks 46-88. Expect 5,009 and 2,836. **Added:** each group's medoid reference and `shapemean`, as `plotAverageShapePerGroup` does (cheap, and U6 needs it).
  4. Centre of mass per frame for 3 tracks (the first, a middle and the last non-empty `BigCellDataStruct` entry), using `calculateGravityTrackFrom`'s exact logic, including the running `xmax` and `ymax`.
  5. `sum_curve`, `fft_conj` and `fft_flip` for shapes 1-10.
- **JSON:** `jsonencode` cannot encode complex numbers, so write every complex array as `{re: [...], im: [...]}`. Write doubles at full precision. Include an `md5` of the input files if that is cheap.
- **Budget:** under 30 minutes on a normal laptop. The O(n²) medoid on 7,845 shapes is about 62 million distances, which is fine.
- **Before sending:** run it against a 200-shape subset (built with C) if you have MATLAB access. Otherwise read it through line by line against the source functions. *Done 2026-12-21 without MATLAB:* `web/validation/matlab/check_copied_functions.py` confirms each copied function matches its source, MISS_HIT's `mh_lint` parses the whole script, and the rest was reviewed by reading.
- **Day 4:** send the script and `RUN_GUIDE.md` to the client, and agree the date they will run it (week 2).
- *Status 2026-12-21:* done early. The client ran script 1.0.0 the same day (MATLAB R2024a, Windows, 21 s; all five cases `ok`) and uploaded `golden_exp1.json` to `web/validation/matlab/` on `master`. A moved it to the team's data folder `/home/camdu/Documents/sse_example_data/golden/` with `golden_exp1.json.sha256` next to it, removed it from git and added it to `.gitignore` (it stays in git history). F5 is complete.

### Day 5: check-in with the client (30 minutes)
Agenda: F5 run date and any questions about it; who has a Mac for Safari testing; the browser version window (we assume the current and previous major desktop versions); the Experiment 1 group definitions; whether any `groups.mat` files exist for Experiment 3; who to ask about the hosting account (needed in week 9). Write the answers into §9.2 of the implementation plan.

## End of week 1, you should have
- [x] Plans on the fork's `master`; M0 and M1 issues created (2026-12-21)
- [x] F2 merged (PR #22, 2026-12-21); F3 merged (PR #24, 2026-12-21, all four checks)
- [ ] F4 spec merged (C's draft is PR #25; A reviewed it on 2026-12-21: approve after six small changes, see [A-review-F4.md](A-review-F4.md))
- [x] F5 script and run guide sent to the client, with a run date agreed (*done early:* the client ran it on 2026-12-21; output in the data folder)
- [x] Check-in notes written into the implementation plan (C recorded the client's written answers in §9.2 with PR #23; A added the remaining open questions as Q9-Q12, 2026-12-21)
