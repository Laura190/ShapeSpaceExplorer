"""Run the converter guide's commands as written, on the system it runs on (P3, week 9).

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-26 (week 9).

The converter pages (``docs/converter_install.markdown`` and ``docs/converter_convert.markdown``)
give every command a user types. This script reads those commands **from the Markdown**, so a
change to the guide that breaks a command fails CI, and runs them in the shell the guide names:
Windows PowerShell (``powershell.exe``) on Windows, zsh (Terminal's shell) on macOS, bash on
Linux. Two routes, one per call:

``exe``
    The "Download one file" route, on the artifact that ``executables.yml`` built. The artifact
    is zipped again under the name the guide's table gives, unpacked as the guide says (with the
    scripted equivalent of **Extract All** or a double-click), then the guide's ``--version``,
    ``convert`` and ``check`` commands run.
``pipx``
    The "Install with pipx" route: get pipx, open a "new terminal" (a shell that reads the
    user's start-up files, or on Windows the ``PATH`` saved in the registry), ``pipx install``
    from the git URL, then the same ``convert`` and ``check`` with ``sse-convert``, then
    ``pipx upgrade`` and ``pipx uninstall``. The URL is pinned to the commit under test
    (``…ShapeSpaceExplorer@SHA#subdirectory=…``), so a pull request installs its own code.

What is changed in the commands, and nothing else: the guide's example folders become real
ones, a synthetic analysis folder (``tests/make_synthetic_folder.py``) and a bundle folder,
**both with a space in their path**. On macOS and Linux the guide's example paths are not
quoted, so the new ones are put in quotes, as the guide says to do for a path with a space.
The person-only steps (dragging a folder into the terminal, the browser's and the system's
warnings) are not run; on Windows and macOS the "downloaded" mark is added to the file and the
result is reported, without failing.

Usage, from ``web/converter`` with the development environment::

    python packaging/guide_check.py exe ARTIFACT_DIR --commit SHA [--summary FILE]
    python packaging/guide_check.py pipx --commit SHA [--summary FILE]
    python packaging/guide_check.py list     # print the commands found, run nothing

Exit status: 0 when every check passes, 1 otherwise.
"""

from __future__ import annotations

import argparse
import os
import platform
import re
import shutil
import subprocess
import sys
import tempfile
import time
import zipfile
from dataclasses import dataclass, field
from pathlib import Path

HERE = Path(__file__).resolve().parent
CONVERTER = HERE.parent
DOCS = CONVERTER.parent.parent / "docs"
INSTALL = DOCS / "converter_install.markdown"
CONVERT = DOCS / "converter_convert.markdown"

#: The guide's example folders, as the commands write them.
WIN_ANALYSIS = r"C:\Users\you\Documents\Experiment1"
WIN_BUNDLE = r"C:\Users\you\SSE\Experiment1-bundle"
POSIX_ANALYSIS = "~/Documents/Experiment1"
POSIX_BUNDLE = "~/SSE/Experiment1-bundle"
#: The git URL the guide installs from, and where the commit goes in it.
GIT_URL = "git+https://github.com/Laura190/ShapeSpaceExplorer#subdirectory=web/converter"

#: ``platform.system()`` to the guide's names: the install page's section, the word the
#: ``--version`` line ends with, and the artifact's system name.
SYSTEMS = {
    "Windows": ("Windows", "Windows", "Windows"),
    "Darwin": ("macOS (Apple silicon)", "Darwin", "macOS"),
    "Linux": ("Linux", "Linux", "Linux"),
}
VERSION_LINE = re.compile(
    r"^sse-convert (?P<version>\S+) \(commit (?P<commit>[0-9a-f]{12}); "
    r"Python (?P<python>\d+\.\d+\.\d+) on (?P<system>\w+)\)$"
)


# --- reading the Markdown ---------------------------------------------------------------------


