# What the executables contain, and the licence texts P5 must ship

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as C. **Date:** 2026-12-24 (week 6, P1 follow-up for P5).
- **Status:** a list for P5, which does the shipping. Not legal advice. The licence decision itself (the PyInstaller entries in `web/tools/licence_policy.toml`) is still "proposed"; A records it in plan §3 (A's week-6 log: nothing needs it before P5).

## How this was found

I listed the three executables of the newest "Converter executables" run that hasn't expired (run 51453867719, commit `33d426fe0dde`, version 0.2.0) with PyInstaller's own archive viewer (`pyi-archive_viewer -l -b`, PyInstaller 6.22.3, the version that built them). Entries: Linux 295, Windows 251, macOS 278. Versions are the pins in `requirements-dev.txt` and `packaging/requirements-build.txt`. "Where the text comes from" names a file that is in the build environment already, so the workflow can copy it, unless it says otherwise.

## The list

| Component | In | Licence | Where the text comes from in the build |
|---|---|---|---|
| `sse_convert`, the converter | all | GPL-2.0-or-later | the repository's `LICENSE` |
| Python 3.12.16 (`libpython3.12.so`, `python312.dll`, `Python.framework`) and its standard library | all | PSF-2.0 | the build Python's `LICENSE.txt`: `lib/python3.12/LICENSE.txt` under `sys.base_prefix` on Linux and macOS, `LICENSE.txt` in the install folder on Windows |
| PyInstaller 6.22.3: bootloader and `PyInstaller/loader` | all | GPL-2.0-or-later WITH Bootloader-exception | `COPYING.txt` in the PyInstaller 6.22.3 wheel |
| PyInstaller run-time hooks (`pyi_rth_*`) | all | Apache-2.0 | the same `COPYING.txt` |
| numpy 2.5.5, with OpenBLAS (BSD-3-Clause), LAPACK (BSD-3-Clause-Open-MPI) and, inside OpenBLAS, libgfortran (GPL-3.0-or-later WITH GCC-exception-3.1) | all; OpenBLAS on Linux and Windows only (macOS uses Apple's Accelerate) | BSD-3-Clause, plus those | `numpy-2.5.5.dist-info/licenses/`: `LICENSE.txt` lists the bundled libraries; the other 17 files are vendored code's licences |
| SciPy 1.18.1 (`scipy.io` and what it imports), with OpenBLAS, LAPACK, libgfortran and **libquadmath (LGPL-2.1-or-later)** | all; the native libraries on Linux (all four) and Windows (OpenBLAS) | BSD-3-Clause, plus those | `scipy-1.18.1.dist-info/LICENSE.txt`, which lists the bundled libraries |
| h5py 3.16.0, with HDF5 2.0.0 and vendored code (LZF, PyTables, Python, stdint) | all | BSD-3-Clause; HDF5's own BSD-style licence | `h5py-3.16.0.dist-info/licenses/LICENSE` and `licenses/licenses/*.txt` (`hdf5.txt` among them) |
| libaec and libsz (HDF5's szip filter) | Linux | BSD-2-Clause | **not in h5py's wheel**: from the libaec project |
| zlib | all (Windows and macOS from h5py; Linux from the build Python) | Zlib | h5py's `hdf5.txt` does not cover it: from zlib (`zlib.h`) |
| OpenSSL 3 (`libssl`, `libcrypto`) | all | Apache-2.0 | Windows: the Python install's `LICENSE.txt`; Linux and macOS: from OpenSSL |
| libffi, bzip2, xz (liblzma), libuuid | Linux; libffi on Windows; liblzma on macOS | MIT; bzip2-1.0.6; 0BSD; BSD-3-Clause | Windows: the Python install's `LICENSE.txt`; elsewhere from each project |
| libstdc++, libgcc_s | Linux | GPL-3.0-or-later WITH GCC-exception-3.1 | from GCC (`COPYING3`, `COPYING.RUNTIME`) |
| Microsoft Visual C++ runtime (`vcruntime140.dll`, `vcruntime140_1.dll`, `msvcp140`) and the Universal C Runtime (`ucrtbase.dll`, 43 `api-ms-win-*.dll`) | Windows | Microsoft's terms for redistributable code | not in the build environment as a text file. P5 must check the terms that apply (Visual Studio's "Distributable Code" list) and ship what they require |

## Left out since #101

*Updated 2026-12-24 (C, after #101 merged as `842e471`).* The first listing above also found four things the converter never imports, there only because they were in the build environment: **Pillow** with 18 native libraries (Linux, macOS), **GNU readline** (GPL-3.0-or-later) with ncurses (Linux), **setuptools** and **pluggy**. Their rows are removed from the table. Since #101:

- `packaging/prune_build_env.py` uninstalls from CI's build environment everything the executable and its build don't need, before the licence report and the build. Pillow and scikit-image are then not installed at all, and an extra package on a runner (Windows had `argcomplete` and `pipx` with its helpers) no longer fails the report;
- `build_executable.py` excludes `PIL`, `readline`, `setuptools`, `pkg_resources`, `_distutils_hack` and `pluggy`. readline is part of Python and setuptools is PyInstaller's own requirement, so those two can't be uninstalled.

#101's last run (51563736656, commit `6f45fb2`) built all three systems and passed the smoke test: Windows 56.9 MB (was 65.4), macOS 33.4 MB (39.6), Linux 75.3 MB (84.0). Before P5 relies on this table, list that run's (or a newer run's) executables again with the archive viewer, to confirm nothing else changed.

## For P5

- Put the texts beside each executable in the release, for example as `THIRD-PARTY-LICENCES.txt` in the same zip, gathered by the executables workflow from the places in the table, so that they always match what was built.
- The texts that are not in the build environment (libaec, zlib, OpenSSL and the rest on Linux and macOS, GCC, Microsoft's runtime) need fetching once and keeping in the repository, with their versions.
- A check that fails when the archive viewer lists a native library that the list doesn't name would stop this list going stale. That matters because new versions of numpy, SciPy or h5py can bring new libraries.
  *Updated 2026-12-24 (C, week 7):* half of this exists now. After every build, `build_executable.py` lists the archive with PyInstaller's reader and fails if anything left out above comes back (`FORBIDDEN`: the excluded modules, scikit-image, tkinter, `pillow.libs`, `libreadline`, `libtinfo`). `build_executable.py --check-only EXE` runs it on a downloaded executable. A check against this table (every native library named) is still for P5.
  *Also found 2026-12-24 (C, week 7):* the Linux build carried **pytest** and what it imports (`_pytest`, `pygments`, `iniconfig`, `packaging`, `py`), 438 modules that the table didn't name. They came in through SciPy's `scipy._lib._array_api` and `_testutils`, which import pytest only inside functions the converter never calls. **Left out since then** (project owner: yes): `build_executable.py` excludes `pytest`, `_pytest`, `pygments`, `iniconfig` and `py`, and the check fails if they come back. `packaging` went with them, since only `_pytest` imported it. A local Linux build went from 64.0 MB to 61.2 MB, and from 1735 archive entries to 1285. On CI (run 51632479231, commit `59c2e5e`): Windows 54.0 MB (was 56.9), macOS 30.6 MB (33.4), Linux 72.3 MB (75.3). So the table needs no rows for them.
- Once the PyInstaller entries are accepted, `licence_policy.toml`'s SciPy note ("we do not redistribute SciPy") must change: the executables do redistribute it (C's week-5 log, task 2).
