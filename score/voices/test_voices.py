"""Run with the system Python for script checks or the voice venv after rendering."""
import json
import unittest

import render


class VoiceTests(unittest.TestCase):
    def test_cast(self):
        street = (render.HERE.parents[1] / "src/hetki/street.ts").read_text()
        rows = render.lines()
        self.assertEqual({row["lang"] for row in rows}, {"fi", "sv", "en"})
        for row in rows:
            stop = row["scene"].split()[0]
            self.assertRegex(street, rf"\('{stop}',-?\d+,'{row['role']}'")

    def test_pins(self):
        pins = (render.HERE / "sources.sha256").read_text().splitlines()
        names = set()
        for line in pins:
            digest, name = line.split()
            self.assertRegex(digest, "^[a-f0-9]{64}$")
            self.assertNotIn(name, names)
            names.add(name)
            self.assertTrue(render.source(name).startswith("https://huggingface.co/"))
        for row in render.lines():
            self.assertIn(f"s3/voice_styles/{row['voice']}.json", names)
        self.assertTrue(render.source("fi_FI-harri-medium.MODEL_CARD").endswith("/fi/fi_FI/harri/medium/MODEL_CARD"))

    @unittest.skipUnless((render.ROOT / "inventory.json").exists(), "render the local audition first")
    def test_local_audio(self):
        import numpy as np
        import soundfile as sf
        render.verify()
        inventory = json.loads((render.ROOT / "inventory.json").read_text())
        self.assertEqual(inventory["notice"], render.NOTICE)
        self.assertEqual(inventory["script"], render.digest(render.HERE / "lines.tsv"))
        self.assertEqual(inventory["sources"], render.digest(render.HERE / "sources.sha256"))
        for row, clip in zip(render.lines(), inventory["clips"], strict=True):
            self.assertLessEqual(row.items(), clip.items())
            for ext in ["wav", "mp3"]:
                path = render.ROOT / "clips" / f"{row['id']}.{ext}"
                self.assertEqual(render.digest(path), clip[ext])
                data, rate = sf.read(path)
                self.assertEqual(data.ndim, 1)
                self.assertEqual(rate, clip["rate"])
                self.assertAlmostEqual(len(data) / rate, clip["duration"], delta=0.002)
                self.assertTrue(1 <= len(data) / rate <= 3)
                self.assertTrue(0.03 < np.std(data) < 0.1)
                self.assertLess(np.max(np.abs(data)), 1)
        for name in ["F2", "M3", "fi_FI-harri-medium", "en_US-kristin-medium", "en_US-ljspeech-medium"]:
            self.assertGreater(sf.info(render.ROOT / "comparison" / f"{name}.wav").duration, 0.5)


if __name__ == "__main__":
    unittest.main()