@dataclass
class Section:
    """One part of a page, from a heading to the next heading of any level.

    :param title: the heading's text, without the ``#`` marks.
    :param lines: the lines under it.
    """

    title: str
    lines: list[str] = field(default_factory=list)

    def blocks(self, language: str) -> list[str]:
        """The fenced code blocks in this section in one language.

        A fence may be indented (inside a numbered step); its indentation is taken off the
        block's lines.

        :param language: the fence's language, such as ``powershell``, ``bash`` or ``text``.
        :returns: each block's text, in order.
        """
        found: list[str] = []
        current: list[str] | None = None
        indent = 0
        for line in self.lines:
            stripped = line.lstrip()
            if current is None:
                if stripped.startswith("```") and stripped[3:].strip() == language:
                    current, indent = [], len(line) - len(stripped)
            elif stripped.startswith("```"):
                found.append("\n".join(current))
                current = None
            else:
                current.append(line[indent:] if line[:indent].strip() == "" else line.lstrip())
        return found

    def prose(self) -> str:
        """The section's text outside its fenced code blocks, joined into one line.

        :returns: the text, where inline code spans can be looked for.
        """
        kept, in_fence = [], False
        for line in self.lines:
            if line.lstrip().startswith("```"):
                in_fence = not in_fence
            elif not in_fence:
                kept.append(line.strip())
        return " ".join(kept)

    def paragraph(self, start: str) -> str:
        """The paragraph whose first line starts with ``start``, joined into one line.

        A paragraph ends at a blank line or at a line starting ``On **`` (the pipx section
        gives each system a line of its own).

        :param start: how its first line starts.
        :returns: the paragraph.
        :raises LookupError: when no line starts so.
        """
        for i, line in enumerate(self.lines):
            if line.startswith(start):
                parts = [line]
                for nxt in self.lines[i + 1 :]:
                    if not nxt.strip() or nxt.startswith("On **"):
                        break
                    parts.append(nxt)
                return " ".join(p.strip() for p in parts)
        raise LookupError(f"no paragraph starting {start!r} in section {self.title!r}")


def sections(page: Path) -> dict[str, Section]:
    """Split a page at its headings, from level 2 down.

    :param page: the Markdown file.
    :returns: the sections by heading text.
    :raises LookupError: when two headings have the same text (a command would be ambiguous).
    """
    found: dict[str, Section] = {}
    current = Section("")
    in_fence = False
    for line in page.read_text(encoding="utf-8").splitlines():
        if line.lstrip().startswith("```"):
            in_fence = not in_fence
        # The page's title (one #) is left out: it repeats a section's name on the install page.
        heading = re.match(r"^#{2,6} (.+)$", line) if not in_fence else None
        if heading:
            title = heading.group(1).strip()
            if title in found:
                raise LookupError(f"{page.name}: two headings named {title!r}")
            current = found[title] = Section(title)
        else:
            current.lines.append(line)
    return found


def inline_code(text: str) -> list[str]:
    """The inline code spans in some text.

    :param text: Markdown text.
    :returns: what is between each pair of single backticks.
    """
    return re.findall(r"`([^`]+)`", text)


def one(items: list[str], what: str) -> str:
    """The only item of a list.

    :param items: the list.
    :param what: what was looked for, for the error.
    :returns: the item.
    :raises LookupError: when there is not exactly one.
    """
    if len(items) != 1:
        raise LookupError(f"expected one {what} in the guide, found {len(items)}: {items}")
    return items[0]


