# Repository settings for week 3: Pages, `master` protection, Dependabot

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-23.
- **For:** the project owner, who holds the admin rights on `Laura190/ShapeSpaceExplorer`. These are repository settings, so they can't be changed from a branch or a PR. Each takes a minute or two.
- **Why:** H1 needs Pages to deploy from GitHub Actions (#14). The week-2 review found `master` broken by a PR merged with red CI (problem 1). CI gap 4 needs Dependabot (plan §7.3).

## Status on 2026-12-23

*Read from GitHub's API by A, 2026-12-23, after the project owner made the changes.*

| Step | State | Still to do |
|---|---|---|
| 1. Pages from GitHub Actions | **Done.** Pages builds from the workflow; the first run on `master` (after #45 and #46 merged) succeeded; the live check passed (screenshot on #46) | Nothing |
| 2. Protect `master` | **Done.** Classic rule on `master`: a PR is required (0 approvals); all 8 checks below are required, with branches up to date; **bypassing is not allowed** (admins included); no force pushes, no deletion | When C's F6 and CI gap 1 PRs merge: add the contract check and swap in the three renamed Python checks (step 2, item 4) |
| 3. Dependabot | **Partly done.** Dependabot alerts and Dependabot security updates are on. Secret scanning and push protection are on too | Merge #47 (`dependabot.yml`), then turn on version updates for the fork (step 3, item 3). Check whether **Grouped security updates** is offered and on (the API doesn't show it). After the first Monday, check Dependabot's PRs (step 3, item 4) |

The steps below are kept as written, so they can be repeated in the upstream repository at P6.

GitHub renames its settings pages from time to time. If a name below doesn't match, the search box at the top of the settings page finds it.

## 1. Pages: deploy from GitHub Actions (H1): done 2026-12-23

1. Open the repository on GitHub → **Settings** → **Pages** (left sidebar, under "Code and automation").
2. Under **Build and deployment** → **Source**, choose **GitHub Actions**. There is nothing to save; it applies at once.
3. Deploy:
   - **After merging the H1 PR:** the **Pages** workflow runs on the push to `master`.
   - **Or by hand:** **Actions** tab → **Pages** → **Run workflow** → branch `master`.
4. When the run is green, the site is at `https://laura190.github.io/ShapeSpaceExplorer/` and the viewer at `.../viewer/`. The run's summary shows the URL.

**To test from the `h1-pages` branch before merging** (optional): the `github-pages` environment only accepts deployments from `master`. Under **Settings** → **Environments** → **github-pages** → **Deployment branches and tags**, add `h1-pages`, run the workflow on that branch, and remove the rule again afterwards. Only the H1 workflow file is new, so merging and then deploying is simpler.

**Check after the first deployment:**
- The docs pages open at the same paths as on `cmcb-warwick.github.io/ShapeSpaceExplorer/`.
- `viewer/`, `viewer/check-folder.html` and `viewer/check-workers.html` open.
- In Chrome, open DevTools (F12) → **Network**, open the Experiment 3 bundle folder in `viewer/`, and take a screenshot showing that no request was made after the folder was chosen. It goes in the H1 PR.

The upstream site at `cmcb-warwick.github.io` is not affected: it is a different repository.

## 2. Protect `master` (review problem 1): done 2026-12-23, except C's check names

Do this **after** the CI and docs PRs have run once, so their checks appear in the list.

1. **Settings** → **Branches** → **Add branch protection rule** (or **Add classic branch protection rule**, if GitHub offers rulesets first).
2. **Branch name pattern:** `master`.
3. Tick **Require a pull request before merging**.
   - Leave **Require approvals** unticked. Reviews are by the team's Claude sessions, which can't approve on GitHub, and you can't approve your own PRs. The rule "merge only after the reviewer approves the final commit" stays a team rule.
4. Tick **Require status checks to pass before merging**, and under it:
   - tick **Require branches to be up to date before merging**, so a PR is tested against the latest `master` (problem 1 was a stale merge);
   - in the search box, add each check:
     - `Converter and tools (Python)`
     - `Viewer (lint, types, unit tests, build)`
     - `Viewer in chromium`
     - `Viewer in firefox`
     - `Viewer in webkit`
     - `Docs site (Jekyll build)` (appears once the CI-docs PR has run)
     - `Large-file guard (5 MB)`
     - `Licence report`

   **Two checks are on their way from C** (F6 and CI gap 1, not merged yet). When they merge, edit the rule:
   - add `Converter output read by the viewer (contract)`;
   - replace `Converter and tools (Python)` with `Converter and tools (Python, ubuntu-24.04)`, `Converter and tools (Python, windows-latest)` and `Converter and tools (Python, macos-latest)`.

   A required check that no longer runs blocks every PR ("Expected — Waiting for status to be reported"). If that happens, its name has changed: remove it from the rule and add the new names.
5. Tick **Do not allow bypassing the above settings**. Otherwise admins (you) can still merge with red CI, which is what happened in week 2.
6. Leave **Allow force pushes** and **Allow deletions** unticked.
7. Click **Create**.

**Resolving conflicts:** with this rule a PR with a conflict can't merge until it is updated. Resolve conflicts locally, where the tests run, not in GitHub's web editor (the week-2 breakage came from the web editor).

## 3. Dependabot (CI gap 4): alerts and security updates done 2026-12-23; version updates wait for #47

The `ci-dependabot` PR adds `.github/dependabot.yml`, which asks for **version updates** (one grouped PR a week per ecosystem). **Security updates** and **alerts** are settings.

1. **Settings** → **Advanced Security** (called **Code security** or **Code security and analysis** on some accounts).
2. Click **Enable** for each of:
   - **Dependency graph**, if it is off; Dependabot needs it;
   - **Dependabot alerts**;
   - **Dependabot security updates**;
   - **Grouped security updates**, if offered, to keep the number of PRs down.
3. **This repository is a fork.** GitHub doesn't run Dependabot version updates on forks until it's turned on. After the `ci-dependabot` PR merges, open **Insights** → **Dependency graph** → **Dependabot**. If it offers **Enable Dependabot**, click it. That tab then lists the four ecosystems (`github-actions`, `npm`, `pip`, `bundler`) with their last check.
4. **Check after the first Monday:** Dependabot's PRs appear with the prefixes `ci:`, `viewer:`, `converter:` and `docs:`. CI, including the licence report, runs on them like on any other PR. A Dependabot PR that fails the licence report has added a dependency with a licence not on the allow-list (plan §3), and must not be merged as it is.

## When done

Tell A, or note it in `briefs/week-03/A-engineering-log.md`.

*2026-12-23:* steps 1 and 2 are done, and so are the first two items of step 3. The H1 Network screenshot is on #46, and the docs check is in the rule. What is left is in the status table at the top.
