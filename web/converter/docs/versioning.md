# Converter versions

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as C. **Date:** 2026-12-23 (week 5, P1).
- **Scope:** the version of `sse-convert`, the program. The bundle format has its own number (`format_version`, `web/schema/BUNDLE_FORMAT.md` §10), which changes only when the files change.

## The scheme

- **One version, written once:** `__version__` in `src/sse_convert/__init__.py`. `pyproject.toml` reads it from there (`[tool.setuptools.dynamic]`).
- **Raised by hand** in every pull request that changes what users install: anything under `src/`, or `pyproject.toml`'s `dependencies` or `requires-python`. Tests, docs and tool settings don't count. CI checks this on every pull request (`web/tools/check_converter_version.py`, in the Linux converter job). The check fails a change that doesn't raise the version, and says why.
- **Which number:** `MAJOR.MINOR.PATCH`.
  - PATCH: a fix, or a change that users only notice in its messages.
  - MINOR: a new option or command, a new field in the bundle, or a changed default.
  - MAJOR stays 0 until Release 1. P5 makes the first release `1.0.0`.
- **The commit** says which build wrote something when two builds have the same version. It appears in `sse-convert --version` (for example `sse-convert 0.2.0 (commit ff1792da3dd5; Python 3.13.17 on Linux)`) and in a bundle's `manifest.json`, as `converter.commit`. It is found, in this order:
  1. In an executable, from the build: the Actions job writes it into `sse_convert/_build.py` before PyInstaller runs.
  2. From pip's record of a `git+https://…` install (PEP 610 `direct_url.json`).
  3. In a developer's editable install, from git. It is marked "with uncommitted changes" (`converter.uncommitted_changes: true`) when tracked files under `web/converter/` differ from the commit.

  Otherwise it says "commit unknown". That happens after `pipx install .` from a folder: pip records only the folder, which may have changed since.

## Why this scheme

- **The problem (week 4):** pip, and so pipx, reinstall only when the version changes. With `0.1.0` unchanged, `pipx install --force .` kept the old code. On 2026-12-23 C checked the git case with pip 26.3.1: a package installed from commit 1 of a git repository, then `pip install --upgrade` from commit 2, kept commit 1's code because both had version 1.0.0. So `pipx upgrade` has the same problem. The version has to change whenever the installed code changes.
- **Why not `setuptools-scm`** (a version from git tags and the commit count; MIT licence, so it would pass the licence report):
  - The repository has no tags. Without a tag, setuptools-scm's versions are `0.1.devN`, which sort *below* the `0.1.0` already installed, so `pipx upgrade` would refuse to "downgrade". It would work only after a first tag such as `sse-convert-v0.1.0`, plus a `tag_regex`, so that tags the upstream MATLAB project might add are not read as converter versions.
  - It needs the git history at build time. CI's checkouts are shallow (one commit), and a GitHub "Download ZIP" has no history at all. Both would need extra settings (`fetch-depth: 0`, `fallback_version`).
  - Every commit, including docs-only ones, would make a new version.
- **What the hand scheme costs:** remembering to raise the number, which CI now checks. Two pull requests open at once may both raise `0.2.0` to `0.2.1`. The second then has a conflict in `__init__.py` and raises it again. With one half-time converter developer, that's rare.
- **The commit comes free:** pip already records it for git installs, the executable build knows it, and developers have git. Nothing at build time needs a plugin.

## Upgrading (for the guide)

- `pipx upgrade sse-convert` installs a newer version. It does nothing when the version is unchanged, which the CI check now prevents for released code.
- `pipx reinstall sse-convert` rebuilds from the same source whatever the version, for example to pick up a fix on `master` before its version was raised.
- `sse-convert --version` shows what is installed. Quote the whole line in a bug report.

## History

| Version | Date | What changed for users |
|---|---|---|
| 0.1.0 | 2026-12-21 | First version (C1-C3, F6) |
| 0.2.0 | 2026-12-23 | Raised for the first time. Everything since 0.1.0: `--groups-mat`, plain one-line messages for user mistakes, the Python cap below 3.15, and the commit in `--version` and in the manifest |