@dataclass
class Guide:
    """The commands and example outputs the guide gives for one system.

    :param system: ``platform.system()`` of the system they are for.
    """

    system: str

    def __post_init__(self) -> None:
        """Read both pages.

        :raises LookupError: when a command is not where the guide puts it.
        """
        install, convert = sections(INSTALL), sections(CONVERT)
        windows = self.system == "Windows"
        shell = "powershell" if windows else "bash"
        here = install[SYSTEMS[self.system][0]]

        # Download one file: unpacking (Linux only types it), the mark, --version.
        self.download_table = install["Download one file"].lines
        if self.system == "Linux":
            self.linux_block = one(here.blocks("bash"), "bash block under 'Linux'").splitlines()
            self.exe_version = one([c for c in self.linux_block if "--version" in c], "--version")
        else:
            self.linux_block = []
            self.exe_version = one(
                [b for b in here.blocks(shell) if "--version" in b], f"{shell} --version block"
            )
        self.unquarantine = (
            one([b for b in here.blocks("bash") if b.startswith("xattr ")], "xattr block")
            if self.system == "Darwin"
            else ""
        )
        self.no_xattr_message = (
            one(
                [c for c in inline_code(here.prose()) if c.startswith("No such xattr")],
                "'No such xattr' message",
            )
            if self.system == "Darwin"
            else ""
        )
        examples = here.blocks("text") or []
        self.version_example = examples[0] if examples else ""
        if not self.version_example:
            # macOS and Linux give the example inline: "It prints one line, like `…`".
            spans = [c for c in inline_code(here.prose()) if c.startswith("sse-convert ")]
            self.version_example = one(spans, "example --version line")

        # Install with pipx.
        get_pipx = install["Get pipx"]
        if windows:
            self.get_pipx = one(get_pipx.blocks("powershell"), "powershell block under 'Get pipx'")
            self.get_pipx = self.get_pipx.splitlines()
        else:
            word = "macOS" if self.system == "Darwin" else "Linux"
            self.get_pipx = inline_code(get_pipx.paragraph(f"On **{word}**"))
        word = "py --version" if windows else "python3 --version"
        self.python_check = one(
            [c for c in inline_code(install["Install with pipx"].prose()) if c == word],
            f"`{word}`",
        )
        self.pipx_fallback = [
            c for c in inline_code(get_pipx.prose()) if c.startswith("py -m pipx")
        ]
        self.pipx_install = one(
            install["Install the converter"].blocks("bash"),
            "bash block under 'Install the converter'",
        ).splitlines()
        upgrade = install["Upgrade or remove the pipx install"]
        self.pipx_upgrade = one(upgrade.blocks("bash"), "upgrade block").strip()
        self.pipx_uninstall = one(
            [c for c in inline_code(upgrade.prose()) if c.startswith("pipx uninstall")],
            "pipx uninstall",
        )

        # Convert, and check.
        command = convert["The command"]
        self.convert = one(command.blocks(shell), f"{shell} convert command").strip()
        check = convert["Check the bundle"]
        if windows:
            self.check = one(check.blocks("powershell"), "powershell check command").strip()
        else:
            self.check = one(
                [c for c in inline_code(check.prose()) if c.startswith("./sse-convert check")],
                "macOS and Linux check command",
            )
        self.check_example = one(check.blocks("text"), "check example").strip()

    def artifact_zip(self) -> tuple[str, float]:
        """The zip file name and size the download table gives for this system.

        :returns: the file name and the size in MB.
        :raises LookupError: when the table has no row for this system.
        """
        word = SYSTEMS[self.system][2]
        for line in self.download_table:
            cells = [c.strip() for c in line.strip().strip("|").split("|")]
            if len(cells) == 4 and cells[0].startswith(word):
                size = re.match(r"(\d+(?:\.\d+)?) MB", cells[3])
                # The name alone, also when it is a link (a release page, P5): [`name`](url).
                name = re.search(r"sse-convert-[\w-]+\.zip", cells[1])
                if size and name:
                    return name.group(0), float(size.group(1))
        raise LookupError(f"no row for {word} in the download table")


# --- running commands -------------------------------------------------------------------------


@dataclass
class Result:
    """One command as run.

    :param command: what was typed.
    :param code: its exit status.
    :param output: what it printed (standard output and error together).
    :param seconds: the wall time.
    """

    command: str
    code: int
    output: str
    seconds: float


class Terminal:
    """A terminal of the kind the guide names, opened in one folder.

    :param cwd: the folder the commands run in.
    :param env: the environment (``PATH`` and the rest).
    """

    def __init__(self, cwd: Path, env: dict[str, str]) -> None:
        self.cwd = cwd
        self.env = env
        self.log: list[Result] = []

    def argv(self, command: str) -> list[str]:
        """The shell's command line that runs one typed command.

        :param command: the command, as typed.
        :returns: the argument list.
        """
        if platform.system() == "Windows":
            # Windows PowerShell 5.1, as the guide says. When its output goes to a pipe, not a
            # console, it would print a program's standard error as "NativeCommandError"
            # records; "2>&1 | ForEach-Object" turns each back into the plain line a user sees.
            # "exit $LASTEXITCODE" passes the program's exit status on.
            body = (
                "$ErrorActionPreference = 'Continue'\n"
                f'& {{ {command} }} 2>&1 | ForEach-Object {{ "$_" }}\n'
                "if ($null -ne $LASTEXITCODE) { exit $LASTEXITCODE }"
            )
            return ["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", body]
        if platform.system() == "Darwin":
            return ["/bin/zsh", "-f", "-c", command]
        return ["/bin/bash", "--noprofile", "--norc", "-c", command]

    def run(self, command: str, stdin: str = "") -> Result:
        """Run one command, as typed, and keep the result.

        :param command: the command.
        :param stdin: what to type in answer to a question (``apt``'s "Do you want to continue?").
        :returns: the result.
        """
        print(f"\n> {command}", flush=True)
        start = time.perf_counter()
        done = subprocess.run(
            self.argv(command),
            cwd=self.cwd,
            env=self.env,
            input=stdin,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="backslashreplace",
            timeout=900,
            check=False,
        )
        result = Result(
            command, done.returncode, done.stdout + done.stderr, time.perf_counter() - start
        )
        print(result.output.rstrip())
        print(f"(exit {result.code}, {result.seconds:.1f} s)", flush=True)
        self.log.append(result)
        return result


