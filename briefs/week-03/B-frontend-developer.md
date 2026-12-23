# Week 3 brief: B, front-end developer

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-22.
- **Your week in one line:** finish E3's last two measurements, measure chunk read times for X0, and build E6 (reference and display rules) a week early. If you have time, start E2 (outline cache).

Tickets: E3 follow-up, the X0 chunk measurement, **E6**, X0 (attend and demo), and **E2** if you get to it. About 5 days. E6 moves forward from week 4 because E3 finished early. A confirms the move in plan §9.1.

## Where things are

| What | Location |
|---|---|
| Repo | `https://github.com/Laura190/ShapeSpaceExplorer`, `master` at `b4496ff` or later. One branch per ticket, PR to `master`. The project owner pushes and opens PRs |
| Week-2 review | `briefs/week-03/week-02-review.md` (merge rules, disk) |
| Plan rows | `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6: E2, E3, E6. §7.2: fidelity gate. §2: G2-G4 |
| Your code | `web/viewer/src/data/local-folder.ts`, `folder-check.ts`, `check-folder.html`; `src/workers/pool.ts`, `e2e/check-workers.spec.ts` |
| MATLAB behaviour | `web/viewer/docs/matlab-behaviour.md` (your inventory), A's week-1 notes in `briefs/week-01/A-engineering-log.md` |
| MATLAB sources for E6 | `getCenterCoordinate` (medoid; a local function in `4-Shape_Averaging/InteractiveShapeSlicer.m` and in `SpaceSlicer.m`), `4-Shape_Averaging/SpaceSlicer.m` (reference by axis distance, display normalisation; normalisation code at lines 273-277 and 484-489), `4-Shape_Averaging/Run_SpaceSlicer.m` |
| Golden cases for E6 | `/home/camdu/Documents/sse_example_data/golden/golden_exp1.json`. In `index_sets.sets[*]`: `indices`, `reference_index`, `medoid_distance_sum`, `medoid_runner_up_gap`. In `slicer`: `x` and `y` (each with `slices`, `bin`, `bounds` and `centres`) and `squares.cells`. `meta.index_base` says whether indices are 0- or 1-based |
| Bundles | `/home/camdu/Documents/sse_example_data/bundles/exp1/` and `.../exp3/`. C's chunk-size variants (see below) go next to them |
| Your log | `briefs/week-03/B-engineering-log.md` (create it) |

Disk is 5.9 GB free. Playwright's browsers take about 1.1 GB: delete them at the end of the day if you downloaded them to scratch.

## Tasks

### 1. E3 follow-up (half a day, day 1)
Measure the two cases A's re-review left open, in all three engines:
- a second cancel while the spares are still reloading;
- a pool of 8 workers, forced by passing the size, since this machine has 4 cores.

Add them to `check-workers.spec.ts` and put the numbers in your log. Fix anything that misses the 100 ms median.

### 2. Chunk read times for X0 (half a day, by day 3)
C writes Experiment 3 outline-only bundles with chunk sizes 512, 1,024 and 2,048 (C4, by day 2). Use `readRange` and the check page in Chromium, Firefox and WebKit to measure:
- the time to read one chunk, as a median of 20;
- the time to read the chunks for three typical selections: one stack; one slicer slice; 5,000 random shapes. C gives you the chunk lists.

Send a table to A for `X0-decisions.md`. Delete the variant bundles afterwards.

### 3. X0 (half a day, end of week)
Show the check page and L1 in each engine at the spike review. Attend the review.

### 4. E6: reference and display rules (2 days)
In `src/engine/` (or wherever A's E1 puts engine code: agree with A on day 1), as pure functions, plus a worker job for the medoid:
- **Medoid** over a set's `SCORE(:,1:2)`, in Float64. On ties, take the first minimum, as `getCenterCoordinate` does. It runs as a worker job with progress, using your pool. Note: it is O(n²). Time it at 5,000, 20,000 and 37,818 shapes, for Q12's "approximate beyond about 20,000".
- **Slicer reference by axis distance:** for each slice and grid square, MATLAB's rule exactly as in your inventory.
- **Slicer display normalisation:** PCA rotation, sign flip, 45° rotation and scale, applied after the mean is conjugated.
- **Done when:** every golden reference (`index_sets` and `slicer`) is picked identically. Write the tests to read the golden file when it is present and skip when it isn't, like C's golden test, because CI has no data. Unit tests on synthetic ties and edge cases run everywhere.

### 5. E2: outline cache (if time; 2 days in total)
A's E1 interface comes first. Then: an LRU cache by bytes, with a configurable budget, deduplication of in-flight requests and cancellation. It is a *display* cache only (plan G4). **Done when:** unit tests cover eviction order, the budget and cancellation. If you start it, it moves from A to you in plan §9.1. Tell A.

## End of week 3, you should have
- [ ] E3 follow-up measured and merged
- [ ] Chunk read-time table sent to A for X0
- [ ] X0 attended, with the demo
- [ ] E6 PR: golden references identical, medoid timings at three sizes
- [ ] E2 started, or noted as not started
- [ ] Your log written
