# ShapeSpaceExplorer web viewer: implementation plan

- **Companion to:** [WEB_VIEWER_PLAN.md](WEB_VIEWER_PLAN.md) (architecture v4). That document says *what* we build and *why*; this one says *how*, *in what order*, *who*, and *how we know it is done*.
- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), acting as technical lead.
- **Date:** 2026-12-18. **Status:** draft for team review. Nothing is implemented yet.
- **Updated 2026-12-21** by Claude (Opus 5.5, `claude-opus-5-5`) as developer C: Node 24 LTS and Python 3.12 replace Node 20 and Python 3.10 (§3, F1); Experiment 3 files and free disk (G8, §9.3, §10.1); FFT fields (G5) and empty entries (C2), from opening the files; the client's data answers (§5 note, Q1, Q8). Reasons are in `briefs/week-01/C-engineering-log.md`. Also 2026-12-21, by Claude as A: F5's output goes in the local data folder on the development machine, not a shared drive; F3's licence exceptions (§3 licence row); Q2 closed and Q9-Q12 added after the check-in; Q9 and Q10 resolved, L1's Safari check moved to R4 (`briefs/week-01/A-engineering-log.md`). Also 2026-12-21, by Claude as C: the client's written answers to the check-in questions (G7, §3 Browsers, U5, X0, Q3-Q5; `briefs/week-01/S-client.md`).
- **Updated 2026-12-21** by Claude (Opus 5.5, `claude-opus-5-5`) as technical lead: **Release 1 is local data only** (project owner's decision). Users open bundles from their own disk; hosted datasets (cloud storage, catalogue, streaming over the network) move to Phase 2b after the viewer works (§10.3). H1 becomes a Pages deployment of the app only, P2 is removed, and E1, U1, R1, R3, the acceptance list, the schedule, Q3 and Q9 change to match.

- **Updated 2026-12-22** by Claude (Opus 5.5, `claude-opus-5-5`) as developer C, at the project owner's request: a review of CI (F3) against the project as it now stands found it fits today's code but has four gaps that later tickets need closed. They are recorded in the new §7.3 and against F3, F6, H1 and P1, and in §9.3; nothing in CI is changed yet. The reasons are in §7.3.

- **Updated 2026-12-22** by Claude (Opus 5.5, `claude-opus-5-5`) as technical lead, after reviewing brief A for week 2: with groups on, the MATLAB Slicer writes the group counts to `4_Table_Group_Histograms.csv`, not to `Square_Histograms` (Q11, U3); regl-scatterplot needs positions in [-1, 1] (§3 point precision). Reasons in `briefs/week-02/A-engineering-log.md`.
- **Updated 2026-12-22** by Claude (Opus 5.5, `claude-opus-5-5`) as technical lead: L1's browsers (project owner's decision): Chromium and WebKit in Playwright stand in for Chrome, Edge and Safari on the development machine, and the client checks the real browsers with B's check page after H1 (L1 row; `briefs/week-02/B-frontend-developer.md`).
- **Updated 2026-12-22** by Claude (Opus 5.5, `claude-opus-5-5`) as technical lead (week 3): §9.1 rows for weeks 3-5 follow the week-2 review. V1 and E3 finished in week 2; B starts E6 in week 3 and takes E2 (moved to B on 2026-12-23, when B started it on E1's branch); A starts E4 in week 3 after H1, X0 and E1. Reasons in `briefs/week-03/week-02-review.md` and `briefs/week-03/A-engineering-log.md`.
- **Updated 2026-12-24** by Claude (Opus 5.5, `claude-opus-5-5`) as technical lead: M2 signed off by the client and closed (§6 M2 heading; Q12 closed).

- **Scope:** Phase 0 (spike) and Phase 1 (Release 1) of the architecture plan, for **local data only**. Phases 2-3, and Phase 2b (hosted datasets), are sketched only at the end.

---

## 1. Summary

Release 1 is a static web app plus a Python converter. It shows three views (Shape-space Explorer with lasso and average shape, Space Slicer, Cell Track Viewer) and feature colouring. It opens converted bundles **from the user's own disk**: the app is served from GitHub Pages, but the data never leaves the user's computer. It runs on Experiment 3 (37,818 shapes). Hosted datasets come later (Phase 2b, §10.3).

- **Effort:** about 77.5 developer-days of tickets, about 93 with 20% contingency (local data only, 2026-12-21).
- **Calendar:** about 12 weeks with the team in section 4. The spike ends at week 3 with a go/no-go review.
- **Where the work happens:** all development and test deployments are in the fork `Laura190/ShapeSpaceExplorer`. The canonical repo `cmcb-warwick/ShapeSpaceExplorer` receives the viewer by one upstream PR when it is production ready (ticket P6).
- **Critical path:** bundle format spec → converter → fixture bundle → averaging engine → Explorer and Slicer views → Experiment 3 acceptance.
- **Things that can block us but that we do not control** (section 9): the client's MATLAB outputs (the reference script is done; the Slicer's `Square_Histograms` and `Group_Histograms` CSVs are needed by week 6, Q11). Release 1 needs no hosting account (Q3 deferred).
- **Browsers:** current desktop Chrome, Edge, Firefox and Safari (agreed 2026-12-18). Section 3 lists what that means for the build.

## 2. What reading the MATLAB code changed

Before planning tickets I checked the architecture plan against the MATLAB tools it ports and against this machine. Eight findings change the work. Each needs a small edit to the architecture plan (listed in 10.1).

| # | Finding | Evidence | Consequence for implementation |
|---|---|---|---|
| G1 | **The Track Viewer draws raw image-space contours and a centre-of-mass path, not the normalised 512-point outlines.** It plots `track.Contours{i}` in pixel coordinates and computes each frame's centre of mass by rasterising the contour (`poly2mask`, then the mean pixel position). | `3-ShapeFeatures/CellTrackViewer.m:151-170`, `:223-244` | The `tracks` layer must carry the raw contours (variable point count, stored as Int16 pixels) and a precomputed centre of mass per frame. The normalised outlines in `shapes` cannot draw this view. |
| G2 | **Each view picks its averaging reference shape differently**, and the average depends on that reference. The Explorer uses the selected point with the smallest sum of Euclidean distances to the others in SCORE(:,1:2) (a medoid, O(n²)). The Slicer uses the shape closest to the slicing axis (`min normproj_d`). Group averages use the medoid. | `InteractiveShapeSlicer.m:366-380`, `SpaceSlicer.m:254-270`, `:465-483`, `:165-168` | Port each rule exactly, as named functions with tests. The medoid is O(n²): about 1.4 billion distance evaluations for a full Experiment 3 selection, so it runs in a worker with progress. |
| G3 | **The Slicer applies display normalisation after averaging**: PCA rotation to the main axis, a sign flip, a 45° rotation and scaling to the slice width. | `SpaceSlicer.m:273-277`, `:484-489` | Part of the port. Validate the normalised shape as well as the raw mean. |
| G4 | **Averaging can stream.** `shapemean` is a running sum against a fixed reference, and every reference rule above needs only the point table, which is always loaded. So an exact average over *all* shapes can be computed by streaming chunks through the workers and dropping each chunk after use. Working memory stays flat. | `shapemean.m:12-24` | The binding limit for averages is **reading time**, not browser RAM. The RAM budget (architecture 3.5) applies to outlines kept for drawing. *Changed 2026-12-21 (local data only):* bundles are read from the user's disk, so reading all of Experiment 3's outlines (about 155 MB) is quick, and the "exact average cap 10,000" is replaced by a projected-time check (R1), not a download warning. Exact Slicer averages over all shapes are possible in one streaming pass that feeds every slice's accumulator at once. |
| G5 | **The BAM FFT fields can be recomputed in the browser.** `sum_curve`, `fft_conj` and `fft_flip` come from `coords_comp` with three one-line formulas. Experiment 3's slim file does not contain them. *Corrected 2026-12-21:* neither does Experiment 1's; both experiments have them only in `_med` and the full file. | `BAM/BAM_DM_frame.m:11-15` | Drop them from the bundle for both experiments (as the architecture plan intends). Recompute per shape in the worker: one 512-point FFT pair, negligible cost. |
| G6 | **Slice binning has exact edge semantics**: `bounds = linspace(min, max, n+1)` over the projection, and a shape goes to bin *i* when `proj > bounds(i)`. The minimum falls in bin 1. | `SpaceSlicer.m:501-513` | Port exactly. Golden-test the bin membership, not only the averages. |
| G7 | **Groups come from a `groups.mat` file** (named lists of stacks) made by a MATLAB GUI. It is not in the Zenodo data. | `SpaceSlicer.m:97-130`, `Run_SpaceSlicer.m:33-40` | Groups become a bundle layer (`groups.json`), set by a converter option or edited in the app. Experiment 1 defaults: siKif1C = stacks 1-45, siControl = stacks 46-88 (names confirmed by the client 2026-12-21; no colour preference). *Experiment 3 has no group definitions (client, 2026-12-21)*: it ships with no `groups.json`, and users make groups in the U6 editor. |
| G8 | **This machine's environment does not match the plan's assumptions.** There is no Node.js and no `h5py` installed. Free disk is **5.2 GB** (architecture plan §5 says about 0.5 GB, §2 says about 5 GB). The Experiment 3 zip is no longer on disk; only the four extracted files remain (`CellShapeData_slim.mat` 5.7 GB, `Morphframe.mat` 1.7 GB and the two small index files). | `df`, `ls ../sse_example_data` on 2026-12-18 | Ticket F1 sets up the toolchain. The converter must stream its output and never stage intermediate files. Experiment 3 features are feasible now, because `Morphframe.mat` is already extracted. *Update 2026-12-21:* F1 installed Node 24 and Python 3.12 (§3). `CellShapeData.mat` (7.3 GB) and `CellShapeData_med.mat` (6.4 GB) were added to Experiment 3's folder, so it now has all six files. Free disk is about 9.8 GB. |

