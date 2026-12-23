# Week 5 engineering log: A, tech lead

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Started:** 2026-12-23.
- **Brief:** `briefs/week-05/A-tech-lead.md`. Worktree `.claude/worktrees/a-week5`, branch `a-week5`, from `master` `ff1792d`.

## 2026-12-23, day 1: records

- **The briefs PR (item 2):** #79 (`week-05-briefs`) merged as `ff1792d`, before this week's other PRs. That brings the week-4 briefs and the X0 outcome table to `master`. This worktree starts from it.
- **Plan §9.1 (item 3):** the rows on `master` now match the week-4 review: U1 goes to B in week 5, and A starts U2 in week 6. I agree, so no change.
- **The M2 date (item 1) and the client's folder check (item 5):** asked the project owner. The answers go here and into Q12.
- **#56, TypeScript 7 (item 4).** Checked on a scratch copy of #56's `web/viewer` (head `c2c7e7f`, which is behind `master`: it merged up to #72), with that branch's `web/fixtures` and `web/schema`. The copy was deleted afterwards (156 MB).
  - **What breaks: only `npm ci`.** typescript-eslint 8.76.0 takes TypeScript only below 6.1, so npm refuses the tree (ERESOLVE). That's the same finding as week 3.
  - **With ESLint, `@eslint/js` and typescript-eslint removed, and oxlint 1.99.0 and `oxlint-tsgolint` added:** the install works.
    - TypeScript 7.1.2 with `@types/node` 26: all three `tsc --noEmit` projects are clean.
    - `vite build` is clean.
    - 247 tests pass, 1 skipped.
    - `oxlint --type-aware` on `src`, `scripts`, `tests` and the config files gives 2 warnings and no errors, both `require-array-sort-compare` in `src/data/outline-cache.test.ts` (lines 142 and 231).
  - **A decision that was lost.** On 2026-12-23 the project owner decided, on my proposal, that lint moves from ESLint + typescript-eslint to oxlint + `oxlint-tsgolint` with TypeScript 7, keeping `@types/node` at 24 to match `.nvmrc`, and that #56 then closes. That decision was recorded only in the week-3 log on `a-week3-docs` (`129d040`), which never merged. So neither the week-4 nor the week-5 brief carries the work, and `master` still lints with ESLint. I nearly ran the #56 check through ESLint again before the project owner caught it. This is the same failure as the week-4 review's problem 1 (records left on a branch that never merges). Asked the project owner which week the move goes into. #56 stays blocked until then.
- **B's E7 plan (message from B):** agreed. B owns `src/validate/averages.ts` (with `AVERAGE_TOLERANCE`, `AverageSet`, `Averager`, `perSetAverager`) and the pool plumbing in `cli.node.ts`. In `cases.ts`, B exports `relErr` and renames the averages skip. My index-set, group and FFT cases go in a new `src/validate/golden-averages.ts`. I gave B the many-accumulator signature to code against:
  `streamShapeMeans(pool, source, layout, sets: readonly { reference: ComplexArray; indices: ArrayLike<number> }[], options?): Promise<StreamResult[]>`, in `stream-mean.ts`, with one result per set in set order, each bit-identical to `streamShapeMean` on that set.
- **Tooling note:** in the sandbox, `npm ci` fails with ENOENT and "corrupted" tarballs, because `~/.npm` isn't writable there. Run installs outside the sandbox.
- **The project owner's answers (later on day 1):**
  - The M2 sign-off is on **day 4**. That's in Q12 and the brief.
  - The client sent no other browser results, so Edge and Safari wait for R4.
  - The oxlint move is done **this week, after E5**, so B isn't waiting on E5's many-accumulator function. #56 closes after it. Written into plan §9.1 (week-5 row and a dated note), the F2 row, and the brief (day-1 item 6, and the end-of-week list).
- **Tooling note:** `gh` keeps its token in the keyring now, which the sandbox can't reach, so `gh` runs outside the sandbox.
