# Week 9 brief: A, tech lead

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-26.
- **Your week in one line:** the client is still away. Get Release 1 ready to tag the week they sign off: release preparation (P5), `npm run perf` against the live site, the overlay's slow read, and the viewer guide's loose ends.

Tasks:
- `npm run perf -- --url` (half a day);
- **P5 preparation** (2 days): changelog, release notes, release steps, the viewer's licence notices, the architecture plan's status;
- the overlay's read path (1 day);
- the viewer guide's three additions, and the docs site's Dependabot alerts (half a day);
- reviews (1 day).

About 5 days. Read `week-08-review.md` first.

## How we work (week 7's rules, plus three from the week-8 review)
- **PRs:** you push your own branches and open your own PRs; the project owner merges.
- **Branches don't need to be up to date** with `master` to merge.
- **A failed `master` run** is fixed first, by the author of the last merge. Read which job failed first: a macOS job that never got a runner isn't a code failure.
- **Reviewers: name one in each PR, and wait** for their approving comment.
- **Records:** log entries go in the work's PR, plus one records PR at the end of the week.
- **Flaky tests:** a test that fails once and then passes goes in your log, with its name and output.
- **Git outside the sandbox:** `git switch --no-track -c <branch> <start>`, and push by name (`git push origin <branch>`). `.git/config.lock` is the sandbox's placeholder.
- *New:* **name what you checked.** A claim about "all systems" or "all browsers" names each one checked. A claim that something doesn't exist names where you looked (review problem 1).
- *New:* **timings need a quiet machine.** A timing that goes into a doc, the plan or the guide is taken with a load average under 1, and says so. Otherwise label it "under load" or run it again (review problem 2).
- *New:* **target `master`.** Stack a PR on another only when it needs unmerged code, and retarget it to `master` before its base merges (review problem 7).

## Where things are

| What | Location |
|---|---|
| Repo | `https://github.com/Laura190/ShapeSpaceExplorer`, `master` at `ef6709d` or later |
| Plan rows | `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6 P3, P5, P6 and U2; §7.1; §8 |
| Performance | `web/viewer/scripts/perf.mjs`, `briefs/week-08/exp3-performance.md` |
| The overlay's reads | `readOutline` in `src/engine/stream-mean.ts`; the outline cache (E2) |
| Licences | `web/tools/check_licences.py` and `licence_policy.toml` (CI job `licences`), `web/converter/docs/executable-licences.md` ("For P5") |
| Viewer guide | `docs/viewer*.markdown` |
| Architecture plan | `WEB_VIEWER_PLAN.md` |
| Data | `SSE_EXAMPLE_DATA=/home/camdu/Documents/sse_example_data` |
| Your log | `briefs/week-09/A-engineering-log.md` (create it) |

Disk: **2.8 GB free.** Don't install another browser here; B's real-browser work runs on GitHub's runners.

## Day 1: `npm run perf -- --url`
§8 line 1 says Experiment 3 opens "from the app deployed on Pages". `npm run perf` so far times the local production build only.
- **`--url <address>`:** skip the build and `vite preview`, and drive the given address. Everything else stays: the page-clock timings, the load average, the memory sampler, and the check that fails on any request after the app loads. Requests for the app's own files from Pages before the folder is opened are expected; list them in the output.
- **Run it once against `https://laura190.github.io/ShapeSpaceExplorer/viewer/`**, three runs on a quiet machine. Add the results to `exp3-performance.md` beside the local build's, and say whether they differ beyond the noise.
- §8 line 1 in `acceptance-dry-run.md` then gets its proof.

