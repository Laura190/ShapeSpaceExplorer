# Week 3 brief: A, tech lead / front-end

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-22.
- **Your week in one line:** deploy the app (H1), close CI gaps 2 and 4, prepare and run the spike review (X0), then start the engine: E1, then E4.

Tickets: **H1** (#14), **X0** (#16), CI gaps 2 and 4 (plan §7.3), **E1**, then **E4** (started). About 5 days. Read `week-02-review.md` first.

## Where things are

| What | Location |
|---|---|
| Repo | `https://github.com/Laura190/ShapeSpaceExplorer`, `master` at `b4496ff` or later. One branch per ticket, PR to `master`. The project owner pushes and opens PRs |
| Plan rows | `WEB_VIEWER_IMPLEMENTATION_PLAN.md`: §6 (H1, X0, E1, E2, E4), §7.2 (fidelity gate), §7.3 (CI gaps), §9.1 (week plan), §9.2 (Q11, Q12); architecture D3 and §3.4 in `WEB_VIEWER_PLAN.md` |
| Viewer | `web/viewer/`: `src/data/bundle.ts` (V1 reader), `src/data/local-folder.ts` and `folder-check.ts` (B's L1), `src/workers/pool.ts` (E3), `vite.config.ts` (three entries: `index`, `check-folder`, `check-workers`) |
| CI | `.github/workflows/ci.yml` |
| Docs site | `docs/` (Jekyll, currently served by Pages from the branch) |
| Bake-off results | `briefs/week-02/A-v1-bakeoff.md`; the pages are in the V1 branch history (commit `6cc3050`, `web/viewer/bakeoff/`) |
| Client browser sheet | `briefs/week-02/B-client-browser-check.md` (the project owner sends it once H1 is live) |
| MATLAB for E4 | `4-Shape_Averaging/shapemean.m` (`BAM` is a local function in the same file, line 36), plan §2 G2 and §4 |
| Data | Bundles: `/home/camdu/Documents/sse_example_data/bundles/exp1/`, `.../exp3/`. Golden: `/home/camdu/Documents/sse_example_data/golden/golden_exp1.json` (`index_sets.sets[*].mean` and `reference_index` for E4) |
| Your log | `briefs/week-03/A-engineering-log.md` (create it; same format as weeks 1 and 2) |

Disk: 5.9 GB free. Delete Playwright browsers and scratch bundles when you're done.

## Day 1: H1 and CI

1. **CI gap 2 first:** a CI job that builds `docs/` with Jekyll, in place before H1 merges.
2. **H1:** a Pages workflow from Actions that builds the viewer and the Jekyll site into one artefact: the docs at the root and the viewer under `/viewer/`. Pages' source then switches to "GitHub Actions", which is a repository setting: the project owner switches it.
   - Check that all three viewer pages are in the build, and that the docs' URLs are unchanged.
   - **Done when:** the deployed app opens the Experiment 3 bundle from a local folder in Chrome, DevTools shows no request carrying bundle data, and the docs still build. Put a screenshot of the Network tab in the PR. `Closes #14`.
3. **Tell the project owner** to send the client the browser check sheet, with the live URL of `check-folder.html`.
4. **CI gap 4:** add `.github/dependabot.yml` for `github-actions` (and `npm` and `pip`, grouped and weekly, if the noise is acceptable). Check the licence report still runs on its PRs.
5. **Ask the project owner to protect `master`:** require the CI checks to pass before merging (review problem 1). It is their setting.

## Days 2-3: X0 spike review

**Preparation (about half a day):** `briefs/week-03/X0-decisions.md`, one page, sent to the client the day before. For each decision give the options, the evidence and a recommendation:

| Decision | Evidence | Current recommendation |
|---|---|---|
| Scatter library | `A-v1-bakeoff.md` | regl-scatterplot (decided in V1; X0 confirms it) |
| Integrated GPU | Re-run the bake-off page (from `6cc3050`) on any laptop with an integrated GPU: a team member's, or the client's Mac. If none, say so | Must be under 30 fps panning before it changes anything |
| Chunk size (512, 1,024 or 2,048) | C4 (sizes, chunks a typical selection touches) and B's browser read times | Keep 1,024 unless the numbers say otherwise |
| Int16 outlines or Float32 | C4 (Experiment 3 outlines 155 MB at Float32) | **Float32.** Release 1 is local only, so size matters less. Int16 can't pass validation before E4 |
| Fidelity gate (§7.2) and approximate medoid above about 20,000 shapes (Q12) | Plan §7.2, §9.3 | Ask the client to agree both |
| Go / no-go for M2 | All of the above | |

**At the review:** show Experiment 3 from a local folder on the deployed site, B's check page, and C's bundle numbers. Record the decisions in X0's issue (#16) and in the plan (§3 defaults, §6 X0 row), then close #16. **Agree the M2 sign-off date (week 5)** if it isn't already in the diary.

## Days 3-5: E1, then E4

- **E1 (1 d):** a `DataSource` interface in `src/data/`. It has two implementations:
  - `LocalDirSource`, built on B's `LocalFolder` and covering all three ways in;
  - `FsSource`, for Node, used by the validation harness (E7).

  `AbortSignal` is used throughout. V1's minimal folder input is replaced. The interface stays general, so Phase 2b can add `HttpSource`. **Done when:** the same test suite passes on both sources. Do this first: B's E2 (if B gets to it) builds on the interface.
- **E4 (start; 3 d in total, finishing in week 4):** port BAM and `shapemean` with the MATLAB-semantics checklist from plan E4. That covers:
  - turning the 1-based `R` into a cyclic shift;
  - `atan2`;
  - `max` taking the first index on ties;
  - `flipud`;
  - `ifft` scaling;
  - our own radix-2 FFT.

  Start with the numpy reference: a scratch Python script on the golden `index_sets` cases, to 1e-12 on Float64 input.

## Throughout: reviews and coordination
- **Review:** C's C4 and F6 PRs, and B's E3 follow-up and E6 PRs.
- **Confirm in plan §9.1:** B takes E6 this week, and E2 if B has time (review "What week 3 changes").
- **Merge rule:** merge only after the reviewer approves the final commit, and only with CI green.

## End of week 3, you should have
- [ ] Docs build in CI; H1 merged and live; the project owner has switched Pages to Actions and protected `master`
- [ ] Dependabot set up for actions (CI gap 4)
- [ ] Client browser check sheet sent (by the project owner)
- [ ] X0 held: decisions recorded in #16 and the plan; M2 date agreed
- [ ] E1 merged; E4 started with the numpy reference
- [ ] Your log written, with any deviation written back into the plan
