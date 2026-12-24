# Week 6 review

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-24.
- **Reviewed:** `master` at `7b2d1af` (PRs #94 to #105), the open PRs #106 (C's guide fixes) and #107 (A's closing log), the week-6 briefs and logs in `briefs/week-06/`, and the CI runs.

## Verdict: week 6 is complete

Both views planned for the week are merged:
- **U2:** the Explorer's average, with its reference shape, the overlay and the exports (#96);
- **U3:** the Space Slicer's working view, with both CSVs byte-identical to the client's (#98).

Everything else in the briefs is done or has a recorded decision. A also did the five week-3 follow-ups that had been lost on `a-week3-docs` (#104). C made the executables smaller and dropped licences P5 would otherwise have to ship (#101).

What's still open:
- **#106 and #107** are green and approved but not merged. #106 is C's guide fixes after A's two reviews; #107 is A's closing log entry.
- **U2's "done when"** needs the client's MATLAB check on three selections. The script and the selections are ready, but `average_selection.m` has **never been run**, because there's no MATLAB here. The client's run in week 7 is its first.
- **The client's answers to the week-6 brief aren't in the repo:** their comments on the app, their own selections, the Mac question and the week-9 days. The three proposed selections are used unless they sent their own. The Intel Mac question no longer matters, because the owner decided there's no Intel executable (Intel Macs use pipx). The week-9 days are needed this week.
- **The PyInstaller licence entries** stay "proposed". The project owner hasn't decided, and nothing needs them before P5.

| Brief item | Owner | State | Where |
|---|---|---|---|
| Week-6 briefs merged on day 1 | Project owner | **Done** | #94 |
| B's `0a57171` merged | B | **Done** | #97 |
| PyInstaller licence in plan §3 | A, project owner | **Recorded: not accepted yet**, stays proposed | Plan §3 |
| `a-week3-docs` resolved | A | **Merged** into #95; its five lost follow-ups done | #95, #104 |
| Intel Macs | Project owner | **No Intel executable in Release 1**; pipx instead | Plan P1 |
| GitHub issues for M3 | Project owner | **Dropped**: the logs and PRs are the record | A's log |
| U2: medoid and average, overlay, exports, camera | A | **Merged** after B's review. Every golden index set of Experiment 1, selected in the store, gives the golden reference and a mean within the gate | #96 |
| `average_selection.m`, `validate --selection`, three selections | A | **Merged; not yet run in MATLAB** | #96, #95, `briefs/week-06/client-selections/` |
| U3: slices, bounds, strips, squares, coalesced restarts | B | **Merged.** Strips through the view against golden: worst error 1.26e-8; both strips in 0.43-0.47 s in browser workers | #98 |
| Both CSVs byte-identical to the client's at 5 × 5 | B | **Done** (test on the real bundle) | #98 |
| Picture check against the client's `.eps` | B | **Done**: all ten strip shapes match in order and orientation | B's log |
| One shared engine for U2 and U3 | A, B | **Done** (`store/engine.ts`; one pool, cancels 100 ms apart across views) | #96 |
| Converter guide pages, first draft | C | **Merged**, building in CI. Reviewed twice by A, after merge; fixes in #106 | #99, #102, #106 |
| U5 reference values | C | **Merged.** 50 Experiment 3 shapes, read with h5py alone. No missing values exist, so U5 needs a synthetic test | #100 |
| P5 licence list; unused packages left out | C | **Merged.** Executables now 57 MB on Windows, 33 MB on macOS, 75 MB on Linux. GPL-3.0 readline and Pillow are gone | #101, #102 |

## Checked today, on `master` `7b2d1af`
- **Viewer:**
  - 457 unit tests pass with the example data (444 pass and 8 are skipped without it);
  - typecheck, lint and build are clean.
- **`npm run validate`:** on `bundles/exp1`, with the golden file and the client's group CSV, **36 passed, 0 failed, 0 skipped**. On the fixture, 30 passed and 6 skipped.
- **Converter:** 325 tests pass and 3 are skipped (the Windows-only ones), with the real data present. Ruff check and format are clean.
- **Tools:** 45 pass. The one failure needs a git checkout, and my copy is an export (as last week); CI passes it.
- **CI timing,** from today's runs:
  - the 11 required checks finish in **2 to 2.5 minutes** (the Windows converter job is the slowest);
  - runs that took 11-15 minutes were the macOS job **waiting for a runner**. That job isn't required, so it never held up a merge.

## Problems found
1. **PR churn, and CI reruns.** Of the 12 PRs this week, 6 changed only logs or records (#95, #97, #102, #103, #105, #107). With "Require branches to be up to date before merging" on, each merge put every other open PR out of date. Each one then had to be updated by hand, and CI ran again: about 2.5 minutes of waiting, every time. The pull-request history shows the "Merge branch 'master' into …" commits that this caused.
   - **Fixed today, with the project owner's yes:** "branches up to date" is **off** on `master`. The 11 required checks stay. CI still runs on every push to `master`, so two PRs that break each other show up on the next master run.
   - **New rule for everyone:** if a `master` run fails, the author of the last merge fixes it first, before anything else.
   - **Also new, from the project owner:** each team member now **pushes their own branches and opens their own PRs**. The project owner still merges.
   - **Fewer records PRs:** a log entry goes in the PR of the work it describes. Anything else waits for **one records PR per person, on the last day of the week**.
   - **For A, day 1:** PRs that change only Markdown skip the heavy jobs. This includes `briefs/`, `docs/` pages and `*.md` files. The skipped jobs report success, so they still satisfy the required checks.
2. **A PR was merged before its review.** #99, the converter guide, was merged before A had read it. A's review then had to come back as follow-ups, and needed a second PR (#106). **Rule:** a PR that names a reviewer in its description waits for that review. The project owner merges once the reviewer has approved.
3. **Some U2 work is unproven.** `average_selection.m` has never run, and `check_copied_functions.py` (which checks that the copied MATLAB functions match the originals) has never been in CI. If the script has a bug, we find it in front of the client. A's brief adds the copy checker to CI, which is cheap, because it's Python. A also reads the script line by line against `InteractiveShapeSlicer.m` before the client runs it.
4. **The `.git/config.lock` that C hit twice isn't a stale lock.** It's one of the session sandbox's placeholder files: it shows up as `/dev/null`, owned by `nobody`. So inside the sandbox nothing can write `.git/config`. That's why `git switch -c … origin/master` half-failed: it writes the branch's upstream into `.git/config`. **Rule:** run git commands that create branches, set upstreams or push outside the sandbox. Never delete or move the placeholder.
5. **The macOS runners.** Jobs went unassigned ("not acquired by Runner of type hosted") on #100 and #101 and on two master runs. Each time, the run stayed incomplete for 15 minutes. The macOS jobs aren't required, but a converter PR waits for them before it's called ready. A's CI change runs the macOS converter job only when `web/converter/` changes.
6. **The disk is down to 2.0 GB free,** from 3.3 GB. The eleven old worktrees from problem 6 last week are still there: `a-e7`, `a-oxlint`, `a-tech-lead`, `a-week3`, `a-week4` and its four siblings, `a-week5` and `a-week5-e5`. All of them are **clean and merged** into `master` (checked today), including `a-week3` now that #95 has merged. Together they take about 1.7 GB. Removing them needs the project owner's yes. *Update 2026-12-24 (Claude, Opus 5.5, `claude-opus-5-5`):* the project owner said yes, and the eleven worktrees are removed (their branches are kept). The disk now has **3.6 GB free**.
7. **Nothing checks that excluded modules stay out of the executables** (A's note on #101). PyInstaller drops an excluded module silently, so a new import could bring Pillow or readline back without anyone noticing. This goes to C.

## What this means for week 7
- **A is ahead.** U2 is built, so A closes it with the client's check and builds **U5**, the feature colouring, against C's reference. After that, A starts **R2**, which the plan had for week 8. A's first job is the CI change.
- **B is ahead too.** U3's core is merged, so B finishes it in the first half of the week: Equal axes in the URL, the strips' SVG and PNG export, other slice counts, and the move of `formatRanges`. B starts **U4, the Track Viewer,** in the second half, a week early.
- **C:** a light week. Merge #106, get the Windows run in week 9 ready, and add the check on the executables' contents.
- **The client:** the three-selection check in MATLAB, about 30 minutes. Optionally, one more Space Slicer export at another slice count. And the week-9 days.
