# Week 10 brief: C, data / Python developer (half-time)

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-27.
- **Your week in one line:** the client is still away, so the Windows conversion (P1) still waits. Finish the executables' licences, so that a `release=true` run passes on all three systems, and time `pipx install` properly.

Tasks, in order:
1. the 3.13.17 executables' **native libraries listed again** (half a day);
2. **Microsoft's terms** put into the Windows licence file, and a `release=true` run (1 day);
3. `pipx install` timed on a quiet machine (a quarter of a day);
4. reviews.

About 2 days. Your three carry-overs from week 9 are the whole week: nothing new is added.

## How we work (unchanged from week 9, plus one rule)
- **PRs:** you push your own branches and open your own PRs; the project owner merges.
- **Branches don't need to be up to date** with `master` to merge.
- **A failed `master` run** is fixed first, by the author of the last merge. A macOS job cancelled with no steps run never got a runner: rerun that one job (review problem 2).
- **Reviewers: name one in each PR, and wait** for their approving comment. A PR that spans two people's areas names both.
- **Records:** log entries go in the work's PR, plus one records PR at the end of the week.
- **Flaky tests:** a test that fails once and then passes goes in your log, with its name and output.
- **Git outside the sandbox:** `git switch --no-track -c <branch> <start>`, and push by name.
- **Name what you checked;** **timings on a quiet machine** (load under 0.8); **target `master`.**
- *New:* **a claim passed on from a log says whether it was checked** (review problem 1).

## Where things are

| What | Location |
|---|---|
| Repo | `https://github.com/Laura190/ShapeSpaceExplorer`, `master` at `2ac3f47` or later |
| Executables | `.github/workflows/executables.yml` (`EXECUTABLE_PYTHON`, the `release` input), `web/converter/packaging/build_executable.py`, `gather_licences.py`, `packaging/licences/` |
| Licence records | `web/converter/docs/executable-licences.md` (the table and "For P5"), `microsoft-runtime-terms.md` (#148), `licence-decision.md` |
| Release | `web/RELEASING.md` step 0 lists what the Windows release needs |
| Converter guide | `docs/converter_install.markdown` ("about 15 seconds", line 180) |
| Your log | `briefs/week-10/C-engineering-log.md` (create it) |

Disk: **2.7 GB free (98%).** Delete the downloaded executables the day you're done with them.

## 1. The native libraries, listed again (half a day)
`executable-licences.md`'s table was made from run #30, with Python 3.12. The 3.13.17 executables may carry different libraries (OpenSSL and the rest come with Python).
- List each 3.13.17 executable from a current `master` run, as you did in week 8 with `CArchiveReader`, and update the table: names, versions and licences. Name the run.
- **PyInstaller's bootloader on Windows** is built with MSVC. List its imports (`pefile`, or a tool with the same answer) and say which Microsoft DLLs it needs. That decides whether #148's terms cover it.
- Anything new gets its licence text in `packaging/licences/` and a section in `gather_licences.py`, so the workflow's file covers it.

## 2. Microsoft's terms in the Windows file, and a `release=true` run (1 day)
The project owner agreed on 2026-12-26 to ship on #148's three terms (`microsoft-runtime-terms.md`).
- Keep CPython's `PC/crtlicense.txt` at v3.13.17 as `python-3.13.17-crtlicense.txt`, and add the sentence for numpy's `msvcp140`. Together they replace the Windows "TO BE CHECKED" note.
- **Leave the UCRT out** of the Windows executable if the build still holds it (`api-ms-win-*`, `ucrtbase.dll`). `build_executable.py`'s check then fails if it comes back. Check that the executable still runs on the Windows runner without it: the smoke test and the guide check.
- Cover what item 1 finds about the bootloader.
- **Then a `release=true` run** on your branch, or on `master` after the merge: all three systems pass, and `--release` finds no "TO BE CHECKED". A does a second one on `master` for the release rehearsal; tell A when yours is green.
- Update `executable-licences.md`'s "For P5" list and `RELEASING.md` step 0, so that neither lists this as still to do.
- **Name A as reviewer.** Read the macOS results before you call it ready.

## 3. `pipx install` on a quiet machine (a quarter of a day)
The guide says "about 15 seconds". The runners took 39-56 s, but runners aren't a quiet machine.
- Time `pipx install` from the repository on this machine, with the 1-minute load under 0.8 before each run: three runs, into a fresh `PIPX_HOME` in `$TMPDIR` each time. Count the downloads, or say they came from pip's cache.
- Correct the guide's figure if it's off, saying what it was measured on. A first install on a laptop downloads more than a second one does, so give a range if the cache matters.

## Reviews
- **A's release rehearsal:** the converter's side (the version PR's converter lines, the executables run, the licence files in the zips).
- **B's PRs,** where they touch the guide.

## End of week 10, you should have
- [ ] `executable-licences.md`'s table from the 3.13.17 executables, with the bootloader's imports.
- [ ] The Windows licence file with Microsoft's terms, the UCRT left out, and a green `release=true` run on all three systems.
- [ ] `pipx install` timed on a quiet machine, and the guide right.
- [ ] Your log, and one records PR.
