# Releasing the web viewer and the converter

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as A (technical lead). **Date:** 2026-12-26 (week 9, P5 preparation).
- **For:** whoever makes a release, starting with Release 1 (plan ticket P5). The steps run from "the client has signed off" to "the tag is pushed and the files can be downloaded".
- **Dry run:** 2026-12-26, on `master` at `6f51c64`. What it found and what it could not try is at the end.

The viewer and the converter are released together, under one tag, `viewer-vX.Y.Z`, with one
version number (`web/CHANGELOG.md`; project owner, 2026-12-26). A release is:
- the tag, on a `master` commit whose CI run and Pages deployment are green;
- a GitHub release on that tag, with the release notes and the three converter executables, each
  zipped with its `THIRD-PARTY-LICENCES.txt`;
- the viewer on Pages, built from the same commit (Pages deploys every `master` push, so the tag
  only names what is already live).

You need: write access to the repository (to push a tag and make a release), the GitHub CLI `gh`
signed in, and about an hour, most of it waiting for workflows. Commands are for bash, run from the
repository's root.

## 0. Before you start

- [ ] **The sign-off is recorded:** P4's row in `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6, and every
      line of §8 ticked, with where each was shown.
- [ ] **Nothing is waiting to merge for this release:** `gh pr list` shows no pull request marked
      for it.
- [ ] **The licence texts are complete:** `python web/converter/packaging/gather_licences.py --release`
      passes (it fails while any note says "TO BE CHECKED", such as Microsoft's runtime). Step 3's
      run checks this on each system: started with `-f release=true`, every job writes its
      licence file with `--release`, and the Windows job fails while Microsoft's terms are still
      to be checked (#139). To know before step 1, run it locally with `--system windows`,
      `--system macos` and `--system linux`.
- [ ] **The executables' library list is current:** `web/converter/docs/executable-licences.md`
      relisted for the Python 3.13 builds (C, week 10, from #139), so every native library inside
      each executable has its licence in `THIRD-PARTY-LICENCES.txt`.
- [ ] **What Microsoft's runtime terms ask is done** (the Windows executable carries its DLLs).
      The terms were read by C, `web/converter/docs/microsoft-runtime-terms.md` (#148). The project
      owner agreed to its three terms on 2026-12-26:
      - the PSF's `crtlicense.txt` (3.13.17) goes in the licence file, with a sentence for numpy's
        `msvcp140`;
      - the Universal C Runtime is left out of the executable;
      - GPL v3.
      C does this in week 10. Until the Windows "TO BE CHECKED" note is replaced, `--release` fails
      on Windows, and so does step 3's Windows job: the Windows file can't be released.
- [ ] **Selecting in Safari is settled** (A's decision on #146). In the *Real browsers* workflow,
      Safari's automated lasso selects nothing, and it is listed in `KNOWN_FAILURES` in
      `e2e/webdriver/smoke.mjs`. Before the release, one of these must be true:
      - a person's Shift-drag selects on a real Mac (R4's device sheet, step 3), and the guide's
        Safari note in `docs/viewer_browsers.markdown` is removed;
      - or the release notes and the guide say that selecting doesn't work in Safari in this
        release, and to use Chrome, Edge or Firefox.
- [ ] **The executables build with the release's Python** (3.13.17 on all three systems,
      pinned as `EXECUTABLE_PYTHON` in `executables.yml`, #139; A's decision, confirmed by the
      project owner 2026-12-26). Each job's smoke test fails if `--version` names another patch.

## 1. The version pull request

One pull request, titled `Release X.Y.Z`, that changes only these:

1. `web/converter/src/sse_convert/__init__.py`: `__version__ = "X.Y.Z"` (Release 1: `1.0.0`; the
   CI version check accepts it because it is higher).
2. `web/viewer/package.json` (and `package-lock.json`, with `npm version X.Y.Z --no-git-tag-version`
   in `web/viewer`): `"version": "X.Y.Z"`.
3. `web/CHANGELOG.md`: `## [Unreleased]…` becomes `## [X.Y.Z] - YYYY-MM-DD` (today), and the link at
   the end of the entry is uncommented. Start a new, empty `## [Unreleased]` above it.
4. `web/converter/docs/versioning.md`: a row in "History".
5. The converter guide, `docs/converter_install.markdown`, "Download one file":
   - delete the "Temporary: there is no download page yet" note;
   - link each zip to the release, with the stable address that always gives the newest release:
     `https://github.com/Laura190/ShapeSpaceExplorer/releases/latest/download/sse-convert-Windows-X64.zip`
     (and `-macOS-ARM64`, `-Linux-X64`). These work only once the release exists (step 5), so
     check them after it;
   - the sizes in the table, from the executables run of step 3 if they changed. *(Step 3 comes
     after this merge, so the sizes are the last run's. Correct them in step 7 if needed.)*
6. The guide's "Draft" notes (`docs/viewer.markdown`, `docs/converter.markdown`): removed, with
   any "to be confirmed" left in the pages either confirmed or kept as a known limit.

Name a reviewer, and wait for their approval and green checks, as for any pull request. When it
merges, its merge commit is the **release commit**. Write its hash down:

```bash
git fetch origin && git rev-parse origin/master
```

## 2. The release commit's CI and Pages runs

Both run on the merge by themselves. Check that both passed **on the release commit**:

```bash
gh run list --workflow ci.yml --branch master --limit 3 --json databaseId,headSha,conclusion
gh run list --workflow pages.yml --limit 3 --json databaseId,headSha,conclusion
```

If CI's only failure is the macOS converter job cancelled for want of a runner (it isn't a
required check), rerun that job (`gh run rerun <id> --failed`) and wait for it: a release needs it
green.

Then open `https://laura190.github.io/ShapeSpaceExplorer/viewer/` and check that the page is the
new build: View source, and the `main-….js` name is the one in your local
`web/viewer/dist/assets/` after `npm run build` on the release commit.

## 3. Build the executables on the release commit

The executables workflow runs on pull requests and by hand, not on `master` pushes. Start it by hand
on `master`, as a release build (`release=true`: each job writes its licence file with `--release`,
so a "TO BE CHECKED" note fails the job instead of reaching the release):

```bash
gh workflow run executables.yml --ref master -f release=true
gh run list --workflow executables.yml --limit 1 --json databaseId,headSha,status
```

Check that the run's `headSha` is the release commit. Wait for it (about 10 minutes; macOS can wait
longer for a runner) and check all three jobs passed. Then:

- read the three **version lines** in the run's summary (each job's smoke test writes one, for
  example `sse-convert 1.0.0 (commit 1c3f946458ed; Python 3.13.17 on Windows)`). Each must name
  version X.Y.Z, the release commit's first 12 characters, and Python 3.13.17 (the smoke test
  already fails a job whose line names another patch than `EXECUTABLE_PYTHON`);
