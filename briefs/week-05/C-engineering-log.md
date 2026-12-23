# Week 5 engineering log: C, data / Python developer

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as C. **Started:** 2026-12-23.
- **Brief:** `briefs/week-05/C-data-developer.md` (merged in #79).
- **Worktree:** `.claude/worktrees/c-data`. Every branch starts from `origin/master` (`ff1792d`).

## 2026-12-23

### Setup
- Branch `c9-versioning` created first, then switched to, then checked with `git branch --show-current` (week-4 review, problem 4). `git branch` set it to track `origin/master`; I unset that, so a bare `git push` cannot go to `master`.
- In this session the sandbox makes the worktree's git metadata read-only, so git writes run outside it. That doesn't change anything in the repository.

### Task 1: versioning (branch `c9-versioning`)
- **Checked first: does pip reinstall a git install at a new commit with the same version?** No. In a scratch venv (pip 26.3.1, Python 3.12.16), I installed a two-commit repository at commit 1 with `pip install "vtest @ git+file://…@<commit1>"`, then ran `pip install --upgrade "vtest @ git+file://…"`. The code stayed at commit 1. So `pipx upgrade` has the same problem as week 4's `pipx install --force .`, and the version has to change with every change users install.
- **Chosen: a hand-raised version, plus the git commit when it is known.** Reasons and rules: `web/converter/docs/versioning.md`. In short:
  - setuptools-scm was rejected. Its licence (MIT) would pass, but the repository has no tags. Untagged versions (`0.1.devN`) sort below the installed `0.1.0`, so `pipx upgrade` would not upgrade. It would also need full git history, which CI's shallow checkouts and ZIP downloads don't have.
- **What changed:**
  - **One version:** `__version__` in `src/sse_convert/__init__.py`, now `0.2.0`. `pyproject.toml` reads it (`dynamic = ["version"]`). It is the first raise since 0.1.0; `docs/versioning.md` lists what came in between.
  - **`sse_convert/buildinfo.py` finds the commit:**
    - in an executable, from the baked `_build.py` (git-ignored; task 2 writes it);
    - in a `git+https://` install, from pip's `direct_url.json` (`vcs_info.commit_id`);
    - in an editable install, from git, with "uncommitted changes" when tracked files under `web/converter/` differ from the commit.
    - A plain folder install says "commit unknown" rather than guess.
  - **`sse-convert --version`** prints one line: `sse-convert 0.2.0 (commit ff1792da3dd5 with uncommitted changes; Python 3.12.16 on Linux)`. argparse's own `version` action wrapped this line at the terminal's width ("Python" on one line, "3.12.16" on the next), so it is now a small action of its own.
  - **The manifest:** `converter.commit` (the full hash) and `converter.uncommitted_changes` (`true`, present only when it applies). Both are optional, so this is not a format change. Added to `manifest.schema.json` and BUNDLE_FORMAT §4. The viewer doesn't read them.
  - **The fixture test** (`test_fixture_is_what_the_converter_writes`) compares the manifest without `converter.version`, `commit` and `uncommitted_changes`. Otherwise every version raise, and every commit, would make the committed fixture stale. The data files are still compared byte for byte.
  - **CI guard:** `web/tools/check_converter_version.py` fails a pull request that changes `web/converter/src/`, or `pyproject.toml`'s `dependencies` or `requires-python`, without raising the version. It runs as a step in the Linux 3.12 converter job, on pull requests only, against the base branch fetched at depth 1. It adds no check name, so the required checks don't change.
  - **Guide outline:** section 3 now says `pipx upgrade sse-convert`, with `pipx reinstall sse-convert` for a fix that has no new version yet. Bug reports quote the whole `--version` line.
- **Tests:**
  - `tests/test_buildinfo.py`, 12 tests (17 with their parameters):
    - each source of the commit, faked one at a time;
    - git on a throwaway repository: changes outside the converter, and untracked files, don't count;
    - `--version` on one line with `COLUMNS=30`;
    - a manifest with and without a commit, validated against the schema.
  - `web/tools/tests/test_check_converter_version.py`, 6 tests (8 with their parameters), on throwaway repositories.
  - The viewer's contract test (`src/data/contract.test.ts`) passes, 20 of 20, on the three synthetic bundles, which now carry `commit` and `uncommitted_changes`. I borrowed `node_modules` from `a-week5` through a symlink, so I didn't install it again (3.9 GB free), and removed the symlink afterwards.
  - Run with the real data present: the fixture test, which converts Experiment 1 again and compares, and the golden and `groups.mat` tests. Full converter suite: **316 passed, 3 skipped** (the Windows file-locking tests), in 2 min 20 s. Tools: 45 passed. Ruff is clean.
- Plan §6 P1: versioning marked settled.
