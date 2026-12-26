"""Smoke-test a built executable, as a user would run it, and time it (P1).

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-23 (week 5).

Usage, from ``web/converter`` with the build environment (it writes the synthetic folder with
``tests/make_synthetic_folder.py``, which needs h5py, scipy and pytest)::

    python packaging/smoke_test.py EXECUTABLE [--commit SHA] [--python X.Y.Z] [--summary FILE]

The executable runs in a temporary folder, outside the source tree, with no ``PYTHONPATH``, so
it cannot use the development environment's code. The checks:

1. ``--version`` exits 0 with one line naming the converter's version and the commit (and, with
   ``--python``, that Python patch release: the workflow pins one for all three systems, P5);
2. converting the synthetic folder with its ``groups.mat`` succeeds;
3. ``check`` passes on that bundle;
4. a user mistake (a folder that does not exist) gives exit 1 and one plain line, no traceback.

It prints the file's size and the times (``--version`` cold and warm, and the conversion), and
appends them as a Markdown table to ``--summary`` (CI passes ``$GITHUB_STEP_SUMMARY``). Exit
status: 0 when every check passes, 1 otherwise.
"""

from __future__ import annotations

import argparse
import os
import platform
import statistics
import subprocess
import sys
import tempfile
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
CONVERTER = HERE.parent
DATASET = ["--dataset-id", "smoke", "--dataset-revision", "1", "--title", "Smoke test"]
LICENCE = ["--licence", "CC0-1.0"]


def run(exe: Path, *args: str, cwd: Path) -> tuple[int, str, float]:
    """Run the executable once.

    :param exe: the executable.
    :param args: its arguments.
    :param cwd: where to run it.
    :returns: exit code, standard output and error together, and the wall time in seconds.
    """
    env = {k: v for k, v in os.environ.items() if not k.startswith("PYTHON")}
    start = time.perf_counter()
    done = subprocess.run(
        [str(exe), *args],
        cwd=cwd,
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="backslashreplace",
        timeout=600,
        check=False,
    )
    return done.returncode, done.stdout + done.stderr, time.perf_counter() - start


def main(argv: list[str] | None = None) -> int:
    """Run the checks.

    :param argv: the command line (default: ``sys.argv[1:]``).
    :returns: the exit status.
    """
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("exe", type=Path, help="the built executable")
    parser.add_argument("--commit", help="the commit --version must name (first 12 characters)")
    parser.add_argument("--python", help="the Python version --version must name (X.Y.Z)")
    parser.add_argument("--summary", type=Path, help="append a Markdown table to this file")
    args = parser.parse_args(argv)
    exe = args.exe.resolve()
    sys.path.insert(0, str(CONVERTER / "src"))
    from sse_convert import __version__

    failures: list[str] = []

    def expect(ok: bool, what: str, output: str = "") -> None:
        print(("ok   " if ok else "FAIL ") + what)
        if not ok:
            failures.append(what)
            print(output)

    with tempfile.TemporaryDirectory(prefix="sse-smoke-") as tmp_name:
        tmp = Path(tmp_name)
        # 1. --version: the first run is cold (the one-file executable unpacks itself into a
        # temporary folder on every start; the first start also fills the disk cache).
        code, out, cold = run(exe, "--version", cwd=tmp)
        warm = [run(exe, "--version", cwd=tmp)[2] for _ in range(3)]
        line = out.strip()
        expect(code == 0 and out.count("\n") == 1, f"--version prints one line: {line}", out)
        expect(line.startswith(f"sse-convert {__version__} (commit "), "version matches", out)
        if args.commit:
            expect(f"commit {args.commit[:12]}" in line, f"names commit {args.commit[:12]}", out)
        expect("commit unknown" not in line, "the commit is known", out)
        if args.python:
            expect(f"; Python {args.python} on " in line, f"names Python {args.python}", out)

        # 2. convert the synthetic folder, with its groups.mat.
        subprocess.run(
            [sys.executable, str(CONVERTER / "tests" / "make_synthetic_folder.py"), "analysis"],
            cwd=tmp,
            check=True,
        )
        code, out, convert_s = run(
            exe, "convert", "analysis", "bundle", *DATASET, *LICENCE, "--groups-mat", cwd=tmp
        )
        expect(code == 0 and (tmp / "bundle" / "manifest.json").is_file(), "convert", out)
        manifest = (tmp / "bundle" / "manifest.json").read_text(encoding="utf-8")
        if args.commit:
            expect(f'"commit": "{args.commit}"' in manifest, "the manifest names the commit")

        # 3. check.
        code, out, _ = run(exe, "check", "bundle", cwd=tmp)
        expect(code == 0, "check passes", out)

        # 4. one user mistake.
        code, out, _ = run(exe, "convert", "nowhere", "other", *DATASET, *LICENCE, cwd=tmp)
        last = out.strip().splitlines()[-1] if out.strip() else ""
        expect(
            code == 1 and "Traceback" not in out and last.endswith("nowhere: no such folder"),
            f"a mistake gives exit 1 and one plain line: {last}",
            out,
        )

    size_mb = exe.stat().st_size / 1e6
    system = f"{platform.system()} {platform.release()} ({platform.machine()})"
    rows = [
        ("System", system),
        ("File size", f"{size_mb:.1f} MB"),
        ("`--version`, first run", f"{cold:.2f} s"),
        ("`--version`, median of the next 3", f"{statistics.median(warm):.2f} s"),
        ("Convert the synthetic folder", f"{convert_s:.2f} s"),
        ("Checks", "all passed" if not failures else f"FAILED: {', '.join(failures)}"),
    ]
    table = "| | |\n|---|---|\n" + "".join(f"| {k} | {v} |\n" for k, v in rows)
    print(table)
    if args.summary:
        with args.summary.open("a", encoding="utf-8") as f:
            f.write(f"### sse-convert executable: {platform.system()}\n\n{table}\n")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
