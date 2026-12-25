# Week 7 engineering log: A, tech lead

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Started:** 2026-12-24.
- **Brief:** `briefs/week-07/A-tech-lead.md`. Newest entries at the bottom.

## 2026-12-24

### Day 1, merges
#106, #107 and the week-7 briefs (#108) were already merged when I started; no PR was open.

### Day 1, Markdown-only PRs skip the heavy jobs (#109)
- **Worktree:** `.claude/worktrees/a-week6`, on a new branch `a7-ci-docs-only` from `origin/master` `5c74bc6`.
- **One change from the brief.** The brief says "a job skipped by `if:` reports success". That holds for ordinary jobs only. A matrix job skipped at the job level reports one check, under its unexpanded name (`Viewer in ${{ matrix.browser }}`), not one per entry. The per-entry names are the required checks (`Viewer in chromium` and so on), so they would never arrive and the PR could not merge. So:
  - `viewer`, `contract` and `licences` get `needs: changes` and a job-level `if:`;
  - `python` and `browsers` (matrix jobs) always start, and every step checks `env.CODE`. A first step prints why the rest are skipped. It sets `working-directory: .`, because the job's default folder doesn't exist without the checkout.
- **`What changed`:** `git diff --name-only HEAD^1 HEAD`, with `fetch-depth: 2`. The pull-request checkout is the merge commit, so `HEAD^1` is the base as it is now. No new action, no extra fetch. `code=false` only if every file ends in `.md`; an empty file list counts as code.
- **macOS:** `python`'s `os` list comes from the job's output, `fromJSON(...)`. It holds macOS when `web/converter/` or `ci.yml` changed, and always on a push or a manual run.
- **Fail-safe:** the dependent jobs use `!cancelled()`, so they run even if `What changed` fails. An empty output counts as "changed", and the matrix has a fallback list. A fault in the decision runs more, never less.
- **`check_copied_functions.py`** is a step in the Linux `python` job (3.12 only). It runs with `success() || failure()`, because it needs only Python and shouldn't hide behind a failed test step.
  - Locally, changing `idx=-1;` to `idx=0;` in `average_selection.m`'s `getCenterCoordinate` gave `2 differing lines` and exit status 1.
  - **In CI:** #109's first commit (`eb751fa`) carried that change. The step failed ("MATLAB copies match their sources": failure) while every other step in the job passed. The second commit restores the file from `master`.
- Plan §7.3: the line "CI also runs on brief-only PRs: left as it is" is replaced with what was built.

### Days 1-2, `average_selection.m` read against MATLAB, before the client runs it
I read it line by line against `InteractiveShapeSlicer.m` (`open_ClickedCallback`, `plotScore`, `genFig_ClickedCallback`, `findSelectedIdx`, `getCenterCoordinate`) and `shapemean.m`. No MATLAB or Octave here, so it's still unrun. What I checked:
- **Order of the shapes.** MATLAB's brushed `x`, `y` come from one line, `plot(SCORE(:,1), SCORE(:,2), '.')`, so they're in index order. The script sorts the CSV's indices, which gives the same order. That order matters: `getCenterCoordinate` keeps the first minimum (`cd<cDist`), and each sum is added up in that order.
- **From the brushed points to indices.** MATLAB maps each brushed point back to an index by exact equality on `SCORE(1:2)`, keeping the last match. The script takes the CSV's indices directly. These agree unless two shapes share a score pair exactly. **Experiment 1 has none:** 7,845 shapes, 0 duplicated pairs (h5py on `CellShapeData_med.mat`).
- **The reference.** MATLAB's `mIdx` is the first `x(i)==cx && y(i)==cy`; with no duplicate pairs, that's the position `getCenterCoordinate` returns. The script uses `SpaceSlicer.m`'s copy, which adds only the `idx` output. Its loop is the same as `InteractiveShapeSlicer.m` lines 366-379 (compared by eye). `getCenterCoordinate`'s input is `SCORE(idx,1)` and `SCORE(idx,2)`: the same doubles as the brushed `XData` and `YData`.
- **1-based indices.** The CSV's `index` column is 1-based (its header says so; the first row of `1-small-region.csv` is shape 1, stack 1, track 1, frame 1). The script uses it as is, in `SCORE(idx,…)`, `shapemean` and `CSD.point(ref)`. It writes `index_base: 1`, and `selection.node.ts` subtracts 1.
- **The file names.** The Interactive Shape Slicer loads `CellShapeData.mat`; the script (like `export_golden.m`) loads `CellShapeData_med.mat`, or `_slim.mat`. **They hold the same data.** On Experiment 1, `SCORE`, `coords_comp`, `sum_curve`, `fft_conj` and `fft_flip` are identical, bit for bit, for all 7,845 shapes (h5py, both files). The client has `_med`, because `export_golden.m` needed it on 2026-12-21. Left as it is: a third fallback to `CellShapeData.mat` would change a script the client may already have.
- **The parts already run in MATLAB.** The helpers `addFftFields`, `say`, `ternary`, `toJson`, `jsonList`, `jsonNumbers`, `numberList` and `jsonEscape` are byte-identical to `export_golden.m`'s, which the client ran in R2024a on Windows. The copied functions are checked by `check_copied_functions.py`, now in CI.
- **The new code**, never run anywhere: the main body, `readSelection` and the figure. I found no error.
  - CRLF line ends: `strtrim` removes the CR.
  - The `#` lines, the MATLAB hint line among them, are skipped.
  - The header row's `index` is found by name.
  - A 1-shape selection writes `indices` as a scalar, which `selection.node.ts` accepts.
  - The complex mean is written as `{"re", "im"}`.
  - `fileparts` with no folder gives a PNG beside the JSON.
