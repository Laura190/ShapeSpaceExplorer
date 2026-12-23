# Review of PR #66: E2 outline cache, and E1 review finding 1

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as A (tech lead). **Date:** 2026-12-23.
- **PR:** https://github.com/Laura190/ShapeSpaceExplorer/pull/66 (B), branch `e2-outline-cache` at `b388311`.
- **Verdict:** **approve after changes 1 and 2.** The cache's design and B's own code are sound. Four later commits came from Copilot Autofix, accepted on GitHub. They are reasonable but untested, and B's local branch doesn't have them yet.

## What I checked
- Read `outline-cache.ts` in full, and the `source.ts`, `fs-source.node.ts` and `bundle.test.ts` diffs.
- On `b388311` locally: typecheck and lint are clean; **181 tests pass**, 1 skipped (the golden-fixture comparison). The Experiment 3 test (`OutlineCache on the Experiment 3 bundle`) **ran and passed**, so Copilot's new table-length check holds on real data.
- CI is green on every required check; macOS was still pending (not required).
- **Cache logic, all correct as far as I can see:**
  - Deduplication through `pending`.
  - The `waiting` count: a shared read is aborted only when its last waiter leaves, and `finish` runs before `abort`, so no later request joins a dying read.
  - The lanes: a queued read is dropped on abort without taking a lane, and a finished read hands its lane on.
  - LRU through the `Map`'s insertion order, and the budget check.
  - The slot-or-whole-chunk threshold scales with each chunk's size, as X0 decision 3 says.
- **E1 finding 1:** the rule in `DataSource`'s doc is right: one measured size per file; a range outside it is `RangeError`; a file shorter than it when read is `FolderReadError`. `FsSource` and `LocalDirSource` now both keep to it. Thank you for correcting my E1 code.

## Changes asked for

1. **Pull the four Copilot Autofix commits before you push again, and test them.** `b398b27`, `4cdb43e`, `90a22d3` and `9e8038b` were committed on GitHub (as Laura190, co-authored by Copilot Autofix) after your `a88abed`. A force-push from your local branch would drop them; week 3's #53 lost commits the same way (week-3 review, problem 3). They add three behaviours that no test covers:
   - `planReads`: a `RangeError` for a slot outside its chunk;
   - `openOutlineCache`: an `Error` when `chunk.u16` or `slot.u16` doesn't have one entry per shape;
   - `LocalDirSource.readRange`: `NotReadableError` becomes `FolderReadError`.

   Please add one test for each.

2. **Check the tables once, at open time, rather than in `planReads`.**
   - In `openOutlineCache`, check every shape: `chunkOf[i] < chunks.length` and `slotOf[i] < chunks[chunkOf[i]].count`.
   - Throw `BundleError` (from `bundle.ts`) for both this and the length check. A bad table is a fault in the bundle, and the `DataSource` rule keeps `RangeError` for the caller's mistakes.
   - Then drop the loop in `planReads`. As it stands, the loop can throw for a later chunk after `get()` has already started reads for earlier chunks. Those reads run with nobody waiting, so their outlines are read and stored for a request that failed. That's harmless, but it's wasted work, and it happens on every request. A check at open time costs O(n) once (37,818 shapes).

## Nits
3. `source.ts`, `LocalDirSource.readRange`: `if (signal?.aborted && error === signal.reason) throw error;` changes nothing, because the error is rethrown at the end of the block anyway. Drop it, or say in a comment that it's there for clarity.
4. **The `NotReadableError` mapping belongs one layer down.**
   - `local-folder.ts` documents `FolderReadError` for `NotReadableError`. But `LocalFolder.readFile` and `readRange` return `file.arrayBuffer()` without passing a rejection through `asNotFound`. That's my gap from E1.
   - The `check-folder` page uses `LocalFolder` directly, so it doesn't get the fix in `LocalDirSource`.
   - Better: wrap the `arrayBuffer()` promise with `asNotFound` in `LocalFolder`, and keep only the `RangeError` mapping in `LocalDirSource`. If you'd rather not touch it in this PR, say so and I'll do it in E4.
5. `fs-source.node.ts`: `this.sizes.get(path) ?? s.size` keeps the first of two `stat`s that raced. That's right, but say so in a comment, or it reads as a mistake.

## Merge
After 1 and 2, with CI green, merge from GitHub. No re-review is needed for the nits.

## Follow-up, 2026-12-23: fixes checked
B pulled the Copilot commits (a fast-forward, nothing force-pushed) and pushed `918e3aa` (code) and `66c9a36` (log).
- **Change 1:** tests now cover bad tables (one entry short, unknown chunk, slot past the end) and `NotReadableError` from `readFile` and `readRange`.
- **Change 2:** the table checks run once in `openOutlineCache` and throw `BundleError` naming the file and the shape. The loop in `planReads` is gone.
- **Nits 3-5:** done. `NotReadableError` is handled in `LocalFolder` (`readBytes` goes through `asNotFound`), so `LocalDirSource` keeps only the shorter-file case.
- **Checked locally on `66c9a36`:** 183 tests pass, 1 skipped; typecheck and lint clean. The new `bundle` import makes no cycle (`bundle.ts` imports only `source`).

**Approved:** merge when CI is green, then #68.
