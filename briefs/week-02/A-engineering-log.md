# Engineering log: A, tech lead / front-end, week 2

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Started:** 2026-12-22.
- **What this is:** a running record of what was done, measured and decided in week 2, in the same format as [week 1's](../week-01/A-engineering-log.md). Any change to the brief or the plans is listed under "Changes to the brief and plans", and the documents themselves are edited to match. A continues this log during the week.

## Changes to the brief and plans

| Date | Change | Decided by | Documents edited |
|---|---|---|---|
| 2026-12-22 | **Q11 asks for both Slicer CSVs.** `4_Table_Square_Histograms.csv` has a single column for all shapes (`SpaceSlicer.m:92`, group names `{'Squares'}`). With groups on, the per-group counts go to `4_Table_Group_Histograms.csv` (`SpaceSlicer.m:149`). U3 matches group colouring, so it needs both. The client now sends every `.csv` in `Slicer_5x_5y/`. The brief's old reference `SpaceSlicer.m:342-349` pointed into the general `writeToFile` helper. | A (review); applied at the project owner's request | Brief A (day 1), brief S (task 1), implementation plan (header, §1 blockers, U3, Q11) |
| 2026-12-22 | **regl-scatterplot needs positions in [-1, 1]**, not [0, 1] (its README: "normalized device coordinates"). deck.gl takes data coordinates. | A | Brief A (bake-off), implementation plan §3 point precision |
| 2026-12-22 | **Bake-off measurement rules.** The development machine's GPU is an NVIDIA GeForce 210 (GT218, 2009; `lspci`). Browsers may refuse it and draw in software, and headless Playwright always does. So: check acceleration first, measure headed (installed Firefox and Playwright's Chromium, since the machine has no Chrome or Edge), state GPU and acceleration with every number, and find an integrated-GPU laptop (plan V1 requires one) or list it as open for X0. | A | Brief A (bake-off) |
| 2026-12-22 | **A fair lasso test.** deck.gl has no built-in lasso. The nearest add-on, `SelectionLayer` in `@deck.gl-community/editable-layers` 9.4.10 (MIT, the successor of nebula.gl 1.0.4), selects polygons by GPU picking (`deck.pickObjects` with a blocker mask; read in its `dist/editable-layers/selection-layer.js`). Picking returns only points visible on top at some pixel, so it misses overlapping points, and the layer is built for map views. Both pages now select with the same CPU point-in-polygon step, checked against regl-scatterplot's own lasso. | A | Brief A (bake-off) |
| 2026-12-22 | **A writes the shared test-bundle generator; B uses it.** `web/viewer/scripts/make-test-bundle.mjs` writes a valid bundle (manifest with sizes and sha256, points, optional shapes layer, a broken variant). It replaces the random-bytes `make-dummy-bundle.mjs` from B's week-1 brief, which the review of brief B (`d60f1f7`) had given to B. One full chunk is 1,024 × 512 × 2 × 4 B = 4 MiB, so `--points 40960 --shapes` reproduces B's 40 × 4 MB files and also passes B's "opens" check (sizes and sha256). Ready by the end of day 1. B's L1 estimate goes from about 2 days back to about 1.75. | Project owner | Brief A (day 1, skeleton test, end of week), brief B (header, workload, disk, L1) |
| 2026-12-22 | **Smaller brief A fixes:** the scratch `score.f64` is row-major and read from `CellShapeData_slim.mat`; V1 needs C's points bundle on disk, not C3 merged; the losing library's npm packages are removed too; `Closes #13`; the project owner sends brief S instead of a separate message; reviews of E3 and `matlab-behaviour.md` added (brief B already said A reviews the latter); B's check page must be in H1's build; a workload of about 5.5 days with a slip order (Playwright test, then Preact, then the integrated-GPU numbers). | A (review); applied at the project owner's request | Brief A |
| 2026-12-22 | **Preact + signals in V1, as plan §3 says.** The project owner asked why. The answer: it is the plan's default, and brief A says to add it in V1 unless the bake-off gives a reason not to, which it did not. The project owner then said to add it now. JSX is set up through tsconfig (`jsx: react-jsx`, `jsxImportSource: preact`); Vite 8 picks this up without plugins. | Project owner | None (follows the plan) |
| 2026-12-22 | **`tsconfig.test.json`.** Unit tests under `src/` that use Node APIs (`node:fs`, `openAsBlob`) failed typecheck with TS2591. `tsconfig.json` now excludes `src/**/*.test.ts`, so browser code gets no Node types, and a separate test config gives the tests `node` types. `npm run typecheck` runs all three configs, and ESLint lists them. | A | None (repository configuration) |

## Done

