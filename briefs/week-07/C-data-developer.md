# Week 7 brief: C, data / Python developer (half-time)

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-24.
- **Your week in one line:** a light week. Get the client's Windows conversion in week 9 ready to hand over, and make the executables prove they leave out what they should.

Tickets: P1 (the week-9 hand-over, and the check on what the executables contain), P3 (finishing the guide fixes), reviews. About 1.5 days. Read `week-06-review.md` first.

## How we work from this week (project owner, 2026-12-24)
- **You push your own branches and open your own PRs.** Rebase onto `origin/master` first if it moved. The project owner merges.
- **"Branches up to date" is off on `master`.** Don't update a PR because another one merged. If a `master` run fails after your merge, fix it first.
- **Log entries go in the PR of the work they describe.** Anything else waits for one records PR on the last day of the week. Last week, #102 was a whole PR just for records.
- **A PR that names a reviewer waits for that review** (review problem 2: #99 was merged before A read it).
- **The lock you found is the sandbox's** (review problem 4). `.git/config.lock` is a placeholder, not a stale lock. Run `git switch -c`, upstream changes and pushes outside the sandbox, and never delete it.

## Where things are

| What | Location |
|---|---|
| Repo | `https://github.com/Laura190/ShapeSpaceExplorer`, `master` at `7b2d1af` or later. Work in `.claude/worktrees/c-data`. Read the macOS result before calling a converter PR ready |
| Plan rows | `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6 P1, P3; §3 (licence) |
| Guide | `docs/converter*.markdown`; your open PR #106 |
| Executables | `.github/workflows/executables.yml` (artifacts kept **14 days**), `web/converter/packaging/build_executable.py`, `prune_build_env.py`, `smoke_test.py`; `web/converter/docs/executable-licences.md` |
| Your log | `briefs/week-07/C-engineering-log.md` (create it) |

Disk: 3.6 GB free. Delete any executables you download the same day.

## Tasks

### 1. The week-9 hand-over (half a day)
The client converts Experiment 1 on Windows in week 9, using only the guide. That's P1's done when. Make sure nothing but the guide stands in their way:
- **Getting the file to them:**
  - Workflow artifacts can be downloaded only by someone **signed in to GitHub**, and they're kept for only 14 days. The client may have no GitHub account.
  - Write down two or three ways to get the Windows executable to them, for the project owner to choose from. For example: the project owner downloads it and shares it through the university's file sharing, or a GitHub **pre-release** in the fork, which anyone can download.
  - For each way, say what the client sees and clicks, and what changes on the install page. A pre-release is a step towards P5, so say what it would commit us to.
  - The project owner decides. Don't create a release before they do.
- **The build:**
  - Plan a fresh executables run from `master` (manual trigger), early in week 9, so the artifact is current and doesn't expire mid-week.
  - Record its version line and commit.
- **A one-page checklist for the project owner** (`web/converter/docs/week9-handover.md`), covering:
  - what to send the client: the file or the link, the guide's URL and the Experiment 1 folder they already have;
  - what to ask back: the whole output, the `--version` line, screenshots of every SmartScreen step, and the time taken;
  - what counts as done.
- **#106:** if review comments come in, answer them, so it merges on day 1.

### 2. The executables leave out what they should (half a day)
A's note on #101, and review problem 7:
- After the build, `build_executable.py` lists the archive with PyInstaller's own reader (`ArchiveReader`, or `pyi-archive_viewer`). It **fails the build** if any excluded module or its native libraries are inside: `PIL`, `readline` and `libreadline`, `setuptools`, `pkg_resources`, `_distutils_hack`, `pluggy` and `skimage`.
- Make it fail once on purpose, with an exclusion taken out, before you trust it (week-5 review, problem 3). Record that in your log.
- Check the module docstring: it should now say exactly what the build does.
- The executables workflow shows it on all three systems. If the macOS runner doesn't come, rerun the failed job (review problem 5).

### 3. Reviews (a quarter of a day)
- **A's CI change:** from day 1. Check the converter side: the macOS job must run whenever `web/converter/` changes, and a converter PR still gets the Windows job and the Python 3.14 job.
- **A's U5:** check that the viewer reads the `features/` layer as `BUNDLE_FORMAT.md` says, and that the comparison with your reference is fair. Is `Math.fround` against your Float32 rounding the same rounding?

## End of week 7, you should have
- [ ] #106 merged
- [ ] The hand-over options written down for the project owner, with their choice recorded; the week-9 checklist written
- [ ] The build fails if an excluded module comes back, shown failing once; passing on all three systems
- [ ] Reviews of A's CI change and U5
- [ ] Your log, with one records PR at the end of the week. Converter PRs say which tests ran with the real data
