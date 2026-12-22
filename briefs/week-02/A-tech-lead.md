# Week 2 brief: A, tech lead / front-end

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-21.
- **Your week in one line:** build the viewer skeleton and choose the scatter library by measurement (V1), get the client's dates in the diary, and review C's writer and B's first PRs.

Tickets: **V1** (#13), plus reviews. H1 (#14, app deployment) and the spike review X0 (#16) are week 3. Release 1 is **local data only** (decided 2026-12-21): the viewer opens bundle folders from disk, never URLs.

## Where things are

| What | Location |
|---|---|
| Repo | `https://github.com/Laura190/ShapeSpaceExplorer`, `master` at `7a38547` or later. Branch per ticket, PR to `master`; the project owner pushes and opens PRs |
| Plans | `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §3 (defaults: Preact, regl-scatterplot vs deck.gl, Float64 scores), §6 (V1, H1, X0, E1), §9.2 (Q11, Q12); `WEB_VIEWER_PLAN.md` §3.3, §3.5 |
| Bundle format | `web/schema/BUNDLE_FORMAT.md` §4 (manifest), §5 (points), §6 (chunk `bbox`); schemas in `web/schema/*.schema.json` |
| Viewer scaffold | `web/viewer/` (`src/app.ts`, `src/main.ts`, `e2e/smoke.spec.ts`, `vite.config.ts` with `base: './'`); commands in `web/README.md` step 7 |
| Licence policy (new npm packages must pass it) | `web/tools/licence_policy.toml`, `web/tools/check_licences.py` |
| Converter (for a quick points dump on day 1) | `web/converter/src/sse_convert/readers.py` (`ShapeData`), venv `web/converter/.venv` |
| Data (development machine only) | Experiment 1: `/home/camdu/Documents/sse_example_data/experiment1/extracted/`; Experiment 3: `/home/camdu/Documents/sse_example_data/experiment 3/extracted/` (quote the space). Bundles C writes this week: `/home/camdu/Documents/sse_example_data/bundles/exp1/` and `.../bundles/exp3/` |
| Golden MATLAB output | `/home/camdu/Documents/sse_example_data/golden/golden_exp1.json` (sha256 next to it) |
| Your log for this week | `briefs/week-02/A-engineering-log.md` (create it; same format as week 1) |

Free disk on the development machine is about 8.4 GB. Bundles are small (Experiment 3 about 215 MB), but don't copy raw `.mat` files.

## Day by day

### Day 1: client dates and bake-off set-up
- **Client (Q11, Q12):** ask the client for (1) `4_Table_Square_Histograms.csv` (written to `Figures/SpaceSlicer/Slicer_5x_5y/` by `SpaceSlicer.m:342-349`) from one MATLAB Space Slicer run on Experiment 1, 5 × 5, with siKif1C/siControl groups, plus the `groups.mat` used, by week 6. Save both in `/home/camdu/Documents/sse_example_data/golden/` with sha256 files; (2) dates for **X0 at the end of week 3** and **M2 sign-off in week 5**; (3) their view on the fidelity gate (§7.2) and an approximate medoid beyond about 20,000 shapes, to settle at X0. The client brief (`S-client.md`) has the same list. The project owner sends any message.
- **Points for the bake-off before C's writer lands:** a throwaway script (scratch, not committed) that reads Experiment 3's `set.SCORE` with `ShapeData` and writes `score.f64` (37,818 × 5, little-endian) to a scratch folder. That lets you start on day 1.

### Days 1-3: V1 bake-off
Build two throwaway pages in `web/viewer/` (on the V1 branch), one with **regl-scatterplot** and one with **deck.gl**, each drawing Experiment 3's 37,818 points from dimensions 0 and 1 (normalised to [0, 1] in Float32 for the GPU; keep the Float64 originals). Measure, on this machine and on one integrated-GPU laptop if available:

| Test | How |
|---|---|
| First draw time | from file read to first frame |
| Pan/zoom frame rate | `requestAnimationFrame` intervals over 10 s of scripted panning |
| Lasso | select about 5,000 points; time to get the selected indices |
| Recolour | recolour all points by a feature column (use `stack` until features exist); time to next frame |
| Bundle size and licence | `npm run build` size added; `check_licences.py` passes |

Write the results as a table in the PR. **Default choice is regl-scatterplot** (built-in lasso); pick deck.gl only if the numbers say so. Delete the losing page before merging.

### Days 3-5: V1 skeleton on real bundles
- Add Preact + signals (plan §3) unless the bake-off shows a reason not to.
- A minimal folder picker (`<input type="file" webkitdirectory>` is enough; B's L1 module replaces it in E1) that reads `manifest.json`, checks `format_version`, and loads `points/score.f64` and `points/stack.u16` using the dtypes and shapes from the manifest (BUNDLE_FORMAT §1: check each file's byte size).
- Draw the scatter with the chosen library; colour by stack.
- Point it at C's Experiment 3 points bundle as soon as it exists (C aims for day 2).
- Playwright: the smoke test still passes; add one test that opens a tiny synthetic bundle (make it in the test, a few points) through the folder input.
- **Done when (V1):** bake-off note with measured frame rates in the PR, library chosen, Experiment 3's points drawn from a bundle folder.

### Throughout: reviews
- **C3** (C, writer): check each layer against BUNDLE_FORMAT, the §11 cross-file checks, and the centre-of-mass test against the golden tracks.
- **L1 and E3** (B): check the `DataSource`-shaped interface in `local-folder.ts` is what E1 needs (`listFiles`, `readFile`, `readRange` with `AbortSignal`).

## End of week 2, you should have
- [ ] Q11 asked; X0 and M2 dates agreed with the client
- [ ] V1 merged: library chosen with numbers, Experiment 3 points drawn from a local bundle
- [ ] C3 and B's PRs reviewed as they arrive
- [ ] Your log written, and any deviation written back into the plan
