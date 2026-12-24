# Week 6: C's PR descriptions

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as C. **Date:** 2026-12-24.
- For the project owner, who pushes the branches and opens the PRs. All three branches start from `master` at `1c3f946`, and they touch different files.

## `c13-guide-pages` → `master`

**Title:** P3: converter guide pages, first draft; P5's licence list; C's week-6 log

The first draft of the converter pages, for the client's Windows conversion of Experiment 1 in week 9 (brief C, week 6, task 1). There's a new section, "Web Viewer Converter", in the docs site, beside the MATLAB pages:

- `/converter/`: what the converter does, and what you need;
- `/converter/install/`: download or pipx; SmartScreen and Gatekeeper (marked *to be confirmed in week 9*); upgrading and removing;
- `/converter/convert/`: the one command with `--groups-mat`; what each part means; what a run prints and how long it takes; `check`;
- `/converter/problems/`: every message and what to do, and what to send with a problem report (the whole `--version` line).

The download is marked temporary until P5's releases. Every Linux command on the pages was run once as written; the details are in `briefs/week-06/C-engineering-log.md`. Windows commands get checked in week 9. CI's docs job now checks that the four pages are built. **The pages have not been built locally** (no Jekyll here), so this PR's "Docs site (Jekyll build)" is their first build. **Done when:** the docs job passes, the project owner has read the pages, and A has reviewed them.

Also in this PR:
- `web/converter/docs/executable-licences.md`, the list of licence texts P5 must ship (task 3). It found four unused packages in the executables: Pillow, GNU readline (GPL-3.0), setuptools and pluggy. Excluding them is recommended, not done here;
- the guide outline: artifacts download as zips; the pipx install needs Git; the owner's answer on Intel Macs;
- C's week-6 log.

Tests: no code changed. Touching `web/converter/docs/` starts the executables workflow, which gives a fresh build to download.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## `c14-u5-reference` → `master`

**Title:** U5: MATLAB reference values for the four priority features (Experiment 3)

The reference that U5's "done when" checks against (brief C, week 6, task 2). It holds `Dist_ratio`, Solidity, Eccentricity and Orientation for 50 Experiment 3 shapes, read from `Morphframe.mat` **with h5py, not through `sse_convert`**: `web/fixtures/u5-features/`, written by `web/converter/scripts/u5_reference.py`.

- The shapes cover each feature's extremes, Orientation nearest ±90° (five each) and 0°, the first and last shape, and 31 evenly spaced ones.
- **Experiment 3 has no missing values** in these features, so U5's missing-value colour needs a synthetic test (noted in the plan's U5 row).
- **`Dist_ratio` equals `Dist_min / Dist_max` exactly** for all 37,818 shapes (`Morph_Props.m:30`).

`web/converter/tests/test_u5_features.py` checks the file itself in CI. With the data present, it checks that a bundle's `features/` layer holds exactly these values in Float32, and that they read back from `Morphframe.mat`. Without the data, those two tests are skipped.

**Tests run with the real data:** the full converter suite, 321 passed and 3 skipped (Windows file locking). The U5 tests passed against the 0.1.0 Experiment 3 bundle and against a fresh 0.2.0 conversion. The bundle test fails when one value is off by one Float32 ulp. Ruff is clean.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## `c15-exclude-unused` → `master`

**Title:** P1 executables: leave out Pillow, readline, setuptools and pluggy

The converter imports none of these packages. They went into the executables only because they are in the build environment, and each one is a licence to ship: Pillow with 18 native libraries (Linux, macOS), GNU readline (GPL-3.0) and ncurses (Linux), setuptools (PyInstaller's own dependency) and pytest's pluggy. Found while listing the executables for P5 (`web/converter/docs/executable-licences.md`, in the guide PR).

**Checked:** a local Linux build is 64.0 MB (CI's last build was 84.0 MB) and has none of them. `packaging/smoke_test.py` passes. Experiment 1, converted with the real data, gives the same bundle as the dev install: the data files are byte-identical, and the manifests differ only in `created` and the commit. The executables workflow on this PR checks Windows and macOS, so please look at all three results, and at the sizes in its summary. No version change is needed: only `packaging/` changed, and the version check agrees.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
