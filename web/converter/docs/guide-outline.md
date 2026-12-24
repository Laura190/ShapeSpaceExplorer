# Converter guide: outline (first rough draft, for P3)

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as C. **Date:** 2026-12-23 (week 4, P1 groundwork).
- **Status:** headings and notes only. P3 writes the guide; P1's packaging may change the install steps. *Updated 2026-12-24 (C, week 6):* the first draft of the pages is in `docs/converter*.markdown` (the "Web Viewer Converter" section of the docs site), covering sections 1-6. Section 7 (the reference) is left for P3 in weeks 10-11.
- **Reader:** a biologist who has run ShapeSpaceExplorer in MATLAB and wants to see their results in the web viewer. They may not use a terminal. Every step names the screen or command, and what they should see. *Updated 2026-12-23 (C, week 5):* the first reader is the client, who converts Experiment 1 in week 9 (P1's "done when"; project owner).

## 1. What the converter does, in one paragraph
- MATLAB results folder in, viewer bundle folder out. Nothing is uploaded: the viewer opens the bundle from the user's own disk.
- The `.mat` files are not changed. Converting again replaces the bundle safely: the old one stays until the new one is complete.

## 2. Before you start
- **Python 3.12, 3.13 or 3.14.** Not 3.15 yet: h5py has no 3.15 wheels, and pip will say "requires a different Python" (CI gap 5). The guide says how to check the version, and how to get 3.12 with uv (`web/README.md` step 3) without touching the system Python.
- **pipx.** How to get it on Windows (`py -m pip install --user pipx`, then `pipx ensurepath`), macOS (`brew install pipx`) and Linux (the package manager).
- **Disk space.** About the size of the bundle, and twice that while a bundle is being replaced. P1 adds figures from C4's size report: Experiment 1 and Experiment 3.
- **The analysis folder.** The one where MATLAB saved `CellShapeData_slim.mat`, `BigCellDataStruct.mat`, `Bigcellarrayandindex.mat` and `Morphframe.mat`. `CellShapeData_med.mat` and `groups.mat` are optional.

## 3. Install
- One command: `pipx install "git+https://github.com/Laura190/ShapeSpaceExplorer#subdirectory=web/converter"` (about 15 s on the development machine; P1 may change this to a release). Then `sse-convert --version`.
- **Update:** `pipx upgrade sse-convert`. Then `sse-convert --version` shows the new version. *Updated 2026-12-23 (C, week 5, P1 versioning):* every change to the converter now raises its version, and CI checks this, so `pipx upgrade` always finds a change (`docs/versioning.md`). If a developer asks you to try a fix that has not been given a new version yet, use `pipx reinstall sse-convert`, which rebuilds whatever the version.
- **Uninstall:** `pipx uninstall sse-convert`.
- Screenshot or text of a good install on each system (P1: Windows first, since P1's "done when" is a non-developer on Windows).

## 3b. Or download the converter as one file (no Python needed)
*Added 2026-12-23 (C, week 5, P1).* Actions builds `sse-convert` as one executable file for Windows, macOS (Apple silicon) and Linux. Until P5 makes releases, it is a workflow artifact on GitHub, which needs a GitHub login to download. P5 replaces this with a release page.
- **Size and speed** (C's week-5 log has the figures for each system, from Actions' runners): Windows 65 MB, macOS 40 MB, Linux 84 MB. *Updated 2026-12-24 (C, week 6, #101):* now Windows 57 MB, macOS 33 MB, Linux 75 MB, with unused packages left out; first starts 2.7 s, 0.8 s and 1.1 s on Actions' runners. The file unpacks itself into a temporary folder on every start. So each command waits a moment before it prints anything: about 3 s on Windows, under 1 s on macOS and about 1.5 s on Linux. Tell the client this, so a pause doesn't look like a hang. Converting Experiment 1 took 76 s on the development machine, against 69 s with the pipx install.
- **Which file:** `sse-convert.exe` on Windows; `sse-convert.tar.gz` on macOS and Linux. Unpack it (double-click on macOS, `tar -xzf` on Linux) and it stays executable. *Updated 2026-12-24 (C, week 6):* a workflow artifact always downloads as a zip (`sse-convert-Windows-X64.zip`, `sse-convert-macOS-ARM64.zip`, `sse-convert-Linux-X64.zip`) holding that file, so there is one more unpacking step until P5's release page.
- **Run it from a terminal:** `.\sse-convert.exe --version` (PowerShell), `./sse-convert --version` (macOS, Linux). Double-clicking opens a window that closes at once, because the converter needs arguments. The P1 open point on a double-click launcher still applies.
- **Linux:** needs glibc 2.35 or later (Ubuntu 22.04, Debian 12, Fedora 36, or newer), because the file is built on Ubuntu 22.04.
- **Windows warning (unsigned):** *expected; to be confirmed with screenshots on a real Windows machine (P1's "done when").* The browser may warn that the file "isn't commonly downloaded": choose **Keep**. Started from Explorer, SmartScreen shows "Windows protected your PC": click **More info**, then **Run anyway**. Or, before the first run: right-click the file, then **Properties**, tick **Unblock**, then **OK**. Run from a terminal, it usually starts without the SmartScreen dialog. With Smart App Control on (some new Windows 11 installs), an unsigned program may be blocked with no way past it: use the pipx install instead. Signing is out of scope for Release 1 unless the project owner decides otherwise.
- **macOS warning (unsigned, not notarised):** *expected; to be confirmed on the client's Mac.* The first run says Apple could not verify "sse-convert" is free of malware. Click **Done**, not Move to Trash. Then open **System Settings → Privacy & Security**, scroll to "sse-convert was blocked", click **Open Anyway** and confirm with your password. On the next run, click **Open**. In Terminal, `xattr -d com.apple.quarantine sse-convert` instead does the same in one step. macOS 15 no longer offers the older Control-click → Open way.

## 4. Convert your results
- The command, built up one option at a time:
  - the folders (input, then output);
  - the dataset's id, revision, title and licence (what each is for, with Experiment 1 as the example);
  - calibration, never guessed: pixel size, frame interval, image size;
  - groups (next section).
- What the output looks like while it runs (INFO lines, timings), and how long it takes. Experiment 3 took 3 min 51 s in C4; give a range for a laptop.
- `sse-convert check BUNDLE` afterwards: what "passes every check" means.
- Opening the bundle in the viewer: link to the viewer guide.

## 5. Groups
- **From MATLAB:** `--groups-mat` reads `groups.mat` from the analysis folder, as MATLAB's group set-up (`Run_GroupSetup`) saved it. Or give `--groups-mat=FILE` for another file. Put it after the two folders, or use the `=` form.
- Group order and colours follow the file, as in MATLAB.
- **By hand:** `--group NAME=RANGES`, repeatable, for example `--group siKif1C=1-45 --group siControl=46-88`.
- Messages explained:
  - an empty group, a repeated name and overlapping groups stop the conversion;
  - "stacks … have no shapes in this folder" is normal (Experiment 1 has 10 such stack numbers);
  - "above this folder's largest stack" is likely a typo, or a `groups.mat` from another folder;
  - the multi-folder set-up warning.

## 6. When something goes wrong
One line per message, what it means, what to do. Each message is a single line, with no traceback:
- "no such folder", "is a file, not an analysis folder", "is missing Morphframe.mat", "is not a ShapeSpaceExplorer analysis folder": the wrong folder was given. Show how to copy a folder's path on each system (Explorer's address bar, Finder's Option-Command-C).
- "permission denied (…out.tmp)": choose an output folder you can write to (not `Program Files`, not a read-only share).
- "the disk is full": the unfinished bundle was removed; free space or write elsewhere.
- "close any program using it" (Windows): a file of the old bundle is open, for example in the viewer or Explorer's preview. Close it and run again; the old bundle is kept.
- Ctrl-C prints "Stopped." and removes the unfinished bundle.
- **pipx refuses to install ("Cannot save pipx metadata … another account can change …").** pipx 1.22 refuses a folder that other accounts could write to. On Linux with a `umask` of 002, `~/.local` is group-writable. pipx then refuses when it cannot prove the group is yours alone, as on machines that get their accounts from a university directory (`sss` in `/etc/nsswitch.conf`; seen on the development machine, 2026-12-23). Fix: `chmod g-w ~/.local ~/.local/bin`, then install again.
- Anything else, especially a traceback, is a bug. How to report it: the command, the full output, and the whole line `sse-convert --version` prints (version, commit, Python and system).

## 7. Reference
- Every option of `convert`, `check`, `inspect` and `model`, from `--help` (generate it, so that it cannot drift).
- What goes into the bundle and what is left out (`skipped_fields`), with a link to `web/schema/BUNDLE_FORMAT.md`.
- Privacy: the bundle holds the dataset's own data and the options given. Only the file name of `groups.mat` is recorded, not its path.

## Open points for P1 and P3
- *Added 2026-12-24 (C, week 6):* the pipx install fetches with `git+https://`, so pip needs **Git** installed. Most Windows users don't have it. For P5: a release could offer a wheel or an archive URL that pipx installs without Git (the commit in `--version` must still be recorded; `docs/versioning.md`).
- Release or git install? Probably both: the executable for most users, pipx for those who have Python (versioning is settled in `docs/versioning.md`; the executables are built from week 5).
- Intel Macs: the executable is built for Apple silicon only. Ask whether any user has an Intel Mac. If one does, add an Intel runner, or point them to pipx. *Answered 2026-12-24 (project owner, asked by A):* Release 1 has no Intel macOS executable; Intel Mac users install with pipx. The install page says so.
- Windows `py` launcher versus `python`, and the PATH after `pipx ensurepath` (a new terminal is needed).
- Whether a simple launcher (a double-click script) is worth it for users who never open a terminal.
- Screenshots: from a real Windows run (P1's "done when"), not from CI.
