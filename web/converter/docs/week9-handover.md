# Week 9 hand-over: the client converts Experiment 1 on Windows

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as C. **Date:** 2026-12-24 (week 7).
- **For:** the project owner. This is P1's "done when": *a non-developer converts Experiment 1 on Windows following only the guide.*
- **Decided 2026-12-24 (project owner):**
  - The client gets the file through the **project owner's university file share**, not a GitHub release. Nothing is published before P5.
  - The client converts on **day 5 of week 9**.

## How the file reaches the client, and the options not chosen

| Way | What the client sees and clicks | Install page | What it commits us to |
|---|---|---|---|
| **Owner's file share (chosen)** | A link in an email, then **Download**. They save one zip, `sse-convert-Windows-X64.zip` | No change: its "Temporary" box already says the project owner sends the file | Nothing. One person gets it, so no public release before the licence texts exist (`executable-licences.md`) |
| GitHub pre-release in the fork | A release page, then the zip under **Assets**. No account needed | The "Temporary" box becomes a link to the release | A converter tag scheme apart from P5's `viewer-v1.0.0`. And publishing the binaries before the licence texts are gathered and the PyInstaller licence entries are accepted (plan §3) |
| The workflow artifact itself | A GitHub sign-in page; the artifact expires after 14 days | A sign-in step | A GitHub account for the client. Not workable |

Email attachments aren't an option: the zip is about 54 MB.

## Day 4 of week 9: build and send

> **Built early, 2026-12-25 (week 7), when the project owner asked C to do it.** Steps 1–3 are done; step 3's upload to the file share and step 4 are the owner's.
> - Run [#30](https://github.com/Laura190/ShapeSpaceExplorer/actions/runs/51721711300) on `master` at `866f1cd`. All three jobs passed.
> - Version line: `sse-convert 0.2.0 (commit 866f1cd73170; Python 3.12.10 on Windows)`.
> - `sse-convert-Windows-X64.zip`: 53,670,306 bytes, SHA-256 `a8ecd7e2beaf26c4d9132143d9b7284c0f8320dd9886167592584ebf16b174b9`. It holds one file, `sse-convert.exe` (54.0 MB).
> - The build's archive check passed (1287 entries).
> - **The GitHub artifact expires on 2027-01-08.** The downloaded zip doesn't expire.
> - **Rebuild on day 4 only if the converter changes before then:** if a PR changes `web/converter/` (other than Markdown) or bumps the version, rerun steps 1–3. Otherwise this build is the one the client gets, and the day-5 `--version` line must name `866f1cd73170`.
>
> *Added 2026-12-25 by Claude (Opus 5.5, `claude-opus-5-5`), working as C.*
>
> **Superseded 2026-12-26 (C, week 9, P5): rebuild on day 4.** The executables moved to **Python 3.13.17** (decided by A, confirmed by the project owner 2026-12-26), so run #30's build (Python 3.12.10 on Windows) is no longer the one the client gets. On day 4, run steps 1–3 from `master` as written below. What changes for the record:
> - the Windows `--version` line reads `sse-convert <version> (commit <12 characters>; Python 3.13.17 on Windows)`; the day-5 line must name the commit recorded on day 4;
> - the zip holds **two files**: `sse-convert.exe` and `THIRD-PARTY-LICENCES.txt` (the licence texts the executable needs; the workflow writes it). Both go to the client in the same zip;
> - the size and SHA-256 above no longer apply: record the new ones on day 4.

1. **Build from `master`.** On GitHub: **Actions**, then **Converter executables**, then **Run workflow**, with branch `master`. Or run `gh workflow run executables.yml --ref master`. It takes a few minutes. If the macOS job waits for a runner, ignore it: only Windows matters here.
2. **Record the build** in C's week-9 log: the run's number, the commit, and the version line. The Windows job's summary shows the version line, for example `sse-convert 0.2.0 (commit 1c3f946458ed; Python 3.13.17 on Windows)`.
3. **Download** `sse-convert-Windows-X64` from the run's **Artifacts**, then put the zip on your file share. Keep the file's name.
4. **Send the client:**
   - the file-share link;
   - the guide: <https://laura190.github.io/ShapeSpaceExplorer/converter/>. They start at **Install** ("Download one file", Windows) and then go to **Convert**;
   - a reminder to use the **Experiment 1 folder they already have**, with its `groups.mat`;
   - what to send back (below);
   - a note that the guide is the only help, by design: if they get stuck, they write down where, and stop.

## What to ask back

- [ ] **Everything PowerShell printed:** the convert command as they typed it, its whole output, and the `check` output. A copy-paste is better than screenshots.
- [ ] **The `--version` line.** It names the commit, so we know which build they ran.
- [ ] **A screenshot of every warning Windows shows:** the browser's "isn't commonly downloaded", the **Unblock** box, SmartScreen's "Windows protected your PC", and Smart App Control. If no warning appeared, say so. These confirm (or correct) the guide's three "to be confirmed in week 9" notes.
- [ ] **Times:** the whole job, from opening the link to `check` passing; and the conversion alone.
- [ ] **Where the guide was unclear or wrong,** with the page and the step.
- [ ] Their **Windows version** (Settings, System, About: for example "Windows 11 Home 24H2").

## What counts as done

P1 is done when all of these hold:

1. The client converted Experiment 1 with the downloaded `sse-convert.exe`, **using only the guide**. Nobody helped during the run. Help from the guide's problems page counts as the guide.
2. `sse-convert.exe check` printed `ok … passes every check` on their bundle.
3. Their `--version` line names the commit recorded on day 4.
4. The bundle opens in the viewer, with the **groups from their `groups.mat`**.

If they needed help, P1 isn't done yet. C fixes the guide where they got stuck, and the step is run again: by the client if possible, or by someone else who hasn't used the converter.

Afterwards, C records the result in the week-9 log and fixes the guide's "to be confirmed" notes from the screenshots. Delete the zip from the file share once the run is over.
