"""Checks that the development environment from web/README.md is in place (ticket F1).

Author: Claude (Opus 5.5, ``claude-opus-5-5``), 2026-12-21.
"""

import sys


def test_python_version():
    assert sys.version_info >= (3, 12)


def test_scientific_stack_imports():
    import h5py
    import numpy
    import scipy.io
    import skimage.draw

    assert h5py.version.hdf5_version
    assert numpy.__version__
    assert scipy.io.loadmat
    assert skimage.draw.polygon
