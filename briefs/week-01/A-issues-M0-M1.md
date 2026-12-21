# GitHub issues for M0 and M1

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as A. **Date:** 2026-12-21.
- Generated from the ticket tables in `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6 (version on branch `f1-toolchain`, which has C's Node 24 / Python 3.12 update). One label per milestone: `M0 Foundations`, `M1 Spike`. Each issue's acceptance criterion is the ticket's "Done when", copied unchanged.
- Created in the fork on 2026-12-21 as issues #3-#16 (numbers next to each heading).

## F1: Toolchain: Node 24 LTS and Python 3.12 environment ([#3](https://github.com/Laura190/ShapeSpaceExplorer/issues/3))

Label: `M0 Foundations`

**Milestone:** M0 Foundations (Week 1)  
**Owner:** C  
**Estimate:** 0.5 d  
**Depends on:** none

### Ticket
Toolchain: Node 24 LTS, Python 3.12 (via `uv`), a venv with `h5py`, `scipy`, `numpy`, `scikit-image`; documented in `web/README.md`

### Acceptance criterion (Done when)
Fresh clone to running tests by following the README

Source: `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6, ticket F1.

## F2: Scaffold web/converter (Python) and web/viewer (Vite + TypeScript) ([#4](https://github.com/Laura190/ShapeSpaceExplorer/issues/4))

Label: `M0 Foundations`

**Milestone:** M0 Foundations (Week 1)  
**Owner:** A  
**Estimate:** 1 d  
**Depends on:** F1

### Ticket
Scaffold `web/converter` (pyproject, ruff, pytest) and `web/viewer` (Vite, TS strict, ESLint, Vitest, Playwright)

### Acceptance criterion (Done when)
`npm test` and `pytest` run, with placeholder tests

Source: `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6, ticket F2.

## F3: CI: lint and tests, large-file guard, licence report ([#5](https://github.com/Laura190/ShapeSpaceExplorer/issues/5))

Label: `M0 Foundations`

**Milestone:** M0 Foundations (Week 1)  
**Owner:** A  
**Estimate:** 1.5 d  
**Depends on:** F2

### Ticket
CI on GitHub Actions: lint and test both halves, the large-file guard and the dependency licence report (allow-list in section 3); no real data in CI

### Acceptance criterion (Done when)
Red/green shown on a PR; a test dependency with a disallowed licence fails the build

Source: `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6, ticket F3.

## F4: Bundle format v1 spec and manifest JSON Schema ([#6](https://github.com/Laura190/ShapeSpaceExplorer/issues/6))

Label: `M0 Foundations`

**Milestone:** M0 Foundations (Week 1)  
**Owner:** A + C  
**Estimate:** 1.5 d  
**Depends on:** none

### Ticket
Bundle format v1 spec and manifest JSON Schema (section 5 in full)

### Acceptance criterion (Done when)
Reviewed and merged; versioned

Source: `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6, ticket F4.

## F5: MATLAB golden-output script export_golden.m and run guide ([#7](https://github.com/Laura190/ShapeSpaceExplorer/issues/7))

Label: `M0 Foundations`

**Milestone:** M0 Foundations (Week 1)  
**Owner:** A writes, S runs  
**Estimate:** 2 + S d  
**Depends on:** none

### Ticket
MATLAB golden-output script `web/validation/matlab/export_golden.m`. On Experiment 1 it writes: 5 fixed index sets with their medoid reference and mean; slicer 5×5 bounds, bin membership and normalised averages (x and y); group counts (expect 5,009 / 2,836); centre of mass for 3 tracks; FFT fields for 10 shapes. Because the **client runs it**, it must be one call (`export_golden('<analysis folder>', '<out file>')`) with a one-page run guide. It checks for the toolboxes it needs up front (Statistics for `pca`, Image Processing for `poly2mask`), records the MATLAB version and toolbox list in the output, and runs in under 30 minutes

### Acceptance criterion (Done when)
`golden_exp1.json` is in the shared drive (not git) with its checksum recorded

Source: `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6, ticket F5.

## F6: Fixture bundle: 200-shape Experiment 1 subset and synthetic generator ([#8](https://github.com/Laura190/ShapeSpaceExplorer/issues/8))

Label: `M0 Foundations`

**Milestone:** M0 Foundations (Week 1)  
**Owner:** C  
**Estimate:** 1 d  
**Depends on:** C3

### Ticket
Fixture bundle: a 200-shape subset of Experiment 1 (CC BY 4.0, attributed) committed under `web/fixtures/`, plus a synthetic generator for edge cases

### Acceptance criterion (Done when)
Smaller than 1 MB; used by Vitest and Playwright

Source: `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6, ticket F6.

## C1: Converter readers for v7.3 (h5py) and MATLAB 5 (scipy) files ([#9](https://github.com/Laura190/ShapeSpaceExplorer/issues/9))

Label: `M1 Spike`

**Milestone:** M1 Spike (Weeks 1-3; ends in the X0 go/no-go review)  
**Owner:** C  
**Estimate:** 2 d  
**Depends on:** F1

### Ticket
Readers: `h5py` for v7.3 files (dereferencing `point.SCORE` and `point.coords_comp`), `scipy.io.loadmat` for MATLAB 5 files, format autodetected per file

### Acceptance criterion (Done when)
Reads all four files of both experiments; peak RAM under 2 GB on Experiment 3

Source: `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6, ticket C1.