### Day 1: shared test-bundle generator (`3d28c43`, branch `test-bundle-generator`)

- **Script:** `web/viewer/scripts/make-test-bundle.mjs`, with types in a `.d.mts` file.
- **Repeatable output:** a seeded random generator and a fixed `created` time, so the same options give the same bytes.
- **Contents:**
  - points: `score.f64` stored row-major, and stack labels in contiguous runs;
  - an optional shapes layer: noisy circular outlines, chunks in §6 Hilbert order, a `bbox` per chunk, and the `chunk` and `slot` columns;
  - a broken variant, either `bytes` or `version`;
  - `--force`, which replaces a folder only if it contains `manifest.json`.
- **Tests:** 8 tests:
  - the ajv schema check and §11 checks 1-5, with sha256;
  - repeatability;
  - Hilbert order and `bbox`;
  - one chunk is 4 MiB;
  - the `bits` = 2 vector from §6;
  - both broken variants;
  - that `--force` is safe;
  - the CLI.
- **Size check:** `--points 40960 --shapes` writes 40 chunks, 162 MiB, in 2.6 s.
- **New dependencies:** `ajv` and `ajv-formats`, both MIT. The licence check passes.
- **Independent check by C:** C ran 11 variants through C's own Python schema check and §11 checks. Everything agreed, including the chunk order and each `bbox`. The broken variants fail as intended. Logged in C's log, `5fd7e4c`.

### Days 1-2: V1 bake-off (`6cc3050`, branch `v1-scatter`)

- **Results:** in `A-v1-bakeoff.md`.
- **Decision:** regl-scatterplot. Set an explicit width and height, and `pointScaleMode: 'constant'`.
- **Errors in the first run, found from the screenshots and fixed before the final numbers:**
  - regl drew nothing, because it does not accept `hsl()` colours.
  - The flex layout changed the size of both canvases.
  - regl's defaults (`width: 'auto'`, `asinh` point scaling) halve the frame rate.
- **Headed runs:** these need the display and the GPU, so they ran outside the sandbox.
- **Still open for X0:** the numbers on an integrated-GPU laptop.

### Day 2: V1 skeleton (`453d6db`, branch `v1-scatter`)

- **Bake-off code removed:** the bake-off pages and deck.gl, with its 33 packages.
- **Reading a bundle:** `src/data/bundle.ts` reads the manifest, the score and the stack labels from the chosen folder. It refuses a newer `format_version` and says what to do, and it checks every byte size. Points are normalised to Float32 in [-1, 1] for the GPU only.
- **The page:**
  - a minimal folder input; B's L1 replaces it in E1;
  - a status line;
  - the `Scatter` component.
- **Bug found by the Playwright test:** Preact drops an attribute whose value is an empty string, so `webkitdirectory` had to be set as a property.
- **Tests:**
  - Vitest: 18 tests.
  - Playwright, in Chromium and Firefox:
    - opening a folder, with no network request made;
    - refusing a newer format version;
    - the real Experiment 3 bundle, when `SSE_EXP3_BUNDLE` is set.
- **Headless Firefox has no WebGL2 on this machine.** In that case the tests check for the viewer's own "could not start WebGL" message, and add an annotation saying so.
- **Favicon:** headed Chromium asked for `/favicon.ico` and logged a 404, which failed the smoke test. The page now sets an empty icon.
- **Experiment 3 from disk:** 37,818 shapes, read in 14-38 ms and drawn in 0.19-0.51 s. Measured headed on the GT218, in both Chromium and Firefox.
- **Final build:** 241 KB, 82 KB gzipped. The licence check passes: 177 packages, none disallowed.

### Day 2: C3 review

- **Verdict:** approve, with two suggestions that do not block the merge. C made both in `e1f3758`, and A checked the diff. Details in [A-reviews.md](A-reviews.md).
- **What was checked:**
  - An independent JavaScript reader checked both real bundles (`exp1` 67 files, `exp3` 158 files) against the schemas, sha256, §11 checks 1-9, the §6 order and `bbox`, and every track record byte by byte. It found no problems.
  - The golden centres of mass match MATLAB exactly at f32.
  - A copy of `exp1` with deliberate faults confirmed that the checker catches them.
  - C's 151 tests pass on a clean copy of the branch.
- **Where the checker is:** it stays in A's scratch folder and is not committed. If the viewer later needs a JavaScript bundle check, for example for a "check this bundle" page, it is a starting point.

## Disk and machine

- **Playwright browsers:** Chromium and Firefox were downloaded to `/tmp/claude-1001/pw` (1.1 GB) and deleted at the end of the day. WebKit was never downloaded, so WebKit runs belong to CI.
- **Free disk space** fell to about 5.6 GB during the day, partly because of other sessions.
