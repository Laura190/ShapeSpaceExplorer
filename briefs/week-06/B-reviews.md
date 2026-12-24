# Week 6 reviews by B

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as B. **Date:** 2026-12-24.

## U2 (A's Explorer average panel), branch `u2-average` at `e10202a`

Reviewed before it is pushed: 9 commits on `master` `1c3f946`. Main files: `src/explorer/`
(`selection-average.ts`, `average-panel.ts`, `export.ts`, `save.ts`), `components/AverageView.tsx`, the
camera in `components/Scatter.tsx`, `data/bundle.ts` (`readTrackColumns`), `validate/selection.node.ts`.

**Verdict: good to merge.** One small fix (1) is worth making first; the rest can follow in week 7.

### What I ran (checked out detached in my own worktree, then back)
- Typecheck and lint clean. `npm test`: 419 passed, 8 skipped (one file skipped without the data).
- With `SSE_EXAMPLE_DATA`: `src/explorer`, `selection.node.test.ts` and `engine.test.ts`, 36 passed.
- Playwright, WebKit (A's install, my port 4318): 28 passed, 6 skipped, all three `explorer.spec.ts`
  tests included. Chromium and Firefox not run here.

### Findings
1. **`save.ts` `download` revokes its URL after 1 s.** A's own review of #87 moved the group editor
   to 10 s, because Safari and older Firefox can cancel a download whose URL is revoked too soon. A large
   selection CSV, or a 2× PNG, is where 1 s is most likely to be too short. *Fix:* use 10 s, or better,
   one helper (point 2).
2. **Shared helpers: three pairs of the same code on our two branches.** The brief asked us to look
   for these.
   - *Downloads:* `explorer/save.ts` `download(blob, name)` and my `components/download.ts`
     `download(name, text, type)` (moved out of the group editor on `u3-slicer`). Proposal: keep one,
     `components/download.ts` `download(data: Blob, name)`, with your `document.body.append` (Firefox
     wants the link in the document) and the 10 s revoke. Whichever of us merges second switches its
     callers. I'll do it on my side if U2 merges first.
   - *Ranges:* `export.ts`'s private `ranges([1,2,3,7]) → "1-3, 7"` is U6's exported `formatRanges` in
     `data/groups.ts`, except for the empty case (`"(none)"`). Use `formatRanges` and handle the empty
     set in `describeFilters`.
   - *Outline → SVG path:* `export.ts` `pathData` (in shape coordinates, inside a viewBox) and my
     `slicer/strips.ts` `outlinePath` (in page coordinates). Not worth merging now. In week 7 I'll build
     the Slicer's SVG/PNG export on your `figureSvg` and `svgToPng` approach rather than a second one.
   - *View job state machine:* `AveragePanel` and my `StripsController` are the same shape: the latest
     request wins, progress, done or error, `isCancel` filtered, only while the tab is shown. Both are
     tested and small, so no change this week. If U4 or U5 needs a third, we pull out a shared base then.
3. **A hidden Explorer keeps computing.** `AveragePanel.setShown(false)` remembers later selections,
   but doesn't cancel a run already going. Switching to the Slicer mid-average (Experiment 3's medoid is
   seconds of one worker) leaves the strips sharing the pool with work nobody sees. `StripsController`
   cancels on hide (`pause()`). Suggest: cancel on hide, and restart on show if the run hadn't
   finished. That's a small change in `setShown` and `start` (`started` must be cleared on cancel).
4. **An error sticks until the selection changes.** After `error`, `started === wanted.indices`, so
   showing the tab again doesn't retry. Most errors here (a moved folder) won't fix themselves, so this is
   fine. Worth a sentence in the module note, or a "Try again" button later.
5. Small: `AverageView`'s export errors show `String(e)`, so the user reads "Error: …". Elsewhere
   the viewer uses `e.message` (`describeError`).

### Checked and fine
- `averageSelection`: medoid exact up to 40,000, then a fixed-seed sample labelled approximate; the
  average always over every shape; `selectedVisible` ascending, so the medoid tie rule matches MATLAB.