Smaller points:

- The MATLAB Explorer finds selected shapes by exact equality of SCORE values (`InteractiveShapeSlicer.m:345-360`), so two shapes with identical coordinates would be confused. The web version uses indices. This is a deliberate improvement; record it as a known difference.
- *Added 2026-12-21 (C2):* MATLAB's Cell Track Viewer finds a track's points in shape space with `find(cell_indices == AbsIdx)` (`CellTrackViewer.m:211`). That only works when `cell_indices` is the entry number, which is true in Experiment 1 but not in Experiment 3. There, it draws a path that does not match the contours for **829 of 836 tracks**. The web viewer maps each shape to its entry by walking the contours, so it shows the right path. This is a deliberate improvement; record it as a known difference. Golden validation (F5) uses Experiment 1 only, so it is not affected. Also, 5 (stack, cell id) pairs in Experiment 3 are listed by two entries; MATLAB always opens the first (`getHandlesStruc`), while the web viewer offers both.
- `Run_SpaceSlicer` loads `CellShapeData_med.mat`. Check in the spike that `_med` and `_slim` have identical `coords_comp` and `SCORE`, so that the golden outputs and the bundle come from the same numbers.

## 3. Technical decisions to fix now

These turn the architecture plan's open choices into defaults. Each can be revisited at the spike review (week 3), and not after that without a reason written into the architecture plan.

