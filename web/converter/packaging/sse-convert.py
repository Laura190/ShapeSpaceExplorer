"""Entry script for the one-file executable (P1): PyInstaller starts here.

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-23 (week 5).

The installed ``sse-convert`` command calls the same function; see ``pyproject.toml``.
"""

import multiprocessing
import sys

from sse_convert.cli import main

if __name__ == "__main__":
    # Needed in a frozen program if anything ever starts a process with multiprocessing; does
    # nothing otherwise.
    multiprocessing.freeze_support()
    sys.exit(main())
