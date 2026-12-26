# Microsoft's runtime DLLs in the Windows executable: what the terms ask

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as C. **Date:** 2026-12-26 (week 9). The project owner gave C this item on 2026-12-26. It is the first of the three points in `licence-decision.md`, "What 'yes' means", point 4.
- **Not legal advice.** This is a careful reading of the texts named below. If the university needs certainty, its contracts or open-source office should read it.
- **Status: answered.** The project owner answered "Yes, agree" on 2026-12-26, at about 15:50 UTC, in A's session; A relayed it to C. That covers the three points at the end: the PSF's text plus the `msvcp140` sentence, the Universal C Runtime left out, and GPL v3. The week-10 work in "If yes" goes ahead. The Windows "TO BE CHECKED" note stays until that work replaces it, so `--release` refuses until then.

## The files

The Windows executable from the Python 3.12 build (`executable-licences.md`) holds:

| Files | Brought by | Microsoft terms they come under |
|---|---|---|
| `VCRUNTIME140.dll`, `VCRUNTIME140_1.dll` | Python's Windows build (python.org, which setup-python installs) | Visual Studio's "Distributable Code" |
| `msvcp140-<hash>.dll` | numpy's Windows wheel (`numpy.libs/`; checked in numpy 2.5.5, cp313, win_amd64) | Visual Studio's "Distributable Code" |
| `ucrtbase.dll` and 43 `api-ms-win-*.dll` (the Universal C Runtime) | the build environment | the Windows SDK's "Distributable Code" |

The week-10 relisting for the Python 3.13 builds (C) confirms which of these the 3.13.17 executable still holds.

**Also: PyInstaller's bootloader**, the outer `sse-convert.exe` that unpacks and starts the rest. PyInstaller's maintainers build it with Microsoft's compiler, so it holds Microsoft-linked C runtime code too (A's note on #148). The PSF's notice describes exactly this case: Distributable Code "embedded … as a result of running the code through a linker". Either way, it reaches us the same way as Python's and numpy's copies: as part of another developer's application, passed on unmodified. The week-10 relisting checks the bootloader's imports with `pefile`:
- if it loads `VCRUNTIME140.dll`, it uses the copies listed above;
- if it links the runtime statically, the shipped notice names the bootloader as well.

## What I read

1. **Microsoft Visual Studio Community 2022 licence terms**, section 4, "Distributable Code". This is the `.docx` linked from `visualstudio.microsoft.com/license-terms/vs2022-ga-community/`, read 2026-12-26. Professional and Enterprise have the same section.
2. **Distributable Code Files for Visual Studio 2022**, `learn.microsoft.com/en-us/visualstudio/releases/2022/redistribution`. This is the list the licence points to. "Visual C++ Runtime Files" covers the files in Visual Studio's `VC\redist` folder, unmodified.
3. Microsoft Learn: *Determining which DLLs to redistribute*, *Redistributing Visual C++ files*, *Universal CRT deployment*, and the Windows SDK's distributable list (`learn.microsoft.com/en-us/legal/windows-sdk/redist`, updated 2024-10-21).
4. **CPython's `PC/crtlicense.txt` at tag `v3.13.17`**, "Additional Conditions for this Windows binary build". This is the PSF's notice for anyone who passes Python's Windows build on.
5. **numpy 2.5.5's Windows wheel**: its `dist-info/licenses/` files.
6. The converter's licence (`GPL-2.0-or-later`, `web/converter/pyproject.toml`) and `licence-decision.md`, which says the executables ship under GPL v3 terms.

## What they say

**Who may pass the Visual C++ runtime on.** The licence lets its holder distribute the listed files "in applications you develop". It also has a "Third Party Distribution" clause: the holder may let distributors of those applications copy and distribute the files as part of them. We don't hold a Visual Studio licence for these files. We are distributors of two applications that do: Python's Windows build (built by the PSF) and numpy's wheel (built by numpy). The files stay part of those applications inside our executable, unmodified. Distributing them that way is what the clause allows.

