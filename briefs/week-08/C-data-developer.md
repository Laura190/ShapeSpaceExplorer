# Week 8 brief: C, data / Python developer (half-time)

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-25.
- **Your week in one line:** the client is away, and the week-9 hand-over is ready. So prepare Release 1's paperwork early: the published format spec, the licence texts the executables must ship, and Experiment 3's timing for the guide.

Tickets:
- **P3**: the format-spec page (1 day);
- **P5** preparation: licence texts (1 day);
- **C4** update: Experiment 3 with the executable (a quarter of a day);
- reviews.

About 2.5 days. Read `week-07-review.md` first.

## How we work (unchanged since week 7)
- **Pushing and PRs:** you push your own branches and open your own PRs. The project owner merges.
- **Before merging:** branches don't need to be up to date.
- **Reviews:** name a reviewer in each PR, and wait for their approval (review problem 2). This week, A reviews.
- **Records:** log entries go in the work's PR. Anything else goes in one records PR at the end of the week. #120 was the right shape.
- **Git:** run branch creation, upstream changes and pushes outside the sandbox. Read the macOS result before you call a converter PR ready.

## Where things are

| What | Location |
|---|---|
| Repo | `https://github.com/Laura190/ShapeSpaceExplorer`, `master` at `d14c1f5` or later. Work in `.claude/worktrees/c-data` |
| Plan rows | `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6 P1, P3, P5, C4; §3 ("Licence check": the PyInstaller entries, still proposed) |
| Format spec | `web/schema/BUNDLE_FORMAT.md` and its three JSON schemas |
| Licences | `web/converter/docs/executable-licences.md` (your list), `web/tools/licence_policy.toml`, `web/THIRD_PARTY_LICENSES.md` |
| Hand-over | `web/converter/docs/week9-handover.md`; the Windows executable in `~/Downloads` (artifact expires 2027-01-08) |
| Your log | `briefs/week-08/C-engineering-log.md` (create it) |

Disk: 3.5 GB free. Delete any executables or bundles you make the same day.

## Tasks

### 1. The published format spec (P3, 1 day)
P3 includes "the published format spec". Put `BUNDLE_FORMAT.md` on the docs site, so someone writing their own converter, or reading a bundle in Python, can find it:
- a page in the "Web Viewer Converter" section, or a sibling section, made from `BUNDLE_FORMAT.md` itself, not a hand copy. Choose how, for example a build step or an include. Avoid two copies drifting apart: CI's docs job must fail if they differ;
- the three schemas downloadable from the site;
- **a short Python example** that opens a bundle and reads the points and one feature column with numpy, checking the manifest's sha256. Run it on Experiment 1 as written.
- **Done when:** it builds in CI, and A has reviewed it.

### 2. The licence texts for the executables (P5 preparation, 1 day)
Before P5, `web/THIRD_PARTY_LICENSES.md`, or a file shipped beside each executable, needs the texts of everything the executables bundle (plan §3). The project owner still hasn't decided on the PyInstaller entries. Make that decision easy:
- **List a current build again** (run #30, `866f1cd`, after pytest was left out), with your archive reader. Update `executable-licences.md` from it.
- **Gather each licence text** from the build environment or the package's source: Python, numpy, h5py with HDF5, SciPy, the GCC runtime, libaec, libquadmath, OpenBLAS, the PyInstaller bootloader and hooks. Draft the file that would ship, per system if they differ.
  - Where a text isn't in the wheel (libaec, from week 6), say where you got it.
- **A one-page decision note for the project owner,** with:
  - what accepting the PyInstaller entries means (the executables go out under GPL v3 terms, as §3 says);
  - what the alternative would be (pipx only, no executables);
  - what has to ship either way.

  A takes it to the project owner. Record the answer in plan §3 and `licence_policy.toml`, `decided_by`.
- **Don't add shipping to the workflow yet:** that's P5.

### 3. Experiment 3 with the executable (a quarter of a day)
The guide gives Experiment 1's time. The client's own data may be nearer Experiment 3's size. Convert Experiment 3 with the Linux executable from run #30:
- the time;
- the peak memory;
- the bundle size;
- `check`.

Add one line to the guide ("a dataset of about 38,000 shapes takes about … minutes"), and update the plan's C4 row.

### 4. The hand-over, while the client is away
Nothing to do unless the date moves. If the project owner moves the client's run past 2027-01-08, the artifact will have expired. Then the hand-over checklist's day-4 rebuild is needed again; check that the checklist says so.

### Reviews
- **A's R3:** a corrupt chunk caught by sha256, and missing layers. Check that the broken bundles the tests make are ones the converter could leave, for example after a stopped run.
- **A's viewer guide pages:** do they fit beside yours in style and navigation?

## End of week 8, you should have
- [ ] The format spec on the docs site, from the same file, with a Python example run on Experiment 1; CI fails on drift
- [ ] The licence texts drafted from a current build; the decision note given to A; the project owner's answer recorded
- [ ] Experiment 3 converted with the executable; the guide and C4 updated
- [ ] Reviews of A's R3 and viewer pages
- [ ] Your log, and one records PR at the end of the week. Converter PRs say which tests ran with the real data
