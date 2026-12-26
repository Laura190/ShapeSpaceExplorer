---
layout: default
title: Install the converter
parent: Web Viewer Converter
permalink: /converter/install/
nav_order: 1
---

# Install the converter
{: .no_toc }

There are two ways to get the converter. Both give the same program, `sse-convert`.

| | Download one file | Install with pipx |
|---|---|---|
| **For** | everyone; **use this one if you are not sure** | people who already use Python |
| **Needs** | nothing else | Python 3.12, 3.13 or 3.14, pipx and Git |
| **Upgrade** | download the new file | one command |
| **Systems** | Windows; macOS on Apple silicon (M1 or later); Linux | any, including Intel Macs |

1. TOC
{:toc}

## Download one file

> **Temporary: there is no download page yet.** Until the first release, the converter is built
> by GitHub Actions as a "workflow artifact", which only a GitHub account with access can
> download. For the week-9 test, the project owner sends you the file. A release page will
> replace this step.

You receive a zip file. Pick the one for your system:

| System | Zip file | Inside it | Size |
|---|---|---|---|
| Windows | `sse-convert-Windows-X64.zip` | `sse-convert.exe` | 54 MB |
| macOS (Apple silicon) | `sse-convert-macOS-ARM64.zip` | `sse-convert.tar.gz`, which holds `sse-convert` | 31 MB |
| Linux | `sse-convert-Linux-X64.zip` | `sse-convert.tar.gz`, which holds `sse-convert` | 72 MB |

Each zip also holds `THIRD-PARTY-LICENCES.txt`: the licences of the software the converter is built from (Python, NumPy, SciPy, h5py and others). You don't need it to run the converter, but keep it with the program if you pass the program on.

On an **Intel Mac** (bought before 2021; Apple menu → About This Mac shows "Intel"), the download
doesn't run yet: use [pipx](#install-with-pipx) instead. On **Linux**, the file needs glibc 2.35
or later: Ubuntu 22.04, Debian 12, Fedora 36, or newer.

### Windows

1. Save the zip file, for example in your **Downloads** folder.
2. *Expected; to be confirmed with screenshots on Windows:* Windows marks downloaded files, and
   passes the mark on to what you extract from them. So first, in File Explorer, right-click the
   zip file, choose **Properties**, tick **Unblock** at the bottom of the **General** tab, then
   click **OK**. If there is no **Unblock** box, the file is not marked, and you can go on.
3. Right-click the zip file, choose **Extract All…**, then **Extract**. A new folder opens,
   holding `sse-convert.exe`. (If you extracted before unblocking, open **Properties** of
   `sse-convert.exe` and tick **Unblock** there instead.)
4. Open **PowerShell**: click Start, type `PowerShell`, and open **Windows PowerShell** (or
   **Terminal**).
