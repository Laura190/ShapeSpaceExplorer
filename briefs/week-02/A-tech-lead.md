# Week 2 brief: A, tech lead / front-end

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-21.
- **Updated 2026-12-22** by Claude (Opus 5.5, `claude-opus-5-5`) after a review of this brief: Q11 now asks for both Slicer CSVs; the bake-off gets a GPU check, the [-1, 1] coordinate range and a fair lasso test; A writes the shared test-bundle generator that B uses; the B review list and a slip order are added. Reasons in [A-engineering-log.md](A-engineering-log.md).
- **Your week in one line:** build the viewer skeleton and choose the scatter library by measurement (V1), write the test-bundle generator B needs, get the client's dates in the diary, and review C's writer and B's first PRs.

Tickets: **V1** (#13; put `Closes #13` in the PR), plus reviews. H1 (#14, app deployment) and the spike review X0 (#16) are week 3. Release 1 is **local data only** (decided 2026-12-21): the viewer opens bundle folders from disk, never URLs.

## Where things are

| What | Location |
|---|---|
| Repo | `https://github.com/Laura190/ShapeSpaceExplorer`, `master` at `7a38547` or later. Branch per ticket, PR to `master`; the project owner pushes and opens PRs |
| Plans | `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §3 (defaults: Preact, regl-scatterplot vs deck.gl, Float64 scores), §6 (V1, H1, X0, E1, U3), §9.2 (Q11, Q12); `WEB_VIEWER_PLAN.md` §3.3, §3.5 |
| Bundle format | `web/schema/BUNDLE_FORMAT.md` §1 (rules: little-endian, row-major), §3 (layout), §4 (manifest), §5 (points), §6 (chunks), §11 (cross-file checks); schemas in `web/schema/*.schema.json` |
| Viewer scaffold | `web/viewer/` (`src/app.ts`, `src/main.ts`, `e2e/smoke.spec.ts`, `vite.config.ts` with `base: './'`); commands in `web/README.md` step 7 |
| Licence policy (new npm packages must pass it) | `web/tools/licence_policy.toml`, `web/tools/check_licences.py` |
| Converter (for a quick points dump on day 1) | `web/converter/src/sse_convert/readers.py` (`ShapeData`), venv `web/converter/.venv` |
| Data (development machine only) | Experiment 1: `/home/camdu/Documents/sse_example_data/experiment1/extracted/`; Experiment 3: `/home/camdu/Documents/sse_example_data/experiment 3/extracted/` (quote the space). Bundles C writes this week: `/home/camdu/Documents/sse_example_data/bundles/exp1/` and `.../bundles/exp3/` (the `bundles/` folder does not exist yet; C creates it) |
| Golden MATLAB output | `/home/camdu/Documents/sse_example_data/golden/golden_exp1.json` (sha256 next to it) |
| Your log for this week | `briefs/week-02/A-engineering-log.md` (started 2026-12-22 with this brief's changes; same format as week 1) |

Free disk on the development machine is about 8.4 GB. Bundles are small (Experiment 3 about 215 MB), but don't copy raw `.mat` files.

**The development machine's GPU is an NVIDIA GeForce 210 (GT218, 2009).** It is far weaker than a current integrated GPU, and browsers may refuse it and draw in software. See the bake-off rules below.

## Day by day

### Day 1: client asks, test-bundle generator, bake-off set-up
- **Client (Q11, Q12):** the project owner sends brief S (`S-client.md`), which already holds every ask; no separate message is needed. The asks:
  1. One MATLAB Space Slicer run on Experiment 1, 5 × 5, with siKif1C/siControl groups, by week 6: **every `.csv` in `Figures/SpaceSlicer/Slicer_5x_5y/`**, plus the `groups.mat` used. U3 needs at least `4_Table_Square_Histograms.csv` (one column for all shapes, `SpaceSlicer.m:92`) and `4_Table_Group_Histograms.csv` (per group, written only when groups are on, `SpaceSlicer.m:149`). Save them in `/home/camdu/Documents/sse_example_data/golden/` with sha256 files.
  2. Dates for **X0 at the end of week 3** and **M2 sign-off in week 5**.
  3. Their view on the fidelity gate (§7.2) and an approximate medoid beyond about 20,000 shapes, to settle at X0.
- **Shared test-bundle generator (B starts L1 on it; finish by the end of day 1, about half a day).** Write `web/viewer/scripts/make-test-bundle.mjs`. It replaces the `make-dummy-bundle.mjs` from B's week-1 brief, which was never written.
  - Plain Node 24, no runtime dependencies. Usable as a command line and as an imported function, so Playwright and Vitest tests can call it on a temporary folder.
  - It writes a **valid** bundle (BUNDLE_FORMAT §3-§5): `manifest.json` with `format` and `format_version` 1, `bytes` and `sha256` per file; `points/score.f64` (N × 5, row-major, little-endian) and `points/stack.u16`; a fixed seed so output is repeatable.
  - Options: `--points N` (default 50), `--stacks S`, `--seed`, and `--shapes` to add a shapes layer (`chunk_size` 1,024, outlines as noisy circles, chunks in index order, plus `points/chunk.u16` and `slot.u16`). One full chunk is 1,024 × 512 × 2 × 4 B = 4 MiB, so `--points 40960 --shapes` gives B the 40 files of 4 MB for read timings.
  - It also offers one deliberately broken variant (wrong `bytes`, or a `format_version` of 2) for error-path tests.
  - Output under git-ignored `bundles/`. A Vitest test checks the manifest against `web/schema/manifest.schema.json` (add `ajv`, MIT, as a development dependency; don't rely on ESLint's copy) and the §11 checks 1-3, and for `--shapes` checks 4-5.
  - Tell B when it is merged or on a branch they can use. B uses it; A owns it. C's F6 (week 3) is the real-data fixture, a different thing.
- **Points for the bake-off before C's writer lands:** a throwaway script (scratch, not committed) that reads Experiment 3's `set.SCORE` from `CellShapeData_slim.mat` with `ShapeData` and writes `score.f64` (37,818 × 5, little-endian, **row-major** as BUNDLE_FORMAT §1 requires) to a scratch folder. The bake-off pages then read C's real `points/score.f64` later without changes.

### Days 1-3: V1 bake-off
Build two throwaway pages in `web/viewer/` (on the V1 branch), one with **regl-scatterplot** and one with **deck.gl**, each drawing Experiment 3's 37,818 points from dimensions 0 and 1. Keep the Float64 originals. Normalise to Float32 for the GPU in the range each library expects: **regl-scatterplot requires [-1, 1]** (normalised device coordinates, its README); deck.gl takes data coordinates in an `OrthographicView`.

**Before measuring:**
- Check GPU acceleration in each browser (`chrome://gpu`, `about:support` in Firefox). If WebGL2 is software-rendered (SwiftShader, llvmpipe), say so next to those numbers: they describe the CPU, not the GPU.
- Measure in a **headed** browser. Headless Playwright always draws in software, so it is fine for correctness tests but not for frame rates. The development machine has Firefox but no Chrome or Edge (brief B): use the installed Firefox and Playwright's Chromium launched headed, and label the Chromium numbers "Chromium (Playwright)".
- Measure on this machine **and** on one laptop with an integrated GPU (plan V1 requires it). Ask the project owner for one on day 1. If none is found by day 3, write that in the PR as an open item for X0.

**Lasso: deck.gl has no built-in lasso.** The nearest add-on is `SelectionLayer` (polygon mode) in `@deck.gl-community/editable-layers` (MIT; it replaces nebula.gl). It selects by GPU picking (`deck.pickObjects` through a mask), which returns only points visible on top at some pixel, so it misses overlapping points in a dense cloud. It is also built for map views. For a fair test, give **both** pages the same selection step: take the lasso polygon (regl-scatterplot's own lasso; a simple drawn polygon on deck.gl) and select points on the CPU with a point-in-polygon test over the positions. Time that step. Also run regl-scatterplot's own `select` result as a check that both give the same indices. Count the extra code deck.gl needs in the comparison.

| Test | How |
|---|---|
| First draw time | from file read to first frame |
| Pan/zoom frame rate | `requestAnimationFrame` intervals over 10 s of scripted panning (median and 5th percentile) |
| Lasso | select about 5,000 points with the same polygon on both; time to get the selected indices; same indices on both |
| Recolour | recolour all points by a feature column (use `stack` until features exist); time to next frame |
| Bundle size and licence | `npm run build` size added; `check_licences.py` passes |

Write the results as a table in the PR, with the browser, the GPU and whether it was hardware-accelerated. **Default choice is regl-scatterplot** (built-in lasso); pick deck.gl only if the numbers say so. Before merging, delete the losing page **and remove its npm packages** (`package.json` and `package-lock.json`).

### Days 3-5: V1 skeleton on real bundles
- Add Preact + signals (plan §3) unless the bake-off shows a reason not to.
- A minimal folder picker (`<input type="file" webkitdirectory>` is enough; B's L1 module replaces it in E1) that reads `manifest.json`, checks `format_version`, and loads `points/score.f64` and `points/stack.u16` using the dtypes and shapes from the manifest (BUNDLE_FORMAT §1: check each file's byte size).
- Draw the scatter with the chosen library; colour by stack.
- Point it at C's Experiment 3 points bundle as soon as it exists (C aims for day 2). V1 needs only that points bundle on disk, not C3 merged; C3 finishes early in week 3.
- Playwright: the smoke test still passes; add one test that opens a small bundle from the shared generator through the folder input.
- **Done when (V1):** bake-off note with measured frame rates in the PR, library chosen, Experiment 3's points drawn from a bundle folder.

### Throughout: reviews
- **C3** (C, writer): check each layer against BUNDLE_FORMAT, the §11 cross-file checks, and the centre-of-mass test against the golden tracks.
- **L1** (B): the `DataSource`-shaped interface in `local-folder.ts` is what E1 needs (`listFiles`, `readFile`, `readRange` with `AbortSignal`), and the capability table covers the three engines, each labelled by the browser it stands in for. B's check page (a second Vite entry) must be in the build that H1 deploys in week 3, because the client runs it in their real browsers.
- **E3** (B): the cancellation test really measures the 100 ms limit; transfers, not copies; the worker count rule (`hardwareConcurrency − 1`, 1 to 8).
- **`matlab-behaviour.md`** (B): check it against the sources and the facts already found (plan §2; week-1 log "MATLAB behaviour the web port must copy"). It becomes B's U3 and U4 checklist, so gaps matter.

## Workload and what slips first
This is about 5.5 days of work for a 5-day week: the generator 0.5, the bake-off on two machines 2, the skeleton 1.5, reviews about 1, client and log 0.5. Plan §9.1 lets V1 run into week 3. If it slips, move these in order: (1) the skeleton's Playwright test, (2) Preact (draw from plain TypeScript first), (3) the integrated-GPU numbers, as an open item for X0. Don't let the generator or B's reviews slip, because B is waiting on them.

## End of week 2, you should have
- [ ] Brief S sent (Q11 for both CSVs); X0 and M2 dates agreed with the client
- [ ] `make-test-bundle.mjs` in use by B, with its schema test
- [ ] V1 merged: library chosen with numbers (GPU and acceleration stated), Experiment 3 points drawn from a local bundle
- [ ] C3 and B's PRs (L1, E3, `matlab-behaviour.md`) reviewed as they arrive
- [ ] Your log written, and any deviation written back into the plan

Status on 2026-12-22, written by A (Claude, Opus 5.5):

- **Brief S:** for the project owner to send.
- **Test-bundle generator:** written (`3d28c43`), and C has cross-checked it. B still needs to start using it in L1's e2e test once V1 is in `master`.
- **V1:** done on `v1-scatter`, with the bake-off (`6cc3050`) and the skeleton (`453d6db`). Two things are left: the numbers on an integrated-GPU laptop, and the merge.
- **Reviews:** C3, L1 and `matlab-behaviour.md` are reviewed; E3 is in progress. All are in `A-reviews.md`.
- **Log:** kept up to date.
