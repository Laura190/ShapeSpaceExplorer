"""Streaming comparison helpers shared by ``inspect`` and the model build.

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-21 (ticket C2).
"""

from __future__ import annotations

from collections.abc import Iterable
from itertools import zip_longest
from typing import Any

import numpy as np

_MISSING = object()


def first_difference(a: Iterable[Any], b: Iterable[Any]) -> int | None:
    """Index of the first pair of items that differ, or None if all are equal.

    Items are compared by shape and value. A length difference counts as a difference at
    the first index where one side has run out. Both sides are consumed lazily, so this works
    on readers that stream one item at a time.
    """
    for i, (x, y) in enumerate(zip_longest(a, b, fillvalue=_MISSING)):
        if x is _MISSING or y is _MISSING:
            return i
        if np.shape(x) != np.shape(y) or not np.array_equal(x, y):
            return i
    return None