def clean_env() -> dict[str, str]:
    """This process's environment without Python's own variables, and without CI's Python.

    ``actions/setup-python`` puts its Python's folders first on ``PATH`` (and names them in
    ``pythonLocation``). The development install of ``sse-convert`` is there, so a "new
    terminal" that kept them would run it instead of pipx's (seen on macOS in run 51925547554).

    :returns: the environment a user's terminal would have, near enough.
    """
    # PIPX_*: GitHub's images preinstall pipx with its own folders; a user's computer has none.
    env = {k: v for k, v in os.environ.items() if not k.startswith(("PYTHON", "PIPX_"))}
    env["PATH"] = without_ci_python(env.get("PATH", ""))
    return env


def without_ci_python(path: str) -> str:
    """``path`` without the folders of CI's Python (``pythonLocation``).

    :param path: a ``PATH`` value.
    :returns: the same, less any entry inside ``pythonLocation``.
    """
    ci_python = os.environ.get("pythonLocation")
    if not ci_python:
        return path
    keep = [
        p
        for p in path.split(os.pathsep)
        if not os.path.normcase(p).startswith(os.path.normcase(ci_python))
    ]
    return os.pathsep.join(keep)


def new_terminal_env() -> dict[str, str]:
    """The environment of a terminal opened after ``pipx ensurepath``.

    On Windows, a new terminal's ``PATH`` is the one saved in the registry (the system's, then
    the user's), not this process's. On macOS and Linux, a new terminal runs the user's start-up
    files: an interactive login shell prints the ``PATH`` they give.

    :returns: the environment.
    """
    env = clean_env()
    if platform.system() == "Windows":
        script = (
            "[Environment]::GetEnvironmentVariable('Path','Machine') + ';' + "
            "[Environment]::GetEnvironmentVariable('Path','User')"
        )
        out = subprocess.run(
            ["powershell.exe", "-NoProfile", "-Command", script],
            capture_output=True,
            text=True,
            check=True,
        ).stdout.strip()
        # The runner image saves its default Python's folders in the registry's PATH, and
        # setup-python's Python is that one, so the development install is there too (seen on
        # Windows in run 51927492260). A user's computer has no such install.
        env["PATH"] = without_ci_python(out)
    else:
        shell = (
            ["/bin/zsh", "-l", "-i", "-c"]
            if platform.system() == "Darwin"
            else ["/bin/bash", "-l", "-i", "-c"]
        )
        out = subprocess.run(
            [*shell, 'printf "%s" "$PATH"'],
            capture_output=True,
            text=True,
            env=env,
            stdin=subprocess.DEVNULL,
            check=True,
        ).stdout
        if out.strip():
            env["PATH"] = without_ci_python(out.strip().splitlines()[-1])
    return env


# --- the checks -------------------------------------------------------------------------------


class Checks:
    """The list of checks, with what failed and what only a person can confirm.

    :param title: the summary's heading.
    """

    def __init__(self, title: str) -> None:
        self.title = title
        self.rows: list[tuple[str, str]] = []
        self.failures: list[str] = []
        self.notes: list[str] = []

    def expect(self, ok: bool, what: str, detail: str = "") -> bool:
        """Record one check.

        :param ok: whether it passed.
        :param what: what was checked.
        :param detail: printed when it failed.
        :returns: ``ok``.
        """
        print(("ok   " if ok else "FAIL ") + what, flush=True)
        self.rows.append((what, "ok" if ok else "**FAILED**"))
        if not ok:
            self.failures.append(what)
            if detail:
                print(detail)
        return ok

    def note(self, text: str) -> None:
        """Record something seen, which passes or fails nothing.

        :param text: what was seen.
        """
        print("note " + text, flush=True)
        self.notes.append(text)

    def summary(self, terminal_logs: list[Result]) -> str:
        """The Markdown summary.

        :param terminal_logs: every command run.
        :returns: the summary.
        """
        system = f"{platform.system()} {platform.release()} ({platform.machine()})"
        out = [f"### Converter guide, {self.title}: {system}\n", "| Check | Result |", "|---|---|"]
        out += [f"| {w.replace('|', '¦')} | {r} |" for w, r in self.rows]
        out += ["", "| Command, as run | Exit | Time |", "|---|---|---|"]
        out += [
            f"| `{r.command.replace('|', '¦')}` | {r.code} | {r.seconds:.1f} s |"
            for r in terminal_logs
        ]
        if self.notes:
            out += ["", "Seen (passes or fails nothing):", ""] + [f"- {n}" for n in self.notes]
        out.append("\nTimes are on a GitHub runner, not a quiet machine: not for the guide.\n")
        return "\n".join(out)


