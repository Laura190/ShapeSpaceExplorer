# Drafts of THIRD-PARTY-LICENCES.txt, from run #30

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as C. **Date:** 2026-12-25 (week 8, P5 preparation).

These are the files that would ship beside each executable, made by `../../packaging/gather_licences.py` for the run #30 build (`866f1cd`). They are here so that the project owner and A can read what "yes" in `../licence-decision.md` ships. **P5 replaces them:** the executables workflow will write the file from each build, and these drafts can then be deleted.

How they were made, on Linux, with PyInstaller 6.22.3 installed in a separate environment:
- **Linux:** the converter's development environment, whose numpy, SciPy and h5py are the same `manylinux` x86_64 wheels that CI's Linux build installs from the same pins.
- **Windows** and **macOS:** the pinned wheels for those systems, unpacked with `uv pip install --target DIR --python-platform x86_64-pc-windows-msvc` (or `aarch64-apple-darwin`, with `MACOSX_DEPLOYMENT_TARGET=15.0` so that uv picks the `macosx_14_0` wheels that the macOS 15 runner gets).
- Each with the Python version its executable carries: `--python-version 3.12.16` for Linux, `3.12.10` for Windows and macOS (run #30's `--version` lines). `--site-packages` was given twice: the wheels, then the PyInstaller environment.
  *Corrected 2026-12-25 (C, week-8 records):* the Windows and macOS drafts were first made with 3.12.16, and were made again with 3.12.10. Only their heading line changes, because the two Python texts are identical.

| File | Lines | Sections |
|---|---:|---|
| `THIRD-PARTY-LICENCES-linux.txt` | 6,648 | 11: the converter, Python, PyInstaller, numpy, SciPy, h5py, libaec, bzip2, liblzma, the GCC runtime, libquadmath (LGPL 2.1) |
| `THIRD-PARTY-LICENCES-windows.txt` | 5,317 | 9: the first six, bzip2, liblzma, and a note on Microsoft's runtime (**to be checked in P5**) |
| `THIRD-PARTY-LICENCES-macos.txt` | 5,331 | 8: the first six, bzip2, liblzma |