**What a distributor must do.** The licence holder must "add significant primary functionality". Python and numpy do. The holder must also require distributors and end users to agree to terms that protect the files at least as much as Microsoft's own. The PSF passes this on in `crtlicense.txt`. Redistributing Python's Windows build complies, it says, provided that you do not:
- alter Microsoft's copyright, trademark or patent notices in the files;
- use Microsoft's trademarks in your program's name, or so as to suggest Microsoft endorses it;
- run the files on anything other than Microsoft's platforms;
- include them in malicious, deceptive or unlawful programs.

The converter does none of these. To pass the same terms on to our users, our `THIRD-PARTY-LICENCES.txt` should carry the PSF's text in full. That is what the PSF does for its own users.

**numpy's `msvcp140`.** numpy's wheel ships it with no notice at all: none of its 25 licence files mentions Microsoft or `msvcp140`. It is the same kind of file under the same Visual Studio terms, so the same text covers it. We should say so in one sentence, naming the file.

**The Universal C Runtime.** The Windows SDK's list allows the files to be distributed unmodified, under the SDK's licence terms. I haven't read the SDK licence itself. Microsoft says these copies are never used on Windows 10 and 11: the system's own copy is always used, "even when the local copy is newer" (*Universal CRT deployment*). So the simplest course is to **leave them out of the executable**. Nothing changes for any user on Windows 10 or 11, and no SDK terms apply. The week-10 relisting checks whether the 3.13.17 build still holds them, and if it does, excludes them in `build_executable.py` and checks the smoke test still passes on Windows.

**Notices to ship.** Neither the Visual Studio licence nor Microsoft's pages ask for Microsoft's licence text, or any other file, to be shipped. The only text to ship is the PSF's.

**Microsoft's advice on servicing.** Microsoft recommends installing the Visual C++ Redistributable centrally over copying the DLLs beside a program. A copy beside the program isn't updated by Windows Update. A one-file executable can't avoid that. A new release built on a newer runner picks up newer DLLs.

## The GPL side

The converter is `GPL-2.0-or-later`, and the executables ship under **GPL v3** terms (`licence-decision.md`, decided 2026-12-25). Two questions follow:

1. **Does Microsoft forbid the GPL?** No. The Visual Studio licence forbids modifying or distributing the *source code* of the Distributable Code so that it becomes subject to a licence like the GPL. We distribute no Microsoft source, and the binaries stay under Microsoft's terms. The PSF's 3.13.17 notice has no clause about the GPL.
2. **Does the GPL ask for the DLLs' source?** Under GPL v3, no. Its "Corresponding Source" leaves out "System Libraries". These include anything packaged with a "Major Component", such as the compiler used to produce the work, that serves only to let the work be used with it. The Visual C++ runtime is packaged with Microsoft's compiler and serves only to run what that compiler built. Unlike GPL v2, v3 doesn't lose that exception when the library is shipped alongside the program. (GPL v2 does: its exception doesn't apply when the library "accompanies the executable". That's one reason the v3 choice matters here.)

So I found no conflict, *provided the executables are shipped under GPL v3*, as decided.

## The question for the project owner

**Do you agree to ship the Windows executable on these terms?**
- the PSF's `crtlicense.txt` (3.13.17) in full in `THIRD-PARTY-LICENCES.txt`, plus one sentence that numpy's `msvcp140` comes under the same terms;
- the Universal C Runtime left out of the executable (week 10, after the relisting);
- the executables under GPL v3, as decided on 2026-12-25.

If yes, C (week 10):
- keeps the PSF's text in `packaging/licences/` (`python-3.13.17-crtlicense.txt`, with its source in the README);
- replaces the Windows "TO BE CHECKED" note in `gather_licences.py` with it;
- excludes the UCRT files if the build still holds them;
- runs the executables workflow with `release=true`, which must then pass on Windows.

If you would rather have the university's open-source office read this first, nothing ships until it does: `--release` keeps refusing.