def check_version_line(
    checks: Checks, result: Result, guide: Guide, commit: str, *, built: bool = True
) -> None:
    """Check a ``--version`` run against the guide's example line.

    :param checks: where to record.
    :param result: the run.
    :param guide: the guide.
    :param commit: the commit the build must name.
    :param built: True for the downloaded executable, whose Python the guide's example names.
        False for a pipx install, which runs on whichever Python pipx chose, so a different
        Python there is expected and is only noted as the one pipx used.
    """
    sys.path.insert(0, str(CONVERTER / "src"))
    from sse_convert import __version__

    line = result.output.strip()
    got = VERSION_LINE.match(line)
    example = VERSION_LINE.match(guide.version_example.strip())
    checks.expect(result.code == 0 and got is not None, f"`--version` prints one line: {line}")
    checks.expect(
        example is not None, f"the guide's example has the same form: {guide.version_example}"
    )
    if got and example:
        checks.expect(got["version"] == __version__, f"it names version {__version__}")
        checks.expect(got["commit"] == commit[:12], f"it names commit {commit[:12]}")
        checks.expect(
            got["system"] == example["system"] == SYSTEMS[guide.system][1],
            f"it ends 'on {SYSTEMS[guide.system][1]}', as the guide's example does",
        )
        if not built:
            checks.note(f"pipx's install runs on Python {got['python']}")
        elif got["python"] != example["python"]:
            checks.note(
                f"the guide's example says Python {example['python']}; this build has "
                f"Python {got['python']}"
            )


def folders(root: Path, posix: bool) -> tuple[Path, Path, dict[str, str]]:
    """Make the synthetic analysis folder, and the replacements for the guide's example folders.

    :param root: a folder whose path has a space in it.
    :param posix: whether the commands are for macOS or Linux (the paths need quotes there).
    :returns: the analysis folder, the bundle folder (not made), and the replacements.
    """
    analysis = root / "Documents" / "Experiment 1"
    bundle = root / "SSE" / "Experiment 1 bundle"
    analysis.parent.mkdir(parents=True)
    subprocess.run(
        [sys.executable, str(CONVERTER / "tests" / "make_synthetic_folder.py"), str(analysis)],
        check=True,
    )
    if posix:
        swaps = {POSIX_ANALYSIS: f'"{analysis}"', POSIX_BUNDLE: f'"{bundle}"'}
    else:
        swaps = {WIN_ANALYSIS: str(analysis), WIN_BUNDLE: str(bundle)}
    return analysis, bundle, swaps


def swap(command: str, swaps: dict[str, str], program: str | None = None) -> str:
    """Put real folders (and, for pipx, ``sse-convert``) into one of the guide's commands.

    :param command: the guide's command.
    :param swaps: example folder to real folder.
    :param program: the program to type in place of ``.\\sse-convert.exe`` or ``./sse-convert``,
        as the guide says for a pipx install; ``None`` to keep it.
    :returns: the command to run.
    """
    for old, new in swaps.items():
        if old in command:
            command = command.replace(old, new)
    if program:
        command = command.replace(".\\sse-convert.exe", program).replace("./sse-convert", program)
    return command


