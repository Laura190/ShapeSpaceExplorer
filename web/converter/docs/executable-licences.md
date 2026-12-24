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
| **GNU readline 8** (`libreadline.so.8`) and ncurses (`libtinfo.so.6`) | Linux | **GPL-3.0-or-later**; X11-style (ncurses) | from GNU readline and ncurses. Pulled in by Python's `readline` module, which the converter never uses: see below |
| Microsoft Visual C++ runtime (`vcruntime140.dll`, `vcruntime140_1.dll`, `msvcp140`) and the Universal C Runtime (`ucrtbase.dll`, 43 `api-ms-win-*.dll`) | Windows | Microsoft's terms for redistributable code | not in the build environment as a text file. P5 must check the terms that apply (Visual Studio's "Distributable Code" list) and ship what they require |
| **Pillow 13.0.0**, with libjpeg-turbo, libpng, libtiff, libwebp, libavif, OpenJPEG, LittleCMS, FreeType, HarfBuzz, Brotli, zstd, xz, libxcb and libXau | Linux, macOS | MIT-CMU (Pillow), and each library's own (FreeType is FTL or GPL-2.0) | `pillow-13.0.0.dist-info/licenses/LICENSE` (1,197 lines; it covers the bundled libraries). **The converter never uses Pillow:** see below |
| setuptools (with its vendored packages) and pluggy 1.7.0 | all | MIT | each one's `dist-info`. **The converter uses neither:** see below |

## What should not be in the executables

Four of these come along only because they are in the build environment. The converter doesn't import them: `src/` imports only numpy, h5py and `scipy.io`, and the build already leaves out scikit-image and tkinter (`packaging/build_executable.py`).

- **Pillow** is a dependency of scikit-image, which is in the build environment for the tests. Something in the analysis imports it on Linux and macOS (it is absent on Windows). It brings 18 native libraries, each with its own licence.
- **GNU readline** comes with Python's `readline` module on Linux. Shipping its binary under GPL-3.0 means also offering its source. The executable as a whole is already a GPL distribution, so it is allowed, but it is an obligation for nothing.
- **setuptools and pluggy** come from the build environment (pluggy from pytest).

**Recommendation** (a P1 or P5 build change, not done here): add `--exclude-module` for `PIL`, `readline`, `setuptools` and `pluggy` in `build_executable.py`, and let the executables workflow's smoke test show that conversion still works on all three systems. That also makes the files smaller. Then shorten this list. *Done 2026-12-24 (C), on branch `c15-exclude-unused` (`3d88237`): a local Linux build has none of the four (64.0 MB), passes the smoke test, and converts Experiment 1 to the same bundle as the dev install. Once it merges and the workflow has built all three systems, remove those rows from this list.* *Also on that branch (`4344a31`, the project owner's request): the workflow uninstalls every package the executable and its build don't need (`packaging/prune_build_env.py`) before the licence report and the build. Pillow and scikit-image are then not installed at all, and an extra package on a runner no longer fails the report.*

## For P5

- Put the texts beside each executable in the release, for example as `THIRD-PARTY-LICENCES.txt` in the same zip, gathered by the executables workflow from the places in the table, so that they always match what was built.
- The texts that are not in the build environment (libaec, zlib, OpenSSL and the rest on Linux and macOS, GCC, readline and ncurses if they stay, Microsoft's runtime) need fetching once and keeping in the repository, with their versions.
- A check that fails when the archive viewer lists a native library that the list doesn't name would stop this list going stale. That matters because new versions of numpy, SciPy or h5py can bring new libraries.
- Once the PyInstaller entries are accepted, `licence_policy.toml`'s SciPy note ("we do not redistribute SciPy") must change: the executables do redistribute it (C's week-5 log, task 2).
