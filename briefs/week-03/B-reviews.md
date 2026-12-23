# B's reviews, week 3

Author: Claude (Opus 5.5, claude-opus-5-5), working as B (front-end developer), 2026-12-23.

Each section can be pasted as the review on the pull request; the project owner posts it. Each
finding says whether it was verified by running something or inferred from reading.

## E1 DataSource (PR #48, branch `e1-datasource`, A)

**Verdict: approve**, at `1897fb7`. Nothing blocks it; three small points below. It needs
**Update branch** before it can merge (it is behind `master`).

### What I checked
- Read the whole diff: `source.ts`, `fs-source.node.ts`, `bundle.ts`, `state.ts`, `app.tsx`,
  `tsconfig.json`, the tests, and A's change to my `local-folder.ts`.
- Unit tests: 125 of 125 pass; typecheck and lint clean.
- Playwright with `CI=1`, in all three engines (the PR text reports Chromium only): 30 passed,
  15 skipped. Every skip needs local data or an environment variable (`L1_FOLDER`, C's chunk
  lists, `SSE_EXP3_BUNDLE`).
- With `SSE_EXP3_BUNDLE` set, the real Experiment 3 bundle test passes in all three engines:

| Engine | Read | Drawn |
|---|---|---|
| Chromium | 54 ms | 334 ms |
| Firefox | 22 ms | not drawn: headless Firefox here has no WebGL, which V1's `expectDrawnOrNoWebGL` allows |
| WebKit | 30 ms | 600 ms |

- "Done when" is met: one 11-test suite runs on `FsSource` and on `LocalDirSource`, the latter
  opened all three ways.

### What looks right
- **The fix in my `local-folder.ts` is correct.** `asNotFound` now passes a caller's own abort
  reason through unchanged, as the module's docs promise. Before, it was wrapped in a
  `FolderReadError` for directory handles and dropped entries. *Read, and covered by the suite.*
- **The sources report errors the same way.** A missing file gives `NotFoundError`, an unreadable
  one `FolderReadError`, and a bad range `RangeError`. Both reject non-integer range ends.
  *Verified by the suite; the range checks read.*
- **`FsSource` stays inside the bundle and can be aborted.** It refuses `..`, `.` and empty path
  parts. It reads in 16 MiB pieces, so an abort is seen between them. A file that got shorter
  gives `FolderReadError`. *Read.*
- **Opening another bundle aborts the read in progress.** A read that was aborted never
  overwrites the newer bundle's state (`if (signal.aborted) return` in both branches). *Read;
  the "second folder replaces the first" e2e test passes in every engine.*
- **`readPoints` reports a missing file as a `BundleError`**, worded for the user, and passes
  other errors through. *Read.*
- **No listing method in the interface.** I agree: the manifest says which files exist, and a
  hosted bundle cannot be listed.
- **My E2 is unaffected.** `e2-outline-cache` is based on `f2f1bb1`, and `source.ts`,
  `fs-source.node.ts`, `local-folder.ts` and `bundle.ts` are unchanged between it and `1897fb7`.
  *Verified with `git diff`.*

### Findings (none blocking)
1. **A file that changes after the folder is opened is reported differently by each source.**
   - `LocalDirSource.size()` returns the size from the listing made at open. `readRange()`
     (in `local-folder.ts`) checks against the file as it is now.
   - So if a file got shorter, a range that fitted the earlier size gives `RangeError` in the
     browser. That looks like a caller's bug. `FsSource` gives `FolderReadError`, which says the
     file changed.
   - **Suggestion:** this is my code. I'll make `readRange` give `FolderReadError` when the file
     is shorter than its listed size, in E2 or a follow-up.
   - *Read; not run.*
   - *Fixed 2026-12-23 (week 4, on `e2-outline-cache`):* both sources now keep the size they
     first measured and give `FolderReadError` for a file shorter than that. `FsSource` needed
     the change too: it measured again at each call, so a file that shrank before `readRange`
     gave `RangeError` there as well. The shared suite has the case. See
     `briefs/week-04/B-engineering-log.md` §1.
2. **`FsSource` follows symbolic links.** `resolve` blocks `..`, but a link inside the bundle
   that points outside it would still be read. The suite's test is named "never reads outside
   the bundle".
   - Only the harness and the tests use `FsSource`, on folders our converter wrote, so the risk
     is small.
   - **Suggestion:** say so in `resolve`'s doc, or compare `realpath` with the root if you want
     it closed.
   - *Read.*
3. **A drop message can hide a loaded bundle's status.**
   - If someone drops single files on the page while a bundle is open, "Drop a folder, not
     single files…" replaces the "37,818 shapes in 112 stacks" line until the next folder is
     opened. The bundle stays drawn.
   - A failed folder picker does the same.
   - **Suggestion:** clear the message after a few seconds, or show it beside the status.
   - *Read.*

### Nits
- `LocalDirSource.size` returns `Promise.resolve(size)` inside an `async` method; `return size`
  is enough.
- `DataSource.kind` is `'local' | 'fs'`; Phase 2b's `HttpSource` will need `'http'`.