def convert_and_check(
    checks: Checks,
    term: Terminal,
    guide: Guide,
    swaps: dict[str, str],
    bundle: Path,
    program: str | None = None,
) -> None:
    """Run the guide's convert and check commands, and check what they print.

    :param checks: where to record.
    :param term: the terminal.
    :param guide: the guide.
    :param swaps: the folder replacements.
    :param bundle: the bundle folder.
    :param program: as for :func:`swap`.
    """
    convert = swap(guide.convert, swaps, program)
    checks.expect(
        all(new in convert for new in swaps.values()),
        "the convert command names both example folders, which were replaced",
    )
    done = term.run(convert)
    last = done.output.strip().splitlines()[-1] if done.output.strip() else ""
    checks.expect(
        done.code == 0 and last.startswith("INFO wrote "),
        "convert into a folder with a space in its path: the last line starts 'INFO wrote'",
        done.output,
    )
    checks.expect((bundle / "manifest.json").is_file(), "the bundle is where the command said")
    done = term.run(swap(guide.check, swaps, program))
    example = re.sub(r"\s+", " ", guide.check_example)
    shape = re.escape(example).replace(re.escape(WIN_BUNDLE), ".+")
    checks.expect(
        done.code == 0
        and re.fullmatch(shape, re.sub(r"\s+", " ", done.output.strip())) is not None,
        f"`check` prints what the guide shows: {done.output.strip()}",
        done.output,
    )


def route_exe(args: argparse.Namespace) -> int:
    """The "Download one file" route.

    :param args: the command line.
    :returns: the exit status.
    """
    system = platform.system()
    guide = Guide(system)
    checks = Checks("download one file")
    with tempfile.TemporaryDirectory(prefix="sse guide ") as tmp_name:
        root = Path(tmp_name)
        downloads = root / "Downloads"
        downloads.mkdir()

        # The zip, as the project owner sends it: the artifact under the table's name.
        name, table_mb = guide.artifact_zip()
        zip_path = downloads / name
        with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as z:
            for f in sorted(args.artifact.iterdir()):
                z.write(f, f.name)
        size_mb = zip_path.stat().st_size / 1e6  # the guide's MB are 10^6 bytes
        checks.expect(
            args.artifact_name is None or name == f"{args.artifact_name}.zip",
            f"the table's zip name, {name}, is the artifact's",
        )
        checks.expect(
            abs(size_mb - table_mb) <= 0.15 * table_mb,
            f"the zip is {size_mb:.0f} MB; the table says {table_mb:g} MB (15% allowed)",
        )

        term = Terminal(downloads, clean_env())
        if system == "Linux":
            # The guide's block, every line as written: unzip, tar, --version.
            for line in guide.linux_block[:-1]:
                checks.expect(term.run(line).code == 0, f"`{line}`")
            folder = downloads
        elif system == "Windows":
            # Windows marks a download (an NTFS stream, Zone.Identifier). A person unblocks the
            # zip in its Properties; here it is marked, as a browser would, and left marked, to
            # see what a user who skipped step 2 meets when starting from PowerShell.
            mark(zip_path)
            # "Extract All" makes a folder named after the zip. Expand-Archive is its scripted
            # equivalent; it may not pass the mark on as Explorer does (person-only).
            folder = downloads / name.removesuffix(".zip")
            done = term.run(f"Expand-Archive -Path '{zip_path}' -DestinationPath '{folder}'")
            checks.expect(done.code == 0, "the zip unpacks into a folder named after it")
            exe = folder / "sse-convert.exe"
            mark(exe)
            checks.note(
                "`sse-convert.exe` carried the 'downloaded' mark (Zone.Identifier, zone 3) "
                "for every command below; started from PowerShell, it "
                + ("ran" if run_ok(folder) else "did NOT run")
            )
        else:
            # A double-click unpacks the zip (Archive Utility) and then the .tar.gz.
            done = term.run(f"ditto -x -k '{zip_path}' . && tar -xzf sse-convert.tar.gz")
            checks.expect(done.code == 0, "the zip and the .tar.gz unpack")
            folder = downloads
            exe = folder / "sse-convert"
            # Marked as a browser marks a download, then the guide's xattr command.
            stamp = f"0083;{int(time.time()):08x};Safari;"
            subprocess.run(["xattr", "-w", "com.apple.quarantine", stamp, str(exe)], check=True)
            gk = subprocess.run(["spctl", "--status"], capture_output=True, text=True)
            checks.note(f"Gatekeeper on this runner: `{(gk.stdout + gk.stderr).strip()}`")
            checks.note(
                "a quarantined `sse-convert` started from Terminal "
                + ("ran" if run_ok(folder) else "did NOT run")
                + " (a runner, not a user's Mac: Gatekeeper's dialog is person-only)"
            )
            term.cwd = folder
            done = term.run(guide.unquarantine)
            checks.expect(done.code == 0, f"`{guide.unquarantine}` removes the mark")
            done = term.run(guide.unquarantine)
            checks.expect(
                guide.no_xattr_message in done.output,
                f"on an unmarked file it says `{guide.no_xattr_message}`",
                done.output,
            )

        # Step 5 (cd, by dragging the folder) is a person's; the terminal opens there instead.
        term.cwd = folder
        version = term.run(guide.exe_version)
        check_version_line(checks, version, guide, args.commit)
        checks.note(f"`--version` took {version.seconds:.1f} s, its first run")

        _, bundle, swaps = folders(root, posix=system != "Windows")
        convert_and_check(checks, term, guide, swaps, bundle)
        return finish(checks, term, args)


