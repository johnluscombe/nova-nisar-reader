"""Create an illustrative synthetic scene, never a vendor/mission acquisition."""

import importlib.util
from pathlib import Path
import sys
import numpy as np
import h5py

ROOT = Path(__file__).resolve().parents[2]
destination = Path(sys.argv[1])
destination.mkdir(parents=True, exist_ok=True)


def load(relative):
    """Load the repository fixture writer without regenerating checked-in data."""
    spec = importlib.util.spec_from_file_location("fixture_writer", ROOT / relative)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


# Deterministic hills, a channel, small bright structures, and speckle.
height, width = 256, 384
y, x = np.mgrid[-1 : 1 : complex(height), -1.5 : 1.5 : complex(width)]
field = 0.12 + 0.9 * np.exp(-((x + 0.45) ** 2 / 0.3 + (y + 0.15) ** 2 / 0.25))
field += 0.55 * np.exp(-((x - 0.65) ** 2 / 0.2 + (y - 0.35) ** 2 / 0.1))
field += 0.12 * (1 + np.sin(25 * x + 7 * y))
field *= np.where(abs(y - 0.15 * np.sin(4 * x)) < 0.07, 0.08, 1)
field += 1.2 * ((abs(x - 0.5) < 0.15) & (abs(y + 0.45) < 0.1))
field *= np.random.default_rng(42).rayleigh(0.6, field.shape)
complex_values = (field * np.exp(1j * (8 * x + 3 * y))).astype("complex64")

writer = load("examples/data/nisar/generate-nisar.py")
file = writer.write_nisar(
    destination / "Synthetic NISAR GCOV.h5",
    "GCOV",
    width=width,
    height=height,
    full_covariance=True,
)
with h5py.File(file, "r+") as product:
    group = product["science/LSAR/GCOV/grids/frequencyA"]
    for name, dataset in group.items():
        if dataset.shape == field.shape:
            dataset[...] = complex_values if dataset.dtype.kind == "c" else field**2
