# Decision for the project owner: ship the converter as executables (GPL v3 terms), or pipx only?

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as C. **Date:** 2026-12-25 (week 8, P5 preparation). For A to take to the project owner.
- **Not legal advice.** If the university needs certainty, its contracts or open-source office should read this first.
- **Decided: yes** (project owner, 2026-12-25). The converter ships as executables, each under GPL v3 terms. Recorded in plan §3 ("Licence check") and in `web/tools/licence_policy.toml` (the two PyInstaller entries' `decided_by`; the SciPy note reworded the same day). What P5 still owes is under "What 'yes' means", point 4.

## The question

Release 1 offers the converter as a one-file executable for Windows, macOS and Linux, built with **PyInstaller**. The client's week-9 run uses the Windows one. Two entries in `licence_policy.toml` accept PyInstaller's licences, and they have been marked "proposed" since 2026-12-23.

**Yes** means we accept them and ship executables. **No** means we ship no executables, and users install the converter with pipx.

## What "yes" means

1. **Each executable goes out under GPL version 3 terms.** The converter is GPL-2.0-or-later, so this is allowed. But the executable embeds three PyInstaller run-time hooks (`pyi_rth_inspect`, `pyi_rth_multiprocessing`, `pyi_rth_pkgutil`) that are Apache-2.0, and Apache-2.0 code can only be combined with GPL code under version 3 (plan §3's rule).
   - The source code stays GPL-2.0-or-later, and nothing changes for people who use the pipx route.
   - Users can use the executable for anything. The GPL only matters to someone who gives it to others or changes it.
   - PyInstaller's bootloader is GPL with an exception that allows exactly this kind of embedding.
2. **We ship the licence texts with each executable.** A drafted file for each system was in `licence-drafts/` (from run #30); since week 9 the executables workflow writes the file into each artifact (`THIRD-PARTY-LICENCES.txt`), and the drafts are deleted. It holds the full texts for Python, numpy, SciPy, h5py with HDF5, OpenBLAS, the GCC runtime, libquadmath, libaec, bzip2, liblzma and PyInstaller.
   - `packaging/gather_licences.py` makes the file from the build itself; P5 adds that step to the workflow.
   - The drafts are 5,300 to 6,600 lines each (270 to 335 KB), mostly the full GPL, LGPL and Apache texts, some of them repeated because each package ships its own copy.
3. **We make the source available.** GPL v3 lets us do this by pointing to it. The release notes and the licence file name the git tag the executable was built from (P5 tags `viewer-v1.0.0`).
   - The tag holds the converter, and the build script that says how the executable was made.
   - The third-party libraries' sources are public. Their licence texts in the file say where.
4. **Three points P5 must settle before the first release:**
   - **Microsoft's runtime DLLs** in the Windows executable (the Visual C++ runtime, and `msvcp140` from numpy's wheel) come under Microsoft's redistribution terms, not an open-source licence. Someone must read the terms that apply to these files and do what they ask. Numpy's and Python's own Windows builds ship them too.
     *Read 2026-12-26 by C (week 9): `microsoft-runtime-terms.md`. No conflict found. **Answered by the project owner, "Yes, agree"** (2026-12-26, relayed by A): ship the PSF's `crtlicense.txt` plus a line for numpy's `msvcp140`, leave the Universal C Runtime out, and ship under GPL v3. C does it in week 10. Until then, `--release` keeps refusing on Windows.*
   - **libquadmath is LGPL 2.1** (in SciPy's Linux wheel). Besides its text, the LGPL asks that users can replace the library. A one-file executable unpacks its libraries into a temporary folder at start, so this is possible but awkward. SciPy's own wheels ship it the same way.
   - `licence_policy.toml`'s SciPy note ("we do not redistribute SciPy") becomes untrue and must be reworded.
5. **The work:** about half a day in P5. That covers adding `gather_licences.py` to the workflow, zipping the file with each executable, the Microsoft check, and the policy wording.

## What "no" means: pipx only

1. **No executables.** We would delete `executables.yml`, the packaging scripts and the hand-over plan. Users install the converter with `pipx install "git+https://github.com/Laura190/ShapeSpaceExplorer#subdirectory=web/converter"`, as the guide's second route already describes.
2. **No third-party texts to ship.** We distribute only our own source code (GPL-2.0-or-later). pip downloads numpy, SciPy and h5py from PyPI onto the user's computer, with their licences, so the SciPy note stays true.
3. **What users must do first: install Python 3.12 or later, and pipx.** For the client, on Windows, that means:
   - installing Python from python.org, with "Add to PATH" ticked;
   - running `py -m pip install --user pipx` and `py -m pipx ensurepath`;
   - opening a new terminal.

   That's about 15 minutes, and three more places to go wrong before the first conversion.
   - **The week-9 hand-over would change.** It is planned around the Windows executable that is already downloaded (`week9-handover.md`).
   - The guide's install page would lose its first, simpler route.
   - P1's "done when" ("one-file executables for Windows, macOS and Linux built by Actions") would need rewording.
4. **Saved:** P5's licence work. The CI time for three builds a week is small, and it's free for a public repository.

A third route, a different freezer whose run-time code isn't Apache-2.0 (for example cx_Freeze), would avoid GPL v3 terms. But it means a new build and new checks on three systems, and it's untested. I don't recommend it for Release 1.

## What has to ship either way

- **The repository's `LICENSE`** (GPL v2) with the source, as now.
- **The web viewer's licence notices.** This is separate from the converter, but found while checking: the viewer that Pages deploys bundles preact, @preact/signals and regl-scatterplot (all MIT) into its JavaScript. The deployed `main-*.js` has no licence notice in it (checked 2026-12-25). MIT asks for its notice in every copy.
  - The fix is a notices file built with the viewer, for example with a Vite plugin or from `check_licences.py npm`'s list, linked from the About dialog.
  - That's for P5 or A, whatever the answer here.
- `web/THIRD_PARTY_LICENSES.md`, which plan §3 names, doesn't exist. With the answer here, plan §3 should say what replaces it:
  - "yes": the converter's texts go in the file shipped beside each executable;
  - either way: the viewer's notices go in the file above.

## My recommendation

**Yes.** The executable is how a biologist without Python runs the converter. It is already built and tested on all three systems, and the client's week-9 run depends on it. The cost is half a day of P5, plus the Microsoft check.

GPL v3 terms on the executable take nothing away from users, and the source stays GPL v2 or later.
