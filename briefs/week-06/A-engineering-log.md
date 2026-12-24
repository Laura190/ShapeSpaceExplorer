# Week 6 engineering log: A, tech lead

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Started:** 2026-12-24.
- **Brief:** `briefs/week-06/A-tech-lead.md`. Worktree `.claude/worktrees/a-week6`, branch `a-week6`, from `master` `cbae97b`.

## Decisions this week

| Date | Decision | Decided by | Documents edited |
|---|---|---|---|
| 2026-12-24 | **Release 1 has no Intel macOS executable.** The macOS executable is Apple silicon only (`macos-latest`); Intel Mac users install with pipx. C need not look for an Intel runner | Project owner, asked by A | Plan P1 row |
| 2026-12-24 | **The PyInstaller licence entries are not accepted yet.** They stay "proposed" in `web/tools/licence_policy.toml`. Nothing needs them before P5 | Project owner, asked by A | Plan §3, "Licence check" |
| 2026-12-24 | **No GitHub issues for M2 or M3.** The logs and PRs are the record; the offer is dropped | Project owner, asked by A | This log |
| 2026-12-24 | **One engine per open bundle, shared by U2 and U3** (`store/engine.ts`): one worker pool, the layout, E2's cache, and one `CancelSpacing`, so cancels stay 100 ms apart across views. Closing a bundle aborts jobs before terminating the pool, so views see `AbortError` (B's request) | A, agreed with B | Plan U2 row |
| 2026-12-24 | **The overlay is aligned to the reference**, each outline by `bam` as `shapemean` aligns it, so it sits in the average's frame. MATLAB's Explorer has no overlay; raw outlines would be in arbitrary rotations | A | Plan U2 row |
| 2026-12-24 | **Shape numbers in the panel and the CSV are 1-based**, as in MATLAB; the CSV header says so | A | Plan U2 row |
| 2026-12-24 | **`a-week3-docs` merged into `a-week6`** (three log commits, `0b05641`, `58ea3ed`, `129d040`). Once `a-week6` is on `master`, the `a-week3` worktree can go | A; project owner told | `briefs/week-03/` |

## 2026-12-24, day 1: records

