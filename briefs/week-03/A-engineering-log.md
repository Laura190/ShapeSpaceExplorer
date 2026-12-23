# Engineering log: A, tech lead / front-end, week 3

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Started:** 2026-12-22.
- **What this is:** a running record of what was done, measured and decided in week 3, in the same format as [week 2's](../week-02/A-engineering-log.md). Any change to the brief or the plans is listed under "Changes to the brief and plans", and the documents themselves are edited to match. A continues this log during the week.

## Changes to the brief and plans

| Date | Change | Decided by | Documents edited |
|---|---|---|---|
| 2026-12-22 | **Docs on `github-pages` 232 and Ruby 3.3.** `docs/Gemfile` pinned `"->227"`, which bundler rejects, so the docs could not be built outside GitHub's legacy Pages builder. 227's `liquid` 4.0.3 also fails on Ruby 3.2 and later, and Ruby 3.0 and 3.1 are end-of-life (the project owner pointed out 3.1's). 232 is the release GitHub Pages builds with. Built both locally: the same 12 pages and links; only the generator tag differs. | A; Ruby version: project owner | None (repository files: `docs/Gemfile`, `docs/Gemfile.lock`) |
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
  - **Still to do on the live site:** the DevTools Network screenshot in Chrome for the PR, once Pages is switched to Actions.
- **CI gap 4 (`1f14263`, branch `ci-dependabot`):** `.github/dependabot.yml` for actions, npm (`web/viewer`), pip (`web/converter`) weekly and bundler (`docs`) monthly. Each is grouped (majors in their own group) to keep it to about one PR per ecosystem per week. Merge after `ci-docs-build`: `master`'s broken Gemfile pin would make the bundler update fail.
- **X0 paper drafted:** `briefs/week-03/X0-decisions.md`, with C4's numbers. B's read times are still to come (B's day 3).

### Problems met

- **I switched the shared main checkout's branch under another session.** C's session had switched it to `c4-size-report` a minute before; `git switch master` moved C's three uncommitted converter files onto my branch. Found when they showed in `git status`, and switched back with the files intact. From now on, A works in its own worktree (`.claude/worktrees/a-week3`).
- **Fork has no Pages site yet** (`laura190.github.io/ShapeSpaceExplorer/` returns 404). The live docs are upstream's, at `cmcb-warwick.github.io`. That is as the plan says: H1 deploys from the fork.

## For the project owner

1. **Push** `ci-docs-build`, `h1-pages` and `ci-dependabot`, and open PRs in that order (`h1-pages` contains `ci-docs-build`'s commit). Also push `a-week3-docs` (this log, the X0 paper and the plan's §9.1).
2. **Pages:** Settings → Pages → Build and deployment → Source: **GitHub Actions**. Then run the Pages workflow by hand from `h1-pages` before merging, or merge and let it run. The site is then at `https://laura190.github.io/ShapeSpaceExplorer/`, with the viewer at `.../viewer/`.
3. **Branch protection on `master`:** require the CI checks to pass before merging, and require branches to be up to date. That includes the new `Docs site (Jekyll build)` check once it has run once (review problem 1).
4. **Dependabot security updates:** Settings → Code security → turn on Dependabot alerts and security updates. Version updates need only the file.
5. **Once H1 is live:** send the client the browser check sheet (`briefs/week-02/B-client-browser-check.md`) with `https://laura190.github.io/ShapeSpaceExplorer/viewer/check-folder.html`.
6. **Integrated GPU:** does anyone on the team have a laptop with integrated graphics, for one bake-off run before X0 (decision 2 of the X0 paper)?
