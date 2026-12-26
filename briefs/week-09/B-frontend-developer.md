# Week 9 brief: B, front-end developer

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-26.
- **Your week in one line:** the client is still away, so do as much of R4 as GitHub's runners allow. That means real Chrome, Edge and Safari in CI, and a first draft of the minimum spec. The client's laptop and the 4 GB machine stay for later.

Tasks:
- **R4, real browsers in CI** (3 days);
- **R4, the minimum spec draft and a device sheet** for the client's return (1 day);
- the Track Viewer's first showing, measured again (a quarter of a day);
- reviews (the rest).

About 5 days. Read `week-08-review.md` first.

## How we work (week 7's rules, plus three from the week-8 review)
- **PRs:** you push your own branches and open your own PRs; the project owner merges.
- **Branches don't need to be up to date** with `master` to merge.
- **A failed `master` run** is fixed first, by the author of the last merge. Read which job failed first: a macOS job that never got a runner isn't a code failure.
- **Reviewers: name one in each PR, and wait** for their approving comment.
- **Records:** log entries go in the work's PR, plus one records PR at the end of the week.
- **Flaky tests:** a test that fails once and then passes goes in your log, with its name and output.
- **Git outside the sandbox:** `git switch --no-track -c <branch> <start>`, and push by name. `.git/config.lock` is the sandbox's placeholder.
- *New:* **name what you checked.** A claim about "all browsers" names each one checked, and where (which runner, which version). A claim that something isn't supported names where you looked (review problem 1).
- *New:* **timings need a quiet machine.** A timing that goes into a doc or the plan is taken with a load average under 1, and says so. A runner's timing says which runner (review problem 2).
- *New:* **target `master`.** Stack a PR only when it needs unmerged code, and retarget it before its base merges (review problem 7).

## Where things are