- **The briefs PR:** `week-06-briefs` (`da9a62b`) is pushed and not yet on `master`. #93 is merged (`cbae97b`). The project owner merges the briefs PR.
- **B's closing log entry** (`0a57171`, branch `week5-log-m2`): still local only. Asked the project owner to have B push it as a small PR.
- **`a-week3-docs` (item 3).** Its three commits are log entries only (`briefs/week-03/A-engineering-log.md`, `A-reviews.md`; 43 lines). Besides the oxlint decision, which #90 has carried out, they hold **five follow-ups that were lost** and are not on `master` (checked today with grep):
  1. a realpath check in `FsSource` (`src/data/fs-source.node.ts`), B's finding 2 on #48;
  2. the status line after a drop or picker message (finding 3 on #48);
  3. the `Promise.resolve` nit on #48;
  4. a note on `kind: 'http'`;
  5. a cap on how often `src/workers/pool.ts` replaces a ready spare that crashes (my second-round nit on #43). Today a worker that always crashes after "ready" makes the pool restart spares without end.

  None blocks U2. I'll do them as one small A PR after U2's first merge, and record it here.
- **Licence, Intel Macs, issues (items 2 and 4, and "Throughout"):** asked the project owner; the answers are in the table above and in the plan.

## 2026-12-24, U2: the Explorer (branch `u2-average`)

Worktree `.claude/worktrees/a-week6` (I switch it between `a-week6` and `u2-average`). Rebased onto `master` `1c3f946` (#94, the briefs) before anything was pushed.

| Commit | What |
|---|---|
| `75ce0e9` | `store/engine.ts`: the shared engine (see the decisions). B cherry-picked it onto `u3-slicer`; the same patch is on both branches, so git drops the duplicate when the second one rebases |
| `b2f9cde` | B's `LatestPerFrame` (cherry-picked, unchanged). U2 uses its `isCancel`. A selection changes once per lasso, not every frame, so U2 calls the coalescer directly |
| `dbe3f6c` | The panel: `explorer/selection-average.ts` (medoid in a worker, then E5's exact mean; the overlay through E2's cache, capped at 1,000), `explorer/average-panel.ts` (the state machine), `explorer/export.ts` and `save.ts` (SVG, PNG, CSV), `components/AverageView.tsx`, the camera in `Scatter.tsx`, `readTrackColumns` in `bundle.ts` |
| `8a5d203`, `9963a8f`, `1d5fc36` | The legend swatches' CSS. The #65 e2e test: the engine's worker script now loads when a bundle opens. I fixed it, then took B's text instead, so both branches have the same file |
| `a461805` | The Experiment 1 check (`explorer/experiment1.test.ts`) |
| `2c53e0b`, `e10202a` | The client check: `average_selection.m`, `validate --selection`, `scripts/client-selections.mjs`, the run guide |

- **Tests:**
  - **Unit:** 419 pass and 8 are skipped. Typecheck, oxlint and the build are clean.
  - **State machine:** selection, progress, a newer selection cancels the running one and only the latest is shown, clearing, errors, a filter change that keeps the selection, the hidden tab, overlay errors, and dispose.
  - **Playwright, WebKit only** (the project owner chose WebKit; 321 MB in `~/.cache/ms-playwright`): `e2e/explorer.spec.ts` passes all three tests (the empty hint; lasso → average → CSV round trip and SVG; the camera saved in the hash and restored from it). The app's other e2e tests: 15 passed, 1 skipped (it needs Experiment 3). Chromium and Firefox are left to CI.
  - **Experiment 1 check** (`SSE_EXAMPLE_DATA=/home/camdu/Documents/sse_example_data`): every golden index set, `first_50` to `all` (7,845), is selected in the store and averaged through the engine. Each gives the golden reference index, and a mean within the gate (1e-5). That includes `random_500`, which the store sorts.
  - **`validate --selection`**, on Experiment 1, with MATLAB's golden results for `stack_1` and `random_500` standing in for `average_selection.m`'s output:
    - all cases pass (mean error 8.8e-9 and 3.0e-9);
    - a wrong reference fails;
    - another dataset's bundle gives exit 2.
- **A finding: BAM aligns a shape to itself with R = 511, not 0.** `fft_flip` reverses the samples, so the zero-lag peak is at the last index. MATLAB's average of one shape is therefore the same outline started one point later. It's the same shape, drawn the same. The tests expect this, and the golden cases agree, because the E5 code follows MATLAB.
- **Not done:**
  - `average_selection.m` has **not been run** (no MATLAB here). It uses only the four functions `export_golden.m` already ran, which `check_copied_functions.py` checks (all identical), plus plain file reading. The client's week-7 run is its first.
  - `check_copied_functions.py` is not in CI (it never was).
  - **Edge case:** MATLAB's `findSelectedIdx` maps a brushed point to the **last** shape with equal `SCORE(1:2)`. With duplicate scores, MATLAB could average a different shape from the one brushed. The golden file's `explorer_lookup_matches` is true for all five sets, so Experiment 1 doesn't hit this. The viewer uses indices, not coordinates.
- **Disk:** 2.0 GB free after the WebKit install.

## Three proposed selections (for week 7)

In `briefs/week-06/client-selections/` (README there):
- a small region of 60 shapes round the medoid of all;
- stack 46;
- the left half, 3,922 shapes.

Each comes as a CSV, with the viewer's SVG, and its reference in `summary.json`. All three runner-up gaps are well above rounding.

## 2026-12-24, B's review of U2: approved; fixes in `e05c350`

B's review is in `briefs/week-06/B-reviews.md` on `u3-slicer` (`aebc032`). B ran 419 unit tests, 36 with the example data, and 28 e2e passed and 6 skipped in WebKit.
- **Fixed:**
  - downloads now keep their URL for 10 s, not 1 (finding 1);
  - hiding the Explorer cancels a running average, which runs again when the tab is shown (3, with a test);
  - the note on errors that stay (4);
  - `e.message` in export errors (5).
- **2a, one download helper:** whichever of U2 and U3 merges second switches its callers to `components/download.ts`.
- **2b, not taken:** `formatRanges` lives in `data/groups.ts`, which imports the browser's folder types. `export.ts` also runs in the Node e2e project, where those types break `tsc`. The reason is in the code.
- **After the fixes:** 420 unit tests pass, and the explorer e2e passes in WebKit. `u2-average` head: `e05c350`.
- **B's reply:** B confirmed the fixes and agreed with 2b. In week 7, B will move `parseRanges`/`formatRanges` to a module without DOM imports, so `export.ts` can use them. The follow-up is recorded in `B-reviews.md` (`9d14ace` on `u3-slicer`). B says U2 is ready to merge.

## 2026-12-24, #96 merged; A's review of U3 (#98 at `8009da7`): approved

- #95 and #96 merged (master `1cd14c3`). U3 merged second, so B moved every download to `components/download.ts` (2a) and removed U2's copy from `explorer/save.ts`.
- **What I read:**
  - the whole diff: the layout, the strips and their state, `SlicerPanel`;
  - the merge of master (both sides kept in `app.tsx`, `style.css` and the plan table);
  - the shared download helper.
- **What I ran on `8009da7`:**
  - typecheck and lint clean;
  - 453 unit tests pass with `SSE_EXAMPLE_DATA`. These include the golden 5 × 5 bins and references through the view's own code, and both CSVs byte-identical to the client's;
  - build clean;
  - Playwright in WebKit: 29 passed and 6 skipped, the same as B's run.
- **No blocking findings.** Two notes for week 7's polish, which B already plans:
  - "Equal axes" lives only in component state, so it is lost when the page reloads. Worth putting in the settings or the hash, like the slice counts.
  - The strips have no SVG/PNG export yet, which week 7 already includes.

## 2026-12-24, A's review of C's U5 reference (#100 at `49054fd`): approved

- **What I read:**
  - `scripts/u5_reference.py`;
  - `tests/test_u5_features.py`;
  - the fixture's README and the JSON;
  - the plan's U5 row.

  The fixture's 0-based index is the bundle row, as `BUNDLE_FORMAT.md` §shape index says. The shape order is C2's check: `CellShapeData`, `BigCellArray` and `Morphframe` share one order.
- **What I ran with the example data:**
  - the 5 U5 tests pass, including the two that need the Experiment 3 bundle and the `.mat` file;
  - the script, run again on `Morphframe.mat`, rebuilds `u5-features.json` byte-identical, in 56 s;
  - ruff check and format are clean.
- **CI:** two macOS jobs failed ("Converter and tools" and "Executable"). The runner was never acquired: "The job was not acquired by Runner of type hosted even after multiple attempts" (GitHub's macOS arm64 capacity). This is not a problem with the code; #101's macOS "Executable" job failed the same way. Rerun the failed jobs before merging.
- **Non-blocking nits for C:**
  1. `test_reference_comes_from_morphframe` compares `float(element[0])` with the file's value. A scalar NaN in a future source would read as `nan`, while the file holds `null`, so the test would fail on a correct file. Map NaN to `None` the way the script does. Experiment 3 has none, so it can't happen now.
  2. That test reads with the same h5py method as the script. So it shows the file matches the `.mat` file, but it isn't an independent reading; the bundle test is the independent one. That's fine; it could say so in its docstring.
- **For my U5 in week 7:**
  - compare the bundle and viewer values against `Math.fround(value)`;
  - test the missing-value colour with synthetic data;
  - Orientation runs from −89.998° to +89.992°, so the cyclic map's ends must meet.

## 2026-12-24, A's review of C's #101 (`3d88237`, executables leave out Pillow, readline, setuptools and pluggy): approved, once macOS builds

- **The change:** six `--exclude-module` arguments, in `packaging/build_executable.py` only. The converter imports none of these modules; numpy 2, h5py and `scipy.io` don't need setuptools or `pkg_resources` at run time. The fewer licences shipped, the better for P5. GNU readline is GPL-3.0.
- **CI on `3d88237`:**
  - CI: all 12 jobs pass.
  - "Converter executables": Linux and Windows built, and their smoke tests pass, including `convert` and `check`. The macOS build's second attempt is still waiting for a runner (GitHub's macOS arm64 capacity; see #100).
- **Sizes against the last build without this PR** (`6ada955`, on `c14-u5-reference`):

  | System | Before | With #101 |
  |---|---|---|
  | Linux | 84.0 MB | 75.4 MB |
  | Windows | 65.4 MB | 57.0 MB |
  | macOS | 39.6 MB | waiting for a runner |

  The PR's own 64.0 MB is a local build, so it shouldn't be compared with CI's figures.
- **Not blocking:**
  1. Nothing checks that the excluded modules stay out. PyInstaller drops an excluded module silently, and a new import would bring one back unnoticed. Suggestion: list the archive after the build (PyInstaller's `ArchiveReader` / `pyi-archive_viewer`), and fail the build if `PIL`, `readline`, `skimage`, etc. are in it.
  2. The module docstring already said, before this PR, that "the build fails if [scikit-image] is found in the analysis anyway (`--exclude-module`)". `--exclude-module` doesn't fail a build, it only leaves the module out. Point 1 would make that sentence true.
- **Merge** when the macOS build has passed its smoke test.

## 2026-12-24, records and the lost week-3 follow-ups

- **B's `0a57171` is on master.** B rebased it onto `1c3f946` as `95991b3` and pushed it as #97, merged at 07:47 (head `3581062`). That's why `git branch -r --contains 0a57171` finds nothing. B checked that `briefs/week-05/B-engineering-log.md` on master is identical to the file at `0a57171`. The day-1 records item is done.
- **The five week-3 follow-ups** are on branch `a-week3-followups` (`66475ab`, from master `f13063a`; local, for the project owner to push):
  1. `FsSource` refuses a symbolic link that leads outside the bundle; a bundle opened through a link still works. The test is skipped on Windows when links can't be made.
  2. With a bundle open, a message is shown beside the status line, with Dismiss, rather than in its place (e2e test).
  3. `Promise.resolve` stays, now with a comment: oxlint's type-aware `require-await` rejects `return size` in an async method with no await. The nit can't be done as written.
  4. `DataSource.kind` says that Phase 2b's `HttpSource` adds `'http'`.
  5. The pool replaces ready spares that crash at most `spareTarget` times a minute (unit test, with an injectable clock).
- **Checks:**
  - 443 unit tests pass, 8 skipped; typecheck, lint and build are clean; WebKit e2e: 30 passed, 6 skipped.
  - The symlink and pool tests fail when their fix is taken out.

## 2026-12-24, A's review of C's converter guide draft (#99, merged as `2431918`): good first draft; follow-ups for C

The PR was merged before my review, so these are follow-ups for C, not changes asked before merge. I read the four `docs/converter*.markdown` pages against C's brief (task 1) and against the converter's source on master `f13063a`.

**What holds:**
- **The brief's list is covered:**
  - which download, or pipx;
  - SmartScreen and Gatekeeper, marked "to be confirmed";
  - the one command with `--groups-mat`;
  - output, timing and the start-up pause;
  - `check`;
  - the mistakes;
  - upgrading;
  - the whole `--version` line.
- **The download is marked temporary.**
- **Every message is real:** every `ERROR`/`INFO`/`WARNING` text the pages quote exists in `sse_convert` (`cli.py`, `inspection.py`, `groupsfile.py`, `writer.py`).
- **Other facts checked:**
  - Python 3.12 to 3.14 matches `requires-python = ">=3.12,<3.15"`;
  - glibc 2.35 matches the distributions named;
  - the 10 group stacks with no shapes add up;
  - the `/viewer/` link is where `pages.yml` deploys the viewer.

**Follow-ups for C (week 7 or the week-9 pass):**
1. **Four messages are missing from "When something goes wrong":**
   - `… .old exists and is not a bundle; remove it first` (`writer.py:385`);
   - `… .tmp exists and was not left by sse-convert; remove it first` (`:400`);
   - `the disk is read-only (…). Choose an output folder on another disk` (`cli.py:257`);
   - the `WARNING restored … from ….old, left by a run that stopped while swapping` line (`writer.py:388`), which is normal and worth saying so.
2. **"permission denied"** also says "and check that you can read the analysis folder", so the row should name both causes, not only the output folder.
3. **Download sizes:** the install page's sizes (65 MB Windows, 84 MB Linux) change when #101 merges (57.0 and 75.4 MB in CI); update the table then.
4. **Windows, unblocking:** suggest unblocking the **zip** (Properties → Unblock) before Extract All. Then the extracted `.exe` carries no "downloaded" mark, and step 3 becomes a check rather than a step. To confirm in week 9.
5. **Copying from PowerShell:** "select the text and press Enter (or right-click)" depends on the console. Windows Terminal, the default on Windows 11, copies with Ctrl+C or Ctrl+Shift+C when text is selected. Mark this "to be confirmed in week 9", like the other Windows steps.

## 2026-12-24, A's second review of the converter guide (master `1ff7b1f`, after #102): accurate; two new Windows points for C

The project owner asked for a second review of the guide for C. Since #99, only the sizes in the download table changed (#102: 57, 33 and 75 MB, which match #101). I checked the four pages again against master's source and found no error. The quoted messages, the convert command's options, the group-conflict wording, the Ctrl-C clean-up (`writer.py:330`), the Python cap and the Experiment 1 output all agree with the source. Sent to C, with the open follow-ups above.

**New follow-ups for C, all to be confirmed in week 9:**
1. **OneDrive.** On many Windows 11 computers, Documents is synced to OneDrive. A bundle written there is uploaded, which contradicts "Nothing is uploaded" on the overview page. Sync can also hold files open, which ends the swap with "cannot clear …". The examples should use a folder outside OneDrive, and the overview page should say so in one line.
2. **Controlled folder access** (Windows Security, ransomware protection). When it is on, an unknown program can't write into Documents, so the converter gets "permission denied". The problems page's advice for that error is to choose a folder in Documents, which then fails too. The row should name this cause.

**Nits:**
- The "Anything else" example `ValueError: …` can't appear, because `cli.py:129` reports a ValueError as one `ERROR` line. Use, for example, `KeyError: …`.
- On macOS, `xattr -d` prints "No such xattr" when the file isn't marked. Say to carry on.
- On Windows, Extract All makes a new folder, so an upgrade doesn't replace the old `.exe`.
- On Windows, `py -m pipx install …` works if `pipx` isn't found after `ensurepath`.

Follow-up 3 above (the sizes) is done by #102. The rest of follow-ups 1 to 5 stay open.

## 2026-12-24, closing the week: #103 and #104 merged; C's guide fixes (#106) approved

- **#104 merged:** the week-3 follow-ups, with B's fix. In it, a spare that reports two failures is counted and replaced once (`2517179`).
- **#103 merged:** my week-6 records, with the second guide review (`a2db873`).
- **#106, approved (head `8f879d8`):** C's fixes from both guide reviews. All of them are done except copying text in Windows Terminal, which waits for the week-9 test. CI is green, including the Jekyll build.
  - **Checked against the source:**
    - the four new rows match `writer.py:385/388/400` and `cli.py:257`;
    - "the converter makes the folders above it" matches `tmp.mkdir(parents=True)` in `_prepare_tmp`.
  - **C ran the changed Linux command** as written, with no `~/SSE` folder. The converter created the folder, and `check` passed.
  - **Two optional nits sent to C:**
    - with a pipx install, controlled folder access blocks that install's `python.exe`, not `sse-convert.exe`;
    - one source line is over 100 characters.

## End of week 6: against the brief

| Item | State |
|---|---|
| #93 merged | done (`cbae97b`) |
| Week-6 briefs merged on day 1 | done (#94, `1c3f946`) |
| PyInstaller licence in plan §3 | recorded: **not accepted yet**, stays proposed, waiting for the project owner |
| `a-week3-docs` resolved | merged into `a-week6` (#95). Its five lost follow-ups are merged (#104, after B's review and one fix, `2517179`) |
| U2: medoid and average, overlay, exports, camera | merged (#96, `1cd14c3`), after B's review |
| `average_selection.m`, `validate --selection`, three selections | merged with U2 and #95. **Never run in MATLAB here**: the client's run is the first |
| Reviews | B's U3 (#98) approved and merged; C's U5 reference (#100) approved and merged; C's #101 approved and merged; C's guide (#99) reviewed after merge, and again after #102; C's fixes (#106) approved |
| GitHub issues for M3 | dropped (project owner, day 1) |
| Log, deviations into the plan | this log. The plan's U2 row has the build note (#95). No other deviation from the plan this week |

**Open going into week 7:**
- **The client's three-selection check:** U2's "done when" is met only when S has run `average_selection.m` on the three selections and `validate --selection` passes.
- **#106** (C's guide fixes, approved, CI green) and **#105** (B's records) to merge.
- **The guide's "to be confirmed" points** (Windows steps, OneDrive, controlled folder access, copying in Windows Terminal) are checked at the week-9 test.
- **U5** (A, week 7):
  - against `web/fixtures/u5-features/`, comparing with `Math.fround`;
  - a synthetic test for missing values;
  - a cyclic map for Orientation.
- **B's week-7 move** of `parseRanges`/`formatRanges` into a module with no DOM imports. Then `explorer/export.ts` drops its own `ranges()`.
