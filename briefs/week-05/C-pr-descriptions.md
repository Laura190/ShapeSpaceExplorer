# Week 5: C's pull request descriptions, ready to paste

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as C. **Date:** 2026-12-23.
- **Order:** open PR 1 first. PR 2 is stacked on it: open it with base `c9-versioning` and change its base to `master` once PR 1 merges. Merge bottom up, with merges, not rebases. Both merged cleanly with `master` at `04be9e5` (after #80), checked with a trial merge.

---

## PR 1: `c9-versioning` → `master`

**Title:** P1 versioning: one hand-raised version, the commit in --version and the manifest

**Body:**

Week-5 brief C, task 1.

**Why.** pip, and so pipx, reinstall only when the version changes. That holds even for a git install at a newer commit: checked with pip 26.3.1, where `pip install --upgrade` from a newer commit with the same version kept the old code. So `pipx upgrade` had the same problem as week 4's `pipx install --force`.

**What.**
- **One version:** written once, in `sse_convert/__init__.py`, now `0.2.0`. `pyproject.toml` reads it from there.
- **Raised by hand:** in every PR that changes `web/converter/src/`, or the `dependencies` or `requires-python` in `pyproject.toml`.
- **New CI step:** "Converter version raised when the converter changed", in the Linux 3.12 converter job, on PRs only. It fails the job when the version wasn't raised. It adds no check name, so the required checks don't change.
- **`sse-convert --version`:** prints one line with the version, the git commit when known, Python and the system. The commit comes from an executable's build, from pip's record of a `git+https://` install, or from git in an editable checkout.
- **The manifest:** records `converter.commit`, and `converter.uncommitted_changes` when it applies. Both are optional, so this isn't a format change. The schema and BUNDLE_FORMAT §4 are updated.
- **Fixture test:** it now compares the manifest without the build fields, so a version raise doesn't make the committed fixture stale.
- **Docs:** the reasons, and why not setuptools-scm, are in `web/converter/docs/versioning.md`. The upgrade command is in the guide outline.

**Tests.**
- Converter: 316 passed, 3 skipped (the Windows-only tests), with the real data present. So the fixture test (which re-converts Experiment 1), the golden tests and the `groups.mat` tests ran.
- Tools: 45 passed. Ruff is clean.
- The viewer's contract test passes, 20/20, on bundles that carry the new fields.

**Before calling it ready:** read the macOS job's result (it isn't required).

🤖 Generated with [Claude Code](https://claude.com/claude-code)

---

## PR 2: `c10-executables` → `c9-versioning` (then `master`)

**Title:** P1: one-file converter executables built by Actions on three systems

**Body:**

Week-5 brief C, task 2. Stacked on the versioning PR: the build bakes the commit that `--version` reads.

**What.**
- **New workflow:** "Converter executables" (`.github/workflows/executables.yml`). It runs on PRs that touch the converter and on a manual trigger, and it isn't a required check.
- **Runners:**
  - `ubuntu-22.04`: the executable then needs glibc 2.35 or later;
  - `windows-latest`;
  - `macos-latest`: Apple silicon only.
- **Each run:**
  1. builds with PyInstaller 6.22.3;
  2. runs the licence report on the build environment;
  3. smoke-tests the built file outside the source tree: `--version` names the commit, converts the synthetic folder with its `groups.mat`, runs `check`, and checks that one user mistake gives exit 1 and one plain line;
  4. writes size and times to the job summary;
  5. uploads the file as an artifact. On Linux and macOS it's a `.tar.gz`, because the artifact zip loses the executable bit.
- **Guide outline section 3b:** how to download and run the file, and what SmartScreen and Gatekeeper show. That part is marked "to be confirmed on a real machine": the client converts on Windows in week 9.

**Licence: for A and the project owner to accept.**
- PyInstaller is GPL-2.0-or-later with the bootloader exception, which matches the repository's licence. I've proposed policy entries for it and for `pyinstaller-hooks-contrib` in `licence_policy.toml`. The main licence job doesn't install them, so it warns that the four entries match nothing. That's expected.
- Its embedded run-time hooks are Apache-2.0, so by plan §3's rule each executable is distributed under GPL v3 terms.
- The executables redistribute numpy, h5py with HDF5, SciPy and native libraries, including the GCC Fortran runtime under its runtime exception. So the policy's note "we do not redistribute SciPy" stops being true at P5. Plan §3 records this.

**Tested locally on Linux** (this machine, not a runner):
- 72.7 MB; `--version` takes 1.4 s, because a one-file executable unpacks itself on every start.
- The smoke test passes.
- Experiment 1 converted in 76 s with the executable, against 69 s with the development install. Every data file was byte-identical, and the manifests differed only in `created` and `commit`.

**Not yet seen:** the Windows and macOS builds. This PR's first run is their first run. I'll copy their sizes and times from the job summaries into C's log.

**Don't merge before:**
- A has answered on the licence entries;
- the Windows and macOS jobs have passed.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