5. Go to the folder that holds `sse-convert.exe`. Type `cd` and a space, drag the folder from
   File Explorer into the PowerShell window, and press Enter. (*To be confirmed on
   Windows:* dragging pastes the folder's path.)
6. Check that the program runs:

   ```powershell
   .\sse-convert.exe --version
   ```

   **Nothing appears for about 3 seconds.** That is normal: each time it starts, the program
   unpacks itself into a temporary folder, and Windows checks what it unpacks. Then it prints one
   line, like this:

   ```text
   sse-convert 0.2.0 (commit 1c3f946458ed; Python 3.13.17 on Windows)
   ```

Double-clicking `sse-convert.exe` opens a window that closes at once. That is expected: the
converter needs a command, so always start it from PowerShell.

**If Windows blocks the program** (*expected; to be confirmed with screenshots on Windows*):
- The browser may say the file "isn't commonly downloaded". Choose **Keep** (in Edge: **…**, then
  **Keep**, then **Keep anyway**).
- If you start it from File Explorer, **Windows protected your PC** (SmartScreen) may appear.
  Click **More info**, then **Run anyway**. Started from PowerShell, it usually runs without this.
- On some new Windows 11 computers, **Smart App Control** blocks programs that are not signed,
  with no way past it. The converter is not signed yet, so use [pipx](#install-with-pipx)
  instead.

### macOS (Apple silicon)

1. Save the zip file, for example in your **Downloads** folder. Double-click it if your browser
   hasn't unpacked it already, then double-click `sse-convert.tar.gz`. You now have a file
   called `sse-convert`.
2. Open **Terminal** (Applications → Utilities → Terminal).
3. Go to the folder that holds `sse-convert`. Type `cd` and a space, drag the folder from Finder
   into the Terminal window, and press Return.
4. macOS blocks programs from unknown developers until you allow them (*expected; to be
   confirmed on a Mac*). The quickest way is this command, which removes the "downloaded" mark
   from this one file:

   ```bash
   xattr -d com.apple.quarantine sse-convert
   ```

   If it says `No such xattr: com.apple.quarantine`, the file is not marked (for example, you
   downloaded it with `curl`), and you can go on.

   Or, without it (*expected; to be confirmed on a Mac*): run the next step, and when macOS says it could not verify "sse-convert",
   click **Done** (not Move to Trash). Then open **System Settings → Privacy & Security**,
   scroll down to "sse-convert was blocked", click **Open Anyway**, and confirm with your
   password. Run the step again and click **Open**.
5. Check that the program runs:

   ```bash
   ./sse-convert --version
   ```

   It prints one line, like `sse-convert 0.2.0 (commit 1c3f946458ed; Python 3.13.17 on Darwin)`,
   after a pause of under a second.

### Linux

In a terminal, in the folder where you saved the zip file:

```bash
unzip sse-convert-Linux-X64.zip
tar -xzf sse-convert.tar.gz
./sse-convert --version
```

It prints one line, like `sse-convert 0.2.0 (commit 1c3f946458ed; Python 3.13.17 on Linux)`,
after a pause of about 1.5 seconds. You may move `sse-convert` to a folder on your `PATH`, such
as `~/.local/bin`, and then run it as `sse-convert` from anywhere.

### Upgrade or remove the download

- **Upgrade:** download the new zip file and unpack it in the same way. On Windows, **Extract
  All** makes a new folder named after the zip, so it doesn't replace the old
  `sse-convert.exe` by itself: use the new folder, and delete the old one. On macOS and Linux,
  unpack it in the same folder, replacing the old `sse-convert`. Then run `--version` again: it
  shows the new version.
- **Remove:** delete the file. The converter leaves nothing else behind.

## Install with pipx

pipx installs a Python program in a place of its own, so it doesn't change the Python you use
for other work. This way needs:

- **Python 3.12, 3.13 or 3.14.** Not 3.15 yet: a library the converter uses has no version for
  it, and pip stops with "requires a different Python". To check which Python you have, run
  `py --version` on Windows, or `python3 --version` on macOS and Linux. Ubuntu 22.04 and
  Debian 12 come with an older Python (3.10 and 3.11): there, use the
  [download](#download-one-file) instead, which needs no Python.
- **Git**, because pipx fetches the converter from GitHub. Check with `git --version`. On
  Windows, get it from [git-scm.com](https://git-scm.com/download/win); on macOS, the first
  `git` command offers to install it.

### Get pipx

On **Windows**, in PowerShell:

```powershell
py -m pip install --user pipx
py -m pipx ensurepath
```

On **macOS**, with [Homebrew](https://brew.sh): `brew install pipx`, then `pipx ensurepath`.
On **Linux**, from your package manager (`sudo apt install pipx` on Ubuntu and Debian), then
`pipx ensurepath`.

Then **close the terminal and open a new one**, so that it finds the programs pipx installs.
On Windows, if `pipx` is still not found, type `py -m pipx` wherever these pages say `pipx`: it
works without changing `PATH`. If `sse-convert` is then not found either, `py -m pipx list` shows
the folder it is in, on the line starting `apps are exposed on your $PATH at`.

### Install the converter

```bash
pipx install "git+https://github.com/Laura190/ShapeSpaceExplorer#subdirectory=web/converter"
sse-convert --version
```

The install takes about 15 seconds. The second command prints one line, like
`sse-convert 0.2.0 (commit 1c3f946458ed; Python 3.13.17 on Linux)`. In the commands on the
next page, type `sse-convert` where they say `.\sse-convert.exe` or `./sse-convert`.

A recent pipx picks a Python the converter accepts by itself, even when your newest Python is
too new: it says `This package needs Python <3.15,>=3.12, so pipx used …`. If an older pipx
picked a Python that is too new, name one: for example
`pipx install --python 3.13 "git+https://github.com/Laura190/ShapeSpaceExplorer#subdirectory=web/converter"`.

### Upgrade or remove the pipx install

```bash
pipx upgrade sse-convert
```

Every change to the converter raises its version, so `pipx upgrade` always finds a new one when
there is one. If a developer asks you to try a fix that has no new version yet, use
`pipx reinstall sse-convert` instead. To remove the converter: `pipx uninstall sse-convert`.

---

*Written by Claude (Opus 5.5, `claude-opus-5-5`), working as developer C, 2026-12-24: first
draft of the converter pages (plan ticket P3), from the guide outline in
`web/converter/docs/guide-outline.md`.*

*Revised 2026-12-24 by Claude (Opus 5.5, `claude-opus-5-5`) as C, after A's review of the
guide on master: unblock the zip before extracting; `No such xattr`; upgrading on Windows;
`py -m pipx`.*

*Updated 2026-12-26 by Claude (Opus 5.5, `claude-opus-5-5`) as C (week 9, P3): the commands confirmed on GitHub's Windows, macOS and Linux runners lose their "to be confirmed" notes; what only a person sees keeps them. Ubuntu 22.04 and Debian 12 need the download; a recent pipx picks a suitable Python itself.*

*Updated 2026-12-26 by Claude (Opus 5.5, `claude-opus-5-5`) as C (week 9, P5): the executables carry Python 3.13.17, and each zip holds `THIRD-PARTY-LICENCES.txt`.*
