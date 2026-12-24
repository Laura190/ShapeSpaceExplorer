# Week 5 engineering log: B, front-end developer

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as B. **Started:** 2026-12-23.
- **Brief:** `briefs/week-05/B-frontend-developer.md`. Worktree: `.claude/worktrees/b-frontend`.

## 2026-12-23: E7 slicer strip and square averages (branch `e7-slicer-averages`)

- **Branch:** created from `origin/master` at `ff1792d` (#79), checked with `git branch --show-current` (review problem 4).
- **Split with A**, agreed by message before I wrote any code, so neither of us edits the other's files:
  - B: `validate/averages.ts` defines `AVERAGE_TOLERANCE = 1e-5`, `AverageSet`, `Averager` (sets in, means out), `perSetAverager` (one `streamShapeMean` per set), and `runSlicerAverageCases`. `cli.node.ts` builds the pool, the layout and the averager.
  - A: index-set, group and FFT cases in a new `validate/golden-averages.ts`, using the same `Averager`. It replaces the skip `averages.index_sets_groups_fft` in `cases.ts` with a single call.
  - A's one-pass version will be `streamShapeMeans(pool, source, layout, sets: {reference: ComplexArray; indices}[], options)` in `stream-mean.ts`, bit-identical per set to `streamShapeMean`. When it merges: add a second `Averager` on it (read each reference once with `readOutline`, cached per index) and a test that both give identical bits.
- **What the cases do:**
  - each strip's and square's shapes are averaged with E5, against the slice's golden reference, and compared with the golden `mean`, relative to its largest |value|;
  - then `slicerDisplay` runs on **our** mean: `normalised` and `display` are compared for strips, `normalised` for squares;
  - an empty square must give an empty mean;
  - a golden slice that is missing, repeated or out of range fails the case, as in `cases.ts`;
  - the report names the worst slice or square, and every skipped one.
- **Workers in Node:** `workers/in-process-worker.ts` (`InProcessWorker`, `inProcessPool`) runs the real worker runtime on the calling thread and moves buffers with `structuredClone`. It is the pattern of A's `InProcessWorker` in `stream-mean.test.ts`, made shared. A's test is left as it is (A's file).
- **Fixture: a deviation from the brief.** The committed outlines covered no non-empty slice or square:
  - `bam-exp1` has 565 shapes, but every slice and every non-empty square misses some of its members;
  - `exp1-subset`'s 132 shapes are numbered differently from Experiment 1.

  So `make_golden_fixture.py` now also writes `golden-exp1/slicer_outlines.f32` and `.json`. They hold the bundle's Float32 outlines of every strip and square of 64 shapes or fewer, and their references: y1 and squares (1,2), (1,3), (1,4), (2,1), (2,4), (2,5) and (3,5), 135 shapes, 552,960 bytes. With the two empty squares, CI checks 1 strip and 9 squares. Regenerating left the other four fixture files byte-identical. Brief and fixture README updated.
- **Results:**
  - `npm run validate` on `bundles/exp1` with the golden file and the client's CSV: **26 passed, 0 failed, 1 skipped** (A's half), 2.2 s. Every strip and square is checked.

    | Case | Largest error | Where |
    |---|---|---|
    | `averages.slicer.x` | 3.3e-9 | x5 |
    | `averages.slicer.x.display` | 3.3e-9 | x5 |
    | `averages.slicer.y` | 1.0e-8 | y1 |
    | `averages.slicer.y.display` | 1.3e-8 | y1 |
    | `averages.slicer.squares` | 5.1e-8 | square (2,1) |
    | `averages.slicer.squares.display` | 4.8e-8 | square (2,1) |

    The gate is 1e-5, so the worst case is about 200× inside it. The error comes from the bundle's Float32 outlines: A measured the same range for E4, 3e-9 to 1e-8. Square (2,1) has a single shape, so nothing averages its rounding away.
  - Fixture: 24 passed, 3 skipped (x strips, x display, A's half), 0.5 s.
- **Tests:**
  - `averages.test.ts` (8, one of them needing `SSE_EXAMPLE_DATA`): the fixture passes and names its skips; a mean 1e-4 off fails, with y1 named; an empty square given a mean fails; a golden file missing a slice fails. `perSetAverager` agrees with one running `ShapeMeanAccumulator` to 1e-13, and gives identical bits for pool sizes 1-4, windows 1 and 6, and both read rules. It rejects on a cancel.
  - `cases.test.ts`: the new counts, and exit 3 when averaging crashes.
  - 315 tests pass with the example data. Typecheck and lint clean; `ruff check` clean on the script.
- **CI:** the existing `validate --fixture` step now runs the averages too; only its comment changed. Required check names unchanged.
- **Plan:** E7 row updated (§6).
- **One fixture layout for both outline files (A's request):** `fixtureOutlines` in `cli.node.ts` (exported; the tests use it too) roots one `FsSource` at `web/fixtures` with two chunks: `golden-exp1/slicer_outlines.f32` and, if present, `bam-exp1/outlines.f32` (565 shapes). A shape in both is read from the first. A's index-set runner goes beside `averageCases()` and needs nothing else. Fixture results unchanged (24 passed, 3 skipped).
- **Waiting on `e5-many` (A):** once it is on `master`, `cli.node.ts` uses `inProcessPool(ENGINE_TASKS)`, and a second `Averager` over `streamShapeMeans` gets a test of identical bits against `perSetAverager`. A asked not to stack E7 on it.
- **Week 4 housekeeping:** added to `briefs/week-04/B-engineering-log.md` in this commit, as the project owner asked: the #68 and #73 merges, and A's notes on `readOutlineLayout` and on `RestartCoalescer` for U3.

## 2026-12-23: U1 store design note (for A's review, before coding)

Branch `u1-app-shell`, stacked on `e7-slicer-averages`. U2-U5 build on this, so it is settled before any code.

### 1. The shared store: plain modules of Preact signals, no Context
One module, `src/store/`, imported by every view, as `state.ts` is today. Views read signals and call the store's functions, and never write a signal directly. That keeps every rule (for example "a new bundle clears the selection") in one place.

| Signal | Type | Set by | Notes |
|---|---|---|---|
| `bundle` | `LoadState` (today's `load`, extended with `datasetKey` and `manifest`) | `openFolder`, `openRecent` | Opening a bundle resets everything below except `tab` and the view settings the hash restores |
| `selection` | `Selection` (below) | U2 lasso and brush; U3 a slice or square; U4 a track | One selection, shared by all tabs. Tabs don't keep their own |
| `filters` | `{ stacks: Set<number> \| null; groups: Set<number> \| null }` (`null` = no filter) | U2/U3 filter controls | What is **shown**. The selection is kept when a filter changes; views use `selectedVisible` |
| `groups` | `{ groups: Group[]; origin: GroupsOrigin }` | `initialGroups` on open; the U6 editor | Saved per dataset in `localStorage` (U6), never in the hash |
| `colourBy` | `{ kind: 'stack' } \| { kind: 'group' } \| { kind: 'feature'; name: string }` | U2/U5 control | Default `group` when the bundle has groups, else `stack` |
| `tab` | `'explorer' \| 'slicer' \| 'tracks'` | tab bar | In the hash |
| `views` | `{ slicer: { xSlices; ySlices }; tracks: { stack; cell; frame }; explorer: {} }` | each view | View settings, in the hash. U2 adds its own fields (U2 is A's) |

Derived with `computed` (one per store, not one per view): `visible` (a `Uint8Array` mask from `filters`, stacks and groups), `selectedMask` and `selectedVisible`.

### 2. How a view gets the selection without copying 37,818 indices on every change
- A `Selection` is an **immutable value**: `{ indices: Uint32Array; mask?: Uint8Array; origin: 'lasso' | 'brush' | 'slicer' | 'track'; version: number }`. The indices are sorted ascending with no repeats. The producer allocates the array once (the lasso has to build it anyway) and hands it to `select(indices, origin)`. That freezes it by convention (and in development, by `Object.freeze` on the wrapper and a check that the array is not written to afterwards).
- Every view gets **the same array by reference**: a signal update is a pointer change, O(1), whatever the size. A view must not write to it. Changing a selection means making a new `Selection`, never editing one.
- The mask (`Uint8Array(n)`, 37,818 bytes on Experiment 3) is built **lazily, once per selection**, by the store's `selectedMask` computed. Only the views that need membership tests call it (the scatter's colouring, U3's squares). The rest iterate `indices`.
- Workers: E5's averaging receives `indices` as part of a job. That copy happens **once per job**, not once per change, and the coalescer (100 ms, `RestartCoalescer`) already keeps jobs rare during drags. Not transferring keeps the main-thread array usable.
- `version` increases by one on every `select`, so views can memoise on `(version)` cheaply. The scatter, for instance, only re-uploads its colours when it changes.

### 3. The URL hash: view settings only
- Format: `#v=1&b=<key>&tab=slicer&xs=5&ys=5&colour=group`, read with `URLSearchParams`. Unknown keys are ignored; a bad value falls back to that setting's default, and the others still apply.
- **Never in the hash:** shape indices, selections, group definitions, feature values, file or folder names, or the dataset's id or title. These are data, they would make URLs huge, and URLs get pasted into emails and issue trackers.
- `b` is the **dataset key**: the first 8 hex digits of SHA-256 of `dataset.id + '\n' + dataset.revision`. It tells "same bundle" from "another bundle" without putting the id in the URL. On open: when `b` matches, the hash's settings are applied. When it differs, they are ignored, the status line says "This link was for a different dataset, so its view settings were not applied", and the hash is rewritten for this bundle. A link with no `b` applies its settings: a hand-written `#tab=slicer` still works.
- Written with `history.replaceState`, at most one write per animation frame, so dragging a slider adds no history entries and keeps the back button meaningful. A `hashchange` that the user makes (an edited URL) is applied as on open.
- Feature names in `colour=feature:Solidity` count as view settings: they are column names, not values.

### 4. Tabs
- Explorer and Space Slicer need `points` and `shapes`; the Track Viewer needs `tracks`. A tab whose layer is missing is **disabled**, with the reason as its tooltip and visible text ("This bundle has no tracks layer"). R3 builds on this. A hash naming a disabled tab opens the first enabled one.
- Every tab's view stays **mounted while its bundle is open** and is hidden with the `hidden` attribute. Switching tabs then keeps the scatter's WebGL context and the views' local state, as well as the store. Each view runs its own heavy work only when visible (`tab.value === mine`).

### 5. Recently opened folders (Chrome and Edge)
- When a folder opens through `showDirectoryPicker` or a dropped handle (`getAsFileSystemHandle`), its `FileSystemDirectoryHandle` is stored in IndexedDB (`sse-viewer` / `recent`, keyed by dataset key, at most 5, newest first). Stored with it: the title, the shape count and the time opened. Those are shown in the list, stay on the user's machine, and are not in any URL.
- Reopening: a click calls `handle.requestPermission({ mode: 'read' })` inside the click (it needs a user gesture), then opens the folder as normal. If permission is refused, or the folder is gone (`NotFoundError`), the list says so and offers "Forget".
- Firefox and Safari (folder input) give no handles, so the list is not shown there. The folder input and drop are as today.

### Questions for A
1. **Filters versus selection:** is "a filter changes what is shown, and the selection is kept" right for U2? The alternative is to clear or intersect the selection on a filter change.
2. Should U2's camera (zoom and pan) be in the hash? I've left `explorer: {}` for you to fill in.
3. Is it fine for the hash to apply when `b` is missing, or should a hash without `b` be ignored too?

### A's review of the note (2026-12-23): approved, with these answers and changes
These override the note above where they differ.

- **Q1, filters and selection:** a filter changes what is shown, and the selection is kept, so clearing the filter brings it back. Hidden selected shapes must not count without being seen: **`selectedVisible` is a first-class value**, a sorted `Uint32Array` memoised on `(selection.version, filters)`, not only a mask. U2's average panel, outline overlay and CSV export use it, and E5 jobs take its indices. The status reads "N selected (M hidden by filters)".
- **Q2, camera:** in the hash, reserved as `cam=<x>,<y>,<zoom>` (centre in data units to 4 significant figures, zoom to 3). Also reserved: `ax=<xfeature>,<yfeature>` for the scatter's axes. A fills in `views.explorer` in U2.
- **Q3, a hash without `b`:** it applies, except for **dataset-bound settings**: `cam`, and `colour=feature:…` or `ax` when the name isn't in this bundle. Those apply only when `b` matches. A bad or unknown value falls back to its default, with no error.
- **(a) Clusters:** plan D8 says filter by "group, stack, cluster". Clusters are not groups. They come from affinity propagation (`5-Extended_Affinity_Propagation`), and the `clusters` layer is reserved for Phase 2 (WEB_VIEWER_PLAN §4, line 120), so no Release 1 bundle has one. `filters` gets a slot, `clusters: Set<number> | null`, that is always `null` in Release 1, so the plan's filter isn't silently dropped.
- **(b) Freezing:** `Object.freeze` throws a TypeError on a non-empty typed array, so only the wrapper is frozen. The development check keeps a cheap checksum of `indices` and compares it on the next `select`.
- **(c) `version`:** one counter for the page's lifetime. It doesn't reset when another bundle opens, so a view memoised on the old bundle's version 3 can't match the new one's.
- **(d) View rule, hidden tabs:** a `ResizeObserver` reports 0 × 0 for a `hidden` view. **A view never resizes its canvas to 0** (that loses the WebGL drawing buffer), and it resizes and redraws once when shown again. Playwright switches tabs once with the scatter drawn.
- **(e) Secure context:** `crypto.subtle`, `showDirectoryPicker` and IndexedDB need one. The Playwright run checks the viewer opened from `file://` (L1/H1) on Chromium and Firefox. Without `crypto.subtle`, `b` falls back to a short non-cryptographic hash of id and revision (FNV-1a, 32 bits). `b` only has to tell bundles apart, not hide anything.
- **(f) Recent folders:** keyed by dataset key, so two copies of one bundle in different folders share one entry, and the newest wins. Accepted.
- **(g) Selection order:** the selection's indices are sorted, so the store's averages add shapes in index order, not in the order they were picked. That is deliberate: it's deterministic, and only about 1e-16 from any other order. E7's golden index sets still go through E5 directly, in MATLAB's order. Nobody should "fix" this later.

## 2026-12-23: U1 app shell, first version (branch `u1-app-shell`)

Built to the note and A's review above.
- **`src/store/`:**
  - `store.ts`: signals, store functions as the only writers, and the computed values `visible`, `selectedVisible`, `hiddenSelected`, `selectedMask`, `tabProblems` and `activeTab`. Also `openFolder` (points, groups through U6's `initialGroups`, the dataset key, the hash) and `syncHash`. The view rules for U2-U6 are in its header.
  - `selection.ts`, `hash.ts`, `dataset-key.ts` and `recent.ts`.
  - `state.ts` now re-exports the loading under its old names for A's check pages.
- **App:** a tab bar (`role=tablist`, arrow keys); a disabled tab shows its reason; three panels stay mounted (`hidden`); the selection status is shared by all tabs. The Explorer panel is the scatter linked to the store: shift-drag lasso, clicks, and the selection shown again from the store. Slicer and Track Viewer are placeholders. The status line now gives the track count when the bundle has tracks.
- **Scatter (A's V1 file):** never resized while its box is 0 × 0, and `redraw()` once when shown again (A's review, point d).
- **`local-folder.ts`:** `pickDirectoryHandle` split out of `pickFolder`, so the app keeps the handle for the recent list.
- **A bug the tests found:** `datasetKey(id, rev, undefined)` used the default parameter, so the fallback could never be forced. The "none" value is now `null`.
- **Tests:**
  - unit: 30 new tests in `src/store/`. The store tests open the committed `exp1-subset` bundle as the folder input gives it: groups, key, hash restore, another dataset's hash, a bundle without tracks (tab disabled, the first enabled one shown), the shared selection across tabs and filters, `selectedVisible` memoised and not copied without a filter, versions never repeating;
  - total: 341 tests pass (4 skipped without the example data). Typecheck, lint and build clean;
  - Playwright (`e2e/app-shell.spec.ts`): fixture opened with no requests (#65), tabs and a saved URL restoring the view, another dataset's link, the lasso selection kept across a tab switch with the canvas back at full size, and a secure context.
- **A's point e (`file://`):** the plan has no `file://` mode. L1 is local *data*; the app itself is always served, from Pages (HTTPS) or `localhost` (`vite preview`, the tests), and both are secure contexts. The last e2e test asserts `isSecureContext`, `crypto.subtle` and IndexedDB there. The FNV-1a fallback stays for a browser that refuses `subtle` anyway.
- **Playwright, Chromium only (2026-12-23):** the owner OK'd the download, and A installed Chromium (chromium-1260, for @playwright/test 1.66.1) in `~/.cache/ms-playwright`, shared by A and B. Firefox and WebKit were left out to save disk (2.5 GB free), so the brief's local WebKit run is not done; CI runs all three browsers when the branch is pushed.
  - `app-shell.spec.ts`: **6 passed**. That includes A's extra case: opened with `#tab=slicer`, so the Explorer's scatter is created hidden and is drawn at full size on its first show.
  - The whole Chromium suite: 24 passed; 5 skipped, the ones that need real data on disk.
  - **A mutation test found the resize tests too weak.** With the 0 × 0 guard removed from `Scatter`, both still passed: regl-scatterplot redraws whenever its size is set, so a 1 × 1 resize while hidden is undone on show. The guard stays, as the defensive rule A asked for, but the tests now also compare pictures. The canvas after a tab round trip must be pixel-identical to the canvas before it, and the first picture of a hidden-created scatter must be identical to the one after a further round trip, and not blank.

## 2026-12-23: pushed; PRs #80 (E7) and #81 (U1); A's review of both

- **Pushed** at the project owner's request: `e7-slicer-averages` and `u1-app-shell`. PRs [#80](https://github.com/Laura190/ShapeSpaceExplorer/pull/80) (E7, base `master`) and [#81](https://github.com/Laura190/ShapeSpaceExplorer/pull/81) (U1, stacked on #80; closes #65 once it reaches `master`).
- **CI on the first push:** 11 of 12 checks pass on both, including Firefox and WebKit, the first run of `app-shell.spec.ts` in those two. The picture checks hold there. macOS (not required) was still queued.
- **A's review, at the owner's request ("ask A to auto fix and review both"):** no CI failures to fix. A committed four fixes on `a-fix-80` and `a-fix-81`. I read the diffs, fast-forwarded my branches to them (no rewrite), and reran the checks.
  1. **Bug (mine):** `worst()` in `averages.ts` dropped a NaN error, because `>` is false for NaN, so a mean holding a NaN passed. A NaN now counts as Infinity, with a test that fails without the fix.
  2. **Gap (mine):** with `SSE_EXAMPLE_DATA`, `slicer_outlines.f32` is now compared with the bundle's outlines byte for byte, so a stale fixture fails.
  3. **Nit:** the no-outlines skips report `AVERAGE_TOLERANCE`, not 0.
  4. **Design (A's own rule in the store-note review):** a camera centre at 4 significant figures in data units drifts by much of the view when zoomed in. `Camera` is now in the scatter's normalised [-1, 1] coordinates, written to 3 + ⌈log10 zoom⌉ decimals. The view is 2/zoom wide, so that is within about 1/4,000 of it at any zoom. Nothing uses the camera yet (U2 will).
- After the fixes: 348 tests pass with the example data; typecheck and lint are clean; `validate --fixture` gives 24 passed and 3 skipped.
- **A's notes, no change made:** a feature name containing a comma would break `ax` (none of the Morphframe names has one; U2 can escape it if it offers axis choice). An FNV fallback key never matches a SHA key, which is harmless where the app always runs in a secure context.

## 2026-12-23: U6 group editor and legend (stretch), branch `u6-group-editor`

Stacked on `u1-app-shell` (#81), because it uses the U1 store. Not pushed.

- **Colours match MATLAB, checked against the client's own figure.** `SpaceSlicer.m:106-124` colours group i with `flipud(jet(n))`, darkened by a quarter of its green, and "no group" with `[0.5 0.5 0.5]`. `src/groups/colours.ts` ports `jet` exactly, tested against `jet(4)`, `jet(8)` and the ends of `jet(64)`. The client's `4_ShapeSlicer_combined_withGroups.eps` (MATLAB R2024a, received today) draws siKif1C as `0 0.749 0.749 RC` and siControl as `0 0 1 RC`, which is `#00bfbf` and `#0000ff`; the test asserts exactly that. A group's own `colour` in groups.json overrides its palette colour. A shape in two groups shows the later group, as MATLAB paints in order (only possible in a draft; `checkGroups` refuses overlap).
- **Editor** (`components/GroupEditor.tsx`, model in `groups/editor-model.ts`): a modal `<dialog>` listing name and stack ranges per row. Each problem is shown under its own field (`aria-invalid`, `aria-describedby`): empty or repeated name, bad range, and a stack already in an earlier group, naming that group. Rows can be added, removed and reordered, since order sets the colours. It shows live shape counts.
  - **Apply** (this visit, origin `edited`, a new `GroupsOrigin`), **Save in this browser** (localStorage by `dataset.id`, the U6 data layer from week 4), **Forget saved groups** (back to the bundle's groups.json or the defaults; the store now keeps `bundleGroups` for this), **Export groups.json** (the converter's `--groups` format, made in the browser) and **Import groups.json** (into the editor; nothing changes until Apply or Save).
  - Changing groups clears a group filter, because group positions change meaning.
- **Legend** (`components/Legend.tsx`): group, colour and shape count, then "no group" when any shape is in none, as MATLAB's legend does. Deviation: an empty group is still listed (greyed, 0 shapes), so the legend and the editor always agree; MATLAB skips it.
- **Store:** `membership`, `groupPalette` and `pointColouring` are computed, so U2 and U3 colour the same way. `setColourBy` (stack or group; the hash already carries `colour`). The Explorer gets a Colour-by control and the legend.
- **Scatter:** a `colouring` prop recolours with `draw` on the same positions, without rebuilding the plot, so the camera and selection stay.
- **Tests:** 10 for colours and the editor model, 3 store tests (fixture counts 74/58, colours, apply → save → reopen → forget → reopen, refusals). New `e2e/group-editor.spec.ts`: a clash shown at its field, apply, legend "no group", export checked as JSON, save survives a reload, forget, import. **Not run locally:** Chromium was deleted after U1, and downloading it again needs the owner's OK. CI will be its first run.
- Checks: 356 unit tests pass (plus 5 that skip without the data); typecheck, lint and build clean.

## 2026-12-23: PRs #87 (U6) and #88 (one-pass Averager); A's review

- **Pushed** at the owner's request, both against `master` (#81 had merged): [#87](https://github.com/Laura190/ShapeSpaceExplorer/pull/87) and [#88](https://github.com/Laura190/ShapeSpaceExplorer/pull/88). CI: 11 of 12 checks pass on both (macOS still queued). `group-editor.spec.ts` passed on its first run in Chromium, Firefox and WebKit.
- **A's review of #88:** nothing to change. A checked it merged with `master` `be21687`: 367 tests pass, and Experiment 1 gives 26 passed and 1 skipped, with the same errors.
- **A's review of #87:** one fix commit, `ad04da0`, which A pushed at the owner's request:
  1. `pointColouring` read `settings.value`, so any setting change (a tab, xs/ys, and with U2 the camera on every pan frame) built a new colouring and redrew every point. It now reads a `colourKind` computed signal. The store test fails without the fix.
  2. Scatter: a colouring that changed during the first draw was dropped. There is now one `recolour()` and a `drawnColouringRef`. The aria-label names the colouring.
  3. The export's blob URL is revoked after 10 s, not at once (Safari and older Firefox can cancel the download).
- **A's notes, which I then did (`6de9763`):**
  - (a) After Save then Apply, "Forget saved groups" was disabled although saved groups exist. It now follows `hasSavedGroups()`, which reads the storage.
  - (b) Removing every group while colouring by group left a disabled option selected. `setGroups` now falls back to colouring by stack.
  - Two store tests cover these. I also moved `pointColouring`'s doc comment back above it (the `colourKind` insert had separated them). 364 tests pass with the data; typecheck, lint and build clean.
  - *Corrected:* that commit was made and pushed in my own worktree, one second apart, exactly as my commit-and-push command would, but that command's output said it had stopped at its first step (a `git rev-parse --short` with two names, which fails on git 2.34). The cause is unexplained; it was not A's session, whose push log shows only `ad04da0`. The content is what I tested.

## 2026-12-23: the lasso e2e test was flaky in WebKit; branch `e2e-lasso-webkit`

- A found `app-shell.spec.ts` "switching tabs keeps the selection…" failing now and then in WebKit, on `master` (runs 51446399411, 51448578210): after the shift-drag the status still read "Nothing selected", through every retry.
- **Cause, from regl-scatterplot's source:** the lasso's `extend` is throttled to one point per `lassoMinDelay` (10 ms), and moves in between are dropped. My test fired 32 `mouse.move`s back to back. When the browser dispatches them faster than 10 ms apiece, the lasso keeps one or two points and selects nothing. WebKit is the fastest to dispatch here, hence flaky, not broken.
- **Fix:** a `lasso()` helper paces the drag: 6 steps per side, 25 ms after each, so every corner is kept. Shift is still the modifier, read from `shiftKey` on mousedown, which Playwright sets in all three browsers. The app is unchanged.
- Not run locally (no browsers installed); CI's WebKit job is the check. A rerun is a fair test only after a few green runs, since the failure was intermittent.

## 2026-12-23: one-pass Averager, branch `averager-one-pass` (from `master` after #82)

- `onePassAverager` in `validate/averages.ts` averages every set in one `streamShapeMeans` call. Each reference outline is read once per index, and empty sets read nothing. It is now the CLI's default; `perSetAverager` stays as the reference it is tested against.
- `cli.node.ts` uses `inProcessPool(ENGINE_TASKS)`, the app's own task list, and drops `AVERAGE_TASKS`, as agreed with A. That touches the lines around `averageCases`, so expect a small conflict with A's #86 there.
- **Same bits:** a test compares both averagers on the fixture (repeats, an empty set, a shared reference): `re` and `im` are identical. The slicer cases pass with either.
- Experiment 1 (`--bundle`) gives the same worst errors as before: x 3.3e-9, y 1.0e-8, squares 5.1e-8; 25 passed, 2 skipped without `--group-csv`, the whole run in 2.5 s. 367 unit tests pass with the data; typecheck and lint clean.

## 2026-12-24: all merged; the client signs off the engine (M2)

- #87 (U6) merged first. Merging `master` into `averager-one-pass` then went through cleanly, log included, and #88 merged after it. All of B's week 5 work is in `master`: E7 (#80), U1 (#81), U6 (#87), the one-pass Averager (#88) and the WebKit lasso fix (#92).
- The project owner reports that the client signed off the engine: M2 is done. A records the outcome (A's brief, M2 sign-off); this line is only B's note of it.
- #90 (oxlint, TypeScript 7) merged too. After `npm ci` in this worktree, typecheck and `oxlint --type-aware` are clean on `master` (e4ef6ed).