- **Cosmetic:** the "Copied from ShapeSpaceExplorer" comment block appears twice (lines 303-315). Left as it is, for the same reason.
- **Cost on the large selection:** `getCenterCoordinate` is O(n²); for 3,922 shapes that's 15.4 M iterations, a few seconds in MATLAB's JIT. Loading the 442 MB file takes longer.

### Days 2-4, U5: feature colouring
- **Branch:** `a7-u5-colouring`, stacked on #109's branch so that both share this log file. Its PR shows only U5 once #109 merges.
- **One PR, not two** (the brief suggested data and legend first, then the cyclic map and the URL). The URL part was small, because U1's hash already carried `colour=feature:<name>`. Only `clamp` was new.
- **Design:**
  - `features/features.ts` lists the manifest's usable items (an `f32` file of N values; no names hard-coded) and reads one column through `readArray` (now exported from `data/bundle.ts`).
  - `features/colour-scale.ts` holds the percentiles (numpy's linear method), the scale, viridis (a polynomial fit, within 4/255 of matplotlib's first, middle and last colours, which the tests check), the cyclic map (OKLCH, one hue turn, with lightness rising and falling once, inside the sRGB gamut at every hue; tested), and the points' colour steps. 256 steps plus the missing colour are drawn as regl-scatterplot categories, like stacks and groups.
  - The cyclic scale starts at −period/2 when the data fit within ±period/2. A value v maps to `((v − start) mod period) / period`, so −90° and +90° both map to 0, the same colour. No clamp applies to a cyclic feature.
  - Store: `featureName`, `featureColumn` (loading, ready or error; tied to the bundle object), `featureView` (scale and colouring), and an effect that reads the chosen column on first use, from the menu or a URL. Columns are kept in a `Map` on the ready bundle, so a new bundle forgets them. `setFeatureClamp`. While a column loads, the points keep the stack colours.
