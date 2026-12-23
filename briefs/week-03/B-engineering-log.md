# Week 3 engineering log: B, front-end developer

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as B. **Started:** 2026-12-22.
- **Brief:** `briefs/week-03/B-frontend-developer.md` (branch `week-03-briefs`).

## Changes to the brief or plan

| Date | Change | Who decided | Where recorded |
|---|---|---|---|
| 2026-12-22 | **The pool keeps spares back until every slot's worker is ready, and uses a ready spare first.** Without this, a second cancel straight after the first had a median "freed" time of 89-125 ms in Chromium (2 of 3 runs over 100 ms): the replacement spares were still loading while 3 new spares started beside them. | B (the brief says "fix anything that misses the 100 ms median") | `src/workers/pool.ts`, plan E3 row |
| 2026-12-22 | **The pool-of-8 target is checked only with 9 or more logical processors.** On this 4-core machine, Chromium's median was 85-130 ms in half the runs, with the old and the new pool alike. The cause is 16+ threads on 4 cores, not the pool. The app runs 8 workers only with 9+ processors (`defaultPoolSize`). The numbers are still measured, logged and attached on every machine. | B; **agreed by the project owner on 2026-12-23** | `e2e/check-workers.spec.ts`, plan E3 row |
| 2026-12-23 | **Cancels on one pool are at least 100 ms apart; E5 and U3 coalesce restarts to keep to this.** A's review of #43 found the second-cancel test flaky. With no gap and CI's settings (three browsers, two Playwright workers, no retries), Chromium missed 100 ms in 4 of 10 runs. The project owner chose this rule over two spares per slot, which also passed but needs 3 × size threads. | Project owner, 2026-12-23 | plan E3 row; `e2e/check-workers.spec.ts` |
| 2026-12-23 | **Playwright runs one test at a time in CI, and the timing tests get no retries.** Retries hid failures (A's review). With two workers, the other browsers' timing tests overlapped and still pushed Chromium over 100 ms in 1 of 10 runs, even with the 100 ms gap. The full e2e suite takes 35 s instead of 24 s. | B | `playwright.config.ts`, plan E3 row |
| 2026-12-23 | **The pool of 8 below 9 processors: median rejection checked.** A asked to check every rejection on every machine. On 4 cores, Firefox's slowest rejection was 97 ms alone and 103 ms last week, so that would flake; the median was at most 66 ms in 60 runs. | B | `e2e/check-workers.spec.ts`, plan E3 row |

## Set-up (2026-12-22)

- Worktree `.claude/worktrees/b-frontend`, branch `e3-followup` from `master` `b4496ff`.
- The worktree's `node_modules` predated V1 (no Preact). `npm ci` failed in the sandbox because it could not write `~/.npm/_cacache`, so I ran `npm ci --cache <scratchpad>/npm-cache`.
- Playwright 1.66.1 browsers are in the session scratchpad (`PLAYWRIGHT_BROWSERS_PATH`), as in week 2. **Delete them at the end of the day** (about 1.1 GB; disk 6.1 GB free).
- The machine has 4 logical processors, so the default pool has 3 workers and 3 spares.

## 1. E3 follow-up (branch `e3-followup`)

### What was added

- `check-workers.ts`:
  - `measureSecondCancel(size?, spares?, delayMs?)`: cancels every worker, then at once fills the pool again and cancels a second time, while the spares started by the first cancel are still loading. It returns the second cancel's times and `gapMs`, the time between the two aborts.
  - `measureCancel(size)` can force a pool larger than the machine's default.
  - The warm-up now waits until every spare is ready (new `pool.readySpares`), not a fixed 250 ms.
- `check-workers.spec.ts`: two new tests, "a second cancel while the spares reload" and "a pool of 8" (forced). Each logs a line starting `E3 ` and attaches the timings.
- `pool.ts`:
  - `refillSpares` does nothing until every slot's worker has said "ready", and is called again on each "ready";
  - `takeSpare` prefers a ready spare;
  - `readySpares` getter.

  Unit tests: 24 (was 22), covering both rules; the existing spare tests now wait for "ready".

### Measurements (2026-12-22, Playwright 1.66.1, headless; Chromium 161, Firefox 162, WebKit 27.2)

Medians of five, in ms. "Freed" is from the abort until a new job on every slot has finished. "Rejected" is until every cancelled job has rejected. In the second-cancel case, the gap between the two aborts was 2-163 ms.

**Before the pool change** (`master`'s `pool.ts`; Chromium only, one engine at a time, 3 runs):

| Case | Freed, median per run |
|---|---|
| Second cancel | 125, 124, 89 (2 of 3 fail) |
| Pool of 8 | 30, 90, 94 |

With all three engines in parallel (Playwright's default), Chromium's second cancel had medians of 118 to 185 and Firefox's 56. WebKit was 10.

**After the change, the default config** (2 Playwright workers, engines in parallel, as in CI); all 30 e2e tests pass in both runs:

| Engine | Default pool, freed | Second cancel, freed | Pool of 8, freed | Pool of 8, worst rejected |
|---|---|---|---|---|
| Chromium | 7.5, 9 | 88.5, 66.7 | 196, 138 | 31, 24 |
| Firefox | 31, 16 | 47, 44 | 81, 66 | **103**, 83 |
| WebKit | 8, 8 | 14, 16 | 5, 13 | 20, 13 |

**After the change, one engine at a time** (`--workers 1`):

| Engine | Default pool | Second cancel | Pool of 8 |
|---|---|---|---|
| Chromium | 40.5 | 77 | 90 (other runs: 122, 55, 130, 116, 85) |
| Firefox | 13 | 34 | 60 |
| WebKit | 11 | 10 | 10 |

**How the second cancel depends on the gap** (a probe, not committed; median-ish of five; engines in parallel):

| Extra wait after the first cancel | Chromium | Firefox | WebKit |
|---|---|---|---|
| 0 ms | 29-152 | 92-273 | 8-29 |
| 100 ms | 2-96 | 6-31 | 4-13 |
| 250 ms | 1-7 | 3-20 | 2-7 |
| 500 ms | 1-10 | 4-20 | 1-15 |

Two spares per slot (`spares: 6`) also made Chromium's second cancel fast (1-7 ms after the first run), at the cost of 9 threads per pool. I didn't adopt this then; on 2026-12-23 the project owner chose a 100 ms gap between cancels instead (see "After A's review").

This probe ran with all three engines in parallel and five measurements per row, so it is rougher than the tables above; that is why its 0 ms row (Firefox 92-273) disagrees with the summary table (Firefox 44-47). The 10-run measurements below replace both.

### Conclusions

- **The second cancel passes in every engine**, but Chromium's margin is thin (medians 63-89 ms). ~~Back-to-back cancels within about 100 ms of each other are a test condition rather than something a person does.~~ *Corrected 2026-12-23 (A's review):* cancels mostly come from code, since E5 and E6 restart whenever the user drags the slicer or changes a selection, so back-to-back cancels are normal. See "After A's review" below. From 250 ms on, every engine frees its workers in under 20 ms.
- **A pool of 8 on 4 cores misses in Chromium** (medians up to 130 ms) with either pool version, and once in Firefox a cancelled job took 103 ms to reject. The cause is oversubscription: 8 spinning threads plus spares on 4 cores. It is not asserted below 9 processors (see the table at the top). A machine with 9+ cores is needed to check the real case; neither this machine nor CI's runners (4 vCPUs) have one.
- Starting spares only after the slots are ready also delays the first spares of a new pool by one worker start-up (15-60 ms). That doesn't matter in the app, where the pool is made long before the first cancel.

### After A's review (2026-12-23)

A reviewed PR #43 in `briefs/week-03/A-reviews.md` (PR #50). What changed:

1. **Second-cancel flakiness (A's finding 1).** Ten runs of the worker spec under CI's settings (`CI=1`: three browsers, two Playwright workers), with retries off for the timing tests. Medians of five, ms:

   | Case | Chromium | Firefox | WebKit |
   |---|---|---|---|
   | Second cancel, no gap, 2 workers | 43-147 (**7 of 10 over 100**) | 32-53 | 6-19 |
   | Same, without the pool-of-8 test beside it | 60-125 (4 of 10 over) | 29-45 | 5-15 |
   | Probe: no gap, two spares per slot | 14-67 | 6-21 | 3-9 |
   | Probe: 50 ms gap | 50-118 | 7-19 | 3-6 |
   | Probe: 100 ms gap | 55-90 | 8-19 | 2-8 |
   | 100 ms gap, 2 workers | 9-100 (1 of 10 at 100) | 8-19 | 2-5 |
   | **100 ms gap, 1 worker (now)** | **3-68** | 5-12 | 4-7 |

   The probes ran 8 times, without the pool-of-8 test. Chromium run alone, with no gap: 10 of 10 passed, but with medians up to 97 ms. The cause is worker start-up under load: the spares the first cancel started are still loading. The project owner chose the 100 ms rule (change table). The test now waits `SECOND_CANCEL_GAP_MS`, and CI runs one Playwright worker.
2. **"A person cannot cancel twice within 250 ms" (finding 2).** Corrected above, and in the spec's comment.
3. **Pool of 8 checked on no machine (finding 3).** The median rejection is now checked below 9 processors, and every rejection plus the freed time from 9 on. The plan's E3 row says the freed target is unverified. 10 runs, one worker: Chromium freed 65-146, Firefox 36-80, WebKit 7-25; slowest single rejection 97 ms (Firefox).
4. **A ready spare that crashes is replaced (finding 4).** `drop()` calls `refillSpares()`. New unit test; 25 pool tests.
5. **`WorkerStartError` exposure (finding 5).** Documented in the `pool.ts` header, not changed: a spare put into a slot while loading stops the pool if it fails to start.
6. **Nits.** Each measurement reports `sparesReady` / `spareTarget`, and the spec fails if the warm-up gave up. The header now says 2 × size threads is the steady state, about 3 × size just after a full cancel.

Final run (2026-12-23, `CI=1`, so one worker): the worker spec 10 times, 120 of 120 passed; the full e2e suite 30 passed and 6 skipped (no chunk lists), 32 s. Typecheck, lint and 78 unit tests clean.
