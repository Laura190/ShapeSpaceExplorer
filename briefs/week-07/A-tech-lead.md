# Week 7 brief: A, tech lead

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-24.
- **Your week in one line:** make CI cheaper for brief-only PRs, close U2 with the client's MATLAB check, and build feature colouring (U5) against C's reference. Then start R2.

Tickets:
- CI, for brief-only PRs;
- **U2**, closing it with the client's check;
- **U5** (2 days);
- **R2**, started (2 days, which the plan had for week 8);
- reviews.

About 5 days. Read `week-06-review.md` first.

## How we work from this week (project owner, 2026-12-24)
- **You push your own branches and open your own PRs.** Rebase onto `origin/master` first if it moved. Never push another person's branch, and never force-push one that someone else has pulled. The project owner merges.
- **"Branches up to date" is off on `master`.** You don't update a PR because another one merged. If a `master` run fails after a merge, the author of the last merge fixes it before anything else.
- **Log entries go in the PR of the work they describe.** Everything else waits for one records PR per person, on the last day of the week.
- **A PR that names a reviewer waits for that review** before the project owner merges it (review problem 2).
- Run git commands that create branches, set upstreams or push **outside the sandbox**. `.git/config.lock` is the sandbox's placeholder: never delete it (review problem 4).

## Where things are

| What | Location |
|---|---|
| Repo | `https://github.com/Laura190/ShapeSpaceExplorer`, `master` at `7b2d1af` or later. Protected: PR and eleven required checks; branches no longer need to be up to date. Work in your own worktree |
| CI | `.github/workflows/ci.yml` (jobs `python`, `viewer`, `contract`, `browsers`, `docs`, `large-files`, `licences`); plan §7.3 |
| U2 check | `web/validation/matlab/average_selection.m`, `AVERAGE_SELECTION_GUIDE.md`, `check_copied_functions.py`; `briefs/week-06/client-selections/`; `npm run validate -- --selection` |
| U5 | Plan U5 row; `web/fixtures/u5-features/` (C's reference and README); `features/` in `web/schema/BUNDLE_FORMAT.md`; `src/store/` (colour-by), `components/Legend.tsx`, `components/Scatter.tsx` (`colouring`) |
| R2 | Plan R2 row; architecture plan 3.5 |
| Your log | `briefs/week-07/A-engineering-log.md` (create it) |

Disk: 3.6 GB free, after the old worktrees were removed. Don't install another browser (review problem 6).

## Day 1
1. **Merges:** ask the project owner to merge #106 (C's guide fixes, which you approved) and #107 (your log). Then the week-7 briefs PR.
2. **Docs-only PRs skip the heavy jobs:**
   - Add a first job to `ci.yml` that decides whether anything outside Markdown changed. Use `git diff --name-only` against the PR's base, with no new action; `master` pushes always count as changed.
   - `python`, `viewer`, `contract`, `browsers` and `licences` get `needs:` and an `if:` on it. A job skipped by `if:` reports success, so the required checks are still met. Keep `docs` and `large-files` running always.
   - `macos-latest` in `python` runs only when `web/converter/` changes, or on a `master` push (review problem 5).
   - **Prove it on two PRs:** this one, which changes the workflow, runs everything. A test PR that changes only a `.md` file must show the skipped jobs as passed and be **mergeable**. Then close the test PR.
   - Record it in plan §7.3, in place of the line "CI also runs on brief-only PRs: left as it is".
3. **`check_copied_functions.py` into CI**, in the Linux `python` job (review problem 3). Make it fail once on purpose, with a changed copy, before you trust it.

## Days 1-2: U2, the client's check
- **Before the client runs it:** read `average_selection.m` line by line against `InteractiveShapeSlicer.m` and `shapemean.m`. It has never run (review problem 3). Look closely at the 1-based indices, the file names it looks for, and `getCenterCoordinate`'s input. Write what you checked in your log.
- **When the client's JSON files arrive** (client brief, task 1): run `npm run validate -- --bundle <exp1> --selection <csv> --matlab <json>` for each of the three.
  - All pass: U2 is done. Mark it in the plan's U2 row.
  - Any fails: find out whether the script or the viewer is wrong, fix it, and tell the project owner the same day.
  - Compare the client's PNGs with the `-viewer.svg` files by eye, and record what you see.
- If the client's run fails in MATLAB, help through the project owner. The guide's "If something goes wrong" section gets whatever the fix was.

## Days 2-4: U5, feature colouring
Plan U5. Its done when: "All Morphframe scalars selectable on Experiment 3; the four priority features checked against MATLAB's values".
1. **Colour by any scalar feature:** the colour-by control lists every feature in the bundle's manifest. One column is fetched on demand, the first time it's chosen, and kept.
2. **Legend:**
   - a continuous colour bar, with a quantile clamp (by default the 1st to 99th percentile, shown on the bar, and changeable);
   - the missing-value colour, with its count;
   - **a cyclic colour map for Orientation**, so −90° and +90° get the same colour. Orientation runs from −89.998° to +89.992°.
3. **The view state:** the chosen feature and the clamp go in the store and the URL, like colour-by today.
4. **Tests:**
   - against `web/fixtures/u5-features/`: the bundle's values and the values the view shows equal the reference after `Math.fround`, for all 50 shapes. That test needs the Experiment 3 data, so it's skipped without it;
   - **missing values with synthetic data,** because Experiment 3 has none: NaN gets the missing colour and is left out of the quantiles;
   - the cyclic map: both ends get the same colour;
   - Playwright on the fixture: choose a feature, see the legend, reload and get the same view.

   The fixture (`web/fixtures/exp1-subset/features/`) has every feature column, so Playwright can use it.
5. **Performance on Experiment 3:** the time from choosing a feature to it being drawn, measured in the WebKit you already have. Record it in your log, against plan §7.1's weekly check.

## Day 5: R2 started
Plan R2: the status strip, a frame-time monitor, the `longtask` observer (Chromium only), a capability check on load, and `webglcontextlost` recovery. Start with the context loss: its done when is "forced context loss recovers without a reload". Use `WEBGL_lose_context` in a Playwright test. R2 finishes in week 8.

## Throughout
- **Review:** B's U3 polish and B's first U4 pieces; C's executables check (task 2 in C's brief).
- **Keep the PRs small, so the reviews are quick.** U5 can go in two PRs: the data and legend first, then the cyclic map and the URL.

## End of week 7, you should have
- [ ] #106, #107 and the week-7 briefs merged
- [ ] Docs-only PRs skip the heavy jobs, shown on a test PR; macOS runs only for converter changes; plan §7.3 updated
- [ ] `check_copied_functions.py` in CI
- [ ] `average_selection.m` read against MATLAB; the client's three selections validated, or the reason they couldn't be
- [ ] U5 merged: every feature selectable, quantile clamp, missing colour, cyclic Orientation, checked against C's reference
- [ ] R2 started, with the context-loss test
- [ ] Your log, with one records PR at the end of the week

<!-- CI test for #109: this PR changes only Markdown; it will be closed, not merged. -->
