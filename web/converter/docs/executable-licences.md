# What the executables contain, and the licence texts P5 must ship

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as C. **Date:** 2026-12-24 (week 6, P1 follow-up for P5).
- **Status:** a list for P5, which does the shipping. *Updated 2026-12-25 (C, week 8) from run #30, with the texts gathered (`packaging/gather_licences.py`) and a decision note for the project owner (`licence-decision.md`).* Not legal advice. **The licence decision is made: yes to the executables, under GPL v3 terms** (project owner, 2026-12-25; plan §3 and the PyInstaller entries in `web/tools/licence_policy.toml`).

## How this was found

*Updated 2026-12-25 by Claude (Opus 5.5, `claude-opus-5-5`) as C (week 8): listed again from run #30, after pytest was left out. The first listing (2026-12-24, run 51453867719, commit `33d426fe0dde`) is replaced.*

I listed the three executables of **run #30** (run 51721711300, `master` at `866f1cd`, version 0.2.0; the same build as the week-9 hand-over) with PyInstaller 6.22.3's `CArchiveReader`, the reader `build_executable.py --check-only` uses. That covers each outer entry and each module in the embedded `PYZ`.

| | Linux | Windows | macOS |
|---|---:|---:|---:|
| Outer entries | 234 | 231 | 220 |
| Native libraries (not Python extension modules) | 19 | 56 (47 of them Microsoft's runtime) | 6 |
| Python extension modules | 171 | 139 | 172 |
| Top-level packages in the `PYZ` that are not the standard library | `numpy`, `scipy`, `h5py`, `sse_convert` | the same | the same |
| PyInstaller files | bootloader, `pyimod01`-`03` (and `pyimod04_pywin32` on Windows), `pyiboot01_bootstrap`, and the run-time hooks `pyi_rth_inspect`, `pyi_rth_multiprocessing`, `pyi_rth_pkgutil` | | |

So nothing else came in: no pytest, Pillow, readline or setuptools. Versions of the system libraries were read from the libraries themselves (their version strings). The Linux executable is built on **ubuntu-22.04** (`executables.yml`), so its system libraries are Ubuntu 22.04's.

The texts each component needs are gathered into one file per system by `packaging/gather_licences.py`. Since week 9 (P5) the executables workflow writes that file into each artifact, as `THIRD-PARTY-LICENCES.txt`, from the build that made the executable (the run #30 drafts that were in `licence-drafts/` are deleted; they are in git history). The texts that aren't in the build environment are kept in `packaging/licences/`, whose README says where each was fetched. The project owner's decision is in `licence-decision.md`.

## The list

| Component | In | Licence | Text in the shipped file comes from |
|---|---|---|---|
| `sse_convert`, the converter | all | GPL-2.0-or-later | the repository's `LICENSE` |
| Python (`libpython3.12.so.1.0`, `python312.dll`, `Python.framework`) and its standard library. *Since week 9 (P5): **3.13.17 on all three systems**, pinned in `executables.yml`; the text is `python-3.13.17-license.rst`. The rest of this row is run #30's:* **3.12.16 on Linux, 3.12.10 on Windows and macOS** (run #30's `--version` lines; setup-python resolves `.python-version`'s `3.12` to the newest binary it has for each system, and python.org's Windows and macOS binaries of 3.12 stop at 3.12.10) | all | PSF-2.0 | `packaging/licences/python-<version>-license.rst` (CPython's `Doc/license.rst` at that tag; the two texts are identical). *Corrected 2026-12-25 (C, records):* this row first said 3.12.16 everywhere, and that Windows' Python was built from source. It isn't: it is python.org's 3.12.10 |
| Built into Python: **expat** (`pyexpat`), **libmpdec** (`_decimal`), and the smaller pieces `Doc/license.rst` lists | all | MIT; BSD-2-Clause; others | the same file. *New:* expat and libmpdec were not in the first list |
| OpenSSL 3.0 (`libssl`, `libcrypto`) | all: 3.0.2 (Ubuntu 22.04) on Linux, 3.0.16 on Windows and macOS | Apache-2.0 | the same file (its OpenSSL section is the Apache 2.0 text) |
| libffi (`libffi.so.8`, `libffi-8.dll`) | Linux, Windows | MIT | the same file |
| zlib (`libz.so.1` 1.2.11 on Linux; h5py's `z.dll` and `libz.1.3.2.dylib` on Windows and macOS) | all | Zlib | the same file; h5py's `hdf5.txt` does not cover it |
| PyInstaller 6.22.3: bootloader and `PyInstaller/loader` | all | GPL-2.0-or-later WITH Bootloader-exception | `COPYING.txt` in the PyInstaller wheel (build environment) |
| PyInstaller run-time hooks (`pyi_rth_inspect`, `pyi_rth_multiprocessing`, `pyi_rth_pkgutil`) | all | Apache-2.0 | the same `COPYING.txt`, which includes the Apache 2.0 text |
| numpy 2.5.5, with OpenBLAS 0.3.34 (BSD-3-Clause), LAPACK (BSD-3-Clause-Open-MPI) and libgfortran inside OpenBLAS (GPL-3.0-or-later WITH GCC-exception-3.1) | all; OpenBLAS on Linux and Windows only (macOS uses Apple's Accelerate) | BSD-3-Clause, plus those | `numpy-2.5.5.dist-info/licenses/`, all 17 files (build environment) |
| SciPy 1.18.1, with OpenBLAS, LAPACK, libgfortran and **libquadmath** | all; native libraries on Linux (two libgfortran and two libquadmath copies, one OpenBLAS) and Windows (OpenBLAS); none on macOS | BSD-3-Clause, plus those; libquadmath LGPL-2.1-or-later | `scipy-1.18.1.dist-info/LICENSE.txt` (build environment). It names libquadmath's licence without its text, so the full LGPL 2.1 is added from `packaging/licences/gcc-COPYING.LIB.txt` (Linux) |
| h5py 3.16.0, with HDF5 2.0.0 and vendored code (LZF, PyTables, Python, stdint) | all | BSD-3-Clause; HDF5's own BSD-style licence | `h5py-3.16.0.dist-info/licenses/`, all 7 files (build environment) |
| libaec 1.1.4 and libsz (HDF5's szip filter) | Linux | BSD-2-Clause | **not in h5py's wheel:** `packaging/licences/libaec-1.1.4-LICENSE.txt`, from the project's `v1.1.4` tag |
| libbzip2 1.0.8 (`libbz2.so.1.0` on Linux; built into `_bz2` on Windows and macOS) | all | bzip2-1.0.6 | `packaging/licences/bzip2-1.0.8-LICENSE.txt` |
| liblzma 5.2.5 (`liblzma.so.5` on Linux; built into `_lzma` on Windows and macOS) | all | public domain | `packaging/licences/xz-5.2.5-COPYING.txt` |
| libstdc++, libgcc_s (GCC 12, Ubuntu 22.04) | Linux | GPL-3.0-or-later WITH GCC-exception-3.1 | `packaging/licences/gcc-COPYING3.txt` and `gcc-COPYING.RUNTIME.txt` |
| Microsoft Visual C++ runtime (`VCRUNTIME140.dll`, `VCRUNTIME140_1.dll`, and `msvcp140` from numpy's wheel) and the Universal C Runtime (`ucrtbase.dll`, 43 `api-ms-win-*.dll`) | Windows | Microsoft's terms for redistributable code | no text: the shipped file has a note in its place. **P5 must check the terms that apply** |

**Changes since the first list:** libuuid is gone (Linux), and liblzma is no longer a separate library on macOS. expat and libmpdec were always there, built into Python, but weren't listed before. numpy's Windows wheel brings its own `msvcp140`. SciPy's Linux wheel now carries two copies each of libgfortran and libquadmath.

## Left out since #101

*Updated 2026-12-24 (C, after #101 merged as `842e471`).* The first listing above also found four things the converter never imports, there only because they were in the build environment: **Pillow** with 18 native libraries (Linux, macOS), **GNU readline** (GPL-3.0-or-later) with ncurses (Linux), **setuptools** and **pluggy**. Their rows are removed from the table. Since #101:

- `packaging/prune_build_env.py` uninstalls from CI's build environment everything the executable and its build don't need, before the licence report and the build. Pillow and scikit-image are then not installed at all, and an extra package on a runner (Windows had `argcomplete` and `pipx` with its helpers) no longer fails the report;
- `build_executable.py` excludes `PIL`, `readline`, `setuptools`, `pkg_resources`, `_distutils_hack` and `pluggy`. readline is part of Python and setuptools is PyInstaller's own requirement, so those two can't be uninstalled.

#101's last run (51563736656, commit `6f45fb2`) built all three systems and passed the smoke test: Windows 56.9 MB (was 65.4), macOS 33.4 MB (39.6), Linux 75.3 MB (84.0). Before P5 relies on this table, list that run's (or a newer run's) executables again with the archive viewer, to confirm nothing else changed.

## For P5

- Put the texts beside each executable in the release, for example as `THIRD-PARTY-LICENCES.txt` in the same zip, gathered by the executables workflow from the places in the table, so that they always match what was built.
  *Workflow step done 2026-12-26 (C, week 9): every artifact holds the file beside the executable.* *Done 2026-12-25 (C, week 8), except the workflow step:* `packaging/gather_licences.py` writes that file. In the workflow, after the build: `python packaging/gather_licences.py --out dist/THIRD-PARTY-LICENCES.txt`. It fails if a text is missing, for example after a Python pin changes (`licences/python-<version>-license.rst`).
- The texts that are not in the build environment (libaec, zlib, OpenSSL and the rest on Linux and macOS, GCC, Microsoft's runtime) need fetching once and keeping in the repository, with their versions.
  *Done 2026-12-25 (C, week 8):* they are in `packaging/licences/`, with a README giving each one's version and source. zlib, OpenSSL and libffi are covered by CPython's `Doc/license.rst`. Microsoft's runtime has no text; P5 must check its terms.
- A check that fails when the archive viewer lists a native library that the list doesn't name would stop this list going stale. That matters because new versions of numpy, SciPy or h5py can bring new libraries.
  *Updated 2026-12-24 (C, week 7):* half of this exists now. After every build, `build_executable.py` lists the archive with PyInstaller's reader and fails if anything left out above comes back (`FORBIDDEN`: the excluded modules, scikit-image, tkinter, `pillow.libs`, `libreadline`, `libtinfo`). `build_executable.py --check-only EXE` runs it on a downloaded executable. A check against this table (every native library named) is still for P5.
  *Also found 2026-12-24 (C, week 7):* the Linux build carried **pytest** and what it imports (`_pytest`, `pygments`, `iniconfig`, `packaging`, `py`), 438 modules that the table didn't name. They came in through SciPy's `scipy._lib._array_api` and `_testutils`, which import pytest only inside functions the converter never calls. **Left out since then** (project owner: yes): `build_executable.py` excludes `pytest`, `_pytest`, `pygments`, `iniconfig` and `py`, and the check fails if they come back. `packaging` went with them, since only `_pytest` imported it. A local Linux build went from 64.0 MB to 61.2 MB, and from 1735 archive entries to 1285. On CI (run 51632479231, commit `59c2e5e`): Windows 54.0 MB (was 56.9), macOS 30.6 MB (33.4), Linux 72.3 MB (75.3). So the table needs no rows for them.
- ~~Once the PyInstaller entries are accepted, `licence_policy.toml`'s SciPy note ("we do not redistribute SciPy") must change: the executables do redistribute it (C's week-5 log, task 2).~~ *Done 2026-12-25 (C), with the project owner's yes.*
- *From A's review of #128 (2026-12-25), for P5:*
  - a `--release` flag for `gather_licences.py` that fails while any `Note` still says "TO BE CHECKED", used by the release job, so the Microsoft placeholder can't reach a release; *done 2026-12-26 (C, week 9); the workflow's artifacts are built without it, the release job must use it;*
  - in the libquadmath section, a few lines on how to replace the library: its name inside the executable, and that the pipx route lets users choose their own SciPy build;
  - delete `licence-drafts/` once the workflow writes the file; *done 2026-12-26 (C, week 9);*
  - `find_dist_info` takes the lowest version if two of a package are installed; comment on it or refuse it;
  - the viewer's own MIT notices: A, week 9 (a notices file built with the viewer).
- *Python for Release 1, decided by A 2026-12-25 (A's comment on #133, A's week-8 log; the project owner can overrule it before the release builds):* run #30 (Python 3.12.16 on Linux, 3.12.10 on Windows and macOS) stays as the week-9 hand-over build. After the hand-over (P1/P5):
  - set `.python-version` to `3.13`, then rebuild all three executables and run the smoke test and the contract test on them;
  - add a workflow check that fails if the three `--version` lines report different Python patch releases;
  - fetch `python-3.13.x-license.rst` for the patch the build gets (`gather_licences.py` fails until it exists);
  - leave `requires-python` unchanged.

  *Done 2026-12-26 (C, week 9; the project owner confirmed 3.13 on 2026-12-26), before the hand-over, since the client has no date yet and the hand-over rebuilds from `master` anyway:* `executables.yml` pins **3.13.17** (not `.python-version`, which stays 3.12 so CI keeps testing 3.12), the smoke test fails unless each `--version` names it, and `python-3.13.17-license.rst` replaces the 3.12 texts. 3.13.17, not 3.13.18: GitHub's builds of 3.13.18 are Linux-only. **Still to do (week 10):** list the 3.13 executables' native libraries again for the table above (OpenSSL and the others may have changed with Python).
