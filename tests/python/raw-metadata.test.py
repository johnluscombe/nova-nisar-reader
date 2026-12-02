"""Reader-owned raw metadata extraction preserves original source structures."""

from nisar_test_support import ROOT, PLUGIN, TOOLKIT
import json
import unittest
from readers.registry import raw_metadata, set_provider_directory
import readers.registry as registry


class RawMetadataTests(unittest.TestCase):
    def tearDown(self):
        """Restore provider discovery after each source read."""
        registry._provider_directory = None

    def read(self, family, sample):
        """Read source metadata without changing the product bytes."""
        set_provider_directory(str(PLUGIN))
        source = ROOT / "examples/data" / sample
        before = source.read_bytes()
        result = raw_metadata(source)
        self.assertEqual(source.read_bytes(), before)
        return result

    def test_source_structure(self):
        """Preserve the reader's native metadata representation."""
        self.assertIn(
            '"attributes"', self.read("nisar", "nisar/nisar-demo-roff.h5")["content"]
        )


if __name__ == "__main__":
    unittest.main()
