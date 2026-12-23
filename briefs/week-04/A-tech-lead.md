# Week 4 brief: A, tech lead / front-end

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-23.
- **Your week in one line:** hold the spike review (X0) and close M1, then port BAM and `shapemean` to TypeScript (E4), and start the streaming reducer (E5) so M2 can be signed off in week 5.

Tickets: **X0** (#16), a frame-rate check page, **E4** (finish), **E5** (start), reviews. About 5 days. Read `week-03-review.md` first.

## Where things are

| What | Location |
|---|---|
| Repo | `https://github.com/Laura190/ShapeSpaceExplorer`, `master` at `36cbfe1` or later. `master` is protected: PR, eight required checks, branches up to date. Work in your own worktree (review problem 4) |
| X0 paper | `briefs/week-03/X0-decisions.md` (evidence linked from it) |
| Plan rows | `WEB_VIEWER_IMPLEMENTATION_PLAN.md`: §3 defaults, §6 (X0, E4, E5, E7), §7.2 fidelity gate, §9.1, §9.2 Q12, §9.3 |
| E4 reference | `web/converter/scripts/bam_reference.py` (numpy, with the MATLAB-semantics checklist in its docstring; `--vectors` writes test vectors). Your table in `briefs/week-03/A-engineering-log.md`, "Day 2" |
| C's review of the reference | `briefs/week-03/C-review-49.md` (five suggestions for the port) |
| MATLAB | `4-Shape_Averaging/shapemean.m` (`BAM` is a local function, line 36) |
| Engine code so far | `web/viewer/src/engine/` (B's E6: `medoid.ts`, `slicer.ts`, `display.ts`, `complex.ts`, `engine.worker.ts`), `src/workers/pool.ts` (E3), `src/data/source.ts` (E1) |
| B's outline cache (for E5) | branch `e2-outline-cache`, `src/data/outline-cache.ts` (PR this week) |
| Data | Bundles: `/home/camdu/Documents/sse_example_data/bundles/exp1/` and `.../exp3/`. Golden: `/home/camdu/Documents/sse_example_data/golden/golden_exp1.json`. Slicer reference CSVs and `groups.mat`: `.../golden/slicer_exp1_5x5_received_2026-12-23/` |
| Your log | `briefs/week-04/A-engineering-log.md` (create it) |

Disk: 3.5 GB free. Delete scratch browsers and bundles at the end of each day.

## Day 1: X0 and the frame-rate page

1. **Frame-rate page (half a day, before X0 if you can):** add `check-scatter.html` to the build, as a fourth Vite entry. It opens a bundle folder and draws it with the real `Scatter` component, then runs 10 s of scripted panning. It reports:
   - the median frame rate, and the rate at the slowest 5% of frames;
   - the WebGL renderer string, and whether it is hardware-accelerated;
   - the browser.

   **The client has a laptop with integrated graphics.** Their instructions are in `S-integrated-gpu-check.md`, and the page must match them:
   - both ways in: the *Choose a folder…* picker and the folder upload button;
   - a **Start the 10-second test** button, so the run doesn't start on load;
   - a *Results to copy* box, as `check-folder.html` has. It gives the median and slowest-5% frame rates, the time to draw, the WebGL renderer (unmasked where the browser allows), whether it's hardware-accelerated or software (SwiftShader, llvmpipe), the browser and its version, `devicePixelRatio`, and the canvas and screen sizes. A "could not start WebGL" result also goes in the box.

   **Ask the project owner** to send the client the sheet, the live URL and the Experiment 3 bundle (`bundles/exp3/`, zipped, about 215 MB; CC BY 4.0, so it can be shared by any file-transfer service). This settles X0 decision 2 without the deleted bake-off pages. If the results arrive after X0, record decision 2 as provisional.
2. **X0 (partly held, 2026-12-23):** the client agreed decisions 1 and 3-6. Decision 2 waits for their laptop check, and decision 7 (go) for the engine explainer (`S-averaging-engine.md`). The outcome is in `X0-decisions.md`, the plan's X0 row and Q12. **Still to do:**
   - post the outcome table on #16, leave it open, and close it once decisions 2 and 7 are settled;
   - offer the client the side-by-side Python-against-MATLAB averages the explainer mentions (a scratch plot from `bam_reference.py` is enough);
   - **until the go, do E4 but not E5.** E4's layer-2 result is evidence the client asked for. If the go comes this week, start E5 on day 5 as below.

   *Original plan for X0, kept for reference:* follow the paper. Show Experiment 3 from the live site, B's check page and C's numbers. Then record:
   - each decision, agreed or changed, as a comment on #16, which you then close;
   - plan §3 defaults (chunk size 1,024, Float32, regl-scatterplot);
   - the §6 X0 row;
   - Q12: the fidelity gate and the sampled-medoid limit of 40,000 shapes;
   - the **M2 date in week 5**.

   If the client can't make day 1 or 2, hold X0 with the team, record the decisions as provisional, and take the client's answers on decisions 5 and 6 before E5's sampled mode is built.
3. **Ask the project owner** to send the browser check sheet with both page URLs, if it hasn't gone yet.

## Days 2-4: E4 port (finishes E4's 3 days)

- In `src/engine/`:
  - **our own radix-2 FFT**, complex and Float64, with sizes a power of two (512);
  - **BAM** (`shapemean.m:36`): the cross-correlation, the 1-based `R` turned into a cyclic shift, `max` taking the first index on ties, `atan2`, `flipud`, `ifft` scaling;
  - **`shapemean`**, accumulating aligned shapes into a running sum, which E5 needs.
- **Tests:**
  - against `bam_reference.py --vectors` output to **1e-12** at Float64;
  - against the five golden `index_sets` means within the §7.2 gate (1e-5; expect about 1e-8), skipped without the data, like `golden.test.ts`;
  - FFT unit tests (impulse, Parseval, round trip) and a synthetic test that needs no data.
- **C's five suggestions** (`C-review-49.md`):
  1. report the Float32 margin;
  2. add a near-tie set with shape 3500;
  3. an empty set returns `[]`;
  4. the synthetic test above;
  5. the nits.
- **Done when:** both tolerances are met in CI (with the fixture) and on the full data locally. `Closes` nothing (E4 has no issue): name the ticket in the PR title.

## Day 5: E5 started (only after the client's go)
- The streaming reducer on E2's cache (B), E3's pool and E4. Given a reference and an index set, it streams the needed chunks through workers into one or many accumulators, and drops each chunk after use. The pool rule applies: cancels at least 100 ms apart, and restarts coalesced.
- This week: the single-accumulator exact path on Experiment 1. The heap profile on Experiment 3 and the sampled mode follow in week 5.

## Throughout
- **Review:** B's E2, U6 data layer and E7 scaffold; C's CI gap 5, `groups.mat` reader and `pipx` work.
- **Plan §9.1:** confirm B's U6 data layer and E7 scaffold in week 4 (`week-03-review.md`), and adjust weeks 5-6.
- **#56 (TypeScript 7):** leave it blocked. Note in your log what breaks, for later.
- **#64 (Q11 records):** review and merge.

## End of week 4, you should have
- [ ] `check-scatter.html` live; integrated-GPU numbers in X0, or the client running it
- [ ] X0: decisions 2 (laptop check) and 7 (go, after the explainer) settled; #16 closed; M2 date in the diary
- [ ] E4 merged at 1e-12 and the §7.2 gate
- [ ] E5 started: exact single-accumulator path on Experiment 1
- [ ] Your log written, with any deviation written back into the plan