- **Bug found by looking at the screenshot**, not by the tests: every point came out one colour, and the status line said "Drawing failed: Ignoring draw call as the previous draw call has not yet finished". The colouring changed twice quickly (stack colours, then the feature's), and `Scatter` started a second `draw` while the first ran. Fixed by queueing: a draw that arrives during one waits, and the colouring is checked again when it finishes. The Playwright test now checks that the status line has no "Drawing failed". **It failed with the old `Scatter`, and passes with the fix.** Group colouring could hit the same race; nothing had shown it.
- **Tests:**
  - colour scales: 16;
  - features: 5. Two need Experiment 3: the bundle's values, and the store's column once each feature is chosen ("the values the view shows"), equal `Math.fround` of C's reference for all 50 shapes × 6 features. Missing is 0, and a chosen-again column is the same array (not read again);
  - store: 3; hash: 1, plus the round trip;
  - Playwright: 2 (choose, legend, clamp, reload; Orientation's ends).
  - Totals: 482 unit tests pass with the example data, 467 pass and 10 are skipped without it. Typecheck, lint and build are clean. In WebKit, 13 e2e tests pass (features, explorer, group editor, app shell).
- **Performance on Experiment 3** (37,818 shapes, WebKit here, Playwright): the time from choosing a feature to its legend being ready plus two animation frames.

  | Choice | Time |
  |---|---|
  | Dist_ratio, first time | 705 ms |
  | Solidity, first time | 707 ms |
  | Eccentricity, first time | 453 ms |
  | Orientation, first time | 533 ms |
  | Area, first time | 593 ms |
  | Solidity, again (kept) | 402 ms |
  | Dist_ratio, again (kept) | 419 ms |

  - Reading the 151 kB column costs about 100-300 ms. The rest is the colouring and the redraw of 37,818 points, plus Playwright's round trips.
  - Plan §7.1's weekly check has no target for recolouring; under a second, it's fine to use. If R4's integrated-GPU laptop is much slower, the first thing to try is computing the colour steps without re-sorting on every clamp change.

### Day 1, the Markdown-only test PR (#115, closed)
After #109 merged, #115 changed one line of `briefs/week-07/A-tech-lead.md`. Run 51630920270 took **19 s** (17:05:47 to 17:06:06 UTC):
- `What changed`, `docs` and `large-files` ran;
- `viewer`, `contract` and `licences` were skipped;
- the three Linux and Windows `python` jobs and the three browsers passed in 2-6 s, every step skipped;
- macOS did not run.

GitHub reported the PR **`CLEAN`, `MERGEABLE`**, so the skipped and step-skipped jobs satisfy all 11 required checks. Closed without merging, and its branch deleted.

### R2 started: WebGL context loss (branch `a7-r2-context-loss`)
- **Where the context is:** regl-scatterplot draws on its **own offscreen canvas** (the renderer's, `plot.get('renderer').canvas`) and copies each frame to the page's canvas with 2D. So `getContext('webgl')` on the visible canvas returns null, and the `webglcontextlost` listener goes on the renderer's canvas.
- **Before the fix:** I forced a loss and restore with `WEBGL_lose_context` in WebKit, on the old `Scatter.tsx`. The plot stayed blank (0 coloured pixels, even after a zoom); the page threw `(regl) context lost` errors; and the status line still said "drawn in 845 ms". regl restores its own state, but regl-scatterplot's buffers and textures don't come back.
- **Fix (`Scatter.tsx`):**
  - On loss, the plot is dropped at once: no more draws, resizes or camera reports reach it.
  - It is rebuilt from the points in memory when the browser restores the context, or after `CONTEXT_RESTORE_WAIT_MS` (2 s) if it doesn't. A new plot has a new renderer, so a new context. The colouring, camera and selection come from the same refs the first draw uses.
  - More than `MAX_CONTEXT_LOSSES` (3) in a minute stop rebuilding and ask for a reload, so a failing GPU can't loop.
  - The status line says "The graphics (WebGL) context was lost; redrawing…", then "redrawn in N ms after the graphics context was lost". That text replaces "drawn in …" rather than being added to it: the longer line wrapped, which made the canvas 19 px shorter and moved the points (the test caught it).
- **Test (`e2e/context-loss.spec.ts`, 2 tests):**
  - An init script records each WebGL context as it is created.
  - Test 1: colour by Solidity, zoom in, lose and restore the context. The status says so; the coloured-pixel count is within 2% and their mean position within 3 px (the camera is kept); no navigation and no page errors. A second loss is recovered too.
  - Test 2: the context is never restored, and the plot is rebuilt after the wait.
  - Passed 5 runs out of 5 in WebKit. Skipped where the browser has no WebGL2, as `explorer.spec.ts` does: CI's Firefox has none (its first run failed with "could not start WebGL"). Chromium in CI passed.
- **Found on the way:** an element screenshot of a canvas at a fractional position can have a black last row outside the canvas (WebKit, after the rebuild). It doesn't appear in a page screenshot, so it's a screenshot artefact; the pixel count leaves out a 4-px border.
- **Checks:** typecheck, lint and build are clean; 484 unit tests passed and 10 skipped (499 with the data); the whole WebKit suite gave 35 passed and 6 skipped. Chromium and Firefox are left to CI.
- **Still to do in R2:** the status strip, frame-time monitor, `longtask` observer and capability check.

### Reviews
- **C's #111** (the executables keep out excluded modules): **approved**, in a comment, since every session uses one GitHub account. The matching, `FORBIDDEN` ⊇ `EXCLUDED`, the archive reading, the failures shown on purpose, pytest left out (64.0 to 61.2 MB, Experiment 1 byte-identical), and the `executables.yml` order are all good. One gap, fine to leave: a vendored copy (`pip._vendor.pygments`) wouldn't match. The macOS jobs were still queued: read them before merging.
- **B's #112** (U4): **one bug to fix before merging.**
  - `TrackBlocks` caches one read promise per block, holding the first caller's `AbortSignal`. Switching to another track in the same block before the read finishes aborts the shared read, so the second track fails with `AbortError`.
  - Reproduced with a throwaway test against the branch's `reader.ts`: a fake source honouring `signal`; A's read, then B's, then A aborted; B rejects.
  - Small points:
    - the index is keyed by the dataset key, not the opened bundle (a reopened folder keeps the old source);
    - `readTrackIndex` doesn't check the shape ranges;
    - the byte order should be stated;
    - opening the Track Viewer on Experiment 3 needs timing.
  - The PR also conflicts with `master` after #113 (`hash.ts`).

### C's review of #109 and #113: follow-ups (PR `a7-review-followups`)
- **CI:** Markdown now means `*.md` or `*.markdown`, and macOS is asked for only when `code=true` and the converter or workflow changed. The step's script was run outside GitHub on eight cases (briefs, a guide `.markdown`, converter docs, converter code, viewer code, mixed, `ci.yml`, a push); all gave the intended `code` and `python-os`.
- **U5:**
  - `features.ts` states the little-endian assumption;
  - `readFeatureColumn` refuses a column whose NaN count differs from the manifest's `missing` (one new test);
  - BUNDLE_FORMAT §8 now says a reader *may* use `min` and `max` before the column loads. The viewer doesn't, because its default scale is a percentile clamp of the column.

### R2 finished: status strip, frame-time monitor, long tasks, capability check (branch `a7-r2-monitoring`)
- **Status strip** (`components/StatusStrip.tsx`): one line at the foot of the page.
  - **Activity:** "Idle", "Loading: …", "Computing: …", or both. Engine jobs are named through `coalescer`'s new `label` argument, which marks each job as an activity until it ends however it ends; that gives "Averaging the selection" (Explorer), "Averaging the strips" (Space Slicer, a one-argument change in B's `SlicerPanel.tsx`) and "Reading the outlines" (the overlay). Loading comes from the store: the bundle, the track index, a feature column.
  - **Frame rate** and **"slow rendering"**: `requestAnimationFrame` over a 2 s window; slow when the median frame is over 50 ms with at least 1 s of frames, cleared under 40 ms so it doesn't flicker. One long frame among fast ones doesn't count. The monitor is reset when the page is hidden, so the gap isn't read as a frame.
  - **Long tasks** in the last 10 s, where the browser reports them (Chromium only; elsewhere the strip says nothing about them).
  - Fixed height, no wrapping: a changing frame rate never resizes the plot (the lesson from #117, where a longer status line moved the points). The strip reports twice a second, not every frame. Only "slow rendering" is in a live region; the long-task count can change every half second.
- **Capability check** (`status/monitor.ts`), once on load, on a throwaway canvas.
  - It tests what the plot actually needs: WebGL **1** with the four extensions regl-scatterplot 1.16 asks for (`OES_texture_float`, `OES_element_index_uint`, `WEBGL_color_buffer_float`, `EXT_float_blend`), not WebGL 2.
  - It also reads software rendering (reusing `softwareFromRenderer` from the drawing check), the largest texture, the cores and `deviceMemory`.
  - The header shows a notice only for what is known to matter: no WebGL, missing extensions, software rendering, one background worker (2 cores or fewer), 4 GB or less. The strip's tooltip describes the device.
  - **Not done here:** choosing the outline budget from `deviceMemory` (the plan's 50 MB at 4 GB or less; the cache's default is 64 MB) belongs with R1's limits. There is no documented minimum spec to compare against until R4 measures real devices.
- **Tests:**
  - 20 new unit tests (`status/monitor.test.ts`, `status/activity.test.ts`, one in `store/engine.test.ts`): window, threshold and hysteresis, one long frame, reset, a frozen page, the long-task window, the notices and the texts.
  - `e2e/status-strip.spec.ts`, 5 tests: Idle and a frame rate; the Space Slicer's job named while it runs (a `MutationObserver` records every text, since the job is short on the fixture); slow frames (80 ms busy each, for 3 s) show "slow rendering", which clears afterwards; a 300 ms long task (skipped where unsupported); and without WebGL, the header says so.
  - None needs the plot drawn, so none skips without WebGL2.
- **Checks:** typecheck, lint and build clean; 538 unit tests passed with the example data; the whole WebKit suite gave 40 passed and 7 skipped (the long-task test is the new skip); the strip and context-loss specs passed 3 runs out of 3. Chromium and Firefox are left to CI. Locally, WebKit reports the generic "Apple GPU", so no notice appears; CI's headless Chromium may render in software and show the notice, which would be correct, so no test asserts its absence.
- **Experiment 3 timing** (promised on #112): B measured the Track Viewer's first showing at 1.25-1.52 s, reading the track index. It's in the plan's R2 row, and the strip now says "Loading: reading the tracks" meanwhile.
- **Schedule:** R2 had two days in week 8; it is done in week 7, so A's week 8 is free. Plan §9.1 row 8 updated.
- **CI's first run (#118):** Chromium and Firefox each failed two `app-shell.spec.ts` tests. CI's browsers do show the capability notice, rightly: Firefox there has **no WebGL at all** ("could not start WebGL"), and headless Chromium renders in software ("drawing without the graphics chip"). The notice had `role="note"`, which the tests use to find the view note (`viewNote`), so `getByRole('note')` found two. The notice no longer has that role.
- **A flaky test found while checking the merge with `master`:** `open-bundle.spec.ts`'s "a second folder replaces the first" failed now and then with a page error, `undefined is not an object (evaluating 'Y.target')`.
  - **How often:** 2 of 12 runs on this branch, and 1 of 20 on `master` itself, so the cause is already there.
  - **Cause:** regl-scatterplot publishes `view` asynchronously. One from the last frame can arrive after cleanup has destroyed the plot. `Scatter`'s handler then started a fresh camera timer, and 250 ms later `get('cameraTarget')` read `camera.target` on a plot whose `camera` is `undefined`. The camera report is mine, from U2.
  - **Fix:** the handler and the timer return once the plot is cancelled or its context lost.
  - **Result:** 40 runs out of 40 passed; the whole WebKit suite gave 40 passed and 7 skipped. Fixed in this PR rather than a separate one, because CI on any viewer PR could hit it.
- **Merged `master` into this branch** (#112, #114 and #116 had landed): the log conflicted with #116's sections, and both are kept, #116's first. Rechecked after the merge: typecheck and lint clean, 539 unit tests passed with the data, and WebKit e2e as above.

### Reviews and `master` runs, the rest of the day (records)
- **B's #112, second look:** B fixed everything in `bd0c5e7`. The shared read no longer holds one caller's signal (`untilAborted`). The index is keyed by the opened bundle (`of: Opened`). `readTrackIndex` checks shape ranges and overlaps. The byte order is stated, and Experiment 3's first showing is timed at 1.25-1.52 s. I read the diff and **approved** it, ready to merge. Merged; its `master` run passed.
- **The `master` run after #113 (mine) was marked failed**, but every test job had passed. The macOS job never got a runner ("not acquired by Runner of type hosted … capacity constraints") and was cancelled after 15 minutes. A rerun failed the same way. I left it: the next `master` run, after #111, passed every job including macOS, on code that contains #113. A push to `master` still asks for macOS whatever changed, so this can happen again: read the other jobs before calling such a run a code failure.
- **`master` runs after #117, #116 and #118** (mine): all passed, macOS included. The run after C's #114 was cancelled; that one is C's.
- **#116 and #118 each conflicted with `master`** in this log, after the other's merge. C might have pulled #116 to review it, so I merged `master` into each branch instead of rebasing and force-pushing. Both sections are kept, in merge order.
- **C's review of #116: approved,** with one nit: converter Markdown in a mixed PR still asked for macOS. Fixed below.

## 2026-12-25

### U2: everything short of the client's files (branch `a7-records`)
The client is away, so their three JSON and PNG files won't come this week. The project owner said to do what can be done without them.
- **The whole `validate --selection` path against real MATLAB numbers.**
  - `golden_exp1.json`, which the client ran in MATLAB R2024a in week 3, already holds five index sets averaged by **the Explorer's rule**: its `index_sets.rule` says reference = medoid of `SCORE(:,1:2)` (`getCenterCoordinate`, first minimum), mean = `shapemean(set, reference)`. The sets are `first_50`, `stack_1`, `random_500_seed_42`, `siKif1C_stacks_1_45` (5,009) and `all` (7,845).
  - For each, I wrote the Explorer's selection CSV and a JSON in `average_selection.m`'s format (`sse-matlab-selection` 1) holding the golden reference and mean. Then I ran `npm run validate -- --bundle exp1 --selection <csv> --matlab <json>`.
  - **All 4 cases pass on all 5 sets.** Every reference matches. The largest differences are 9.4e-9, 8.8e-9, 3.0e-9, 8.1e-10 and 1.3e-9 against the 1e-5 gate. Each run takes 0.6-1.3 s.
  - The golden index lists are already ascending, as the Explorer saves them, so no reordering was needed.
  - **Each wrong answer is caught:** reference 18 for 17, one value of the mean moved by 1e-4 of its largest, or one shape dropped. Each fails its own case only, and exits 1.
  - **Now a test:** `selection.node.test.ts` runs the five sets when `SSE_EXAMPLE_DATA` is set (1.3 s), and skips without it.
- **Our side hasn't moved since the client was sent the files:** `scripts/client-selections.mjs`, run with `master`'s code on the Experiment 1 bundle, re-makes the three CSVs, the three `-viewer.svg` files and `summary.json` **byte for byte**. References 3479, 5014 and 3872 are as sent.
- **Still not covered:** `average_selection.m`'s first run (I read it line by line against MATLAB on day 1; it has never run), and the client's look at their PNGs beside our SVGs. U2 stays open until those come back; the plan's U2 row says so.

### C's nit on #116: converter Markdown in a mixed PR no longer asks for macOS (branch `a7-records`)
- `ci.yml`'s `What changed` drops Markdown before the converter-path test, as C suggested: `grep -vE '\.(md|markdown)$' | grep -E '^(web/converter/|\.github/workflows/ci\.yml$)' >/dev/null`. The `code = false` test isn't needed any more.
- **The last `grep` has no `-q`.** The step has no `pipefail` (the `changes` job sets no `shell:`, so GitHub runs `bash -e`). But if `pipefail` were ever added, a `-q` that stops reading early could make the first `grep` fail on a closed pipe, and macOS would be wrongly skipped.
- **Ran the step's script outside GitHub** on C's nine file lists plus a push and a 1,700-file converter list, each with and without `pipefail`. All gave the intended `code` and `python-os`. C's row 8 (converter `.md` plus viewer `.ts`) now gets no macOS. Converter code, `ci.yml` and a push still get everything.

### Week 8
R2 is finished (#117, #118), a week early, and U2 waits only on the client. So A's week 8 is free for the owner to plan; the plan's §9.1 row 8 already shows R2 struck out.
