# Week 9 review

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-27.
- **Reviewed:** `master` at `2ac3f47` (PRs #136 to #152), the week-9 briefs and logs in `briefs/week-09/`, and the CI runs. No PR is open.

## Verdict: week 9 is complete; Release 1 now waits only on the client

Every task in the A, B and C briefs is merged. B also moved CI's Firefox onto WebGL2 (#145). With week 9, **everything Release 1 needs that the team can do without the client is done or has a named owner in week 10.** What's left is the client's: their checks (U2, U4), the Windows conversion (P1), R4's hardware and Safari selection on a real Mac, P3's review, and P4.

| Ticket | Owner | State |
|---|---|---|
| **`npm run perf -- --url`** | A | **Done** (#140). Experiment 3 opened from the Pages deployment in the same times as from the local build. §8 line 1 has its proof |
| **P5 preparation** | A | **Done** (#141, #142). `web/CHANGELOG.md`, `web/RELEASING.md` with a read-only dry run, the release notes and architecture status drafts. The viewer's `THIRD-PARTY-NOTICES.txt` is written at build time for all **13** production packages, not the 3 the brief named. The status strip now shows the viewer's version and commit, which the dry run found missing |
| **The overlay's read path** | A | **Explained** (#144, `briefs/week-09/overlay-read-path.md`). The read isn't the cost and `Blob.slice` isn't the memory. **Painting 1,000 SVG paths, about 600 ms, is the largest part**; building the SVG text takes about 210 ms. Neither tried change was kept. A canvas proposal is in week 10 |
| **Guide loose ends, Dependabot** | A | **Done** (#143). The docs gems are re-locked in Ruby 3.3 (activesupport 8.1.4.1), with the project owner's yes; the site builds the same. **There is no keyboard route to a selection** (see problem 1); the guide now says a selection needs a pointer |
| **R4, real browsers in CI** | B | **Done** (#145, #146, #151). Real Chrome and Edge run the whole e2e suite on Linux and Windows; Firefox runs it with WebGL2 under Xvfb, in `ci.yml` too; real Safari 27.2 and the installed Firefox run a WebDriver smoke set, with no hook in the app and a guard on `dist/`. axe-core: no violations anywhere. **Safari's automated lasso selects nothing** (problem 3) |
| **Minimum spec draft, device sheet** | B | **Done** (#146). 8 GB is stated as the smallest tested; `briefs/week-09/r4-device-sheet.md` is task 6 of `client-return.md` |
| **The Track Viewer's first showing** | B | **Measured again:** 0.6 s from the click to the painted frame. #126's canvas saved 300 ms. `perf`'s end point stops before the paint (problem 4) |
| **R1's 4 GB path** | B | **Tested** with a faked `deviceMemory` (`e2e/small-device.spec.ts`) |
| **P3, the guide on runners** | C | **Done** (#138, #149). Both routes run as written on Windows, macOS and Linux. Found: **Ubuntu 22.04's Python is too old for pipx**, which the guide didn't say. The person-only items (SmartScreen, Gatekeeper, dragging into PowerShell, controlled folder access) are on the P1 checklist |
| **Experiment 3 fidelity** | C | **Done** (#137). Five selections, from all 37,818 shapes down to one track of 181: the same reference shape, means within **5.0e-9** of the numpy port read from the `.mat` files (gate 1e-5). This checks the data path at Experiment 3's scale; the port matches MATLAB on Experiment 1 |
| **P5, executables on Python 3.13** | C | **Done** (#139). All three on **3.13.17** (3.13.18 has no Windows or macOS build), pinned in the workflow, checked by each smoke test; CI still tests 3.12. `THIRD-PARTY-LICENCES.txt` is written by the workflow, and `--release` refuses a "TO BE CHECKED" note |
| **Microsoft's runtime terms** | C | **Read** (#148), given to C by the project owner, who agreed on 2026-12-26 to ship on three terms. The changes are week 10 |
| **Pillow alert** | C | **Nothing to raise it to:** no fixed release exists, and Pillow is development-only and kept out of the executables |

### Decisions by the project owner this week
- Yes to the PyInstaller executables under GPL v3 terms, and to Python 3.13 (2026-12-26, confirmed to me directly).
- No 4 GB test machine; 8 GB is the smallest.
- Re-lock the docs gems in Ruby 3.3 now.
- One tag for the viewer and converter; **the converter is released as 1.0.0** with the viewer (2026-12-27, to me).
- No keyboard selection for Release 1; ask the client during R4.
- Ship the Windows executable on #148's three Microsoft terms.
- Still client-away in week 10; the upstream dry run (P6) stays out (2026-12-27).

### The acceptance checklist (§8) after week 9

| # | Line (short) | State |
|---|---|---|
| 1 | Experiment 3 opens from a folder, from Pages | **Shown**, on the Pages deployment (#140) |
| 2 | Lasso and rectangle, exact average, a warning | **Shown**, except in Safari (line 9) |
| 3 | Space Slicer matches MATLAB on Experiment 1 | **Shown** |
| 4 | Track Viewer; labels 1-114 | **Shown**; the behaviour check is the client's |
| 5 | Colour by any scalar feature | **Shown** |
| 6 | Outline memory within budget; units | **Shown** here; an 8 GB machine in R4 |
| 7 | No request carries bundle data off the machine | **Shown**: `npm run perf` fails on any request, locally and from Pages |
| 8 | Golden validation passes | **Shown** for Experiment 1 against MATLAB, and for Experiment 3 against the numpy port. U2's three selections in MATLAB are the client's |
| 9 | Chrome, Edge, Firefox, Safari, the minimum spec | **Real Chrome, Edge, Firefox in CI; real Safari's smoke set passes but its automated lasso doesn't.** A release gate until a real Mac answers (R4) |
| 10 | A non-developer converts | **The client** (P1) |

## Checked today, on `master` `2ac3f47`
- **Viewer:** typecheck and lint clean; the build writes `THIRD-PARTY-NOTICES.txt`. **597 unit tests passed** in 52 files with `SSE_EXAMPLE_DATA`, C's five Experiment 3 selections included.
- **`npm run validate`** on `bundles/exp1`, with the 23 December group CSV: **36 passed, 0 failed, 0 skipped.**
- **Converter:** **393 passed, 4 skipped** with the data; ruff clean. **Tools:** 63 passed, plus the known `git archive`-only failure.
- **CI on `2ac3f47`** was still waiting for runners when I checked; the run before (`6a7a23f`) and Pages are green. The first `master` run of `real-browsers.yml` (51976647687) passed all 7 jobs.

## Problems found
1. **A claim no one had checked went from a log into a brief, then into the guide.** B's week-8 log said "the Slicer's squares and Open its track are the keyboard route to a selection". **My week-9 brief for A repeated it**, and the guide was about to say it. A checked every `select(` call in `src/` and found that only the plot selects. Week 8's rule ("name what you checked") caught it, but only at the last step. A's week-8 note on `readOutline` was wrong the same way. **From week 10:** a brief that passes on a claim from a log says it's unchecked, or I check it first. That applies to me.
2. **GitHub's macOS runners cost the team hours.** A macOS job that gets no runner is cancelled 15 minutes after it was queued, with no steps run. That happened to Safari's smoke job four times and to the macOS converter job several times (#146, #149, and `master`'s own runs). Each time, rerunning that one job got a runner. Nothing in our workflows causes it, so the rule stands: read which job failed, then rerun that job. Don't wait on macOS before merging a change that doesn't touch the converter or the WebDriver set.
3. **Safari's automated lasso selects nothing.** Every step of the WebDriver set passes in Safari except the lasso. The page receives the right mouse events on the canvas, and in the last run safaridriver's actions call didn't answer at all. That points at safaridriver, not the viewer, but nobody knows whether a person's lasso works in Safari. It's a **known failure** in the smoke set (which fails if it starts passing) and a **release gate** in `RELEASING.md` step 0: a real Mac confirms it (device sheet step 3), or the notes and the guide say selection doesn't work in Safari.
4. **`npm run perf` stopped before the paint.** It timed until an element existed, which is before WebKit paints the frame; the paint was most of the wait (B's Track Viewer, A's overlay). A has added `overlayPaintedMs`. **From week 10:** a time in the guide or the plan is to the painted frame.
5. **A PR merged before a reviewer read part of it:** C reviewed #146's Windows and macOS parts after the merge (A was the named reviewer and had approved). No harm came of it, and C found two small things (the Windows permission test gap, the concurrency group, fixed in #151). Where a PR spans two people's areas, name both reviewers.
6. **Disk: 2.7 GB free (98%).** A removed the Ruby image and build copies the same day. Keep doing that: anything downloaded for a check is deleted when the check is done.

## What this means for week 10
The client is still away and P6 stays out (project owner, 2026-12-27). **Week 10 is short on purpose:** it closes the last no-client items and rehearses the release, so that release day is one hour after the client signs off. A busy week of work that isn't needed would only add risk to a finished release.
- **A:** `perf` to the painted frame everywhere; the release rehearsal (a `release=true` executables run, every RELEASING step that publishes nothing); `WEB_VIEWER_PLAN.md`'s status; `client-return.md` brought up to date; reviews.
- **B:** the overlay drawn on a canvas (A's proposal; B did the Track Viewer's); the Windows unreadable-file test; the guide's memory paragraph; reviews.
- **C:** the 3.13.17 executables' native libraries listed again; Microsoft's terms put into the Windows licence file, the UCRT left out, a `release=true` run passing on all three; `pipx install` timed on a quiet machine.

Then the plan's weeks 11 and 12 (P4 UAT, P5, P6) start the week the client is back.