| Area | Default | Why |
|---|---|---|
| Repo layout | `web/converter` (Python), `web/viewer` (TypeScript), `web/schema` (format spec), `web/validation` (MATLAB golden scripts and harness), `web/fixtures` (small test bundle) | One repo, so the format spec, converter and viewer change in the same PR |
| Python | **3.12** (installed per user with `uv`), `numpy`, `h5py`, `scipy`, `pytest`, `ruff`; packaged with `pyproject.toml` | Matches architecture D2. Changed from 3.10 on 2026-12-21: 3.10 reached end of life in October 2026, and current numpy and scipy need 3.11 or later |
| Front-end build | **Node 24 LTS**, npm, Vite, TypeScript `strict` | Architecture 3.3. Changed from Node 20 on 2026-12-21: Node 20 reached end of life on 2026-04-30 |
| UI framework | **Preact + signals** (about 4 KB) | Small, React-like and familiar, with fine-grained updates for shared selection state. Rejected: React (heavier for what we need), no framework (four linked views need a state model) |
| Scatter | **regl-scatterplot** (MIT), with **deck.gl** (MIT) as the bake-off alternative | regl-scatterplot has a built-in lasso and handles about a million points. Decide in V1 |
| Other charts | D3 (ISC) and SVG | Architecture D7 |
| FFT (in the browser) | A small TypeScript radix-2 FFT for N = 512 (about 60 lines), tested against numpy. numpy remains the FFT in the converter and the reference in tests. Equally acceptable: `fft.js` (MIT); settle in E4 | The FFT has to run in the browser at selection time, where numpy does not exist: every shape aligned to a newly chosen reference needs an inverse FFT. Precomputing `fft_conj`/`fft_flip` with numpy in the converter cannot remove that step and would triple the outlines' size in the bundle. Running numpy in the browser (Pyodide) costs a download of over 10 MB for one function |
| Tests | Vitest (unit), Playwright (end-to-end), pytest (converter) | |
| Point table precision | **SCORE stored as Float64**; positions normalised to Float32 only for the GPU, in the range the scatter library expects ([-1, 1] for regl-scatterplot) | Experiment 1 scores are about 1e-6. Float64 makes medoid and slicer reference choices identical to MATLAB's double precision. Cost: 37,818 × 5 × 8 B = 1.5 MB, still small (R1) |
| Outline precision | Float32, 512 points (full fidelity). Int16 only if the spike shows bundle size hurts *and* validation passes | Architecture D3 |
| Browsers | Current and previous major desktop versions of **Chrome, Edge, Firefox and Safari** (version window confirmed by the client 2026-12-21). Folder opening uses `showDirectoryPicker` in Chrome and Edge, and `<input webkitdirectory>` plus drag-and-drop in Firefox and Safari. `navigator.deviceMemory` exists only in Chromium, so Firefox and Safari get the default outline budget. `PerformanceObserver` `longtask` is Chromium-only, so Firefox and Safari rely on the frame-time monitor. WebGL2 is available in all four | Agreed with the client 2026-12-18. Real Safari can only be tested on a Mac, so R4 needs one: the client has one the team can use (2026-12-21) |
| Licence check | The repo is **GPL v2 or later** (confirmed 2026-12-18). Prefer MIT, BSD or ISC dependencies. Apache-2.0 is allowed, but a release that bundles it is distributed under GPL v3 terms, so record it. Not allowed: anything GPL-incompatible (non-commercial, proprietary, SSPL). CI runs a licence report for npm and pip dependencies and fails on a licence not on the allow-list; bundled licences are listed in `web/THIRD_PARTY_LICENSES.md`. *Updated 2026-12-21 (F3, A):* the allow-list is in `web/tools/licence_policy.toml` with per-package exceptions and reasons (Zlib and CC0-1.0 for numpy, MIT-CMU for pillow, BlueOak-1.0.0 for two development tools), accepted by the project owner on 2026-12-21. *Added 2026-12-23 (P1 executables, C; for A and the project owner to accept):* the one-file executables are built with **PyInstaller**, which is GPL-2.0-or-later with an exception for the bootloader embedded in each executable. That is the repository's own licence, so it fits. Two policy entries for PyInstaller and `pyinstaller-hooks-contrib` record it. But PyInstaller's run-time hooks, also embedded, are **Apache-2.0**, so by the rule above each executable is distributed under GPL v3 terms. The executables also **redistribute** numpy, h5py (with the HDF5 library), SciPy and their native libraries, including the GCC Fortran runtime (GPL-3.0-or-later WITH GCC-exception-3.1, which allows this). So the policy's SciPy note "we do not redistribute SciPy" stops being true at P5. Before P5's first release, `web/THIRD_PARTY_LICENSES.md` needs the bundled packages' licence texts, shipped beside the executables | Architecture risk "Licence" |
| Pages deployment | Pages serves **only the app** (HTML, JavaScript, CSS); datasets are opened from the user's disk and are never uploaded (local data only, 2026-12-21). It also gives the HTTPS that `showDirectoryPicker` needs. One GitHub Actions workflow builds the existing Jekyll docs (`docs/`) **and** the viewer into one Pages artifact, with the viewer at `/ShapeSpaceExplorer/viewer/`. Until production it runs **only in the fork**, publishing to `laura190.github.io/ShapeSpaceExplorer/` (the workflow overrides Jekyll's `url`, which points at `cmcb-warwick.github.io`). The upstream site is untouched until P6 | A repo has one Pages site, and `docs/` already uses it (`docs/_config.yml`, baseurl `/ShapeSpaceExplorer`). The base path is the same in fork and upstream, so moving to production changes no viewer code |
| Repositories | Develop in `Laura190/ShapeSpaceExplorer` (feature branches, PRs to the fork's `master`). `cmcb-warwick/ShapeSpaceExplorer` is canonical and gets the viewer in one upstream PR at release (P6). Keep the fork's `master` rebased on upstream so that PR stays clean | Agreed 2026-12-18 |
| Data in git | Never. Add `*.mat` and `bundles/` to `.gitignore`; CI fails any committed file over 5 MB except the fixture | Architecture D12 |

## 4. Team and roles

Assumed team; adjust the calendar if it differs.

| Role | Who | Load | Owns |
|---|---|---|---|
| Tech lead / front-end | **A** | 1.0 FTE | Architecture, data layer, engine, Explorer view, reviews, spike decisions |
| Front-end developer | **B** | 1.0 FTE | Slicer, Track Viewer, features, robustness layer, end-to-end tests |
| Data / Python developer | **C** | 0.5 FTE | Converter, fixtures, packaging (hosting set-up deferred to Phase 2b) |
| MATLAB reference runs | **S** (the client) | about 1-2 days total | Runs the golden-output script on Experiment 1 (and a few Experiment 3 cases) and returns the output file. A supports by call |
| Scientist / client | **S** | about 1 hour a week, plus acceptance | Answers data questions, checks results visually, signs off |

Working rules: all work happens in the fork `Laura190/ShapeSpaceExplorer`, on feature branches with a PR to the fork's `master`; nothing goes to `cmcb-warwick` before P6. One reviewer per PR, and CI must be green. The format spec (`web/schema/BUNDLE_FORMAT.md`) changes only by a PR that bumps its version. Decisions taken in tickets go back into the architecture plan as a D-entry.

## 5. Bundle format v1 (the contract both halves code against)

Ticket F4 writes this out in full as `web/schema/BUNDLE_FORMAT.md` plus a JSON Schema for the manifest. The essentials are pinned here so the converter and viewer work can start in parallel.

*Added 2026-12-21 (Claude, Opus 5.5, as C):* **a full draft is in `web/schema/BUNDLE_FORMAT.md`**, with schemas for the manifest, `tracks/index.json` and `groups.json`, awaiting A's review. Once merged, the spec wins wherever it differs from this sketch. The main differences: the track id is the entry (with `cells` lists and an optional `piece` column), the feature list moves into the manifest, each track's raw record has a byte offset, `groups.json` is an object with a `groups` list, and every file entry carries `dtype`, `shape`, `bytes` and `sha256`. Ten choices for A to confirm are listed at the end of the spec.

- All binary files are **little-endian**, with no headers. Dtype and length are given in the manifest.
- **Shape index** `i` (0-based) is the shape's position in `CellShapeData`, which is the same order as `BigCellArray` and `Morphframe` (architecture 2.2). Every per-shape array uses this order. Chunks reorder shapes physically but always carry the shape index.

```
<bundle>/
  manifest.json            format "sse-bundle", version 1, dataset id, title, source DOI, licence,
                           counts, converter version and options, a layer list with files, dtypes,
                           byte sizes and sha256
  points/score.f64         N x 5  diffusion coordinates (row-major)
  points/stack.u16         N      stack label as in the files
  points/track.u32         N      track id (from cell_indices)
  points/frame.u16         N      frame index within the track (0-based)
  points/chunk.u16         N      chunk id holding this shape's outline
  points/slot.u16          N      position within that chunk
  shapes/chunk-0000.f32    K x 512 x 2  outlines (re, im interleaved), Hilbert order over score x,y
  shapes/chunk-0000.idx.u32 K     shape index of each slot
  tracks/index.json        [{track, stack, cell, first_shape, n_frames}]
  tracks/raw-0000.bin      raw contours for a block of about 100 tracks: per frame, u16 point count
                           then i16 x,y pairs; plus a centre of mass per frame (f32 x,y)
  features/index.json      [{name, unit, dtype, min, max}]
  features/<name>.f32      N      one scalar region property per file
  groups.json              [{name, stacks: [..], colour}]   (optional)
```

- *Added 2026-12-21 (C), for F4 to settle:* the client's answers change this sketch. A track is a whole `BigCellDataStruct` entry, so `points/track` becomes the entry index, `cell_indices` moves to an optional `points/piece.u32`, `tracks/index.json` gets `cells: [int]` instead of `cell`, and the manifest gets an optional `calibration` (µm per pixel, minutes per frame). Features stay in pixel units with a unit kind each. See `web/schema/SOURCE_FIELDS.md`.
- Default chunk size is 1,024 shapes (4 MB at Float32). The spike tunes it from 512 to 2,048.
- The sha256 values in the manifest serve integrity checks (and, later, cache-busting). *Changed 2026-12-21:* hosting is deferred to Phase 2b. The revision rule stays in the spec, so a hosted layout (`<dataset>/<revision>/`, `Cache-Control: immutable`) will need no format change.
- The centre of mass is computed in the converter by rasterising the polygon (scikit-image `polygon`, or our own scanline fill matching `poly2mask`), then golden-tested against MATLAB.

## 6. Work breakdown

Estimates are in developer-days (d) and do not include contingency. "Done when" is the acceptance test for the ticket.

### M0. Foundations (week 1)

| ID | Ticket | Owner | Est. | Depends on | Done when |
|---|---|---|---|---|---|
| F1 | Toolchain: Node 24 LTS, Python 3.12 (via `uv`), a venv with `h5py`, `scipy`, `numpy`, `scikit-image`; documented in `web/README.md` | C | 0.5 | | Fresh clone to running tests by following the README |
| F2 | Scaffold `web/converter` (pyproject, ruff, pytest) and `web/viewer` (Vite, TS strict, ESLint (*to be replaced by oxlint in week 5, §9.1*), Vitest, Playwright) | A | 1 | F1 | `npm test` and `pytest` run, with placeholder tests |
| F3 | CI on GitHub Actions: lint and test both halves, the large-file guard and the dependency licence report (allow-list in section 3); no real data in CI. *Follow-up 2026-12-22 (§7.3, items 4 and 5):* keep the pinned actions updated (Dependabot), and decide the Python versions tested | A | 1.5 | F2 | Red/green shown on a PR; a test dependency with a disallowed licence fails the build |
| F4 | Bundle format v1 spec and manifest JSON Schema (section 5 in full) | A + C | 1.5 | | Reviewed and merged; versioned |
| F5 | MATLAB golden-output script `web/validation/matlab/export_golden.m`. On Experiment 1 it writes: 5 fixed index sets with their medoid reference and mean; slicer 5×5 bounds, bin membership and normalised averages (x and y), and the 25 grid-square averages; group counts (expect 5,009 / 2,836) with each group's medoid reference and mean; centre of mass for 3 tracks; FFT fields for 10 shapes, stored and recomputed. It reads `CellShapeData_med.mat` (falling back to `_slim`) and `BigCellDataStruct.mat` (*updated 2026-12-21 by Claude as A*). Because the **client runs it**, it must be one call (`export_golden('<analysis folder>', '<out file>')`) with a one-page run guide. It checks for the toolboxes it needs up front (Statistics for `pca`, Image Processing for `poly2mask`), records the MATLAB version and toolbox list in the output, and runs in under 30 minutes | A writes, S runs | 2 + S | | `golden_exp1.json` is in the team's data folder `/home/camdu/Documents/sse_example_data/``golden/` on the development machine (not git), with its sha256 recorded next to it |
| F6 | Fixture bundle: a 200-shape subset of Experiment 1 (CC BY 4.0, attributed) committed under `web/fixtures/`, plus a synthetic generator for edge cases. *Added 2026-12-22 (§7.3, item 3):* a CI contract test, converter output read by the viewer's reader, so a format change on either side fails CI. *Done 2026-12-23 (C), except Playwright (follow-up):* the fixture is `web/fixtures/exp1-subset/`, **18 whole tracks, 132 shapes** (914 KB), not 200 shapes. Every shape must be in a track record, and 200 shapes with their raw contours would be about 1.4 MB. It is written with the converter's new `convert --subset-tracks`. The synthetic edge-case bundles are the converter's `conftest.py` folders, converted in CI's `contract` job (no separate generator). Vitest reads the fixture; no Playwright test uses it yet, so "used by Playwright" moves to a follow-up ticket (A's review): issue #65, opened 2026-12-23. After A's review the contract test also checks values and layout against `<bundle>.expected.json`, read from the source files | C | 1 | C3 | Smaller than 1 MB; used by Vitest and Playwright; the contract test runs on every PR |

### M1. Spike / Phase 0 (weeks 1-3); ends in a go/no-go review

| ID | Ticket | Owner | Est. | Depends on | Done when |
|---|---|---|---|---|---|
| C1 | Readers: `h5py` for v7.3 files (dereferencing `point.SCORE` and `point.coords_comp`), `scipy.io.loadmat` for MATLAB 5 files, format autodetected per file | C | 2 | F1 | Reads all four files of both experiments; peak RAM under 2 GB on Experiment 3 |
| C2 | Model build: shape → stack, track and frame mapping (architecture 2.1-2.2); drop placeholder entries; assert contour equality across files; check `_med` against `_slim` | C | 2 | C1 | Logs 17 dropped empty entries (Experiment 1) and 6 (Experiment 3; changed from 0 on 2026-12-21, as these entries have a stack number but no frames); group counts 5,009 / 2,836 |
| C3 | Writer for every layer in section 5, including Hilbert chunking, raw track contours plus centre of mass, scalar features and the manifest with hashes | C | 3 | C2, F4 | Output validates against the schema; round-trip test on the fixture |
| C4 | Size and time report for Experiments 1 and 3 | C | 1 | C3 | Table of bytes per layer and conversion time, fed back into architecture 2.3 |
| V1 | Viewer skeleton: load manifest and points from a bundle folder on disk (a minimal folder picker; L1's module replaces it in E1); WebGL scatter of 37,818 points; bake-off of regl-scatterplot against deck.gl (lasso, pan/zoom, recolouring, frame rate on an integrated GPU) | A | 4 | F2, C3 | Bake-off note with measured frame rates; library chosen |

| H1 | **App deployment** (*rescoped 2026-12-21: local data only; the R2 bucket and the Zenodo test move to Phase 2b*): Pages enabled on the fork (source: GitHub Actions) and the skeleton deployed to `laura190.github.io/ShapeSpaceExplorer/viewer/` next to the Jekyll docs. *Added 2026-12-22 (§7.3, item 2):* CI builds the Jekyll docs site (`docs/`) on every PR, in place before H1 merges | A | 1 | V1 | The deployed app opens the Experiment 3 bundle from a local folder in Chrome, and DevTools shows no request carrying bundle data; the Jekyll docs site still builds |
| L1 | Local-folder proof: `showDirectoryPicker` in Chrome and Edge; `webkitdirectory` plus drag-and-drop in Firefox and Safari; lazy `File.slice` reads | B | 1.5 | F2 (V1 for the final check) | Experiment 3 bundle opened from disk in all four browsers (Chrome, Edge, Firefox, Safari), with no network requests (checked in DevTools). *Changed 2026-12-21 (Q10):* Safari is covered by WebKit in Playwright for now; real Safari is checked in R4 |
| X0 | **Spike review** (half a day, whole team and S). *Outcome 2026-12-23 (Claude, Opus 5.5, `claude-opus-5-5`, as technical lead):* the client agreed decisions 1 and 3-6 (regl-scatterplot; chunk size 1,024; Float32; the §7.2 gate; exact medoid to about 40,000 shapes). Decision 2 (integrated graphics) ~~waits for the client's laptop check~~ **settled with no change** after the client's laptop check and its drawing-settings follow-up (#76, #77; `briefs/week-04/A-engineering-log.md`). Decision 7: **go** (2026-12-23), after the engine explainer `briefs/week-04/S-averaging-engine.md`. See `briefs/week-03/X0-decisions.md`. **Done:** #16 closed, M1 closed | All | 0.5 | all of M1 | Decisions recorded: scatter library, chunk size, Int16 or not, go/no-go (the browser version window was settled by the client on 2026-12-21) |

### M2. Engine (weeks 3-5)

**Signed off by the client on 2026-12-24 (day 4 of week 5), with nothing to fix; M2 is closed.** *Recorded by Claude (Opus 5.5, `claude-opus-5-5`) as technical lead.* The client was shown `briefs/week-05/M2-sign-off.md`: all 36 Experiment 1 checks against MATLAB R2024a pass with nothing skipped (largest average difference 5.1e-8 against the 1e-5 gate), one average shown beside MATLAB's, and Experiment 3's all-shape average in 0.82 s with bounded memory. Still to check, as planned: tracks (U4), real Safari, a 4 GB machine and Firefox/Safari timings (R4), and the sampled-average size (R1). Week 6 starts U2 as planned.

| ID | Ticket | Owner | Est. | Depends on | Done when |
|---|---|---|---|---|---|
| E1 | `DataSource` interface with `LocalDirSource` (both folder-opening paths from L1) and a Node `FsSource` for the validation harness; `AbortSignal` throughout. The interface stays general, so an `HttpSource` can be added in Phase 2b without changing the views | A | 1 | L1 | Same test suite passes on both sources |
| E2 | Outline cache: LRU by bytes, configurable budget, deduplication of in-flight requests, cancellation; *display* cache only (G4). *Updated 2026-12-23 by Claude (Opus 5.5, `claude-opus-5-5`) as B:* moved from A to B in week 3 (brief B week 3); reads single slots or whole chunks per chunk (X0 decision 3), switching at 32 needed outlines per 1,024-shape chunk; `web/viewer/src/data/outline-cache.ts` | B | 2 | E1 | Unit tests for eviction order, budget and cancellation |
| E3 | Worker pool: `hardwareConcurrency − 1` workers (cap 8), transferable buffers, progress events, cancel; *added 2026-12-22 by Claude (Opus 5.5, `claude-opus-5-5`) as B, project owner's decision:* warm spare workers, one per slot, to replace cancelled or crashed ones at once; a worker that cannot start stops the pool | B | 2 | F2 | Cancelling a running job frees its workers within 100 ms. *Defined 2026-12-22 (project owner):* every cancelled job rejects within 100 ms, and the median of five measurements of "replacement workers finish a new job" is under 100 ms, in each engine (measurements in B's week-2 engineering log, `briefs/week-02/B-engineering-log.md`, PR #32). *Added 2026-12-22 by Claude (Opus 5.5, `claude-opus-5-5`) as B, week 3:* also measured for a second cancel while the spares reload, and for a pool of 8 forced by size; spares now start only once every slot's worker is ready, and a ready spare is used first. The pool-of-8 target is checked only on machines with 9 or more logical processors, where the app would really run 8 (project owner, 2026-12-23) (`briefs/week-03/B-engineering-log.md`). *Added 2026-12-23 by Claude (Opus 5.5, `claude-opus-5-5`) as B, after A's review of PR #43:* **cancels on one pool must be at least 100 ms apart** (project owner, 2026-12-23): E5 and U3 coalesce restarts (from slicer drags and selection changes) to keep to this, because with no gap Chromium's second cancel missed 100 ms in 4 of 10 runs on 4 cores. Timing tests run one at a time in CI with no retries. Below 9 logical processors the pool of 8 is checked on its median rejection only; its freed target is **unverified** until someone runs it with 9 or more. A ready spare that crashes is replaced. |
| E4 | BAM and `shapemean` port with an exact MATLAB-semantics checklist: 1-based `R` turned into a cyclic shift, `atan2`, `max` picking the first index on ties, `flipud`, `ifft` scaling. Our own FFT | A | 3 | F2 | Matches the numpy reference to 1e-12 (Float64 input) and golden F5 within the tolerance in 7.2 |
| E5 | Streaming reducer: given a reference and an index set, stream the needed chunks through workers into one or many accumulators (all slices in one pass), dropping chunks after use; exact and fixed-seed sampled modes *Added 2026-12-23 by Claude (Opus 5.5, `claude-opus-5-5`) as A, from E3's follow-up (#43):* cancels on one worker pool must be at least 100 ms apart (the project owner's rule; a second cancel within 100 ms can take up to 150 ms to free its worker). The reducer coalesces restarts: while a job is being cancelled, a newer request replaces any queued one, and only the latest runs. *Sampling rule, added 2026-12-23 by Claude (Opus 5.5, `claude-opus-5-5`) as A (week 5):* with `sample: { max, seed }`, a set of more than `max` shapes is averaged over a sample of exactly `max` of them; smaller sets stay exact. The sample is drawn by a partial Fisher–Yates shuffle of the set's **positions** (so a shape selected twice can be drawn twice), driven by **Mulberry32** from the seed (default **1**), and put back in selection order before the chunks are planned, so it does not depend on the pool. The result records `sampled: { of, generator: 'mulberry32', seed }` for the "approximate (N of M)" label. R1 chooses `max` (architecture 3.5: 10,000 for an average, 2,000 per slice). Measured against exact averages: about 2.4e-3 at 10,000 of Experiment 3's 37,818 shapes, 7e-3 at 2,000 and 1.5e-2 at 500, all outside the §7.2 gate, so a sampled average is always labelled approximate. A random sample still reads most chunks (2,000 of Experiment 3's shapes read 143 of 148 MiB), so sampling saves alignment time, not reads | A | 2 | E2, E3, E4 | Exact all-shape average on Experiment 3 with flat memory (heap profile attached to the PR) |
| E6 | Reference and display rules: medoid (Float64, first minimum on ties, in a worker with progress), slicer axis-distance rule, slicer display normalisation (PCA, sign, 45°, scale). *Added 2026-12-23 by Claude (Opus 5.5, `claude-opus-5-5`) as B:* in `web/viewer/src/engine/` until A's E1 settles where engine code lives; the medoid computes each distance once yet gives MATLAB's sums bit for bit; measured in a worker at 5,000 / 20,000 / 37,818 shapes: about 0.06-0.1 / 0.8-0.9 / 2.8-3.1 s in all three engines (`briefs/week-03/B-engineering-log.md`) | B | 2 | E3 | Golden F5 references are picked identically |
| E7 | Validation harness `npm run validate -- --bundle <dir> --golden <json>`: runs every golden case through the real engine with `FsSource` and prints per-case maximum error *Added 2026-12-23 by Claude (Opus 5.5, `claude-opus-5-5`) as A, from the review of #44:* compare the final display stages (`afterSign`, `normalised`, `display`) strictly. Compare the intermediate ones (`signTerm`, `theta`, `afterRotation`) up to the PCA sign flip: near a 45° axis, closed-form PCA and MATLAB's SVD can choose opposite signs, which shifts θ by π, and the sign step cancels it. *Added 2026-12-23 by Claude (Opus 5.5, `claude-opus-5-5`) as B (brief B week 4):* the scaffold is B's, in `web/viewer/src/validate/` (`cases.ts` computes; `cli.node.ts` reads a bundle through `FsSource`, or the committed fixture with `--fixture`; `scripts/validate.mjs` loads the TypeScript with Vite's `runnerImport`, so no new package). It runs the E6 cases (bins, references, display stages) and the U6 group counts, with the client's `4_Table_Group_Histograms.csv` when given (`--group-csv`); exit 0 all pass, 1 a case failed, 2 bad inputs. CI runs it on the fixture. A adds the E4 averages in week 5, where `cases.ts` marks the place. *Added 2026-12-23 by Claude (Opus 5.5, `claude-opus-5-5`) as B (brief B week 5):* the slicer strip and square means are in `validate/averages.ts`: E5's reducer through a pool of in-process workers (`workers/in-process-worker.ts`), against the golden `mean` within §7.2's gate, then the display stages run on that mean against `normalised` and `display` (end to end). Averaging goes through an `Averager` (sets in, means out) that A's index-set and group cases use too. On `bundles/exp1` all 5 + 5 strips and 25 squares pass, worst 5.1e-8 (square (2,1)). CI checks the strips and squares of 64 shapes or fewer (y1 and 9 squares), whose outlines are in `fixtures/golden-exp1/slicer_outlines.f32`; the rest are skipped by name. | A | 2 | E1, E4-E6, F5 | Experiment 1 passes; the report is attached to the M2 sign-off |

### M3. Views (weeks 5-9)

| ID | Ticket | Owner | Est. | Depends on | Done when |
|---|---|---|---|---|---|
| U1 | App shell: open a bundle folder (picker or drag-and-drop; in Chrome and Edge, offer recently opened folders again, which needs the user's permission each session), a clear message if the folder is not a bundle, tabs, shared store (selection, filters, groups, colour-by), view state in the URL hash (view settings only, never data). *Changed 2026-12-23 by Claude (Opus 5.5, `claude-opus-5-5`) as technical lead:* moved from A to B for week 5 (§9.1); A reviews B's store design note first, because U2-U5 build on it. B's Playwright test of the fixture bundle also closes #65 | ~~A~~ B | 3 | E1 | Reopening the same bundle with a saved URL restores the same view; switching tabs keeps the selection |
| U2 | **Explorer** (InteractiveShapeSlicer): scatter, lasso and brush, average-shape panel with its reference shape, overlay of selected outlines (capped at 1,000 drawn), SVG/PNG export, CSV export of selected shape indices, stacks and tracks | A | 4 | U1, E5, E6 | S checks against MATLAB on 3 selections; E7 covers the numbers |
| U3 | **Space Slicer**: x and y slice counts, bound lines, per-slice average strips (blue x, green y, as in MATLAB), grid-square counts and histograms, group colouring with legend and "no group", CSVs matching MATLAB `Square_Histograms` (all shapes) and `Group_Histograms` (per group; `SpaceSlicer.m:92`, `:149`) *Added 2026-12-23 by Claude (Opus 5.5, `claude-opus-5-5`) as A, from E3's follow-up (#43):* slicer drags and slice-count changes must not cancel jobs more often than every 100 ms (the pool rule; see E5). Coalesce them, for example by sending at most one request per animation frame and keeping only the latest. | B | 6 | U1, E5, E6, U6 | 5×5 on Experiment 1 matches golden bins and averages; both CSVs diff clean against MATLAB output |
| U4 | **Cell Track Viewer**: pick a track by stack and cell; scatter with the track path and current frame; raw contours with the centre-of-mass path; slider, play/pause and arrow-key stepping | B | 4 | U1, C3 | Same 3 tracks as F5 match golden centres of mass; S confirms the behaviour |
| U5 | Feature colouring: colour by any scalar feature, legend, quantile clamp, missing-value colour; fetches one column on demand. *Client's priorities (2026-12-21), tested first:* `Dist_ratio` ("min/max ratio": `Dist_min / Dist_max`, `Morph_Props.m:30`), Solidity, Eccentricity, Orientation. Orientation is an axis angle from -90° to 90°, where both ends mean the same direction, so it needs a cyclic colour map. *Added 2026-12-24 by Claude (Opus 5.5, `claude-opus-5-5`) as technical lead (week-5 review):* C makes the reference in week 6: the four features for about 50 Experiment 3 shapes, read straight from the `.mat` files rather than through the converter, in `web/fixtures/u5-features/` (brief C week 6); A tests against it in week 7 | A | 2 | U2 | All Morphframe scalars selectable on Experiment 3; the four priority features checked against MATLAB's values |
| U6 | Groups: read `groups.json`; in-app editor (name plus stack ranges such as `1-45`); Experiment 1 defaults; saved in `localStorage`; JSON export/import. *Added 2026-12-24 by Claude (Opus 5.5, `claude-opus-5-5`) as technical lead (week-5 review):* **done**: the data layer in week 4 (#68; the client's group CSV matched byte for byte), the editor and legend in week 5 (#87, #88; colours as MATLAB's `flipud(jet(n))`, checked against the client's figure) | B | 2 | U1 | The group shape counts match F5 |

### M4. Robustness (weeks 8-10)

| ID | Ticket | Owner | Est. | Depends on | Done when |
|---|---|---|---|---|---|
| R1 | Limits and warnings (architecture 3.5, revised by G4; local data only): a dialog stating the memory MB a request needs and its projected time, a fixed-seed sampling option, "approximate (N of M)" labels | B | 2 | E5, U2 | Selecting all of Experiment 3 on the 4 GB-RAM machine shows correct memory and time figures, and outline memory stays within the budget |
| R2 | Status strip, frame-time monitor, `longtask` observer, capability check on load, `webglcontextlost` recovery | A | 2 | U1 | Forced context loss recovers without a reload |
| R3 | Error paths: a file that can no longer be read (moved, deleted, or permission lost after a reload), wrong bundle version, missing optional layers (tab disabled with a reason), a corrupt chunk caught by sha256 | A | 1.5 | E1 | Each path has a Playwright test using the fixture |
| R4 | Device and browser matrix: Chrome, Edge, Firefox and Safari (real Safari on a Mac, not only WebKit in Playwright), on one integrated-GPU laptop and one 4 GB-RAM machine; tune thresholds; write the documented minimum spec | B | 3 | U2-U5 | Minimum spec published in the user guide |
| R5 | Accessibility basics: keyboard operation of tabs, sliders and dialogs; colour-blind-safe group palette option | B | 1 | U3, U4 | axe-core shows no critical issues |

### M5. Release 1 (weeks 10-12)

| ID | Ticket | Owner | Est. | Depends on | Done when |
|---|---|---|---|---|---|
| P1 | Converter packaging: `pipx install` from the repo; one-file executables for Windows, macOS and Linux built by Actions; CLI `sse-convert <analysis-folder> <out-dir> [--groups groups.yaml]`. *Added 2026-12-22 (§7.3, item 1):* converter tests run in CI on Windows and macOS as well as Linux, well before packaging. *Groundwork done 2026-12-23 (C, week 4):* the command is `sse-convert convert <analysis-folder> <out-dir>`. Groups come from the user's own MATLAB `groups.mat` (`--groups-mat`) or from `--group NAME=RANGES`, so no `groups.yaml` is needed. `pipx install` from the repository works on Linux; CI installs it with pipx on all three systems and runs the installed command. Wrong folders, permissions, a full disk and Ctrl-C give one plain line. A first outline of the guide is in `web/converter/docs/guide-outline.md`. Open for P1: ~~versioning (`pipx install --force` does not reinstall the same version)~~, and pipx 1.22 refusing a group-writable `~/.local` on directory-managed Linux machines (in the guide outline). *Versioning settled 2026-12-23 (C, week 5):* one version in `sse_convert/__init__.py`, raised by hand on every change users install. CI fails a pull request that changes the converter without raising it. `--version` and the manifest (`converter.commit`) name the git commit when it is known. Reasons, and why not setuptools-scm: `web/converter/docs/versioning.md`. *Executables started 2026-12-23 (C, week 5):* `.github/workflows/executables.yml` builds them with PyInstaller on `ubuntu-22.04`, `windows-latest` and `macos-latest` (arm64), on pull requests that touch the converter and on a manual trigger. It smoke-tests the built file, and uploads it as a workflow artifact. It is not a required check. Linux: 72.7 MB, and Experiment 1's bundle is byte-identical to the pipx install's. Sizes and times for each system are in C's week-5 log; the licence notes are in §3 | C | 2 | C3 | A non-developer converts Experiment 1 on Windows following only the guide |
| P2 | ~~Publish bundles to a production bucket~~ **Removed 2026-12-21:** hosting is deferred to Phase 2b (§10.3) | | 0 | | |
| P3 | User guide pages in the Jekyll docs (convert your own data, open a bundle folder, which browser to use for large bundles, limits) and the published format spec. *Added 2026-12-24 by Claude (Opus 5.5, `claude-opus-5-5`) as technical lead (week-5 review):* C drafts the converter pages in week 6, from `web/converter/docs/guide-outline.md`, because the client follows only these pages for P1's Windows run in week 9. They are finished with the rest of P3 in weeks 10-11 | A + C | 2 | R4 | Reviewed by S |
| P4 | **Experiment 3 acceptance and client UAT**, plus a bug-fix buffer | All | 5 | everything | Section 8 checklist all green; S signs off |
| P5 | Tag `viewer-v1.0.0` in the fork, changelog, update architecture plan status | A | 0.5 | P4 | Tag pushed |
| P6 | **Upstream to `cmcb-warwick`**: rebase the fork's `master` on upstream; open one PR with the viewer, converter and Pages workflow; after merge, switch the upstream repo's Pages source to GitHub Actions; check that the docs site at `cmcb-warwick.github.io/ShapeSpaceExplorer/` still builds and that `/viewer/` loads; point the user guide at the upstream URL | A | 1 | P5, upstream maintainers' review | The viewer runs from the upstream site and the docs site is unchanged |

**Totals:** M0 7.5 d, M1 15 d, M2 14 d, M3 21 d, M4 9.5 d, M5 10.5 d: **77.5 d**, about **93 d** with 20% contingency. (Before the local-only decision on 2026-12-21: 80 d, about 96 d.)

## 7. Testing and validation

### 7.1 Test layers

| Layer | Tool | Runs | Covers |
|---|---|---|---|
| Converter unit tests | pytest on synthetic `.mat` files (MATLAB 5 written by scipy; HDF5 shaped like v7.3 written by h5py) | Every PR | Readers, mapping rules, placeholder dropping, writer round trip |
| Engine unit tests | Vitest | Every PR | FFT against numpy vectors, BAM, reference rules, bin edges, LRU, sampling seed |
| End-to-end | Playwright on the fixture bundle (Chromium, Firefox and WebKit in CI; Edge is Chromium, real Safari is checked manually in R4) | Every PR | Load, lasso, average, slicer, track viewer, local-folder fallback, error paths |
| Golden validation | E7 harness against `golden_exp1.json` | On demand and before each milestone sign-off (data is not in CI) | Numerical agreement with MATLAB |
| Scale and performance | Scripted Experiment 3 run, recording load time, frame rate and average time | Weekly from M3 | Regressions; feeds R4 |

### 7.2 Fidelity tolerance

Outlines are stored as Float32 while MATLAB averages in double precision. The gate is: **for each golden average, max pointwise |web − MATLAB| ≤ 1e-5 × max|MATLAB shape|**, and **reference shapes and bin memberships identical**. If Int16 outlines are adopted (X0), the gate is re-agreed with S using overlays of the shapes, not only numbers.

### 7.3 CI gaps (review of F3, 2026-12-22)

*Added 2026-12-22 by Claude (Opus 5.5, `claude-opus-5-5`) as developer C.* CI (`.github/workflows/ci.yml`, F3) still fits what is built: every run on 21-22 December passed, each job takes under a minute, actions are pinned to commits and the workflow can only read the repository. It does not yet cover what later tickets need. Nothing is changed yet; each item has an owner and a deadline.

| # | Gap | Why it matters | Owner | Needed by |
|---|---|---|---|---|
| 1 | **The converter is tested on Linux only** (`ubuntu-24.04`) | Release 1 is local-only, so users run the converter on their own computers; P1's "done when" is a non-developer converting on Windows. The writer swaps the finished bundle into place by renaming folders, which behaves differently on Windows (a folder with an open file cannot be renamed). The README's Windows and macOS steps have never been run | C (A reviews) | Before P1 starts (week 5); earlier is cheap: a few minutes per run. *Started 2026-12-23 (C), PR #54:* the converter's test job runs on `windows-latest` and `macos-latest` too, with lint and the tools tests on Linux only. Ubuntu and Windows passed on GitHub on the first run; macOS waited for a runner at first and then passed on #54 (*updated 2026-12-23, C*). macOS was later taken out of the required checks: it still runs on every PR, and its result is read before a converter PR is called ready. The folder swap retries a refused rename or delete, and fails with a message saying what to close. After A's review:
  - a `<out>.old` with no `<out>` (the only copy, after a crash mid-swap) is restored, never deleted;
  - folders are deleted through an `<out>.trash-*` rename, so an interrupted delete never leaves a damaged `.old` or `.tmp`;
  - the rollback rename is retried and explained;
  - a real Windows lock test runs on the Windows job.

  Required checks: `master` keeps "Converter and tools (Python)" until #54 is retargeted to `master`; then the owner swaps in the three per-OS names and the contract check (`A-repository-settings.md`). The README's Windows and macOS steps are still not run by hand |
| 2 | **The Jekyll docs site (`docs/`) is not built in CI** | H1 switches Pages to deploy from Actions next to the docs, and its "done when" says the docs must still build. §9.3 says to build both in one workflow | A | Before H1 merges (week 3) |
| 3 | **No contract test between the converter and the viewer** | Each side tests the format on its own; the agreement was checked by hand on 2026-12-22 (C ran A's generator output through `sse-convert check`; A checked C's real bundles in JavaScript). A CI job that converts the synthetic analysis folder and opens the result with L1's reader fails on a format change on either side | C (F6) | With F6 (week 3). *Done 2026-12-23, A to review:* CI job `contract` converts the three synthetic format mixes, and `web/viewer/src/data/contract.test.ts` opens them and the committed fixture with B's `folderFromFileList` and V1's `parseManifest`/`readPoints`, checking schemas, sizes and every sha256. Three deliberately broken bundles (format version, one byte, a dtype) each failed it |
| 4 | **Pinned actions have no update mechanism** | Pinning to commits is right for security, but without Dependabot (or a scheduled check) security fixes in the actions do not arrive unless someone updates them by hand | A (F3) | Week 3 |
| 5 | Only Python 3.12 is tested, while `pyproject.toml` accepts any later version | A user with Python 3.13 or later installs an untested combination. Either add the newest version the pinned packages support to the matrix, or cap `requires-python` | A with C | Before P1. *Done 2026-12-23 (C), both:* a fourth `python` job, "Converter and tools (Python 3.14, ubuntu-24.04)", runs the converter and tools tests on 3.14 (all 197 passed locally on 3.14 first). 3.14 is the newest Python with wheels for every pinned package on all three systems; h5py 3.16.0 has none for 3.15, so `requires-python` is now `>=3.12,<3.15`, and pip on 3.15 says which Python is needed instead of failing to compile h5py. Lift the cap and add 3.15 once h5py ships its wheels. The three existing check names are unchanged. *Merged 2026-12-23 (#70); the project owner added "Converter and tools (Python 3.14, ubuntu-24.04)" to `master`'s required checks the same day.* |
| 6 | Real-data tests never run in CI (by design: §7.1, no data in CI) | The MATLAB golden comparison and the real-bundle checks are skipped silently in CI | C, for every converter PR | Now: converter PRs state "tests run on the development machine with data" |

CI also runs on brief-only PRs (about a minute, no cost on a public repository): left as it is.

## 8. Release 1 acceptance checklist

Each line traces to a client decision in architecture §0.

- [ ] Experiment 3 (37,818 shapes) opens from a local folder, from the app deployed on Pages; the point table loads whole (R1).
- [ ] Lasso and brush selection with an average shape; exact over all selected shapes, with a warning when the projected time is long (G4).
- [ ] Space Slicer with configurable slices, per-slice averages, square histograms and group colouring; matches MATLAB on Experiment 1.
- [ ] Cell Track Viewer with a time slider, shape-space path and raw contours; Experiment 3 stack labels 1-114 shown as in the files.
- [ ] Colouring by any scalar shape feature.
- [ ] Outline memory never exceeds the configured budget (heap profile on Experiment 3) (R2); every warning names its unit (R3).
- [ ] No request carries bundle data off the machine (DevTools network log reviewed) (R4).
- [ ] Golden validation passes (7.2).
- [ ] Works in current desktop Chrome, Edge, Firefox and Safari, and on the documented minimum spec.
- [ ] A non-developer converts Experiment 1 with the packaged converter and opens it.

## 9. Schedule, dependencies and risks

### 9.1 Week plan (A, B full-time; C half-time)

| Week | A | B | C |
|---|---|---|---|
| 1 | F2, F3, F4, F5 | (joins week 2) | F1, F4, C1 |
| 2 | V1 | L1, E3 | C1, C2 |
| 3 | H1 (app deployment), **X0 review**, E1, E4 started | E3 follow-up, E6, E2 (started) | C4, F6 |
| 4 | X0, E4, E5 started (done) | E2, U6 data layer, E7 scaffold (done) | ~~C3 fixes~~ CI gap 5, `--groups-mat`, pipx groundwork (done) |
| 5 | ~~E4,~~ E5, E7 (index sets, groups, FFT fields) (**M2 sign-off**, day 4), lint to oxlint with TypeScript 7 (after E5; closes #56) | ~~U6~~ E7 (slicer strips and squares), **U1** (from A), U6 editor (stretch) | P1 started (versioning, executables) |
| 6 | ~~U1,~~ U2 | U6 editor (if not done), U3 | P1 |
| 7 | U2, U5 | U3 | (light) |
| 8 | U5, R2 | U3, U4 | (light) |
| 9 | R3, review | U4, R1 | P1 tested by a non-developer |
| 10 | Experiment 3 performance pass | R4, R5 | P3 (converter guide) |
| 11 | P3, P4 | P4 | P3, P4 |
| 12 | P4, P5, P6 (contingency) | P4 (contingency) | P4 |

*Changed 2026-12-23 by Claude (Opus 5.5, `claude-opus-5-5`) as technical lead (week-4 review):* week 4 did more than planned. A finished E4 and started E5; B did E2 plus the U6 data layer and the E7 scaffold. So in week 5 **U1 moves from A to B**, and B adds the E7 slicer averages. A keeps E5, E7's index-set, group and FFT cases, and the M2 sign-off. In week 6 A starts U2 on B's U1, and B builds U3. Briefs: `briefs/week-05/`.

*Changed 2026-12-23 by Claude (Opus 5.5, `claude-opus-5-5`) as technical lead:* A's week 5 also takes the move from ESLint + typescript-eslint to oxlint + `oxlint-tsgolint`, with TypeScript 7. The project owner decided it on 2026-12-23 (week 3), but the record stayed on an unmerged branch (`a-week3-docs`), so no brief carried it. It's done after E5, so that B isn't waiting, and Dependabot's #56 then closes. Reasons and the trial: `briefs/week-05/A-engineering-log.md`.

### 9.2 External dependencies (blocking questions)

| # | Question | Ask | Needed by | Blocks |
|---|---|---|---|---|
| Q1 | ~~Is frame order within a track chronological?~~ **Resolved 2026-12-18: yes.** Frames within a track are in time order, so array order is used directly. *Added 2026-12-21:* in order but not evenly spaced. Frames removed during inspection (`BadFrames`) leave gaps, and the start time point is not stored, so frame position is not time. The client agreed (question 7 in `briefs/week-01/C-client-questions.md`): the Track Viewer shows "frame 12 of 41", with no time axis | | | Nothing |
| Q2 | ~~Who runs `export_golden.m`?~~ **Resolved 2026-12-18: the client (S).** ~~Still open: the run date~~ **Done 2026-12-21:** the client ran script 1.0.0 the same day (R2024a, all cases `ok`); `golden_exp1.json` and its sha256 are in the data folder | | | Nothing |
| Q3 | ~~Who owns and pays for the hosting account (R2 or an institutional host)?~~ **Resolved 2026-12-21: the client.** **Deferred 2026-12-21:** Release 1 is local data only, so no account is needed; revisit in Phase 2b (§10.3) | | | Nothing in Release 1 |
| Q4 | ~~Which browsers?~~ **Resolved 2026-12-18:** Chrome, Edge, Firefox and Safari. **Resolved 2026-12-21:** current and previous major desktop versions; the client has a Mac the team can use for Safari testing | | | R4 books the Mac |
| Q5 | ~~Are some future datasets restricted?~~ **Resolved 2026-12-21:** some will be public, and some will stay on the user's own computer. Private data uses local mode (architecture D15), so no access control is needed | | | Nothing: D13's "revisit if" is not triggered |
| Q6 | ~~Which repo is canonical?~~ **Resolved 2026-12-18:** `cmcb-warwick/ShapeSpaceExplorer` is canonical; all web work is done in the fork `Laura190/ShapeSpaceExplorer` until production ready, then upstreamed (P6) | | | Nothing; P6 needs upstream maintainers' review time |
| Q7 | ~~GPL "v2 only" or "v2 or later"?~~ **Resolved 2026-12-18: v2 or later.** Apache-2.0 dependencies are allowed (section 3) | | | Nothing |
| Q8 | ~~Data questions from C1 (merged cells, Experiment 3 tracks, units, features, bad frames, empty tracks)~~ **Resolved 2026-12-21 by the client.** Merged `Cell_number` = one cell; the Track Viewer offers whole `BigCellDataStruct` entries; 0.322 µm/px, 5 min between frames, 1024 × 1024 px images (Experiments 1 and 3; may differ elsewhere); drop PerimeterOld; leave bad frames and empty tracks out. Details: `briefs/week-01/C-client-questions.md`, `web/schema/SOURCE_FIELDS.md` | | | F4 (track ids, calibration); U4 shows the frame position, not time (question 7, also resolved 2026-12-21) |
| Q9 | ~~Who creates the **temporary R2 bucket for H1** (week 3)?~~ **Resolved 2026-12-21: the client creates it.** What is needed (bucket, public `r2.dev` read, CORS, a bucket-only upload token shared securely) is in `briefs/week-01/A-message-client-storage-bucket.md`, sent by the project owner. **Withdrawn 2026-12-21:** Release 1 is local data only and H1 no longer needs a bucket. If the request was already sent, tell the client it is not needed for now | | | Nothing |
| Q10 | ~~**When can the team use the client's Mac?**~~ **Resolved 2026-12-21 (project owner):** no Mac access for now. L1 uses WebKit in Playwright for its Safari column; the real-Safari check stays in R4 (the client offered the Mac for around weeks 6-7, brief S). | | | L1 "Done when" changed; R4 books the Mac |
| Q11 | Can the client run the MATLAB **Space Slicer export once more** (Experiment 1, 5 × 5, with the siKif1C/siControl groups) and send every CSV in `Figures/SpaceSlicer/Slicer_5x_5y/`, plus the `groups.mat` used? U3's "Done when" diffs our CSVs against MATLAB's, and F5 does not produce them. *Corrected 2026-12-22 (A):* `4_Table_Square_Histograms.csv` has one column for all shapes (`SpaceSlicer.m:92`); with groups on, the per-group counts go to `4_Table_Group_Histograms.csv` (`:149`), so both are needed. Asking now avoids a late dependency (§9.3, first risk). *Added 2026-12-21 (A).* **Received 2026-12-22, but not usable yet:** both tables count only 928 of the 7,845 shapes. These are exactly the shapes below the midpoint of the `SCORE(:,2)` range; rows 4 and 5 are zero. The golden file and our Python port give all 7,845. Follow-up questions to the client, a re-run and `groups.mat` (not sent): `briefs/week-03/Q11-slicer-csv-check.md`. Until then U3 tests against `golden_exp1.json`. *Added 2026-12-22 by Claude (Opus 5.5, `claude-opus-5-5`) as technical lead.* **Resolved 2026-12-23:** there was an error in the client's version; they updated it and re-ran successfully. Both new CSVs match the golden counts in every cell (7,845 shapes; groups 5,009 and 2,836). They are U3's reference, in `sse_example_data/golden/slicer_exp1_5x5_received_2026-12-23/`. `groups.mat` received 2026-12-23: siKif1C = stacks 1-45 and siControl = 46-88, as assumed. The cause of the original 928-count result remains unverified. | S | ~~Week 6~~ Done | Nothing (U3 has its reference) |
| Q12 | To confirm with S at X0 or before M2: the fidelity gate in §7.2, and a sampled medoid labelled "approximate" beyond about 20,000 selected shapes (§9.3). Also put dates in the diary for **X0 (week 3)** and **M2 sign-off (week 5)**, which S attends. *Added 2026-12-21 (A).* **Answered 2026-12-23:** the client agreed the §7.2 gate, and an exact medoid up to about 40,000 shapes (raised from 20,000 after B's measurement), sampled "approximate" above. X0's go given 2026-12-23. ~~Still open: the M2 date in week 5~~ **Set 2026-12-23 (A, through the project owner):** M2 sign-off on **day 4 of week 5**, with the client. **Closed 2026-12-24:** the client signed M2 off, with nothing to fix | A with S | Week 3 | X0, E5, E7 |

### 9.3 Implementation risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Golden outputs come late (the client runs them around their own work) | Medium | Fidelity can't be signed off | Agree the run date with S in week 1; make F5 one call with a run guide and a toolbox check; send it on day 4; meanwhile validate against a numpy port written straight from the `.m` files (reviewed line by line), and swap in MATLAB when available |
| The O(n²) medoid is too slow on large selections | Medium | Explorer feels stuck | Worker with progress; beyond about 20k points use a sampled medoid labelled approximate, confirmed with S; or a grid-accelerated exact medoid. *Measured 2026-12-23 (B, E6):* the exact medoid of 37,818 shapes takes 2.8-3.1 s in a worker on the development machine, in every engine, so an exact medoid at every size is an option for Q12 |
| Converter memory or disk on the 7 GB RAM / 9.8 GB free disk machine (disk as of 2026-12-21) | Medium | Can't build the Experiment 3 bundle | Stream per chunk; never hold all outlines; output (about 215 MB for Experiment 3, worked out from the real contours on 2026-12-21) fits; external drive as fallback |
| Scatter library falls short on lasso or recolour performance | Low | Re-work in U2 | Decided by measurement in V1 before views are built |
| Pages shared with Jekyll breaks the docs site | Low | Docs outage | Build both in one workflow; preview deploy on a branch first; *2026-12-22:* the docs build is not in CI yet (§7.3, item 2) |
| The converter fails on Windows or macOS, found only when packaging (P1) or by a user (*added 2026-12-22*) | Medium | Release 1's converter step fails for most users; late rework of file handling | Converter tests on Windows and macOS in CI well before P1 (§7.3, item 1) |
| Local-folder support differs across browsers | High (certain for Firefox and Safari) | Folder opening is less convenient in Firefox and Safari | `webkitdirectory` plus drag-and-drop tested in L1; the user guide recommends Chrome or Edge for large local bundles |
| Safari-specific bugs (WebGL, workers, memory limits) found late | Medium | Rework late in M4 | WebKit runs in CI from F3; the client's Mac for manual checks in R4 (not available earlier: Q10) |
| Every user must run the converter before they can see anything (no hosted datasets in Release 1) | High | Fewer people try the viewer | P1's packaged converter is one command, tested by a non-developer; the user guide puts converting first; hosted example datasets in Phase 2b |
| Scope creep into Phase 2 views | Medium | Release 1 slips | Phase 2 requests go to a backlog; X0 and M2 reviews re-check scope |

## 10. Follow-through

### 10.1 Edits to make to the architecture plan (v5)

1. §2 and §5: correct free disk to about 5.2 GB, and record that the Experiment 3 zip has been removed (extracted files only). *Done 2026-12-21, with the newer figures:* free disk about 9.8 GB, and Experiment 3 now has all six files.
2. §3.1 `tracks`: raw image-space contours plus a precomputed centre of mass (G1).
3. §3.2: reference-shape rules per view, and slicer display normalisation (G2, G3).
4. §3.5: separate *streamed compute* (limited by reading time) from the *display cache* (RAM-limited); replace the exact-average cap with a projected-time warning (G4).
5. §3.1: SCORE as Float64 in the point table; groups as a bundle layer (G7).
6. §3.4: Pages shared with the Jekyll docs, with the viewer at `/viewer/`; developed and test-deployed from the fork, upstreamed to `cmcb-warwick` at release. Pages serves the app only; Release 1 opens data from the user's disk (done 2026-12-21).
7. D-entries for the framework (Preact), the browser FFT and the scatter library (after V1).

### 10.2 First five working days

1. **Day 1:** F1 toolchain; ask S for a date to run F5, and for the Mac available for Safari testing; open the epic and tickets.
2. **Day 2:** F2 scaffold and F3 CI; C1 starts on the Experiment 1 readers.
3. **Day 3:** F4 format spec drafted and reviewed by A and C; F5 MATLAB script written.
4. **Day 4:** F5 and its run guide sent to S; C1 on the Experiment 3 MATLAB 5 readers; V1 scatter prototype on a points file.
5. **Day 5:** F4 merged; first Experiment 1 points rendered in the browser; week-1 check-in with S.

### 10.3 After Release 1 (outline only)

- **Phase 2b: hosted datasets** (*taken out of Release 1 on 2026-12-21 by the project owner: start once the viewer works with local data*). Lets people open published datasets without converting anything. What it involves, and what has already been worked out:
  - **Viewer:** an `HttpSource` behind E1's `DataSource` interface (range requests, retry), a dataset list (best kept in the storage itself with a short cache time, so a new dataset appears without redeploying the app), and download-size warnings next to R1's memory warnings.
  - **Storage:** object storage with public HTTPS read, CORS for the Pages origins, range requests and `Cache-Control: immutable`. Bundles live at `<dataset.id>/<dataset.revision>/` (BUNDLE_FORMAT §10), so each conversion adds a revision; old ones are deleted by hand.
  - **Sizes** (worked out from the real contours, 2026-12-21): Experiment 1 about 54 MB, Experiment 3 about 215 MB per revision (outlines 155 MB, raw contours 55 MB, points and features 5 MB). C4 measures the real figures.
  - **Recommended host:** Cloudflare R2, owned by the client (Q3). Its free allowance (10 GB-month, 1 million writes and 10 million reads a month, free downloads; check current pricing) covers this. Its `r2.dev` address is rate-limited and meant for testing only, so production needs a **custom domain** added to the same Cloudflare account. Choosing that domain (a university subdomain, a small dedicated domain, or an institutional host instead) is the first decision to make with the client.
  - **Already drafted:** the client request for a test bucket, with its CORS settings (`briefs/week-01/A-message-client-storage-bucket.md`, withdrawn for now; its size figure is out of date), and a test of Zenodo as a direct source (from the original H1).
- **Zoom to outlines** (*the project owner's idea, 2026-12-23; recorded by Claude (Opus 5.5, `claude-opus-5-5`) as A*): once the Explorer's scatter is zoomed in far enough, draw each visible shape's outline in place of its point. **Only worth doing if panning and zooming stay smooth**, judged with the drawing check page (`check-scatter.html`) on the client's integrated-graphics laptop: 30 frames a second or more, as X0 decision 2. Notes for whoever picks it up:
  - The outlines come from E2's display cache (64 MiB by default, about 16,000 outlines of 512 points). So only the shapes on screen are read, and only past a zoom level where few are on screen. The cap could follow U2's overlay limit of 1,000 drawn outlines.
  - Each outline would be drawn as a line loop, scaled to a few dozen pixels around its point, in its point's colour. That needs a second WebGL layer over regl-scatterplot, or its line drawing. Both cost frame time, which is the risk on integrated graphics.
  - Reads must not hold up the camera: draw points first, and fade in outlines as their reads finish. Cancel the reads of shapes that leave the screen.
  - Not in Release 1 unless the Explorer (U2) is done early; a candidate for M4 or the first update after Release 1.
- **Phase 2:** cluster colouring and exemplars, dendrogram, group analysis, dynamics and rose plots. These need cluster and dynamics files from MATLAB first, or a port. Add `clusters`, `dynamics` and a richer `groups` layer to the format at v2.
- **Phase 3:** port pipeline stages to Python behind the same bundle contract; prototype in-browser conversion (`h5wasm` plus a streaming unzip) as architecture 3.6 describes.
