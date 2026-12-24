# Engineering log: A, tech lead / front-end, week 3

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Started:** 2026-12-22.
- **What this is:** a running record of what was done, measured and decided in week 3, in the same format as [week 2's](../week-02/A-engineering-log.md). Any change to the brief or the plans is listed under "Changes to the brief and plans", and the documents themselves are edited to match. A continues this log during the week.

## Changes to the brief and plans

| Date | Change | Decided by | Documents edited |
|---|---|---|---|
| 2026-12-22 | **Docs on `github-pages` 232 and Ruby 3.3.** `docs/Gemfile` pinned `"->227"`, which bundler rejects, so the docs could not be built outside GitHub's legacy Pages builder. 227's `liquid` 4.0.3 also fails on Ruby 3.2 and later, and Ruby 3.0 and 3.1 are end-of-life (the project owner pointed out 3.1's). 232 is the release GitHub Pages builds with. Built both locally: the same 12 pages and links; only the generator tag differs. | A; Ruby version: project owner | None (repository files: `docs/Gemfile`, `docs/Gemfile.lock`) |
| 2026-12-23 | **Lint moves from ESLint + typescript-eslint to oxlint + `oxlint-tsgolint` in week 4, with TypeScript 7.** Dependabot's #56 (TypeScript 6 → 7, `@types/node` 24 → 26) fails `npm ci`: typescript-eslint, even 8.77.0, supports TypeScript only below 6.1. In a trial on a copy of the viewer, `oxlint-tsgolint` 7.1.2000 (built on the TypeScript 7 compiler, MIT) found nothing in our code and caught both planted bugs (a floating promise, unsafe member access on `any`). The work, one A PR in week 4:
  - map our rules (`recommendedTypeChecked`) to an `.oxlintrc.json`, listing any that oxlint lacks;
  - check `tsc` 7 and the build;
  - keep `@types/node` at 24 to match `.nvmrc`.

  #56 is then closed. | Project owner (week 4), on A's proposal | Week 4 work |
| 2026-12-23 | **X0 decision 6 recommendation changed: exact medoid up to Experiment 3's size; sampled "approximate" only above about 40,000 shapes**, instead of the plan's 20,000 (§9.3, Q12). B measured the exact medoid of all 37,818 Experiment 3 shapes at 2.8-3.1 s in a worker in all three engines, which is acceptable with a progress bar and cancel. Pending the client's agreement at X0; the plan is edited after X0. | A (proposal), from B's measurement; the client decides at X0 | X0 paper |
| 2026-12-23 | **X0 decision 3: keep chunk size 1,024, and read per chunk either single outlines or the whole chunk** (B's read times: all outlines in 0.1-0.2 s at any size; single outlines faster below about 500-1,500 shapes). E2 and E5 take the per-chunk rule; no format change. | A, from B's and C's measurements; the client decides at X0 | X0 paper |
| 2026-12-22 | **Plan §9.1 weeks 3-5 and E2's owner** follow the week-2 review: B does E6 in week 3 and E2 if time allows; A does H1, X0, E1 and starts E4. | Week-2 review; confirmed by A as brief A asks | Implementation plan (header, E2 row, §9.1) |

## Done

### Day 1: CI gap 2, H1 and CI gap 4

- **Development machine:** `ruby-dev` installed by the project owner, so the Jekyll docs build locally (gems in scratch space, not the repository).
- **CI gap 2 (`d6ec5d7`, branch `ci-docs-build`):** a `docs` job in `ci.yml`: Ruby 3.3 with the bundler cache, `jekyll build`, then a check that the main pages exist. Built locally on Ruby 3.0 (12 pages, about 5 s once the theme is cached). The theme's search template logs one Liquid warning, as it did before.
- **H1 (`6e4b016`, branch `h1-pages`, on top of `ci-docs-build`):** `.github/workflows/pages.yml`, on push to `master` or by hand. It runs `configure-pages`, builds the docs with Pages' URL and base path (an extra config file overrides `url`, which points at `cmcb-warwick`), builds the viewer into `viewer/`, checks the layout and that no `manifest.json` or `.bin` is in the site, uploads, and deploys.
  - **Checked locally**, with the same steps, served at `/ShapeSpaceExplorer/` and opened in headless Chromium (Playwright 1.66, scratch install):
    - docs `/` and `getting_started/`, `viewer/check-folder.html` and `viewer/check-workers.html` all return 200;
    - the canonical URLs are `https://laura190.github.io/ShapeSpaceExplorer/...`;
    - Experiment 3 opens from the local folder in `viewer/` (159 files, 37,818 shapes in 112 stacks, read in 12 ms, drawn in 318 ms);
    - the page made 4 requests (its HTML, two scripts, one stylesheet) and **none** after the folder was opened; none went to another host and none had a body.
  - **Live site:** checked on day 3 (below).
- **CI gap 4 (`1f14263`, branch `ci-dependabot`):** `.github/dependabot.yml` for actions, npm (`web/viewer`), pip (`web/converter`) weekly and bundler (`docs`) monthly. Each is grouped (majors in their own group) to keep it to about one PR per ecosystem per week. Merge after `ci-docs-build`: `master`'s broken Gemfile pin would make the bundler update fail.
- **X0 paper drafted:** `briefs/week-03/X0-decisions.md`, with C4's numbers. *2026-12-23:* B's read times and medoid timing added; ready to send.

### Day 2: E1 and the start of E4

- **E1 (`f2f1bb1`, branch `e1-datasource`):** `src/data/source.ts` (the `DataSource` interface, `LocalDirSource` on B's `LocalFolder`, `openLocalBundle`) and `src/data/fs-source.node.ts` (`FsSource`; `*.node.ts` is left out of the browser tsconfig). `readPoints` reads through a source. The app now offers the folder picker button where `showDirectoryPicker` exists, the folder input, and dropping a folder on the page; a new open aborts the read in progress.
  - **Interface without a listing:** the manifest says which files exist, and a hosted bundle (Phase 2b) cannot be listed. `size()` comes from the listing for local folders and `stat` for Node.
  - **Done when:** `source.test.ts` runs one 11-test suite on `FsSource` and on `LocalDirSource` opened each of the three ways in (fakes of the handle and entry objects built from a generated bundle). 120 unit tests pass; lint and typecheck clean. Playwright in Chromium: 2 new tests pass, and Experiment 3 opens in 43 ms, drawn in 277 ms, no requests. Firefox and WebKit run in CI (not installed here: about 1 GB).
  - **Two bugs found by the shared suite and fixed:** `LocalDirSource.size` threw instead of rejecting on an aborted signal (mine); and in B's `local-folder.ts`, a caller's own abort reason was wrapped in a `FolderReadError` for directory handles and dropped entries, against the module's documented behaviour. **B:** please look at the fix in `asNotFound` when reviewing E1.
- **E4 numpy reference (`f164cb1`, branch `e4-bam`):** `web/converter/scripts/bam_reference.py`, with the MATLAB-semantics checklist in its docstring.

  | Golden set (Experiment 1) | n | Float64 reference vs MATLAB | Float32 outlines vs MATLAB | Shifts changed by Float32 | Smallest \|Xcorr\| gap |
  |---|---:|---:|---:|---:|---:|
  | first_50 | 50 | 4.3e-16 | 9.6e-9 | 0 | 8.4e-7 |
  | stack_1 | 68 | 5.4e-16 | 7.5e-9 | 0 | 6.6e-6 |
  | random_500_seed_42 | 500 | 2.2e-15 | 3.2e-9 | 0 | 6.9e-7 |
  | siKif1C_stacks_1_45 | 5,009 | 4.7e-15 | 8.4e-10 | 0 | 1.4e-8 |
  | all | 7,845 | 6.5e-15 | 1.3e-9 | 0 | 1.1e-8 |

  Errors are max pointwise |difference| / max |MATLAB average| (the §7.2 measure; gate 1e-5). The reference runs the full set in about 0.5 s in numpy. **Next:** the TypeScript radix-2 FFT, BAM and `shapemean`, tested against this script's `--vectors` output to 1e-12.

### Day 3: H1 live

- **#45 (CI docs build) and #46 (H1) merged** on 2026-12-23 at 06:49 UTC. The project owner switched Pages to GitHub Actions, and the Pages workflow's first run, on the push to `master`, succeeded. #14 is closed.
- **Live check (project owner, Chrome on the development machine):** `https://laura190.github.io/ShapeSpaceExplorer/viewer/` opened the Experiment 3 bundle from a local folder (159 files; 37,818 shapes in 112 stacks; read in 8 ms, drawn in 216 ms). DevTools' Network tab was recording, with "Keep log" on, and stayed empty: no request while the bundle was opened and read. Screenshot: [`A-h1-network-tab.webp`](A-h1-network-tab.webp), also linked from #46.
- **CI on #45 and #46:** all checks green; the new docs job ran on Ruby 3.3 in 1 min 31 s.

- **Repository settings (project owner, 2026-12-23), read back through the API:** Pages builds from the workflow. `master` is protected: a PR is required, all 8 CI checks are required with branches up to date, admins can't bypass, and force pushes and deletion are off. Dependabot alerts and security updates are on. Still to do: Dependabot version updates on the fork once #47 merges, and the check names when C's F6 and CI gap 1 merge. Status table in [`A-repository-settings.md`](A-repository-settings.md).

- **Check names swapped early, then restored (2026-12-23, later):** the project owner switched `master`'s required checks to C's new names before #54 merged. Every PR into `master` was blocked; the API showed even the up-to-date Dependabot #55 as BLOCKED. The rule is back to the original 8, and #55 is CLEAN. The swap happens at #54's merge (`A-repository-settings.md`, status box).
- **Dependabot works:** #47 merged at 07:33. #55 (docs gems) is green. #56 (TypeScript 6 → 7, `@types/node` 24 → 26) fails the viewer checks and is blocked, as it should be. The TypeScript 7 move is A's, later.
- **E6 golden checks in CI:** with the project owner's agreement, #57 (`e6-golden-ci`, stacked on #44) commits a 1.1 MB Experiment 1 fixture (CC BY 4.0, with the creators named) and makes `golden.test.ts` read it everywhere.

- **#51 merged (B's chunk read times):** `B-chunk-read-times.md` is on `master` (`24b7958`), so the X0 paper's link to it works once #50 merges. My review's optional point (put `window.chunkReads` behind a URL flag) was not taken; the hook only reads the folder the user opened, so this is acceptable. The Pages run on `master` deploys it with the check page.

- **#50 merged; #44, #53 and #57 merged into their stack bases (not `master`).** #53 went in before C's fixes were pushed, and the project owner's force-push of `c4-size-report` briefly dropped it. C rebuilt the branch, so `45a230e` is back in it, followed by the fixes. The check-name swap therefore happens at **#52's** merge into `master`, after #54 merges into `c4-size-report`.
- **Second-round reviews (2026-12-23):** #52 at `c31a5a9` and #54 at `290bef8` are approved. The first round's mutation (score transposed, frame reversed) now fails the contract test, and macOS is green. In `A-reviews.md`.
- **Plan:** E5 and U3 now carry the pool rule (cancels on one pool at least 100 ms apart; coalesce restarts), from B's #43 follow-up and the project owner's decision.

- **#44 review fixes approved** (`e6-review-fixes` at `92c6f9f`, reviewed before it was pushed; 107 unit tests pass). E7's comparison rule (final display stages strictly, intermediate ones up to the PCA sign flip) is in the plan's E7 row, which is A's.

- **#52 merged, and the check names were swapped then (as planned).** #48 was updated from `master`, and C's contract test now reads through `openLocalBundle` (`1897fb7`; 125 unit tests).
- **macOS no longer required (project owner, 2026-12-23):** #49's macOS job failed after 15 minutes queued ("not acquired by Runner", GitHub's arm64 capacity); a re-run passed. macOS still runs on every PR; reviewers check its result by hand.
- **C approved #49 (E4 reference).** C's suggestions go into E4's TypeScript port (week 4):
  - report the Float32 margin (gap ÷ the Float32 change of the gap; worst 646× on shape 3500);
  - add a near-tie set with shape 3500 to `--vectors`;
  - an empty set returns `[]`, as `shapemean.m` does;
  - a synthetic test that needs no data;
  - the line-number and formatting nits.

- **#43's conflict with `master` resolved by A** (the plan's E5-E7 rows; `53daa33`, a fast-forward on top of the project owner's merge of #59). 112 unit tests pass.
- **B approved #48 (E1) at `1897fb7`** (`B-reviews.md` on `b-week3-reviews`). B's findings 2 and 3 and the nits go into a small A follow-up early in week 4:
  - a realpath check in `FsSource`;
  - the status line after a drop or picker message;
  - the `Promise.resolve` nit;
  - a note on `kind: 'http'`.

  Finding 1 (a file shortened after opening) is B's.
- **macOS again:** #48's macOS job was never given a machine, like #49's. #48 changes no converter code.

### Problems met

- **I switched the shared main checkout's branch under another session.** C's session had switched it to `c4-size-report` a minute before; `git switch master` moved C's three uncommitted converter files onto my branch. Found when they showed in `git status`, and switched back with the files intact. From now on, A works in its own worktree (`.claude/worktrees/a-week3`).
- **Fork has no Pages site yet** (`laura190.github.io/ShapeSpaceExplorer/` returns 404). The live docs are upstream's, at `cmcb-warwick.github.io`. That is as the plan says: H1 deploys from the fork.

## For the project owner

1. ~~Push the branches and open PRs~~: done by A on 2026-12-23, at the project owner's request.
2. **Repository settings:** Pages and `master` protection done, and Dependabot alerts and security updates. Still to do: version updates after #47, and C's check names. See the status table in [`A-repository-settings.md`](A-repository-settings.md).
3. **Once H1 is live:** send the client the browser check sheet (`briefs/week-02/B-client-browser-check.md`) with `https://laura190.github.io/ShapeSpaceExplorer/viewer/check-folder.html`.
4. **Integrated GPU:** does anyone on the team have a laptop with integrated graphics, for one bake-off run before X0 (decision 2 of the X0 paper)?
