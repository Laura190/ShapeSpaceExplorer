# Week 8 brief: B, front-end developer

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-25.
- **Your week in one line:** the client is away, so finish what U4 needs short of their check, then build R1 (limits and warnings) and R5 (accessibility). Both were planned for weeks 9 and 10.

Tickets:
- **U4**: the checks that need no client (1 day);
- **R1** (2 days, from week 9);
- **R5** (1 day, from week 10);
- reviews.

About 5 days. Read `week-07-review.md` first.

## How we work (unchanged since week 7)
- You push your own branches and open your own PRs; the project owner merges.
- Branches don't need to be up to date to merge. If a `master` run fails after your merge, fix it first. Before that, read which job failed: a macOS job with no runner isn't a code failure.
- Name a reviewer in each PR. The project owner merges only after that reviewer approves (review problem 2).
- Log entries go in the work's PR. Anything else goes in one records PR at the end of the week.
- A test that fails once and then passes goes in your log with its name and output (review problem 3). Your unnamed Vitest failure from week 7 is the example.
- Run git commands that create branches, set upstreams or push outside the sandbox.
- After any command that commits and pushes, check `git log -1` and `git status -sb`.

## Where things are

| What | Location |
|---|---|
| Repo | `https://github.com/Laura190/ShapeSpaceExplorer`, `master` at `d14c1f5` or later. Work in `.claude/worktrees/b-frontend` |
| Plan rows | `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6 U4, R1, R5; architecture plan 3.5 and G4 (limits); X0 decision 6 (exact medoid up to 40,000) |
| Your U4 | `src/tracks/`, `components/TrackPanel.tsx`, `e2e/tracks.spec.ts`; your "Left for weeks 8-9" list in `briefs/week-07/B-engineering-log.md` |
| For R1 | E5's `streamShapeMeans` `sample` option, the outline cache (`src/data/outline-cache.ts`, a 64 MB default), A's capability check (`status/monitor.ts`: `deviceMemory`, cores), U2's "approximate (N of M)" |
| For R5 | the tabs, sliders and dialogs in `components/`; your MATLAB palette in `src/groups/` |
| Your log | `briefs/week-08/B-engineering-log.md` (create it) |

Disk: 3.5 GB free. Use A's WebKit for Playwright.

## Day 1: U4, everything short of the client's check
- **Experiment 3 by hand:**
  - stack labels 1-114, with their gaps, shown as in the files;
  - the **five (stack, cell) pairs with two entries:** both offered, each named by its entry;
  - a track where MATLAB's path is wrong (plan §2, the C2 note): ours follows the contours.

  Record what you checked, with screenshots, in your log. These are what the client will look at.
- **The shape-space panel with 37,818 points:**
  - time its first draw and a frame step;
  - if the first showing (1.25-1.52 s) is mostly the SVG background path, draw the background on a canvas, and time it again.
- **An e2e test for "Open its track":**
  - if clicking one WebGL point can't be made reliable, select one shape another way, for example a lasso round an isolated fixture point;
  - the test checks the tab switch, the track and the frame.

## Days 2-3: R1, limits and warnings
Plan R1: "a dialog stating the memory MB a request needs and its projected time, a fixed-seed sampling option, 'approximate (N of M)' labels". Its done when: "Selecting all of Experiment 3 on the 4 GB-RAM machine shows correct memory and time figures, and outline memory stays within the budget".
- **When to ask:**
  - before a request whose projected time or memory is over a threshold (for example a whole-Experiment-3 average with the overlay);
  - the dialog states both figures, each with its unit (§8: "every warning names its unit");
  - it offers "Run it", "Use a sample of N (fixed seed)" or "Cancel".
- **Projections from measurements, not guesses:**
  - E5's time per shape (Experiment 3: 0.82 s for 37,818 in Chromium's workers);
  - the cache's bytes per outline.

  Write the formulas, and where each constant comes from, in the code.
- **The outline budget from `deviceMemory`,** as A's R2 note left for R1: the plan's 50 MB at 4 GB or less; the default elsewhere; the default where `deviceMemory` doesn't exist (Firefox, Safari).
- **Sampling:** a sampled average or medoid is labelled "approximate (N of M)" everywhere it shows, and in the exports.
- **Tests:**
  - the projections (unit tests);
  - the dialog on the fixture, with a lowered threshold (Playwright);
  - the label in an export.
- **The 4 GB machine** is R4's, so the done when's device part waits. Say so in the plan's R1 row.

## Days 4-5: R5, accessibility
Plan R5: "keyboard operation of tabs, sliders and dialogs; colour-blind-safe group palette option". Its done when: "axe-core shows no critical issues".
- **The keyboard:**
  - tabs with the arrow keys (the ARIA tabs pattern);
  - every slider and number box;
  - the group editor and R1's dialog: focus moves in, Escape closes, and focus comes back;
  - the Track Viewer's arrow keys must not fight the tabs' arrow keys.
- **A colour-blind-safe group palette,** as an option beside MATLAB's `flipud(jet(n))`, which stays the default. Use a published palette, such as Okabe-Ito for up to 8 groups. Say in the legend which palette is shown.
- **axe-core in Playwright** on each tab, on the fixture: no critical issues. `@axe-core/playwright` is MPL-2.0, which `web/tools/licence_policy.toml` allows; the licence report must still pass.

## Throughout
- **Review:** A's R3, and A's performance script (check its numbers against your own U3 and U4 timings).
- **If the client's 3 × 7 export arrives,** its two CSVs go into `layout.test.ts` beside the 5 × 5 ones (week-7 brief).

## End of week 8, you should have
- [ ] U4: Experiment 3 checked by hand (with screenshots), the shape-space panel timed (and redrawn on a canvas if needed), and an e2e test for "Open its track"
- [ ] R1 merged: the dialog with MB and seconds, sampling with labels, the budget from `deviceMemory`; the device check noted as waiting for R4
- [ ] R5 merged: keyboard operation, a colour-blind-safe palette option, and axe-core with no critical issues
- [ ] Reviews of A's R3 and performance script
- [ ] Your log, and one records PR at the end of the week