| What | Location |
|---|---|
| Repo | `https://github.com/Laura190/ShapeSpaceExplorer`, `master` at `ef6709d` or later |
| Plan rows | `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6 R4 (and R1's device note); §8 line 9; §9.2 Q4 and Q10 |
| Playwright | `web/viewer/playwright.config.ts` (projects `chromium`, `firefox`, `webkit`); CI job `browsers` in `.github/workflows/ci.yml` |
| Device facts the app already reads | A's R2 capability check (`src/status/`), R1's budget from `deviceMemory` (`src/explorer/limits.ts`) |
| Timings | `briefs/week-08/exp3-performance.md`, your `r1-exp3` and `u4-exp3` results (week-8 log) |
| Guide page for browsers | `docs/viewer_browsers.markdown` (A's page; its "*to be confirmed after R4*" lines are yours to fill) |
| Your log | `briefs/week-09/B-engineering-log.md` (create it) |

Disk: **2.8 GB free.** Don't install browsers here: everything new this week runs on GitHub's runners.

## Days 1-3: R4, real browsers in CI
§8 line 9 wants current Chrome, Edge, Firefox and Safari. CI runs Playwright's own builds of the three engines, and CI's Firefox has no WebGL2, so the Explorer's plot is never tested there (review problem 3). The repository is public, so runner minutes, macOS included, cost nothing.

1. **Look first, half a day, and write it in your log before building anything.** For each of these, what is on which GitHub runner image (`ubuntu-24.04`, `windows-latest`, `macos-latest`), at which version, and whether WebGL2 works there with the scatter plot:
   - Google Chrome and Microsoft Edge, through Playwright's `channel: 'chrome'` and `channel: 'msedge'`;
   - Firefox: Playwright's build on Windows or macOS (does either have WebGL2?), and the installed Firefox if Playwright can't drive it;
   - real Safari on `macos-latest`, through `safaridriver` (it needs `sudo safaridriver --enable`). Playwright can't drive real Safari, so this needs a WebDriver client. Check the licence of the one you choose against `web/tools/licence_policy.toml`.

   Name the runner image documentation or the command output for each answer.
2. **Chrome and Edge:** add Playwright projects for both, and run the **whole e2e suite** in them. That should be most of the gain for the least work.
3. **Firefox with WebGL2:** if a runner gives Firefox WebGL2, run the specs that skip without it (the lasso, the rectangle, R1's dialog, the Explorer's axe check) there.
4. **Real Safari:** a smaller set, written for WebDriver: open the fixture; the three tabs; a selection with its average; the Slicer at another slice count; a Track Viewer step; colour by a feature; and axe-core run in the page (it runs in any browser), reporting violations.
   - **Opening a folder is the hard part.** WebDriver may not be able to set a folder on `<input webkitdirectory>`. Find out first.
   - If it can't, you'll need a test-only way in: for example, a build made with its own mode that can load the fixture from the preview server. **That must never be in the production build:** Release 1 never loads data over the network (§8 line 7). Add a check that the production `dist/` doesn't contain it.
   - **Write a short design note** (in the PR or your log) and get A's agreement before writing the code.
5. **One workflow, not required:** for example `.github/workflows/real-browsers.yml`.
   - It runs on pushes to `master` that change `web/viewer/` or the workflow, once a week, and by hand (`workflow_dispatch`, so it can be run on a branch). Not on every PR: the required checks stay as fast as they are.
   - Generous timeouts, because macOS runners can take 15 minutes to start.
   - The owner of a red result is whoever merged last, as for `ci.yml`.
6. **Read every result.** A failure in a real browser is a bug until shown otherwise: fix it, or write it down with its output. Put a table in your log: each browser, its version, its runner, what ran, what passed.

The R4 row in the plan gets a dated note: what CI now covers, and what's left for real hardware (the client's integrated-graphics laptop, an 8 GB machine, Safari on a real Mac with a screen and GPU).

## Day 4: the minimum spec draft and a device sheet
- **A first draft of the minimum spec,** in `docs/viewer_browsers.markdown`, marked "*draft until R4's devices*". Base every line on a measurement and name it:
  - the browsers and versions that passed in CI;
  - memory: **8 GB is the smallest machine we can test** (project owner, 2026-12-26), so the spec states 8 GB as tested. Below that, say "may work, not tested", with the evidence: the page process peaks at about 1 GB on Experiment 3 (`exp3-performance.md`), and R1's budget drops to 50 MB at 4 GB or less;
  - graphics: what A's capability check warns about (no WebGL2, missing extensions, software rendering);
  - processor and cores, from the timings, labelled with the machine.

  A reviews the page, since it's A's.
- **`briefs/week-09/r4-device-sheet.md`:** what to do on the client's integrated-graphics laptop and on an 8 GB machine (the smallest available), so that R4's hardware part takes one sitting when it can happen.
  - It's written for a non-developer: open the Pages viewer, open Experiment 1 (and Experiment 3 if they have it), do a short list of actions, and write down what the status strip and R1's dialog say (frame rate, "slow rendering", projected time and memory) and how long things take.
  - About 20 minutes.
  - A adds it to `client-return.md` as an optional task.

## Day 5: the Track Viewer's first showing, measured again
- Your week-7 figure was 1.25-1.52 s; A's script measures 382-575 ms. Measure on `master` with A's method (the page's clock, from the tab's click to `current-contour`), on a quiet machine, three runs. Write down which figure stands and why they differed.
- Only if it's still over a second: move the track index read to the background.

## Also: R1's small-device path, without a small device
No 4 GB machine can be tested (project owner, 2026-12-26). R1 still picks a 50 MB outline budget when `navigator.deviceMemory` reports 4 GB or less. Add an e2e test that fakes `deviceMemory` (an init script, Chromium-based browsers only, since only they report it) and checks the budget and R1's dialog figures. That is how that path is tested from now on.

## Reviews
- **A's viewer licence notices** (they touch the build).
- **A's `npm run perf -- --url`.**
- **C's Experiment 3 fidelity check,** where it uses `npm run validate`.

## End of week 9, you should have
- [ ] A log entry on what each runner offers (versions, WebGL2), with sources.
- [ ] Chrome and Edge running the whole e2e suite in CI.
- [ ] Firefox's WebGL specs running somewhere, or the reason they can't.
- [ ] Real Safari running a smoke set with axe-core, or the reason it can't. No test hook in the production build.
- [ ] `real-browsers.yml`, its results read, and a table in your log.
- [ ] The minimum spec draft in `docs/viewer_browsers.markdown`, and `r4-device-sheet.md`.
- [ ] The Track Viewer's first showing measured again.
- [ ] An e2e test of R1's 4 GB path with a faked `deviceMemory`.
- [ ] The plan's R4 row updated; your log, and one records PR.
