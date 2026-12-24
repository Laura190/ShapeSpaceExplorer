# Week 7 engineering log: A, tech lead

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Started:** 2026-12-24.
- **Brief:** `briefs/week-07/A-tech-lead.md`. Newest entries at the bottom.

## 2026-12-24

### Day 1, merges
#106, #107 and the week-7 briefs (#108) were already merged when I started; no PR was open.

### Day 1, Markdown-only PRs skip the heavy jobs (#109)
- **Worktree:** `.claude/worktrees/a-week6`, on a new branch `a7-ci-docs-only` from `origin/master` `5c74bc6`.
- **One change from the brief.** The brief says "a job skipped by `if:` reports success". That holds for ordinary jobs only. A matrix job skipped at the job level reports one check, under its unexpanded name (`Viewer in ${{ matrix.browser }}`), not one per entry. The per-entry names are the required checks (`Viewer in chromium` and so on), so they would never arrive and the PR could not merge. So:
  - `viewer`, `contract` and `licences` get `needs: changes` and a job-level `if:`;
  - `python` and `browsers` (matrix jobs) always start, and every step checks `env.CODE`. A first step prints why the rest are skipped. It sets `working-directory: .`, because the job's default folder doesn't exist without the checkout.
- **`What changed`:** `git diff --name-only HEAD^1 HEAD`, with `fetch-depth: 2`. The pull-request checkout is the merge commit, so `HEAD^1` is the base as it is now. No new action, no extra fetch. `code=false` only if every file ends in `.md`; an empty file list counts as code.
- **macOS:** `python`'s `os` list comes from the job's output, `fromJSON(...)`. It holds macOS when `web/converter/` or `ci.yml` changed, and always on a push or a manual run.
- **Fail-safe:** the dependent jobs use `!cancelled()`, so they run even if `What changed` fails. An empty output counts as "changed", and the matrix has a fallback list. A fault in the decision runs more, never less.
- **`check_copied_functions.py`** is a step in the Linux `python` job (3.12 only). It runs with `success() || failure()`, because it needs only Python and shouldn't hide behind a failed test step.
  - Locally, changing `idx=-1;` to `idx=0;` in `average_selection.m`'s `getCenterCoordinate` gave `2 differing lines` and exit status 1.
  - **In CI:** #109's first commit (`eb751fa`) carried that change. The step failed ("MATLAB copies match their sources": failure) while every other step in the job passed. The second commit restores the file from `master`.
- Plan §7.3: the line "CI also runs on brief-only PRs: left as it is" is replaced with what was built.