- read the same summary's **guide check** (#138): the guide's commands, run as written on each
  system, from the download and from pipx. It also fails if a zip's size in the guide's table is
  more than 15% off, so a wrong size from step 1 shows up here;
- download the files (the run keeps them for 14 days):

```bash
gh run download <run-id> --dir release-files
ls -R release-files
```

Each folder (`sse-convert-Windows-X64/`, `sse-convert-macOS-ARM64/`, `sse-convert-Linux-X64/`) holds
the executable (`sse-convert.exe`, or `sse-convert.tar.gz` holding `sse-convert`, which keeps its
executable bit) and its `THIRD-PARTY-LICENCES.txt`. If a folder has no licence file, stop: the
release must not ship without it.

Zip each folder into the file the guide links to, the executable and its licence file at the top of
the zip:

```bash
cd release-files
for d in sse-convert-*/; do (cd "$d" && zip -X "../${d%/}.zip" *); done
sha256sum *.zip > SHA256SUMS.txt
cd ..
```

On Linux, check the Linux file yourself:

```bash
tar -xzf release-files/sse-convert-Linux-X64/sse-convert.tar.gz -C "$TMPDIR"
"$TMPDIR/sse-convert" --version
```

## 4. The tag

An annotated tag on the release commit, never on a branch name (another merge could have moved it):

```bash
git tag -a viewer-vX.Y.Z <release-commit> -m "Release X.Y.Z: the web viewer and sse-convert"
git push origin viewer-vX.Y.Z
```

Pushing a tag starts no workflow.

## 5. The GitHub release

