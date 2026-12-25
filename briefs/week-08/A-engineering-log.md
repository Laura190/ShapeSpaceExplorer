# Week 8 engineering log: A, tech lead

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Started:** 2026-12-25.
- **Brief:** `briefs/week-08/A-tech-lead.md` (on `week-08-briefs`, #121, not merged when I started). Newest entries at the bottom.

## 2026-12-25

### Day 1, set-up
- **Worktree:** `.claude/worktrees/a-week8`, new branch `a8-r3-errors` from `origin/master` `d14c1f5`. `npm ci` there (154 MB; 3.4 GB free on `/` before).
- #121 (the week-8 briefs) was the only open PR. My log goes in `briefs/week-08/` beside it: different files, so no conflict whichever merges first.

### Days 1-2, R3: what had a test before, and what didn't
| Error path | Before R3 | Gap |
|---|---|---|
| Newer `format_version` | Unit (`bundle.test.ts`) and e2e (`open-bundle.spec.ts`), on the generator's bundle | Not on the fixture |
| Older `format_version` | Nothing. The message was "Unknown format version 0.", without the viewer's version | Message and both tests |
| No tracks layer | `tabProblems` disables the tab with a reason (U1), no test | e2e |
| No features layer | The colour-by menu just had no Features group: nothing said why | Message and e2e |
| A file that can't be read after the folder was opened | Unit only: `local-folder.test.ts` maps `NotReadableError` to `FolderReadError`; `source.test.ts` a file that got shorter. Never in a browser, and each view worded it its own way: the average and the Slicer showed the raw `Could not read "…" (NotReadableError: …)`, the Track Viewer the same, the feature legend and the track index `…. If the folder was moved or changed, open it again.` | One wording; e2e for each layer read after open |
| A file gone from a directory handle or a dropped folder | `NotFoundError` at read time became "The bundle is missing a file: No file … in the opened folder." | It was listed at open, so it is "can no longer be read" |
| A damaged file (sha256) | Never checked by the viewer. The contract test (Node) and the L1 check page (one chunk) check hashes | The check, its placement, timing, tests |
| A recent folder gone or refused (Chrome, Edge) | Messages in `app.tsx`, unit test of `requestRead` | Not e2e: Playwright's Chromium can't drive `showDirectoryPicker` without a real gesture and a real folder handle. Left as unit-tested |

### Days 1-2, R3 built (branch `a8-r3-errors`)
- **`src/data/errors.ts`:** one wording for read problems, used by the store and every view (average panel and its overlay, the Slicer's strips, the Track Viewer's contours, the feature legend, the track index, the CSV export). A file that can't be read: "`<path>` can no longer be read: it was moved, deleted or changed after the folder was opened, or the browser no longer has permission to read it. Open the bundle folder again (with "Open bundle folder" or by dropping it on the page)."
- **`LocalDirSource`:** a `NotFoundError` from reading a file that was in the folder's listing at open becomes `FolderReadError` ("the file is no longer in the folder"). A path never listed is still `NotFoundError`.
- **Older format version:** "This bundle uses format version 0, but this viewer reads version 1. Convert the analysis again with the current sse-convert." (The newer case already named both.)
- **No features layer:** the colour-by menu shows a disabled "Features: none in this bundle", tooltip "This bundle has no features layer: it was converted without shape features." No tracks layer: the existing disabled tab and tooltip, now tested.
- **sha256: `src/data/checked-source.ts`,** a `DataSource` wrapping the folder's. **Decision: once per file, at its first read.**
  - A whole-file read hashes what it read (no extra I/O).
  - The first range read of a file (outline slots and chunks) reads the whole file, hashes it, and serves the range from those bytes; concurrent first reads share one read. Later reads are plain.
  - A pass is remembered while the bundle is open; a mismatch fails every later read of that file with "`<path>` is damaged: its contents do not match the checksum in manifest.json. Copy the bundle again from where it came from, or convert it again with sse-convert." A failed read (not a mismatch) is not remembered.
  - Not chosen: hashing at open (all 148 MB of Experiment 3's outlines read before anything shows); hashing every read (a 4 KiB slot can't be checked against a whole-file hash without reading the file each time).
  - Without `crypto.subtle` (not a secure context) nothing is checked; the viewer runs on `https:` and `localhost`, so this doesn't happen in use.
- **Cost on Experiment 3** (WebKit, `npm run perf`, this machine; see `exp3-performance.md`): the first whole-selection average hashes all 37 outline chunks, **147.7 MiB in about 1.5 s of hashing**, overlapped with the reading and averaging. The first all-shape average took 5.5 s against 5.1 s for the second in the same run (4.6 s against 3.7 s in another run): **about 0.4-0.9 s once per open**, nothing after. Points (2.1 MB) and a feature column (151 KB) cost a few ms. Drawing one shape from an unchecked chunk reads 4 MiB instead of 4 KiB, once per chunk.
- **Tests:**
  - `e2e/r3-errors.spec.ts`, 10 tests, each on a copy of `web/fixtures/exp1-subset` broken in the test (nothing broken is committed): a deleted feature column, a feature column with its permission removed (`chmod 000`), deleted outline chunks (the average panel names one, draws no figure, and another feature still colours the plot), a deleted tracks block; `format_version` 2 and 0; no tracks layer; no features layer; a damaged feature column and a damaged outline chunk (byte 200,000 flipped, far from the first slot). **WebKit here: 10 of 10 passed on the first run**, and the whole WebKit suite 50 passed, 7 skipped.
  - Unit: `checked-source.test.ts` (8: whole read once, damaged points and chunk, shared first read, bad range not read, abort, no manifest, unlisted file); `source.test.ts` (a listed file gone at read time); `bundle.test.ts` (older version).
- **Browsers:** in WebKit, a deleted or `chmod 000` file read through the folder input gives `NotReadableError`, so `FolderReadError`. Chromium and Firefox are left to CI.
- **CI's Firefox failed 2 of the 10 on #123's first run,** the two feature-column tests (deleted, and `chmod 000`): the legend said "Could not read the bundle: The operation was aborted." Firefox rejects the read of a file that's gone or unreadable since the folder was opened with a `DOMException` named **`AbortError`**, though nothing was cancelled, and `asNotFound` (`local-folder.ts`) passed every `AbortError` through as a cancel. Now only an `AbortError` while the caller's signal is aborted counts as a cancel; any other is `FolderReadError`. New unit test in `local-folder.test.ts`. Not a flaky test: it failed on all three of CI's retries.
  - Chromium and WebKit passed all 10 on CI's first run.
- **PR:** #123, reviewer B.

### Days 2-4, the Experiment 3 performance pass (branch `a8-perf`, stacked on `a8-r3-errors`)
- **`npm run perf -- --bundle <folder>`** (`web/viewer/scripts/perf.mjs`): builds, serves with `vite preview`, drives Playwright's WebKit, prints a table, writes JSON. Results and the machine: `briefs/week-08/exp3-performance.md`. The plan's §7.1 row now says how to rerun it weekly; §8's memory line has the first numbers.
- **`window.sseViewer`** (`src/status/diagnostics.ts`): read-only figures for the script, the sha256 check's counts and the outline cache's bytes against its budget. Nothing in the app reads them.
- **Three things the first run got wrong, fixed before any number was kept:**
  - **Opening "took" 25.6 s.** That was Playwright handing the folder's 1,000-odd files to the browser for `setInputFiles` (22-25 s every run), not the app (read 66 ms, drawn 768 ms). Every time is now taken on the page's clock, from the folder input's `change` event, the lasso's `pointerup`, and so on, until the result shows (`waitForFunction` with `raf` polling returning `performance.now()`).
  - **The lasso missed 11 points** at the plot's edge (37,807 of 37,818). The script zooms out one wheel step first.
  - **The Slicer step timed nothing:** 5 × 5 is the Slicer's default. It now times the first showing (5 × 5), then 3 × 3 and back to 5 × 5.
  - Also, the memory sampler found no process: Playwright's Linux WebKit is the WPE build, whose page process is `WPEWebProcess`, not `WebKitWebProcess`.
- **Heap profile without Chromium:** WebKit can't report its heap to the page, but on Linux the page process's RSS can be read from `/proc`, as E5 did for Chromium's renderers. That answers §8's line, so I didn't ask to install Chromium. Disk is unchanged.
- **Three runs, medians** (WebKit, headless, i5-3550, 7.7 GB):
  - open until drawn 1.19 s;
  - 60 fps idle, 9.2 fps panning;
  - all-shape average 5.70 s the first time (with the sha256 check), 5.03 s the second; the overlay 1.4 s and 0.7 s after that;
  - a feature 188 ms the first time, 136 ms again;
  - Slicer 5 × 5 2.53 s;
  - Track Viewer first showing 575 ms.
  - Outline cache peak 3.9 MiB of 64 MiB; page process 440 MiB opened, peak 915-973 MiB.
- **Those runs were under load** (B's review of #124: the same machine, 1.5-2.5× faster when nobody else was testing). Rerun after B's review, three runs at a load of 0.7-0.8 before each:
  - open 0.66 s;
  - panning 23.3 fps;
  - all-shape average 3.96 s first (hashing about 1.0 s, overlapped), 3.51 s second;
  - features 77 ms, then 89 ms again;
  - Slicer 5 × 5 1.49 s;
  - Track Viewer 382 ms.
  - Memory is the same: peak 932-1,010 MiB.
- **Changes to the script from that review:**
  - it records the load average and warns when the machine was busy before a run;
  - the JSON goes to `test-results/`, which git ignores;
  - it answers R1's cost dialog with "Run it" and records the projected time. That was checked on B's `b8-r1` merged with this branch in a throwaway worktree: projected about 3.9 s, measured 3.70 and 3.42 s.
- **This corrects my review of #129:** R1's projection is close on a quiet machine, not "a quarter low". I posted the correction there.
- **CI on #124 failed once** in "Converter version raised when the converter changed": `fatal: couldn't find remote ref a8-r3-errors`. That run's base was still the deleted R3 branch. It is not flaky and not the code: the next push runs against `master`.

### Slow steps (over a second, or feeling stuck): suggestions, not fixed this week
1. **The overlay after a whole-selection average** takes 0.7-1.6 s more, and the page process grows by about 300 MiB while it runs, in both runs; the average itself adds less. It reads 1,000 sampled outlines as 1,000 single 4 KiB slot reads (`readOutline` in `stream-mean.ts`), through `File.slice()`. **Suggestion:** read them through the outline cache (E2), which batches a chunk's shapes into one whole-chunk read when enough of them are wanted, and check whether WebKit's `Blob.slice` reads are what holds the memory. Owner: A (U2's code), week 9 or 10.
2. **The all-shape average, 5-5.7 s,** shows progress the whole time, so it doesn't feel stuck. It is R1's case (B): the dialog's projected time should be about 5 s on this machine in WebKit.
3. **The Space Slicer's first showing, 2.5 s:** the toolbar shows "Averaging the strips… N%" throughout. Not stuck. No change suggested.
4. **Panning at 9-11 fps** is headless WebKit without a GPU, and the strip shows the low rate as it should. Measure on real hardware in R4 before drawing any conclusion.
5. **The Track Viewer's first showing was 0.49-0.59 s here,** against B's 1.25-1.52 s on #112. Not over a second here. My run comes last, after the averages and the Slicer, but the tracks files hadn't been read by then. One guess, not checked: B's figure included the first paint of the tab's panels. **Suggestion:** B reruns their measurement on `master` with this script's method (page clock, from the tab's click to `current-contour`) before moving the index read to the background.

### Day 3, review of C's format-spec page (#122)
- Read the whole diff and approved it in a comment, with four points that don't block it:
  1. `build_format_page.py`'s `GITHUB_BLOB` names the fork. It belongs on P6's checklist, which I'll add to the plan's P6 row once #122 is merged.
  2. `read_bundle.py` turns a missing file into a traceback (it catches only `ValueError`).
  3. The spec's opening still says the viewer reads "from a web server"; in Release 1 it's the folder only.
  4. The empty site search C found: mine, fixed in #125.
- CI was green apart from the macOS converter job, still queued (not required; C to read its result).

### Day 4, dry run of the §8 acceptance checklist
- `briefs/week-08/acceptance-dry-run.md`, all ten lines: what proves each, whether it can be shown without the client, what's missing and whose it is. **Seven of ten can be shown today, in part or in full; three need the client** (9: Safari on their Mac; 10: their conversion; and MATLAB's side of 8).
- `npm run validate` rerun on `bundles/exp1` with the golden file and the client's group CSV: **36 passed, 0 failed, 0 skipped** (4.8 s).
- **A gap no list had: there is no brush tool.** §8 line 2 says "lasso and brush". The store has a `'brush'` origin, but nothing sets it; the only selection on the plot is the shift-drag lasso. To decide in week 9 with the project owner: a rectangle brush (about half a day), or reword the line if the client only ever brushed freehand regions.
- Added for line 7: `npm run perf` now records every request after the app loads and fails on any. There were **none** on Experiment 3 (pushed to #124).
- Also for line 1: let `npm run perf` take `--url`, so one run before P4 is against the Pages deployment itself (A, week 9).

### Day 5, the viewer guide pages (#125, reviewer C)
- Four pages at `/viewer-guide/` (the app stays at `/viewer/`):
  - an overview;
  - **Open a bundle folder:** the three ways in, recent folders, the address bar, and a table of every message the viewer gives, R3's included;
  - **The views**, using the UI's own labels;
  - **Browsers and limits.**

  Numbers come from `exp3-performance.md`. What waits on R4 is marked "*to be confirmed after R4*".
- **The site search was empty** (C's find on #122). The repo's own copy of the theme's search template, `docs/assets/js/zzzz-search-data.json`, had `assign pages_array =  | split:` where the theme has `"" | split: ""`: the quotes had been lost, so Liquid built an empty index. I compared it with just-the-docs 0.7.0 and 0.12.0 (gems already on this machine): that line is the only real difference, apart from the newer versions' `lunr/custom-data.json` include. Fixed the line. CI's docs job now fails if the built index has fewer than 20 entries; it's a new step, so it doesn't conflict with #122's page list. **#125's docs job passed**, so the index is built with entries.
- I couldn't build the site locally: the gems here don't match `docs/Gemfile.lock`. CI is the check.
- The plan's P3 row isn't changed in #125, because #122 changes the same row. It gets its line in this records PR, or after #122 merges if that comes first.

### Day 5, the message to the client
- `briefs/week-08/client-return.md`, for the project owner to send when the client is back. Five tasks in the brief's order, with times, about 1 h 15 in all plus the conversion day:
  1. U2's three selections, 30 min;
  2. the Track Viewer against `CellTrackViewer.m`, 20 min;
  3. the optional 3 × 7 Slicer export, 10 min;
  4. a day for the Windows conversion, 1 h;
  5. a first look at feature colouring, 10 min.

  The "before sending" lines name the files to attach.

### Day 5, the brush (#130, reviewer B): the project owner asked for it
- The project owner answered the dry run's question directly: **add a rectangular brush tool.**
- **The dry run's estimate was wrong.** It said regl-scatterplot has no rectangle mode. Version 1.16.0 does (`lassoType: 'rectangle'`); only its `types.d.ts` leaves the option out. So the brush is a few lines in `Scatter.tsx`, not half a day: the points inside are found by the library's own lasso code.
- On the toolbar: **Select (shift-drag): Lasso / Rectangle.** Rectangle selections have origin `'brush'`, which the store had since U1 and nothing set. The choice goes in the hash as `sel=rect`. The lasso is the default.
- Test: on the fixture, a rectangle selects 2-131 shapes, and **no unselected shape lies inside the selected shapes' bounding box** (from the fixture's own scores). WebKit: 3/3. Vitest: 541.
- Still to do once #125 and #130 have both merged: the viewer guide's Explorer section names the rectangle.

### Day 5, C's review of #123 and C's #128
- **C's comment on #123 found two states the converter really leaves.** Both are fixed on `a8-r3-errors` (9391b81), each with tests:
  1. *Converting again while the bundle is open* made a good, newer file look "damaged". A mismatch now reads `manifest.json` again: if it lists another hash, or can't be read, the message is "has changed … open the bundle folder again".
  2. *A killed run's `<out>.tmp`* (marker, no manifest) is named "a conversion that did not finish … run sse-convert again". **WebKit's folder input leaves out the hidden marker**, which the e2e test showed, so the points table without a manifest counts as well.
- #124 and this PR are rebased onto it (`git rebase --onto`, then a force-push with lease, to my own branches only).
- **#128 reviewed: approved** (as a comment: every session shares one GitHub account, so `gh pr review --approve` refuses). The decision note is clear, the script follows the build, and its tests guard the kept texts. Four points for P5, none blocking:
  - a `--release` flag that fails while the Microsoft note still says "TO BE CHECKED";
  - a few lines on replacing libquadmath;
  - **the viewer's MIT notices, which I've taken for week 9**;
  - deleting the drafts once the workflow writes the file.
- **The PyInstaller decision reached me as already made.** #128's last commit and PR comment record "yes to the executables, under GPL v3 terms (project owner, 2026-12-25)". I didn't hear it from the project owner myself, so my report asks them to confirm.

### Day 5, B's R1 (#129) and R5 (#131) reviewed; B re-approved #123
- **#123:** B approved it again at 9391b81 (C's two states). B left two notes, both left as they are: an unreadable manifest also reads as "changed", with the same advice; and "looks like" could soften "a conversion that did not finish".
- **#129 (R1): approved.** Three points, none blocking:
  - **the projection is about a quarter low in WebKit.** Its stream constant is E5's Chromium run; `npm run perf` measured 5.0-5.7 s for all of Experiment 3 against a projected 3.9 s. To recalibrate once #123, #124 and #129 are in. ~~(wrong)~~ *Corrected the same day: the 5.0-5.7 s were taken under load. On a quiet machine the projection is close (3.9 s against 3.42-3.70 s measured); correction posted on #129;*
  - the memory trigger can't fire with `OVERLAY_MAX` at 1,000;
  - a modal on every costly drag is a UAT question.
- **What I owe from it:** after #129, `npm run perf`'s all-shapes step would wait for ever at the cost dialog. *Done the same day in #124 (5275a7e): the script clicks **Run it** and records the projected seconds.*
- **#131 (R5): approved.** Three points, none blocking:
  - the plot has no keyboard selection, so the guide should point to the Slicer and "Open its track";
  - Okabe-Ito's yellow is pale on white;
  - any *serious* axe issues in Chromium or Firefox should go in B's log for R4.
- **Conflicts with #130:** `sel` (#130) and `pal` (#131) sit in the same lines of `hash.ts` and `hash.test.ts`, and both add a line to `Scatter.tsx`'s header. I resolve them in #130, whichever merges first.

### Day 5, the records PRs: B's #132 and C's #133; a Python decision
- **#132 (B's records): approved.** It matches the merges and the brief. B flagged the **Dependabot alerts on `master`**, which are for the project owner or week 9's briefs:
  - one high and six moderate/low in `activesupport`, through `docs/Gemfile.lock` (the docs site's Jekyll build, not anything shipped);
  - one moderate in `pillow`, through `web/converter/requirements-dev.txt` (a dev requirement, left out of the executables since #101).
- **#133 (C's records): approved.** It corrects #128: run #30's Windows and macOS executables carry **Python 3.12.10**, and only Linux has 3.12.16. The 3.12.10 licence text is added and the drafts are remade.
- **My decision on the Python version:** leave run #30 for the week-9 hand-over, and **build Release 1's executables with Python 3.13**, the same patch release on all three systems.
  - Why: 3.12.10 stopped getting security fixes in April 2025, and there are no newer 3.12 binaries for Windows or macOS. 3.13 has current binaries everywhere, and sits between the 3.12 and 3.14 that CI already tests.
  - C does it after the hand-over, as P1/P5 work: rebuild and retest the executables, and add a workflow check that all three report the same Python patch.
  - The project owner can overrule it at no cost before the release builds.
- **#130** is rebased onto `master` after #131 (`sel` and `pal` in `hash.ts`, both kept); CI passes all 12 checks. R5's new dev dependency needed `npm ci` in my worktree, with `--cache $TMPDIR/npm-cache` because the sandbox's npm cache is read-only.

### Git in the sandbox, again
- `git switch -c a8-viewer-guide origin/master` half-failed: the switch tried to write the new branch's upstream to `.git/config`, which the sandbox's read-only `config.lock` placeholder blocks. The working tree and index moved to `master`, but HEAD stayed on `a8-perf`. Nothing was lost: `a8-perf` was committed and pushed. `git symbolic-ref HEAD refs/heads/a8-viewer-guide` finished the switch. **From now on:** `git switch --no-track -c <branch> <start>`, which writes no config, and push by name (`git push origin <branch>`).

### End of week 8
| Brief item | State | Where |
|---|---|---|
| R3: every error path with a Playwright test on the fixture; the sha256 decision in the plan | **Approved by B** (again after C's two converter-made states); ready to merge | #123 |
| `npm run perf` and `exp3-performance.md`, with the heap profile against the budget; §7.1 updated | **PR open**, stacked on #123; reviewer B | #124 |
| `acceptance-dry-run.md`, all ten lines | **Done**. Its one gap, the brush, is now built | this records PR; brush #130 |
| Viewer guide pages, reviewed by C | **PR open**; reviewer C | #125 |
| `client-return.md`, ready to send | **Done** | this records PR |
| Reviews: C's format-spec page | **Approved** with four points | #122 |
| Reviews: B's U4 (Experiment 3 checked, the shape space on a canvas, "Open its track" e2e test) | **Approved**. Noted a likely import conflict with #123 in `TrackPanel.tsx`; whoever merges second resolves it | #126 |
| Reviews: C's licence texts with the PyInstaller decision | **Approved** with four points for P5; the decision is recorded as yes (to confirm with the project owner) | #128 |
| Reviews: B's R1 and R5 | **Approved**, three points each | #129, #131 |
| Not in the brief: a rectangle brush (the project owner asked) | **PR open**, rebased after #131; reviewer B | #130 |
| Reviews: B's and C's records | **Approved**; the Python version decided (3.13 for the release builds) | #132, #133 |
| Log and one records PR | This PR, stacked on #124 | |

**A's list for week 9:** `--url` for `npm run perf`; the viewer's third-party notices (C's find on #128); the rectangle in the viewer guide, with the keyboard route to a selection and a line on Okabe-Ito's yellow; #130's conflicts with #131; the plan's P3 and P6 notes once #122 merges.

Flaky tests this week: none seen. The Firefox failure on #123 failed on every retry: a real difference between browsers, not flakiness.
