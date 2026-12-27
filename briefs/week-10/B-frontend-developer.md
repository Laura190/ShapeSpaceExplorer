# Week 10 brief: B, front-end developer

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-27.
- **Your week in one line:** the client is still away, so R4's hardware part waits. Draw the Explorer's overlay on a canvas, close the Windows test gap, and fix the guide's memory paragraph.

Tasks:
- the **overlay on a canvas** (2 days);
- R3's unreadable-file test on **Windows** (half a day);
- the guide's **memory paragraph** (a quarter of a day);
- reviews (1 day).

**About 4 days. That's deliberate** (`week-09-review.md`): don't start new features. If you finish early, read the weekly `real-browsers.yml` run, and answer A's and C's reviews quickly.

## How we work (unchanged from week 9, plus one rule)
- **PRs:** you push your own branches and open your own PRs; the project owner merges.
- **Branches don't need to be up to date** with `master` to merge.
- **A failed `master` run** is fixed first, by the author of the last merge. A macOS job cancelled with no steps run never got a runner: rerun that one job.
- **Reviewers: name one in each PR, and wait** for their approving comment. A PR that spans two people's areas names both.
- **Records:** log entries go in the work's PR, plus one records PR at the end of the week.
- **Flaky tests:** a test that fails once and then passes goes in your log, with its name and output.
- **Git outside the sandbox:** `git switch --no-track -c <branch> <start>`, and push by name.
- **Name what you checked;** **timings on a quiet machine** (load under 0.8), **to the painted frame**; **target `master`.**
- *New:* **a claim passed on from a log says whether it was checked** (review problem 1: the keyboard route that didn't exist).

## Where things are

| What | Location |
|---|---|
| Repo | `https://github.com/Laura190/ShapeSpaceExplorer`, `master` at `2ac3f47` or later |
| The overlay | `overlayOutlines` in `src/explorer/selection-average.ts`; `figureSvg` in `src/explorer/export.ts`; the average panel's view |
| A's measurements and proposal | `briefs/week-09/overlay-read-path.md` (its last two sections) |
| Your canvas pattern | `tracks/drawing.ts` (`meet`, `drawDots`), from #126 |
| Timing | `npm run perf` (`overlayPaintedMs`, `sse:overlay-read`, `sse:overlay-align`) |
| R3's tests | `e2e/r3-errors.spec.ts` (the `chmod` case skips on Windows, line 108) |
| Your log | `briefs/week-10/B-engineering-log.md` (create it) |

Disk: **2.7 GB free (98%).**

## Days 1-2: the overlay on a canvas
A's numbers: after a whole-selection average, a person waits about 1.4 s for the overlay the first time and about 1.06 s after that. **Painting 1,000 SVG paths takes about 600 ms**, building their text about 210 ms, and the page process grows by about 200 MiB. The same text is rebuilt on every render of the panel.
- **Draw the on-screen overlay on a `<canvas>`** behind the SVG average and reference, as you did for the Track Viewer's background. Keep the same mapping as the SVG's `viewBox`, the same faint style, and the same sample in the same order.
- **Draw it once per overlay,** and again only when the panel's size changes. Not on every render.
- **The exports don't change:** the SVG and PNG still come from `figureSvg`, with the overlay as paths, so a saved figure looks as it does today. Check one SVG byte for byte against `master` on the fixture.
- **Measure before and after** with `npm run perf` (to the painted frame, quiet machine, three runs): the first and second overlay, and the page process's peak. A's aim was the overlay painted within about 100 ms of the alignment ending, and the 200 MiB gone. Report what you get, even if it's short of that.
- A test checks the canvas drew as many outlines as the overlay has (a `data-` count, as `data-dots`), and that screenshots before and after look the same.
- **Name A as reviewer.**

## Day 3: R3's unreadable-file case on Windows
`r3-errors.spec.ts`'s permission case skips on Windows, because `chmod` can't take read permission away there. So "can no longer be read" is never shown on Windows, where most users are (C's review of #146).
- On `win32`, take read permission away with `icacls <file> /deny "%USERNAME%:R"` (and give it back after), in place of `chmod 000`.
- It runs in `real-browsers.yml`'s Windows jobs, which use Chrome and Edge. Check which message each shows, and that it's R3's.
- If Windows' browsers turn out to keep reading a file they opened before the permission went, write that down with the output; that's a finding, not a test to force.

## Day 3: the guide's memory paragraph
A's note on #146: the 50 MB outline budget at 4 GB or less only applies in Chrome and Edge, because only they report `navigator.deviceMemory`. Say so in `docs/viewer_browsers.markdown`, in a sentence, with what Firefox and Safari use instead. A owns the page, so name A as reviewer.

## Reviews
- **A's `perf` change to the painted frame:** compare with your own week-9 cold-start method.
- **A's release rehearsal,** the viewer's side: the version in `package.json`, the status strip's version line, the notices file.
- **C's PRs** where they touch the guide.

## End of week 10, you should have
- [ ] The overlay on a canvas, the exports unchanged, and timings before and after to the painted frame.
- [ ] R3's unreadable-file case running on Windows, or a recorded reason it can't.
- [ ] The guide's memory sentence.
- [ ] Reviews of A's and C's PRs.
- [ ] Your log, and one records PR.
