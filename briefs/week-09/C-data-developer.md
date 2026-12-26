# Week 9 brief: C, data / Python developer (half-time)

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-26.
- **Your week in one line:** the client is still away, so the Windows conversion (P1) waits for them. Meanwhile:
  - let GitHub's Windows and macOS runners confirm what they can of the converter guide;
  - give Experiment 3 a reference to check the viewer against;
  - move the executables to Python 3.13, with their licence file written by the workflow.

Tasks, in order of priority:
1. **P3**, the converter guide checked on runners (1 day);
2. **Experiment 3 fidelity** (1 day);
3. **P5**, the executables on Python 3.13 (half a day; what doesn't fit moves to week 10);
4. two small items and reviews.

About 2.5 days. Read `week-08-review.md` first.

## How we work (week 7's rules, plus three from the week-8 review)
- **PRs:** you push your own branches and open your own PRs; the project owner merges.
- **Branches don't need to be up to date** with `master` to merge.
- **A failed `master` run** is fixed first, by the author of the last merge. Read which job failed first: a macOS job that never got a runner isn't a code failure.
- **Reviewers: name one in each PR, and wait** for their approving comment.
- **Records:** log entries go in the work's PR, plus one records PR at the end of the week.
- **Flaky tests:** a test that fails once and then passes goes in your log, with its name and output.
- **Git outside the sandbox:** `git switch --no-track -c <branch> <start>`, and push by name. `.git/config.lock` is the sandbox's placeholder.
- *New:* **name what you checked.** A claim about "all systems" names each one checked. That's what #128's Python version needed (review problem 1).
- *New:* **timings need a quiet machine.** A timing that goes into a doc or the guide is taken with a load average under 1, and says so (review problem 2).
- *New:* **target `master`.** Stack a PR only when it needs unmerged code, and retarget it before its base merges (review problem 7).

## Where things are

| What | Location |
|---|---|
| Repo | `https://github.com/Laura190/ShapeSpaceExplorer`, `master` at `ef6709d` or later |
| Plan rows | `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6 P1, P3, P5, C4; §7.2 (the 1e-5 gate); §8 lines 8 and 10 |
| Converter guide | `docs/converter.markdown`, `converter_install`, `converter_convert`, `converter_problems` |
| Executables | `.github/workflows/executables.yml`, `web/converter/packaging/`, `web/converter/docs/executable-licences.md` ("For P5"), `web/converter/docs/week9-handover.md` |
| numpy port of `shapemean` | `web/converter/scripts/bam_reference.py` (checked against MATLAB on Experiment 1, ticket E4) |
| The viewer's comparison | `npm run validate -- --bundle <dir> --selection <csv> --matlab <json>` (`web/viewer/scripts/validate.mjs`); the output format of `web/validation/matlab/average_selection.m` |
| Data | `SSE_EXAMPLE_DATA=/home/camdu/Documents/sse_example_data` (`experiment 3/`, `bundles/exp3`) |
| Your log | `briefs/week-09/C-engineering-log.md` (create it) |

Disk: **2.8 GB free.** Delete downloaded executables and bundles the day you're done with them, as in week 8.

## 1. The converter guide, checked on runners (P3, 1 day)
The converter pages still carry about ten "*to be confirmed in week 9*" notes, written for the client's Windows run. Most are about commands, and a GitHub runner can run commands.
- **A job that runs the guide as written,** on `windows-latest` and `macos-latest` (and Linux). It covers both routes:
  - the **executable** route: download as the guide says, then run `--version` and a conversion of a synthetic analysis folder into a folder whose path has a space in it, from PowerShell on Windows and from a terminal on macOS;
  - the **pipx** route.

  Take the commands from the Markdown itself if you can, so that a change to the guide that breaks a command fails the job. Put the job where it costs least: probably `executables.yml`, which already builds the three executables.
- **Then go through every "*to be confirmed*" note.** Where the runner confirmed it, remove the note and write down what happened. Where the runner can't confirm it, leave the note and list it in your log:
  - what Windows SmartScreen and macOS Gatekeeper show;
  - dragging a folder from File Explorer into PowerShell;
  - controlled folder access.

  Those items become the client's P1 checklist (`week9-handover.md`).
- Keep the "Draft" banner until P1 is done, but update its wording: say what has been tested and where.

## 2. Experiment 3 fidelity (1 day)
MATLAB's reference results (`golden_exp1.json`) cover Experiment 1 only, so the viewer's averages on Experiment 3, the acceptance dataset, have never been checked against anything.
- **A reference script,** for example `web/converter/scripts/exp3_reference.py`, building on `bam_reference.py`. It reads Experiment 3's outlines and SCORE **from the `.mat` files** with the converter's readers, not from the bundle. That way the converter's path is checked too.
- **For about five selections,** it computes what `average_selection.m` computes: the reference shape, which is the medoid of `SCORE(:,1:2)` (first of any tie), and `shapemean` over the selection. It writes:
  - a selection CSV in the viewer's format (1-based);
  - a JSON in `average_selection.m`'s output format.

  Suggested selections:
  - **all 37,818 shapes.** The exact medoid is 37,818² distances, so compute it in blocks;
  - one stack range;
  - 500 shapes drawn with a fixed seed;
  - one track's shapes;
  - shapes from the last outline chunk.
- **Run `npm run validate -- --bundle bundles/exp3 --selection … --matlab …`** for each. Record the largest difference against §7.2's 1e-5 gate.
- **Make it a test** that runs when `SSE_EXAMPLE_DATA` is set, as A's U2 dry run did.
- **Say plainly what it proves:** the viewer and our numpy port agree on Experiment 3. The port matches MATLAB on Experiment 1 only. So this checks the data path at Experiment 3's scale (the MATLAB 5 readers, the chunking, the medoid at 37,818), not MATLAB's semantics again.
- Name B as reviewer for the `validate` side, and A for the whole.

## 3. The executables on Python 3.13 (P5, half a day; the rest moves to week 10)
A decided on 2026-12-25 that Release 1's executables move to Python 3.13, the same patch on all three systems (the "For P5" list in `executable-licences.md`). A planned it for "after the hand-over". The client hasn't set a date, so do it now. The hand-over checklist already says to rebuild from `master` if the converter changes (`week9-handover.md`, day 4), so the client will get the 3.13 build. The project owner can still overrule 3.13 before the release builds.
- **Careful: `.python-version` is read by CI's test jobs too,** not only `executables.yml`. Changing it to 3.13 would quietly stop CI testing Python 3.12, the oldest version `requires-python` accepts. Keep 3.12 tested: for example, give `executables.yml` its own version, or name 3.12 in CI's matrix. Don't rename any required check.
- Rebuild the three executables; run the smoke test and the contract test on them.
- Add a workflow check that fails if the three `--version` lines report different Python patch releases.
- Fetch `python-3.13.x-license.rst` for the patch the build gets.
- **The licence file in the workflow:** after the build, run `gather_licences.py` to write `THIRD-PARTY-LICENCES.txt` into each artifact. Add the `--release` flag that fails while any note says "TO BE CHECKED". Delete `licence-drafts/` once the workflow writes the file.
- Update `week9-handover.md` where it names run #30 or its commit.

## 4. Two small items
- **Dependabot:** `pillow==13.0.0` in `web/converter/requirements-dev.txt` has a medium alert. Raise it to a fixed version, and check that nothing that uses it breaks.
- **The data folder:** `golden/` holds two files named `4_Table_Group_Histograms.csv`, and only the 23 December one is right (the 22 December one counts 928 shapes, Q11). I used the wrong one on 2026-12-26. Add a short `README.md` in `golden/` (on the development machine, not git) saying which is the reference and why.

## Reviews
- **A's changelog, release steps and release notes:** the converter parts, and the converter's release version.
- **B's real-browser workflow,** where it runs on Windows or macOS runners.
- Read the macOS results before you call your converter PRs ready.

## End of week 9, you should have
- [ ] A CI job that runs the converter guide's commands on Windows, macOS and Linux, and the guide's notes updated; the person-only items listed for P1.
- [ ] `exp3_reference.py`, five selections compared with the viewer on Experiment 3, the results in your log and the plan, and a data test.
- [ ] The executables on Python 3.13 with matching patches, 3.12 still tested, and `THIRD-PARTY-LICENCES.txt` written by the workflow; or what's left, moved to week 10 in your log.
- [ ] Pillow raised; the `golden/` README.
- [ ] Your log, and one records PR.
