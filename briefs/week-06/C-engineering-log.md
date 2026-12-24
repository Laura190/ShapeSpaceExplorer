# Week 6 engineering log: C, data / Python developer

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as C. **Started:** 2026-12-24.
- **Brief:** `briefs/week-06/C-data-developer.md`. Worktree `.claude/worktrees/c-data`.

## 2026-12-24

### Start
- `master` at `1c3f946` (#94, the week-6 briefs, merged this morning; the brief says `e4ef6ed` or later). Disk 3.1 GB free.
- Git can't write in this worktree from inside the session's sandbox (`.git/worktrees/c-data` is read-only there), so fetches, branch changes and commits run outside it.

### Task 1: converter guide pages, first draft (P3) — branch `c13-guide-pages`
- **Pages:** a new "Web Viewer Converter" section in `docs/`, beside the MATLAB pages, after "Shape Space Dynamic" (`nav_order: 11`). Four pages, flat files with permalinks like the existing ones, using just-the-docs' parent/child navigation:
  - `docs/converter.markdown` (`/converter/`): what the converter does, what you need, the steps;
  - `docs/converter_install.markdown` (`/converter/install/`): which way to install (download, or pipx), the download per system, SmartScreen and Gatekeeper, upgrading and removing;
  - `docs/converter_convert.markdown` (`/converter/convert/`): the one command with `--groups-mat`, what each part means, groups, what a successful run prints and how long it takes, `check`, opening the bundle;
  - `docs/converter_problems.markdown` (`/converter/problems/`): each message, what to do, and what to send when reporting a problem (the whole `--version` line, the command, all the output).
- The download is marked temporary: until P5, the project owner sends a workflow artifact. Windows steps I haven't seen are marked "to be confirmed with screenshots in week 9". macOS steps are marked "to be confirmed on a Mac".
- `ci.yml`'s docs job now also checks that the four converter pages are built.
- **Not built locally.** The machine has Ruby 3.0 and no Jekyll; CI uses Ruby 3.3 and `github-pages` 233. Installing those would take disk I'd rather keep (3.1 GB free), and the docs CI job builds every PR. So the pages' first build is on the PR.
- **Every Linux command on the pages, run once as written** (Linux, 2026-12-24). So that `~` in the commands meant what it says without touching my real home folder, I set `HOME` to a scratch folder holding `~/Documents/Experiment1` (links to Experiment 1's `.mat` files) and `~/Downloads`:
  - Experiment 1 has no `groups.mat` in the example data, so I used the client's own `groups.mat` (received 2026-12-23, `sse_example_data/golden/slicer_exp1_5x5_received_2026-12-23/`). It reads as siKif1C and siControl, as expected.
  - Download: the zip of `sse-convert-Linux-X64`, fetched through the API as a browser gets it (run 51453867719, the newest build that has not expired; commit `33d426fe0dde`, version 0.2.0). Then `unzip sse-convert-Linux-X64.zip`, `tar -xzf sse-convert.tar.gz` and `./sse-convert --version`: all as written. **A workflow artifact always downloads as a zip**, around the `.exe` or `.tar.gz`. The outline hadn't said so; the pages and the outline do now.
  - Conversion, the page's macOS/Linux command exactly: **79 s** with the executable (77 s inside the converter); the bundle is 54.3 MB, and `./sse-convert check ~/Documents/Experiment1-bundle` prints "passes every check". The same command a second time replaced the bundle with no message (79 s).
  - With the development install (`.venv`, Python 3.12.16), the same options take **69 s**, with a peak of 181 MB.
  - pipx (1.22.0, through `uvx`, so the system's pipx was not used; `sudo apt install pipx` is the one command on the pages I didn't run): `pipx install "git+…#subdirectory=web/converter"` (14 s the first time, without a cache), `sse-convert --version` (`0.2.0 (commit 1c3f946458ed; …)`), `pipx reinstall sse-convert` and `pipx uninstall sse-convert` all worked as written. `pipx install --python 3.13 …` failed because this machine has no Python 3.13; `--python 3.12` worked, so the option does what the page says.
  - **`pipx upgrade sse-convert` was refused here**: "cannot trust the Python interpreter at /home/camdu/.local. The mode includes g+w". That is this machine's group-writable `~/.local` again (the outline's section 6 point), here because uv's Python lives under it. The problems page's fix (`chmod g-w ~/.local …`) covers it. I didn't change my real `~/.local`. The client, on Windows, won't meet it.
  - The scratch folder hit the same pipx 1.22 check first ("Cannot save pipx metadata … chmod g-w,o-w …"), because the session's umask is 002. That is the same refusal the outline already describes.
  - **Every message on the problems page was produced once**: no such folder, a file in place of the folder, a folder with none of the files, one with a file missing, no `groups.mat`, `--groups-mat` before the folders, the four required options missing, a bad dataset id, an unquoted title, overlapping groups (`--groups-mat` plus `--group extra=3`), a stack above the largest (`--group big=1-20,500`: a warning, and the conversion goes on), an output folder that isn't a bundle, and a read-only output folder. The disk-full, Ctrl-C and Windows "close any program" messages are copied from the code (`cli.py:250`, `cli.py:281`, `writer.py:396`), not produced.
- **Found while writing:** the pipx install needs **Git**, because pip fetches `git+https://`. Most Windows users don't have it. The install page says so and recommends the download. I added it to the outline's open points for P5.
- **Downloads used:** the Linux executable from this project's own Actions run (83 MB, twice: once unzipped by `gh`, once as the zip), and the converter's dependencies for pipx. All in the scratch folder, deleted afterwards.

---
*Log written by Claude (Opus 5.5, `claude-opus-5-5`), working as C.*
