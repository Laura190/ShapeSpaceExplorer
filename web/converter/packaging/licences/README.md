# Licence texts kept in the repository for the executables

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as C. **Date:** 2026-12-25 (week 8, P5 preparation).
- **Used by:** `../gather_licences.py`, which writes the `THIRD-PARTY-LICENCES.txt` that ships beside each executable. What each executable contains, and why each text is needed, is in `../../docs/executable-licences.md`.

Most of the texts the executables need are already in the build environment, in the wheels' `dist-info` folders (numpy, SciPy, h5py with HDF5, PyInstaller). The gather script copies those from the build, so they always match what was built. The texts below are **not** in the build environment, so they are kept here. Each was fetched once, on 2026-12-25, from the version that the run #30 executables (`866f1cd`) contain. The version was read from the library inside the executable.

| File | Component, and where it is | Version in run #30 | Licence | Fetched from |
|---|---|---|---|---|
| `python-3.13.17-license.rst` | Python and the software built into it: expat, libmpdec, libffi, zlib, OpenSSL 3 (Apache-2.0), and the smaller pieces it lists. All three systems | 3.13.17, pinned in `executables.yml` since week 9 (P5) | PSF-2.0, plus each piece's own licence | CPython's `Doc/license.rst` at tag `v3.13.17`, fetched 2026-12-26 (one file per version, so that a new Python pin fails until its text is fetched), `https://github.com/python/cpython` |
| `libaec-1.1.4-LICENSE.txt` | libaec and libsz, HDF5's szip filter, in h5py's Linux wheel (`h5py.libs/libaec-*.so.0.1.4`, `libsz-*.so.2.0.1`). h5py's wheel doesn't include this text | 1.1.4 (path `libaec-v1.1.4` in the library) | BSD-2-Clause | `LICENSE.txt` at tag `v1.1.4`, `https://github.com/MathisRosenhauer/libaec` (the project's GitHub mirror; the main repository is `gitlab.dkrz.de/k202009/libaec`) |
| `bzip2-1.0.8-LICENSE.txt` | libbzip2, for Python's `bz2` module: `libbz2.so.1.0` from Ubuntu 22.04 on Linux, built into `_bz2` on Windows and macOS | 1.0.8 (Linux; read from the library) | bzip2-1.0.6 | `LICENSE` at tag `bzip2-1.0.8`, `https://sourceware.org/git/bzip2.git` |
| `xz-5.2.5-COPYING.txt` | liblzma, for Python's `lzma` module: `liblzma.so.5` from Ubuntu 22.04 on Linux, built into `_lzma` on Windows and macOS | 5.2.5 (Linux; read from the library) | public domain (xz 5.2.5's liblzma; later releases use 0BSD) | `COPYING` at tag `v5.2.5`, `https://github.com/tukaani-project/xz` |
| `gcc-COPYING3.txt`, `gcc-COPYING.RUNTIME.txt` | The GCC runtime: `libstdc++.so.6` and `libgcc_s.so.1` from Ubuntu 22.04 (Linux). The same texts cover libgfortran, which numpy's and SciPy's licence files describe | GCC 12 (`GLIBCXX_3.4.30`) | GPL-3.0-or-later WITH GCC-exception-3.1 | `COPYING3` and `COPYING.RUNTIME` at `releases/gcc-12.1.0`, `https://github.com/gcc-mirror/gcc` |
| `gcc-COPYING.LIB.txt` | The full LGPL 2.1 text, for libquadmath in SciPy's Linux wheel (`scipy.libs/libquadmath-*.so`). SciPy's licence file names the licence but doesn't include its text | from SciPy's wheel | LGPL-2.1-or-later | `COPYING.LIB` at `releases/gcc-12.1.0`, `https://github.com/gcc-mirror/gcc` |

**No text kept here:** the Microsoft Visual C++ runtime (`VCRUNTIME140.dll`, `VCRUNTIME140_1.dll`, and `msvcp140` from numpy's Windows wheel) and the Universal C Runtime (`ucrtbase.dll`, 43 `api-ms-win-*.dll`). These are under Microsoft's terms for redistributable code, not an open-source licence. P5 must check what those terms ask for. The gather script writes a note in their place.

**When a pin changes** (Python, or the Linux runner's Ubuntu release), list the new executable (`../../docs/executable-licences.md`, "How this was found") and fetch the texts again if a version above changed.

*Corrected 2026-12-25 by Claude (Opus 5.5, `claude-opus-5-5`) as C (week-8 records): setup-python gave the Windows and macOS builds Python 3.12.10, its newest 3.12 binary there, and only Linux 3.12.16. So the 3.12.10 text is kept too.*

*Updated 2026-12-26 by Claude (Opus 5.5, `claude-opus-5-5`) as C (week 9, P5): the executables carry Python 3.13.17 on all three systems, so its text replaces the two 3.12 texts (3.12.16 and 3.12.10, in git history). The other rows still give run #30's versions; the 3.13 build's libraries are listed again in `docs/executable-licences.md`.*
