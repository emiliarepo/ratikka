import hashlib
import json
from pathlib import Path
import tempfile
import unittest

from scripts.check_source_provenance import diagnose, pins


def sha(data):
    return hashlib.sha256(data).hexdigest()


class TestSourceProvenance(unittest.TestCase):
    def setUp(self):
        cache = tempfile.TemporaryDirectory()
        self.addCleanup(cache.cleanup)
        self.root = Path(cache.name)

    def put(self, path, data):
        file = self.root / path
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_bytes(data)
        return sha(data)

    def receipt(self, path, record):
        return self.put(path, json.dumps(record).encode())

    def prepare(self):
        blob = self.put("north/helsinki/raw/tile", b"particular public input")
        output = self.put("north/helsinki/normalized/city", b"derived geometry")
        central = self.put("helsinki/normalized/city", b"central geometry")
        center = self.receipt("helsinki/manifest.json", {"inputs": {}, "outputs": {"city": central}})
        pbf = self.put("osm/Helsinki.osm.pbf", b"same PBF")
        self.put("north/osm/Helsinki.osm.pbf", b"same PBF")
        lines = self.put("north/osm/features.jsonl", b"same features")
        doc = {"inputs": {"tile": {"sha256": blob, "retrieved": "old"}},
               "outputs": {"normalized/city": output}, "baseline": center}
        osm = self.receipt("north/osm/manifest.json", {"source": {"sha256": pbf}, "sha256": lines})
        municipal = self.receipt("north/helsinki/manifest.json", doc)
        return doc, {"north": (municipal, osm)}

    def test_exact_pins_and_every_referenced_byte(self):
        _, expected = self.prepare()
        result = diagnose(self.root, expected)
        self.assertTrue(result["ok"])
        self.assertEqual(result["receipts"]["north/helsinki/manifest.json"]["files_checked"], 3)
        self.assertEqual(result["receipts"]["north/osm/manifest.json"]["files_checked"], 3)

    def test_refetch_timestamp_changes_pin_without_changing_payload(self):
        doc, expected = self.prepare()
        doc["inputs"]["tile"]["retrieved"] = "new"
        self.receipt("north/helsinki/manifest.json", doc)
        result = diagnose(self.root, expected)
        self.assertFalse(result["ok"])
        report = result["receipts"]["north/helsinki/manifest.json"]
        self.assertFalse(report["matches_pin"])
        self.assertEqual(report["files_checked"], 3)
        self.assertEqual(report["errors"], [])

    def test_missing_and_modified_bytes_do_not_pass_an_exact_receipt(self):
        _, expected = self.prepare()
        self.put("north/helsinki/raw/tile", b"changed input")
        (self.root / "north/osm/features.jsonl").unlink()
        result = diagnose(self.root, expected)
        self.assertFalse(result["ok"])
        municipal, osm = (result["receipts"][name] for name in
                          ("north/helsinki/manifest.json", "north/osm/manifest.json"))
        self.assertTrue(municipal["matches_pin"])
        self.assertEqual(municipal["errors"][0]["reason"], "hash_mismatch")
        self.assertEqual(osm["errors"][0]["path"], "north/osm/features.jsonl")

    def test_manifest_cannot_point_outside_cache(self):
        doc, expected = self.prepare()
        doc["outputs"]["../../secret"] = "0" * 64
        self.receipt("north/helsinki/manifest.json", doc)
        result = diagnose(self.root, expected)
        errors = result["receipts"]["north/helsinki/manifest.json"]["errors"]
        self.assertEqual(len(errors), 1)
        self.assertIn("not a cache-relative path", errors[0]["reason"])

    def test_stage_pins_exist(self):
        self.assertEqual(set(pins()), {"north", "etela", "kaari"})
