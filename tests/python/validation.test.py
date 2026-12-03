"""Boundary conditions for mission identity, science layers and coordinate fallbacks."""

from nisar_test_support import ROOT
import runpy
from pathlib import Path
import tempfile
import unittest
from types import SimpleNamespace
import h5py
import numpy as np
from readers.nisar import NisarReader, coordinate, complex_metadata
from readers.nisar_insar import discover_layers, validate_layer
from readers.nisar_offsets import discover_offsets

write = runpy.run_path(str(ROOT / "examples/data/nisar/generate-nisar.py"))[
    "write_nisar"
]


class ValidationTests(unittest.TestCase):
    def test_empty_wrong_mission_and_missing_science_group_are_distinct_failures(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "invalid.h5"
            for mission, kind, message in [
                ("OTHER", "RSLC", "Expected a NISAR"),
                ("NISAR", "RSLC", "missing its science"),
            ]:
                with h5py.File(source, "w") as product:
                    identity = product.create_group("science/LSAR/identification")
                    identity["missionId"] = np.bytes_(mission)
                    identity["productType"] = np.bytes_(kind)
                with self.assertRaisesRegex(ValueError, message):
                    NisarReader(source)

    def test_invalid_science_rank_and_gcov_integer_power_are_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "invalid.h5"
            for kind, term, array, message in [
                ("RSLC", "HH", np.zeros(4, dtype="complex64"), "two-dimensional"),
                (
                    "GCOV",
                    "HHHH",
                    np.zeros((3, 4), dtype="int16"),
                    "floating-point power",
                ),
            ]:
                write(source, kind, width=4, height=3)
                with h5py.File(source, "r+") as product:
                    group = product[
                        f"science/LSAR/{kind}/{'swaths' if kind == 'RSLC' else 'grids'}/frequencyA"
                    ]
                    del group[term]
                    group[term] = array
                with self.assertRaisesRegex(ValueError, message):
                    NisarReader(source)

    def test_coordinate_vectors_reject_nonfinite_or_zero_spacing(self):
        with (
            tempfile.TemporaryDirectory() as directory,
            h5py.File(Path(directory) / "vectors.h5", "w") as product,
        ):
            for name, values in [
                ("constant", [1.0, 1.0, 1.0]),
                ("nan", [np.nan, 2.0, 3.0]),
                ("inf", [1.0, 2.0, np.inf]),
            ]:
                product[name] = values
                self.assertIsNone(coordinate(product, name, 3))

    def test_radar_missing_coordinates_and_byte_time_units_preserve_source_semantics(
        self,
    ):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "radar.h5"
            write(source, "RSLC", width=4, height=3)
            with h5py.File(source, "r+") as product:
                swaths = product["science/LSAR/RSLC/swaths"]
                swaths["zeroDopplerTime"].attrs["units"] = np.bytes_(
                    "seconds since 2026-01-01"
                )
                del swaths["frequencyA/slantRange"]
            reader = NisarReader(source)
            try:
                self.assertEqual(reader.sample_kind, "complex")
                self.assertIsNone(reader.axes())
                self.assertEqual(
                    reader.metadata()["Time reference"], "seconds since 2026-01-01"
                )
                dimensions = complex_metadata(reader).ImageData
                self.assertEqual((dimensions.NumRows, dimensions.NumCols), (3, 4))
                with self.assertRaisesRegex(ValueError, "not supported"):
                    reader.crop("unused")
            finally:
                reader.close()

    def test_geographic_invalid_and_geocentric_crs_fall_back_correctly(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "map.h5"
            for projection in [4326, 0, 4978]:
                write(source, "GSLC", width=4, height=3)
                with h5py.File(source, "r+") as product:
                    group = product["science/LSAR/GSLC/grids/frequencyA"]
                    group["projection"][()] = projection
                    group["xCoordinates"][:] = -118 + np.arange(4) * 0.01
                    group["yCoordinates"][:] = 35 - np.arange(3) * 0.01
                reader = NisarReader(source)
                try:
                    if projection == 4326:
                        self.assertEqual(reader.axes()["column"]["unit"], "degree")
                        self.assertEqual(reader.axes()["row"]["label"], "Latitude")
                    else:
                        self.assertIsNone(reader.axes())
                finally:
                    reader.close()

    def test_sparse_sections_are_ignored_and_malformed_layers_rejected(self):
        with (
            tempfile.TemporaryDirectory() as directory,
            h5py.File(Path(directory) / "sections.h5", "w") as product,
        ):
            group = product.create_group("frequencyA")
            identity = product.create_group("identification")
            self.assertEqual(discover_offsets(group, "GOFF", "LSAR", "A", identity), [])
            self.assertEqual(discover_layers(group, "GUNW", "LSAR", "A", identity), [])
            section = group.create_group("unwrappedInterferogram/HH")
            section["unwrappedPhase"] = np.zeros((2, 2))
            self.assertTrue(discover_layers(group, "GUNW", "LSAR", "A", identity))
            bad = group.create_dataset("bad", data=np.zeros(3))
            with self.assertRaisesRegex(ValueError, "two-dimensional"):
                validate_layer(bad, "unwrappedPhase")
            group.create_group("pixelOffsets")
            self.assertEqual(discover_offsets(group, "GOFF", "LSAR", "A", identity), [])
            offsets = group.create_group("pixelOffsets/HH")
            offsets["layer1"] = np.zeros((2, 2))
            with self.assertRaisesRegex(ValueError, "must be groups"):
                discover_offsets(group, "GOFF", "LSAR", "A", identity)
            del offsets["layer1"]
            for index in range(1, 66):
                offsets.create_group(f"layer{index}")
            with self.assertRaisesRegex(ValueError, "exceeds 64"):
                discover_offsets(group, "GOFF", "LSAR", "A", identity)


if __name__ == "__main__":
    unittest.main()
