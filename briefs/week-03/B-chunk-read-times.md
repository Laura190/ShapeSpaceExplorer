# Chunk read times for X0 (week 3, brief B task 2)

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as B. **Date:** 2026-12-23.
- **For:** A's `X0-decisions.md` (chunk size), with C's size report (`web/converter/docs/size-report.md` and `size-report-chunks.json`, branch `c4-size-report`).
- **How:**
  - `e2e/chunk-reads.spec.ts` opens each of C's Experiment 3 variant bundles through the folder input of `check-folder.html` (L1), then calls `window.chunkReads.measure` (`src/check/chunk-reads.ts`).
  - Every read is `LocalFolder.readRange`, as the engine's will be, and its bytes are dropped at once.
  - Playwright 1.66.1, headless, one engine at a time, on the development machine (4 logical processors).
  - The spec is skipped without the bundles and C's lists. To run it again:

    ```bash
    CHUNK_LISTS=<size-report-chunks.json> CHUNK_READS_OUT=<dir> npx playwright test chunk-reads --workers 1
    ```

## Caveat: warm cache only

The bundles had just been written and read, so the operating system served them from memory: these are **warm-cache** times. A cold read from disk needs the page cache dropped, which needs root on this machine. Cold reads will be slower and limited by the disk. The **number of reads** will then matter more, not less.

## One whole chunk (median of 20 reads, each from a different chunk file)

| Chunk size | Chunk file | Chromium 161 | Firefox 162 | WebKit 27.2 |
|---|---|---|---|---|
| 512 | 2 MiB | 4.6 ms (430 MB/s) | 3.0 ms (667 MB/s) | 3.0 ms (667 MB/s) |
| 1,024 | 4 MiB | 11.7 ms (343 MB/s) | 6.0 ms (667 MB/s) | 6.0 ms (667 MB/s) |
| 2,048 | 8 MiB | 21.1 ms (379 MB/s) | 11.0 ms (727 MB/s) | 13.0 ms (615 MB/s) |

Firefox and WebKit report times rounded to whole milliseconds.

## The chunks of four selections (median of 3, in ms; "1 by 1" and "4 at a time")

The selections and their chunk lists are C's.

| Selection | Chunk size | Chunks read (MiB) | Chromium | Firefox | WebKit |
|---|---|---|---|---|---|
| Stack 15 (299 shapes) | 512 | 65 (130) | 287 / 147 | 234 / 125 | 250 / 165 |
| | 1,024 | 35 (140) | 213 / 119 | 212 / 115 | 207 / 157 |
| | 2,048 | 19 (148) | 162 / 98 | 207 / 123 | 226 / 165 |
| x slice 3 of 5 (12,122 shapes) | 512 | 34 (68) | 153 / 79 | 115 / 56 | 127 / 88 |
| | 1,024 | 18 (72) | 107 / 60 | 102 / 58 | 100 / 76 |
| | 2,048 | 11 (84) | 97 / 61 | 136 / 71 | 118 / 102 |
| 5,000 random (seed 42) | 512 | 74 (148) | 325 / 169 | 236 / 144 | 249 / 179 |
| | 1,024 | 37 (148) | 216 / 122 | 222 / 115 | 209 / 157 |
| | 2,048 | 19 (148) | 165 / 106 | 199 / 144 | 203 / 188 |
| All 37,818 shapes | 512 | 74 (148) | 327 / 173 | 243 / 149 | 250 / 222 |
| | 1,024 | 37 (148) | 222 / 121 | 224 / 120 | 200 / 156 |
| | 2,048 | 19 (148) | 164 / 102 | 211 / 120 | 194 / 170 |

## Single 4 KiB slots, as C asked (median of 3, in ms; "1 by 1" and "4 at a time")

Each shape's slot is found from `points/chunk.u16` and `points/slot.u16`. The stack's 299 shapes are found from `points/stack.u16` and match C's count. Slot reads don't depend on the chunk size, apart from noise.

| Selection | Bytes needed | Chromium | Firefox | WebKit |
|---|---|---|---|---|
| Stack 15 (299 shapes) | 1.2 MB | 110-118 / 63-64 | 96-100 / 26 | 149-172 / 67-111 |
| 5,000 random | 20.5 MB | 1,901-1,957 / 1,137-1,172 | 1,575-1,663 / 399-410 | 2,408-2,855 / 1,021-1,759 |

## What this says (for X0)

1. **Chunk size makes little difference to whole-chunk reads.**
   - Reading every chunk (148 MiB) takes 0.10-0.22 s with 4 reads in flight, in every engine and at every size.
   - Bigger chunks are somewhat faster in Chromium (all shapes: 173, 121, 102 ms) and about even in Firefox and WebKit.
   - Nothing here argues against the current default of **1,024**. If anything, it favours 1,024 or 2,048 over 512, because there are fewer reads.
2. **Each read costs a fixed overhead,** while bytes are cheap from a warm cache.
   - One slot read costs about 0.08 ms (Firefox) to 0.2-0.35 ms (Chromium, WebKit) with 4 in flight, and 0.3-0.6 ms one by one.
   - A whole 4 MiB chunk costs 6-12 ms.
3. **Small selections: read slots. Large ones: read whole chunks.**
   - The stack (299 shapes) is 1.5 to 5 times faster as slots (26-111 ms) than as its 19-65 chunks (98-165 ms).
   - 5,000 random shapes are 3 to 11 times slower as slots (0.4-1.8 s) than as all the chunks (0.1-0.19 s).
   - The break-even is roughly 500-1,500 shapes with 4 reads in flight, depending on the engine.
   - **Suggestion for E2 and E5:** decide per chunk. Read single slots when few of a chunk's shapes are needed, and the whole chunk otherwise. This could replace "always whole chunks" without changing the bundle format.
4. **The Hilbert order spreads a stack over the whole bundle:** stack 15 touches 65 of 74 chunks at size 512. This comes from C's report. Stacks and tracks are time series, not neighbours in score space, so whole-chunk reads fetch 110-130 times the bytes a stack needs.
5. **Not measured:**
   - cold reads (see the caveat);
   - memory while reading;
   - reads in a worker (these ran on the main thread, through the same `File.slice`);
   - the client's machines. The client's browser check after H1 adds real hardware.

The variant bundles (about 450 MB) can be deleted now; C asked to be told.