The notes are the release notes draft (`briefs/week-09/release-notes-draft.md` for Release 1),
from its first heading down, with the version and date filled in. Save that part as
`release-files/notes.md`:

```bash
gh release create viewer-vX.Y.Z --verify-tag --title "Release X.Y.Z" --notes-file release-files/notes.md \
  release-files/sse-convert-Windows-X64.zip release-files/sse-convert-macOS-ARM64.zip \
  release-files/sse-convert-Linux-X64.zip release-files/SHA256SUMS.txt
```

`--verify-tag` stops it if the tag wasn't pushed. The release is public as soon as it is made; to
look at it first, add `--draft`, check the page, then `gh release edit viewer-vX.Y.Z --draft=false`.

## 6. The checks after

- [ ] **The download links work:** each of the guide's three `releases/latest/download/…` links
      downloads the zip, and its sha256 matches `SHA256SUMS.txt`:
      `curl -sL <link> | sha256sum`.
- [ ] **The Pages viewer opens Experiment 1:** open the bundle folder on
      `https://laura190.github.io/ShapeSpaceExplorer/viewer/`, select some shapes, see their average.
      For a recorded check, `npm run perf -- --bundle <exp1 bundle> --url <the viewer's address>` in
      `web/viewer`.
- [ ] **Each executable names the tag's commit:** `git rev-parse viewer-vX.Y.Z^{commit}` gives the
      commit; the three version lines (step 3) and the Linux file's `--version` start with it.
- [ ] **The licence notices:** the viewer's page links its `THIRD-PARTY-NOTICES.txt`, and each zip
      holds `THIRD-PARTY-LICENCES.txt`.

## 7. Afterwards

- `WEB_VIEWER_IMPLEMENTATION_PLAN.md`: P5's row says done, with the tag, the release commit and the
  executables run's number.
- `WEB_VIEWER_PLAN.md`: the status text (for Release 1, `briefs/week-09/architecture-status-draft.md`).
- If the sizes in the converter guide were wrong (step 1), correct them.
- Delete `release-files/`, and any copy of a zip left on a file share for testing.

If something is wrong after the release is public, don't move the tag. Fix it on `master` and
release X.Y.(Z+1). A wrong file in the release can be replaced with
`gh release upload viewer-vX.Y.Z <file> --clobber`, but say so in the release notes.

## Dry run, 2026-12-26

Done by A on `master` at `6f51c64`, changing nothing: no pull request, no workflow started, no tag,
no release.

| Step | What I ran | What I saw |
|---|---|---|
| 0 | `gh pr list`; `gather_licences.py --release` | No open pull request. `--release` isn't on `master` yet (#139 adds it) |
| 1 | read the five files | All five are where the step says. The viewer's `package.json` is at `0.0.1`; the converter at `0.2.0`. The viewer page shows no version anywhere (see below) |
| 2 | `gh run list --workflow ci.yml --branch master --limit 3`; the same for `pages.yml` | `6f51c64`: CI run 51924415428 and Pages run 51924415414, both green. Pages serves the same asset names as a local build of `6f51c64` (`main-DkYcRlb9.js`) |
| 3 | `gh run list --workflow executables.yml --limit 8` | No executables run on `master` since run #30 (`866f1cd`, the week-9 hand-over build); every later run is from a pull request. So step 3's hand-started run is needed: no existing run is from the release commit. The artifacts hold no licence file yet (C's P5 item) |
| 4 | `git tag -l`; `git ls-remote --tags origin` | No tags in the repository, so `viewer-v1.0.0` is free |
| 5 | `gh release list`; the notes draft rendered by GitHub's own Markdown renderer (`gh api markdown`, read-only) | No releases. The notes render as intended: headings, lists, links |

**What I could not try** without changing something:
- making the pull request, the tag and the release (steps 1, 4, 5);
- starting the executables workflow on `master` (step 3), and so downloading and zipping files
  that hold a `THIRD-PARTY-LICENCES.txt`;
- the `releases/latest/download/…` links, which need a release;
- `--verify-tag` and `--draft`, from `gh`'s documentation only.

**Found by the dry run:**
- The viewer shows no version, so a bug report from the page can't say which release it is. *Week 9
  (A, item 4):* the page's licence line also gives the version and commit.