## C2: Converter model build: shape to stack, track and frame mapping ([#10](https://github.com/Laura190/ShapeSpaceExplorer/issues/10))

Label: `M1 Spike`

**Milestone:** M1 Spike (Weeks 1-3; ends in the X0 go/no-go review)  
**Owner:** C  
**Estimate:** 2 d  
**Depends on:** C1

### Ticket
Model build: shape → stack, track and frame mapping (architecture 2.1-2.2); drop placeholder entries; assert contour equality across files; check `_med` against `_slim`

### Acceptance criterion (Done when)
Logs 17 dropped placeholders (Experiment 1) and 0 (Experiment 3); group counts 5,009 / 2,836

Source: `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6, ticket C2.

## C3: Converter writer for every bundle layer ([#11](https://github.com/Laura190/ShapeSpaceExplorer/issues/11))

Label: `M1 Spike`

**Milestone:** M1 Spike (Weeks 1-3; ends in the X0 go/no-go review)  
**Owner:** C  
**Estimate:** 3 d  
**Depends on:** C2, F4

### Ticket
Writer for every layer in section 5, including Hilbert chunking, raw track contours plus centre of mass, scalar features and the manifest with hashes

### Acceptance criterion (Done when)
Output validates against the schema; round-trip test on the fixture

Source: `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6, ticket C3.

## C4: Size and time report for Experiments 1 and 3 ([#12](https://github.com/Laura190/ShapeSpaceExplorer/issues/12))

Label: `M1 Spike`

**Milestone:** M1 Spike (Weeks 1-3; ends in the X0 go/no-go review)  
**Owner:** C  
**Estimate:** 1 d  
**Depends on:** C3

### Ticket
Size and time report for Experiments 1 and 3

### Acceptance criterion (Done when)
Table of bytes per layer and conversion time, fed back into architecture 2.3

Source: `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6, ticket C4.

## V1: Viewer skeleton and scatter library bake-off ([#13](https://github.com/Laura190/ShapeSpaceExplorer/issues/13))

Label: `M1 Spike`

**Milestone:** M1 Spike (Weeks 1-3; ends in the X0 go/no-go review)  
**Owner:** A  
**Estimate:** 4 d  
**Depends on:** F2, C3

### Ticket
Viewer skeleton: load manifest and points from a URL; WebGL scatter of 37,818 points; bake-off of regl-scatterplot against deck.gl (lasso, pan/zoom, recolouring, frame rate on an integrated GPU)

### Acceptance criterion (Done when)
Bake-off note with measured frame rates; library chosen

Source: `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6, ticket V1.

## H1: Hosting proof: R2 bucket, Pages on the fork, Zenodo test ([#14](https://github.com/Laura190/ShapeSpaceExplorer/issues/14))

*Rescoped 2026-12-21 (local data only): H1 is now the Pages deployment of the app; the R2 bucket and Zenodo test move to Phase 2b. See implementation plan H1. Issue #14 on GitHub was updated to match on 2026-12-21; the text below is the original.*

Label: `M1 Spike`

**Milestone:** M1 Spike (Weeks 1-3; ends in the X0 go/no-go review)  
**Owner:** C + A  
**Estimate:** 2 d  
**Depends on:** V1

### Ticket
Hosting proof: temporary R2 bucket with CORS (allowed origins: `laura190.github.io`, `cmcb-warwick.github.io`, `localhost`), ranges and cache headers; Pages enabled on the fork (source: GitHub Actions) and the skeleton deployed to `laura190.github.io/ShapeSpaceExplorer/viewer/` next to the Jekyll docs; Zenodo tested from a browser `fetch` (CORS, range, rate limit)

### Acceptance criterion (Done when)
Experiment 3 points load from R2 in the deployed app; Zenodo verdict written down

Source: `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6, ticket H1.

## L1: Local-folder proof in Chrome, Edge, Firefox and Safari ([#15](https://github.com/Laura190/ShapeSpaceExplorer/issues/15))

Label: `M1 Spike`

**Milestone:** M1 Spike (Weeks 1-3; ends in the X0 go/no-go review)  
**Owner:** B  
**Estimate:** 1.5 d  
**Depends on:** F2 (V1 for the final check)

### Ticket
Local-folder proof: `showDirectoryPicker` in Chrome and Edge; `webkitdirectory` plus drag-and-drop in Firefox and Safari; lazy `File.slice` reads

### Acceptance criterion (Done when)
Experiment 3 bundle opened from disk in all four browsers (Chrome, Edge, Firefox, Safari), with no network requests (checked in DevTools)

Source: `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6, ticket L1.

## X0: Spike review (go/no-go) ([#16](https://github.com/Laura190/ShapeSpaceExplorer/issues/16))

Label: `M1 Spike`

**Milestone:** M1 Spike (Weeks 1-3; ends in the X0 go/no-go review)  
**Owner:** All  
**Estimate:** 0.5 d  
**Depends on:** all of M1

### Ticket
**Spike review** (half a day, whole team and S)

### Acceptance criterion (Done when)
Decisions recorded: scatter library, chunk size, Int16 or not, Zenodo role, browser version window, go/no-go

Source: `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6, ticket X0.