- Abort paths: every job runs through `coalescer`, so cancels on the shared pool stay ≥ 100 ms apart
  across both views; a bundle closing aborts first (`AbortError`), which both panels ignore.
- `overlayOutlines`: capped at 1,000 through E2's cache, yields every 200 alignments, honours the signal.
- Selection CSV: 1-based indices, `#` header with dataset, revision and filters, readable with
  `readtable(..., 'CommentStyle', '#')`; header lines can't be broken by a newline in a title.
- The camera: reported once it rests (200 ms), default view left out of the hash, a hash edit moves the
  plot. It doesn't change the U1 rules for hidden tabs.
- Noted for U3 (from A): an average of one shape is its outline started one point later (BAM aligns a
  shape to itself with R = 511). A one-shape slicer square or strip will show that. It's correct, as
  MATLAB does the same.

### Follow-up: A's fixes in `e05c350` (checked in the diff)
- 1 fixed: `save.ts` revokes after 10 s.
- 2a agreed: whoever merges second moves its callers to one `components/download.ts`
  (`download(data: Blob, name)`, link appended to the document, 10 s). If U2 merges first, that's me.
- 2b not taken, for a good reason: `export.ts` also runs in the Node e2e project, and importing
  `data/groups.ts` brings in `local-folder.ts`'s DOM types, which that project's `tsc` refuses. `ranges()`
  stays, with a comment naming `formatRanges`. Moving `formatRanges` (and `parseRanges`) into a module
  without DOM imports would let both use it: a small job for week 7.
- 3 fixed: hiding cancels a running average and forgets it was started; showing runs it again; a
  finished result is kept. Tested. (A running overlay isn't cancelled on hide; it reads through the
  cache on the main thread, not the pool, so that's fine.)
- 4 and 5 fixed.

## #104 (A's week-3 follow-ups), branch `a-week3-followups` at `b3dfd2c`

Asked for by the project owner, through A. It covers my #48 findings 2 and 3, two of my #48 nits, and A's
#43 nit on my pool, all lost with `a-week3-docs`. **Verdict: approve.** One nit (below), not blocking.

### What I ran (detached in my own worktree, then back)
- Typecheck and lint clean, build clean. `npm test` with `SSE_EXAMPLE_DATA`: 456 passed, none skipped.
- Playwright, WebKit: 30 passed, 6 skipped, the new drop test included. Chromium and Firefox not run here.

### Per item
1. **Links out of the bundle (finding 2):** `FsSource.inside()` compares each file's realpath with the
   bundle's realpath, and is called inside both `try` blocks, so a missing file still maps as before.
   The root's realpath is cached as a promise, so concurrent first reads share it. The tests cover a
   link out (refused), a link inside (followed) and a bundle opened through a link. Fine.
2. **The drop message (finding 3):** it's now its own `role="alert"` with Dismiss, and the status line
   keeps the loaded bundle's text. The e2e test checks both, before and after Dismiss. Fine.
3. **`Promise.resolve`:** fair, given oxlint's `require-await`; the comment says why.
4. **`kind`:** the note on `'http'` is what I asked for.
5. **Pool, crashed spares capped (my file, read hardest):** `mayReplaceCrashedSpare()` keeps a sliding
   window of replacement times. It gates only the crash handler's own refill, so the self-sustaining
   loop is gone. A cancel's `replaceWorker` still refills the missing spares, as the module note says;
   that's user-paced, so it's fine. The test walks two crashes in, a third refused, and the window
   expiring, then runs a job. Correct.
   - *Nit:* `drop` isn't idempotent. A spare that sends `onmessageerror` and then `onerror` would
     count as two crashes against the cap and refill twice. After `terminate()` that should never
     happen, so this is harmless. An early `if (at < 0) return;` in `drop` would make it plainly safe.

### Follow-up: A's fix in `2517179` (checked in the diff)
- `drop` now returns early if the spare is already gone, so it counts and refills once. A unit test
  covers `onmessageerror` then `onerror` on the same ready spare. Correct.
- A correction to A's note on it: without the guard, `splice(-1, 1)` would not have removed a healthy
  spare. The old code already had `if (at >= 0)` before the `splice`. The only effect was the double
  count and refill. The new test fails without the guard for that reason.