def mark(path: Path) -> None:
    """Give a file Windows' "downloaded from the internet" mark, as a browser does.

    :param path: the file.
    """
    stream = f"{path}:Zone.Identifier"
    with open(stream, "w", encoding="ascii") as f:
        f.write("[ZoneTransfer]\r\nZoneId=3\r\n")


def run_ok(folder: Path) -> bool:
    """Whether the executable in a folder starts and prints its version.

    :param folder: the folder.
    :returns: whether ``--version`` exited 0.
    """
    exe = folder / ("sse-convert.exe" if platform.system() == "Windows" else "sse-convert")
    done = subprocess.run([str(exe), "--version"], capture_output=True, text=True, check=False)
    return done.returncode == 0


def route_pipx(args: argparse.Namespace) -> int:
    """The "Install with pipx" route.

    :param args: the command line.
    :returns: the exit status.
    """
    system = platform.system()
    guide = Guide(system)
    checks = Checks("install with pipx")
    with tempfile.TemporaryDirectory(prefix="sse guide ") as tmp_name:
        root = Path(tmp_name)
        term = Terminal(root, clean_env())

        # Get pipx, as the guide says for this system.
        for command in guide.get_pipx:
            # apt asks "Do you want to continue? [Y/n]" when it has something to install.
            done = term.run(command, stdin="y\n" if command.startswith("sudo apt") else "")
            checks.expect(done.code == 0, f"`{command}`", done.output)

        # "Close the terminal and open a new one."
        term = Terminal(root, new_terminal_env())

        # "To check which Python you have, run …": below 3.12 the guide sends the user to the
        # download, so the install must fail, and nothing after it applies (Ubuntu 22.04, whose
        # Python is 3.10, in run 51926062116).
        check_python = guide.python_check
        found = re.search(r"Python (\d+)\.(\d+)", term.run(check_python).output)
        checks.expect(found is not None, f"`{check_python}` names a Python version")
        if found and (int(found[1]), int(found[2])) < (3, 12):
            done = term.run(
                guide.pipx_install[0].replace(GIT_URL, GIT_URL.replace("#", f"@{args.commit}#"))
            )
            checks.expect(
                done.code != 0,
                f"with Python {found[1]}.{found[2]}, `pipx install` stops, and the guide says to "
                "use the download here",
                done.output,
            )
            checks.note(f"this system's Python is {found[1]}.{found[2]}: the pipx route ends here")
            return finish(checks, term, args)
        pipx = "pipx"
        if term.run("pipx --version").code != 0:
            fallback = [c for c in guide.pipx_fallback if c == "py -m pipx"]
            checks.expect(
                system == "Windows" and bool(fallback),
                "`pipx` is not found in a new terminal, and the guide says to type `py -m pipx`",
            )
            pipx = "py -m pipx"
            checks.note(
                "`pipx` was not found in a new terminal; `py -m pipx` was used, as the guide says"
            )
        else:
            checks.note("`pipx` was found in a new terminal")
        if system == "Windows":
            checks.note("`py --version`: " + term.run("py --version").output.strip())

        # Install, pinned to the commit under test.
        install, version_cmd = guide.pipx_install
        checks.expect(GIT_URL in install, "the install command uses the guide's git URL")
        install = install.replace(GIT_URL, GIT_URL.replace("#", f"@{args.commit}#"))
        if pipx != "pipx":
            install = install.replace("pipx ", f"{pipx} ", 1)
        done = term.run(install)
        checks.expect(done.code == 0, "`pipx install` from the git URL", done.output)
        checks.note(f"`pipx install` took {done.seconds:.0f} s (the guide says about 15 s)")

        program = "sse-convert"
        version = term.run(version_cmd)
        if version.code != 0 and system == "Windows":
            # "If sse-convert is then not found either, py -m pipx list shows the folder it is in."
            listing = term.run(f"{pipx} list")
            where = re.search(r"exposed on your \$PATH at (.+)", listing.output)
            found = where and (Path(where.group(1).strip()) / "sse-convert.exe").is_file()
            checks.expect(bool(found), f"`{pipx} list` shows the folder `sse-convert.exe` is in")
            if found:
                program = f'& "{Path(where.group(1).strip()) / "sse-convert.exe"}"'
                version = term.run(f"{program} --version")
            checks.note("`sse-convert` was not found in a new terminal; its full path was used")
        elif system == "Windows":
            listing = term.run(f"{pipx} list")
            where = re.search(r"exposed on your \$PATH at (.+)", listing.output)
            checks.expect(
                bool(where and (Path(where.group(1).strip()) / "sse-convert.exe").is_file()),
                f"`{pipx} list` shows the folder `sse-convert.exe` is in",
                listing.output,
            )
        check_version_line(checks, version, guide, args.commit, built=False)
        if program == "sse-convert":
            # The command found must be pipx's, not another on PATH.
            bin_dir = term.run(f"{pipx} environment --value PIPX_BIN_DIR").output.strip()
            found = shutil.which("sse-convert", path=term.env["PATH"])
            checks.expect(
                found is not None and Path(found).parent.resolve() == Path(bin_dir).resolve(),
                f"`sse-convert` is pipx's ({found}; pipx's folder is {bin_dir})",
            )

        _, bundle, swaps = folders(root, posix=system != "Windows")
        convert_and_check(checks, term, guide, swaps, bundle, program=program)

        for command in (guide.pipx_upgrade, guide.pipx_uninstall):
            if pipx != "pipx":
                command = command.replace("pipx ", f"{pipx} ", 1)
            checks.expect(term.run(command).code == 0, f"`{command}`")
        return finish(checks, term, args)