## Days 1-3: P5 preparation
P5 is "tag `viewer-v1.0.0`, changelog, update the architecture plan's status". The tag waits for the client's sign-off (P4). Everything else can be ready now, so that P5 takes an hour.
1. **Changelog.** One file for the viewer and the converter, for example `web/CHANGELOG.md` ([Keep a Changelog](https://keepachangelog.com/) style). The first entry is Release 1: what users can do, per view and for the converter, written for a biologist, not a list of PRs. Mark it "Unreleased" until P5. Choose the converter's release version (0.2.0 now, or 1.0.0 with the viewer) and record the choice for the project owner to confirm.
2. **Release steps,** `web/RELEASING.md`: every step from "the client has signed off" to "the tag is pushed and the files are downloadable". At least:
   - the last `master` CI and executables runs to use;
   - the changelog's date;
   - the tag;
   - a GitHub release with the three executables, each with C's `THIRD-PARTY-LICENCES.txt`;
   - the converter guide's download links pointing at the release;
   - the checks after: the Pages viewer opens Experiment 1; each executable's `--version` names the tag's commit.

   Then do a **dry run** of every step that changes nothing: the commands that read, the workflow run you would pick, the release notes rendered as Markdown. Write in the file what you could not try.
3. **Release notes,** `briefs/week-09/release-notes-draft.md`, the text for the GitHub release: what Release 1 is, how to start (convert, then open), the browsers, the known limits (from `docs/viewer_browsers.markdown`), and where to report problems.
4. **The viewer's licence notices** (your item from #128). The deployed `main-*.js` bundles preact, @preact/signals and regl-scatterplot (MIT) and carries none of their notices.
   - Write a `THIRD-PARTY-NOTICES.txt` into `dist/` at build time, from the production dependencies' own licence files. Prefer extending `web/tools/check_licences.py`, which already reads every dependency's licence, over a new package; if you add one, it goes through the licence policy.
   - Link it from the app (the footer or an "About" line).
   - A test fails if a production dependency has no entry.
5. **The architecture plan's status:** `briefs/week-09/architecture-status-draft.md`, the text P5 puts into `WEB_VIEWER_PLAN.md`: what Release 1 built, what changed from v5 and why (one line each, pointing at the decision), and what's next (Phase 2b, §10.3). Don't change `WEB_VIEWER_PLAN.md` itself yet.

Name B as reviewer for item 4 (it touches the build) and C for items 1-3.

## Day 4: the overlay's read path
Slow step 1 in your week-8 log: the overlay after an all-shape average takes 0.7-1.6 s more, and the page process grows by about 300 MiB while it runs. It reads 1,000 sampled outlines as 1,000 single 4 KiB reads through `File.slice()`.
- Try reading them through the outline cache, which batches a chunk's shapes into one whole-chunk read when enough of them are wanted. Then find out whether WebKit's `Blob.slice` reads are what holds the memory.
- Time it with `npm run perf`, before and after, on a quiet machine. Keep the change only if it's faster or smaller, and the overlay draws the same shapes (same sample, same order).
- If the memory turns out to be WebKit's and not ours, write that down for R4 and stop.

## Day 5: the guide's loose ends, and Dependabot
- **Viewer guide,** from the week-8 reviews:
  - the rectangle selection (#130, #135), in "The views";
  - the keyboard route to a selection: the plot has none, so point to the Slicer's squares and "Open its track";
  - a line on Okabe-Ito's yellow being pale on white.
- **P3 and P6 notes in the plan:** P6's row gets C's find on #122, that `build_format_page.py`'s `GITHUB_BLOB` names the fork, so it changes at upstreaming.
- **Dependabot in `docs/Gemfile.lock`:** 7 `activesupport` alerts, 1 high. It's the docs site's build, nothing that ships.
  - First find out what pins it: probably the `github-pages` gem.
  - If a lock-file update fixes it, make it, and let CI's docs job be the check (the local gems don't match the lock).
  - If `github-pages` pins it, don't migrate the site this week. Write the options for the project owner in a few lines: leave it, or move to plain Jekyll now that Actions builds the site (H1).

## Reviews
- **B's real-browser workflow:** in particular the test hook for real Safari, if B needs one. It must not be in the production build, because Release 1 never loads data over the network (§8 line 7). Review B's design note before the code.
- **B's minimum spec draft.**
- **C's Experiment 3 fidelity check:** that it compares what it says it compares.
- **C's executables on Python 3.13,** and the licence file the workflow now writes.
- Read the macOS results before you call a converter PR ready.

## End of week 9, you should have
- [ ] `npm run perf -- --url`, and one quiet run against Pages in `exp3-performance.md`.
- [ ] `web/CHANGELOG.md`, `web/RELEASING.md` (dry-run notes included), the release notes draft and the architecture status draft.
- [ ] `THIRD-PARTY-NOTICES.txt` in the built viewer, linked from the app, with its test.
- [ ] The overlay's read path changed or explained, with timings.
- [ ] The guide's three additions; the plan's P6 note; the Dependabot alerts fixed or explained.
- [ ] Reviews of B's and C's PRs.
- [ ] Your log, and one records PR.
