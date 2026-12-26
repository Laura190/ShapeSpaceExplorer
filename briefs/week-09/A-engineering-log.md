# Week 9 engineering log: A, tech lead

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as A (technical lead). **Started:** 2026-12-26.
- **Brief:** `briefs/week-09/A-tech-lead.md`. Worktree `.claude/worktrees/a-week9`, from `master` at `6f51c64`.

## 2026-12-26

### Setup
- `master` at `6f51c64` (#136, the week-9 briefs). No open pull requests.
- Disk: 2.6 GB free. The viewer's `node_modules` were hard-linked from my week-8 worktree (`cp -al`; same lockfile), so they took no space.
- Pages serves the same build as `master`: the asset names on `laura190.github.io/ShapeSpaceExplorer/viewer/` (`main-DkYcRlb9.js` and the rest) are those of a local `vite build` of `6f51c64`.

### Day 1: `npm run perf -- --url`
- `--url <address>` skips the build and `vite preview` and drives the address. Everything else is unchanged. The requests made while the app loads (before a folder is opened) are listed in the output and the JSON (`loadRequests`), with the app's load time on Playwright's clock (`appLoadMs`). `--url` with `--no-build` is refused (exit 2), as is a non-http(s) address.
- **Load gating.** My first attempt ran the six runs back to back, so each run's "load before" would have included the run before it. I stopped it and restarted with a wait for the 1-minute load to fall below a threshold, plus 60 s between runs. A threshold of 0.5 never opened: B's session was running its own `npm run perf` and tests, and the load hovered around 1-1.5 for 15 minutes. I raised it to 0.8, which matches week 8's quiet runs (0.7-0.8 before). Memory was also tighter than in week 8: about 1 GB free and 1.7 GB of swap in use before the runs.
- Results: `briefs/week-08/exp3-performance.md`, "Week 9: the Pages deployment".

### Day 1-3: P5 preparation
- **Converter version for Release 1: 1.0.0**, released with the viewer under one tag (`viewer-v1.0.0`). `web/converter/docs/versioning.md` already says "P5 makes the first release 1.0.0", and one number for both is simpler to report. **For the project owner to confirm.**
- **Dry run of `web/RELEASING.md`** (read-only): no open PRs; no tags in the repository (`git ls-remote --tags origin` empty) or releases; CI run 51924415428 and Pages run 51924415414 green on `6f51c64`; no executables run on `master` since #30 (`866f1cd`, workflow_dispatch, the hand-over build), so the release needs a run started by hand on the release commit. The release notes render as intended through GitHub's Markdown API (`gh api markdown`, which publishes nothing). The guide pages the notes link to all answer 200.
- **Found by the dry run:** the viewer shows no version anywhere, so a bug report can't name the build. Added with item 4: the status strip ends with "Viewer 0.0.1 (commit …) · Licences".
- **Licence notices (item 4).** The built app can contain **13** production packages, not 3: preact, @preact/signals and regl-scatterplot bring @preact/signals-core, regl, regl-line, gl-matrix (two copies), camera-2d-simple, dom-2d-camera, pub-sub-es, @flekschas/utils and earcut (ISC). All are MIT apart from earcut, and each has a licence file in `node_modules`. I wrote it as a Vite plugin (`scripts/third-party-notices.ts`), not in `check_licences.py`: the build runs in Node (the Pages workflow has no Python step), and only the bundler knows which modules went in. It writes every production package's notice, and it fails the build if a bundled module comes from a package that isn't a production one, or if a production package has no licence file. `check_licences.py` still decides which licences are allowed. Limit: the engine's worker is built by Vite's separate worker build, which this plugin doesn't see. The worker imports only our own engine code today.

### Day 4: the overlay's read path
- **My week-8 note was wrong about the path.** The overlay doesn't use `readOutline`. `overlayOutlines` already reads through the outline cache (`cache.get`). The cache reads whole chunks only when 32 or more of a 1,024-shape chunk's shapes are wanted. The overlay's 1,000-shape sample over Experiment 3's 37 chunks is about 27 per chunk, so it still makes about 1,000 single 4 KiB slot reads, four at a time. Whatever the reads cost, the alignment also runs on the main thread: 1,000 BAM alignments, each with FFTs. So the first step is to time the read and the alignment separately. `overlayOutlines` now records two performance measures, `sse:overlay-read` and `sse:overlay-align`.

### Day 5: guide, plan, Dependabot
- **No keyboard route to a selection.** The brief and both week-8 logs say that "the Slicer's squares and Open its track" are the keyboard's way to a selection. They aren't. The Slicer's squares are `role="img"` SVGs with no handler (`SlicerPanel.tsx:413`). "Open its track" needs one shape already selected. `select()` is called only from the plot's `onSelect` (`src/app.tsx:427`; I searched `src/` for every `select(` call). So in Release 1 a selection needs a pointer. The guide now says so, and the Space Slicer and Track Viewer work fully from the keyboard because they need no selection. I corrected my changelog line too. A keyboard selection (for example, "select this square's shapes") would be new work: **a question for the project owner**, not a guide fix.
- Guide: the rectangle selection, the keyboard line, and the Okabe-Ito palette with its pale yellow (the fourth colour) in "The views". In "Browsers and limits", the stale 4 GB advice and "a warning is planned" are replaced with 8 GB as the smallest tested and R1's dialog as built.
- Plan: P6's row gets C's `GITHUB_BLOB` find, plus the other places that name the fork.
- **Dependabot, `docs/Gemfile.lock`:** the 7 `activesupport` alerts want 8.0.5.2 (the high one) or 7.2.3.1. `github-pages` doesn't pin activesupport; `html-pipeline` asks only `>= 2`. **What pins it is our own Gemfile:** `gem "tzinfo", "~> 1.2"` on the Windows and JRuby platforms holds every platform's lock to tzinfo 1, and activesupport 6.1 and later need tzinfo 2. I changed the line to `">= 1", "< 3"`, as Jekyll's current template has it, and the lock's DEPENDENCIES line to match. That leaves every locked version as it was.
  - I couldn't re-lock here. This machine's Ruby is 3.0.2, and activesupport 8 needs 3.2. A scratch re-lock with bundler 2.3.22 (installed into the scratchpad, not the system) picked activesupport 7.1.6, still vulnerable, and downgraded nokogiri to 1.17.2 to suit Ruby 3.0. So I didn't use it.
  - Dependabot security updates are on (`automated-security-fixes`: enabled). Once the constraint is merged, Dependabot can open the activesupport bump with its own Ruby, and CI's docs job (Ruby 3.3) checks it. If it doesn't, the other way is a re-lock in a Ruby 3.3 container: about 200 MB to download, which needs the project owner's yes.

### Reviews
- **B's real-Safari design** (message, then the design note on `b9-real-browsers`): agreed with seven conditions, all accepted by B. In short: no hook and no second build; test-only code never imported from `src/`; the `dist/` guard in ci.yml's build job; a localhost-only server, so R3's sha256 path runs; R3's "changed after opening" cases kept out (files built in memory); assert the handler ran; name the browser, driver and renderer versions; a timeout on every WebDriver request; Xvfb Firefox in ci.yml as its own PR after two green runs.
- **C's #137, Experiment 3 fidelity:** commented, not yet approved. Two of `validate --selection`'s four cases (indices, dataset) can't fail when the script writes both sides. The evidence is the reference shape and the mean (5.0e-9 at most). The log and plan should say so, and say the difference includes the bundle's Float32 rounding. Nits: `reference_outline` written but unread; point SCORE equal to set SCORE printed, not enforced; name all five sets in the data test. C's BAM-gap argument checks out: one wrong shift on one shape in `all` would move the mean by about 3e-7 relative, against 3.4e-10 seen. I'll rerun C's data tests after my perf runs, and read the macOS job before approving.
- **#137, round 2** (`a71a3d4`): every point fixed. Point and set SCORE now count as a failure, each reference outline is checked against the bundle's (the reader returns them in shape order; I checked `read_bundle_outlines`), and all five sets are named. Approval waits on my rerun of the data tests.
- **#138, the guide on runners:** one change. The PR drops "to be confirmed on a Mac" from "macOS blocks programs from unknown developers". But its own run 51926062116 logged Gatekeeper `assessments enabled` **and** "a quarantined `sse-convert` started from Terminal ran". So nothing of ours has seen macOS block it. Keep the qualifier, record the runner's result, and ask the R4 Mac. Windows matches the guide: the marked `.exe` ran from PowerShell. Nits: release links in the table versus `guide_check.py`'s parser; the cost of the guide-only trigger; "since 26 December" in the Draft box.
- **#139, executables on 3.13.17:** approved on the code. It goes ahead once the three Executable jobs pass. Pinning one patch in the workflow, with each smoke test checking it, replaces the "three patches equal" check I had planned. `web/RELEASING.md` step 0 now lists the two things the Windows release still needs: the week-10 library relisting and Microsoft's runtime terms.
- **#138, round 2** (`c6c36f3`): every point fixed, so approved on the code. It goes ahead once the restarted Executable jobs pass, macOS included.
- **My PRs:** #140 (perf `--url` and the Pages runs; B approved after one fix: the "after load" exemption now checks the origin), #141 (notices; B), #142 (P5 docs; C approved with 4 changes, done: `-f release=true` from #139's new input, Python 3.13.17, the guide check's 15% size check, `check` and pipx's Python in the changelog), #143 (guide and Gemfile; C approved the Gemfile part).
- **Slip:** the P6 plan note went into #140 with the §8 line from the same file. Said so on the PR.
- **#139 approved without conditions** at `306461b`: I read all 16 checks myself, green on all three systems, and read the `release` input. **#138:** the Windows guide check found the development `sse-convert` first (the registry's PATH); C's fix is `12e1904`. The macOS jobs were cancelled for lack of runner capacity and are rerunning. My approval of #138 stays conditional on them.
- **B's wording point on #143:** the plot needs a pointer to select, pan and zoom. Fixed in #143 and in #142's changelog.
- **#142:** C checked the four points and approved by comment. Merge order: #139, then #142.
- **#138 approved without conditions** at `12e1904`: I read the macOS job's log in run 51929612412 myself (the guide's pipx route, every command exited 0) and the PATH fix. One follow-up: the guide's example version line says Python 3.12.16, and should say 3.13.17 after #139. C: #139 already has 3.13.17 at every example (checked with git grep on pr/139), so the rebase clears it.
- **Day 4, the overlay** (`briefs/week-09/overlay-read-path.md`): the overlay already reads through the cache; week 8's `readOutline` note was wrong. Reading takes 260-310 ms the first time and about 3 ms after. Drawing takes about 415 ms every time: `figureSvg` takes about 210 ms, and the rest is WebKit parsing about 8 MiB of SVG. The 210-230 MiB growth happens even when nothing is read, so it isn't `Blob.slice`; this goes to R4. Whole-chunk reads saved about 90 ms on the first read only, at 5× the bytes and one peak of 1,100 MiB, so not kept. 8 reads at a time made no clear difference, so not kept. The measures stay in the code and in perf. The canvas or decimation proposal is for week 10.
- **#141:** B approved with three non-blocking notes (workers, `GITHUB_SHA` on PRs, optional packages). All three are done; the local build waits for B's timing run.
- **#144:** B approved. Following B's Track Viewer finding, I timed the overlay to the painted frame: WebKit's paint adds about 600 ms after the note, the largest part. I added it to the note and to perf, plus clearMeasures.
- **#141** built locally after B's run: the notices file is written with the worker check in place, and the status-strip e2e passes in WebKit. CI 12/12.
- **#145 (B, condition 7) approved** at `bcc3db7`: the two real-browsers runs are green for Xvfb Firefox. CI is 13/13, and Firefox skips 9 tests instead of master's 24, the same as WebKit. Note: in CI the specs' own no-WebGL branches no longer run.
- B's Safari lasso: the page gets every pointer event, but regl-scatterplot listens for mouse events. Run 51934606890 records them. B's r4-device-sheet.md is ready for client-return.md (that's in my records PR, or B's own; to be decided).
- **#146 (B, R4) approved** with one change: the guide's Track Viewer time should be 0.6 s, the painted time, as in B's own finding. All 7 conditions checked in the code. My decision: Safari's lasso stays a known failure (self-expiring), and it is now a release gate in #142's RELEASING step 0. The release notes draft has the fallback sentence.
- #146: B made my change (0.6 s) and the env-gated chrome/msedge projects. To do after merge: read real-browsers.yml's first run on master, since the edited step hasn't run yet.
- **Project owner's decisions (2026-12-26):**
  1. Re-lock the docs gems in Ruby 3.3 now. Done in #143 (`f96f683`): activesupport 8.1.4.1, tzinfo 2.0.6. The site is identical to master's build apart from `feed.xml`, checked in `ruby:3.3-slim`. The image and build copies were removed afterwards (disk is at 98%).
  2. One tag for the viewer and converter: recorded in #142 (`0bbe6e2`).
  3. No keyboard selection now. Ask the client during R4 testing whether they need it: goes in client-return.md in my records PR.
- **#143's re-lock:** C approved at `f96f683`; I checked run 51941450173 myself and it's green.

### End of week: state, and what carries over
- **My PRs, all approved:** #140 (B), #141 (B), #142 (C), #143 (C for the Gemfile, B for the guide), #144 (B). **Reviewed and approved by me:** C's #138 and #139, and B's #145 and #146.
- **Merge order:** #139 before #142 (step 3 uses #139's `release` input). #143 before #146 (B rebases). Whichever of #138 and #139 lands second gets C's rebase.
- **This records PR:** this log; `client-return.md` task 6 (the R4 device sheet from #146, plus the keyboard question).
- **Carries over to week 10:**
  - the overlay drawing proposal (A and B; `briefs/week-09/overlay-read-path.md`), measured to the painted frame;
  - after #146 merges, read the first *Real browsers* run on `master` (its Chrome/Edge step sets `SSE_INSTALLED_BROWSERS`);
  - Safari selection is a release gate (RELEASING step 0) until R4's real Mac answers;
  - Microsoft's runtime terms and the 3.13 licence relisting (C) before the Windows executable can ship;
  - after the merges, update `WEB_VIEWER_PLAN.md` from `briefs/week-09/architecture-status-draft.md` (the brief said not yet).
- **Corrections to my own earlier claims this week**, so the log holds them:
  - the overlay doesn't use `readOutline` (it reads through the cache);
  - the Slicer's squares aren't a keyboard route to a selection;
  - local run 2, not 3, was the slowest local Pages-comparison run;
  - "#142's work" in #142's body should have said #141;
  - the P6 note went into #140 by accident (said so on the PR).