def finish(checks: Checks, term: Terminal, args: argparse.Namespace) -> int:
    """Print and write the summary.

    :param checks: the checks.
    :param term: the terminal, with its log.
    :param args: the command line (``--summary``).
    :returns: the exit status.
    """
    text = checks.summary(term.log)
    print("\n" + text)
    if args.summary:
        with args.summary.open("a", encoding="utf-8") as f:
            f.write(text + "\n")
    return 1 if checks.failures else 0


def route_list(args: argparse.Namespace) -> int:
    """Print the commands the guide gives for each system, and run nothing.

    :param args: the command line (unused).
    :returns: 0.
    """
    for system in SYSTEMS:
        guide = Guide(system)
        print(f"== {system}")
        for name in (
            "linux_block",
            "exe_version",
            "unquarantine",
            "no_xattr_message",
            "version_example",
            "get_pipx",
            "python_check",
            "pipx_fallback",
            "pipx_install",
            "pipx_upgrade",
            "pipx_uninstall",
            "convert",
            "check",
            "check_example",
        ):
            print(f"  {name}: {getattr(guide, name)!r}")
        print(f"  zip: {guide.artifact_zip()}")
    return 0


def main(argv: list[str] | None = None) -> int:
    """Run one route.

    :param argv: the command line (default: ``sys.argv[1:]``).
    :returns: the exit status.
    """
    # pipx prints emoji; Windows' console encoding (cp1252) can't (run 51925547554).
    sys.stdout.reconfigure(encoding="utf-8", errors="backslashreplace")  # type: ignore[union-attr]
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    sub = parser.add_subparsers(dest="route", required=True)
    exe = sub.add_parser("exe", help="the 'Download one file' route")
    exe.add_argument("artifact", type=Path, help="the folder the artifact was downloaded into")
    exe.add_argument("--artifact-name", help="the artifact's name, which the table must give")
    pipx = sub.add_parser("pipx", help="the 'Install with pipx' route")
    for p in (exe, pipx):
        p.add_argument("--commit", required=True, help="the full commit under test")
        p.add_argument("--summary", type=Path, help="append a Markdown summary to this file")
    sub.add_parser("list", help="print the commands found, and run nothing")
    args = parser.parse_args(argv)
    return {"exe": route_exe, "pipx": route_pipx, "list": route_list}[args.route](args)


if __name__ == "__main__":
    sys.exit(main())
