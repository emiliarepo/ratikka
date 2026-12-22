"""Check source readings alone or the complete rendered package against packed networks."""
import gzip
import json
from pathlib import Path
import sys
import tempfile
import unittest
import zipfile

import announce as a

inputs = []


class Announcements(unittest.TestCase):
    def test_readings(self):
        names = {("Aalto-yliopisto (M)", "Aalto-univ. (M)"): {"E0772"},
                 ("Linnanmäki (pohj.)", "Borgbacken (norra)"): {"H1", "H2"},
                 ("Vermo", "Vermo"): {"E2"}}
        rows = list(a.prompts(names, {}))
        self.assertEqual(rows[0]["prompts"], ["Aalto yliopisto.", "Aaltouniversitetet."])
        self.assertEqual(rows[1]["prompts"], ["Linnanmäki, pohjoinen.", "Borgbacken, norra."])
        self.assertEqual(rows[1]["codes"], ["H1", "H2"])
        self.assertEqual(rows[2]["prompts"], ["Vermo.", "Vermo."])
        with self.assertRaises(ValueError):
            list(a.prompts({("Unreviewed 3", "Stop"): {"H1"}}, {}))

    def test_metro_readings(self):
        central = ("Rautatientori", "Järnvägstorget")
        university = ("Helsingin yliopisto", "H:fors universitet")
        pairs = {central: {"H0342", "H0018", "H0019"}, university: {"H0020", "H0021"}}
        rows = list(a.prompts(pairs, {central: "H0342"}))
        self.assertEqual(rows[0]["prompts"], ["Helsingin yliopisto.", "Helsingfors universitet."])
        self.assertEqual(rows[1]["id"], "H0342")
        self.assertEqual(rows[1]["codes"], ["H0018", "H0019", "H0342"])

    def test_metro_terminals(self):
        west = ("Ruoholahti", "Gräsviken")
        east = ("Hakaniemi", "Hagnäs")
        pairs = {west: {"H0014", "H0015"}, east: {"H0022", "H0023", "H0251"}}
        rows = {r["id"]: r for r in a.prompts(pairs, {east: "H0251"})}
        self.assertEqual(rows["H0014"]["prompts"], ["Ruoholahti.", "Gräs-viken."])
        self.assertEqual(rows["H0014"]["sv"], "Gräsviken")
        self.assertEqual(rows["H0251"]["prompts"], ["Hakaniemi.", "Hagnäs."])
        self.assertEqual(rows["H0251"]["codes"], ["H0022", "H0023", "H0251"])

    def test_gtfs_cross_check(self):
        with tempfile.TemporaryDirectory() as folder:
            feed = Path(folder) / "feed.zip"
            path = Path(folder) / "paths.rc"
            with zipfile.ZipFile(feed, "w") as archive:
                archive.writestr("stops.txt", "stop_id,stop_code,stop_name\n1,H1,Kalevankatu\n2,H2,Nihti\n")
                archive.writestr("translations.txt", "table_name,field_name,language,translation,field_value\n"
                                 "stops,stop_desc,sv,Kalevagatan,Kalevankatu\n"
                                 "stops,stop_desc,sv,Other,Nihti\n"
                                 "stops,stop_name,sv,Knekten,Nihti\n")
            stops = [dict(id="1", code="H1", name="Kalevankatu", name_sv="Kalevagatan"),
                     dict(id="2", code="H2", name="Nihti", name_sv="Knekten")]
            def pack():
                with gzip.open(path, "wt") as f:
                    json.dump({"routes": {"12-0": {"stops": stops}}}, f)
            pack()
            self.assertEqual(a.coverage([path], feed)[0],
                             {("Kalevankatu", "Kalevagatan"): {"H1"}, ("Nihti", "Knekten"): {"H2"}})
            stops[1]["name_sv"] = "Other"
            pack()
            with self.assertRaises(ValueError):
                a.coverage([path], feed)

    def test_delivery(self):
        if not inputs:
            self.skipTest("pass hsl.zip, paths.rc and optionally metro.rc")
        import numpy as np
        import soundfile as sf
        feed, *paths = inputs
        metro = paths.pop() if paths[-1].name == "metro.rc" else None
        data = json.loads((a.OUT / "manifest.json").read_text())
        self.assertEqual(data["version"], 1)
        self.assertEqual(data["notice"], a.NOTICE)
        self.assertEqual(data["voice"], a.VOICE)
        self.assertEqual(data["model"], a.PIPER)
        self.assertEqual(data["gtfs"], a.digest(feed))
        self.assertEqual(data["paths"], [a.digest(path) for path in paths])
        if metro:
            self.assertEqual(data["metro"], a.digest(metro))
        self.assertEqual(data["sources"], a.digest(a.SOURCES))
        self.assertEqual(data["script"], a.digest(Path(a.__file__)))
        self.assertEqual(data["readings"], a.digest(a.READINGS))
        clips = data["clips"]
        expected = list(a.prompts(*a.coverage(paths, feed, metro)))
        self.assertEqual(len(clips), len(expected))
        by_code = {}
        durations, peaks, levels, pauses = [], [], [], []
        for clip, source in zip(clips, expected):
            key = source["id"]
            with self.subTest(key=key):
                self.assertEqual({k: clip[k] for k in source}, source)
                self.assertEqual(clip["path"], f"clips/{key}.mp3")
                path = a.OUT / clip["path"]
                self.assertEqual(a.digest(path), clip["sha256"])
                for code in clip["codes"]:
                    self.assertNotIn(code, by_code)
                    by_code[code] = (clip["fi"], clip["sv"])
                x, rate = sf.read(path, dtype="float32")
                self.assertEqual(sf.info(path).format, "MP3")
                self.assertEqual((rate, x.ndim), (24000, 1))
                self.assertTrue(np.isfinite(x).all())
                duration = len(x) / rate
                durations.append(duration)
                self.assertAlmostEqual(duration, clip["duration"], delta=.002)
                self.assertTrue(1.2 < duration < 6, duration)
                peaks.append(float(abs(x).max()))
                self.assertLess(peaks[-1], .985)
                end = round(clip["fiEnd"] * rate)
                start = end + round(.2 * rate)
                self.assertLess(abs(x[end+240:start-240]).max(), .001)
                for part in (x[:end], x[start:]):
                    levels.append(float(np.sqrt(np.mean(part ** 2))))
                    self.assertTrue(.025 < levels[-1] < .11, levels[-1])
                    active = np.flatnonzero(abs(part) > .01)
                    self.assertGreater((active[-1] - active[0]) / rate, .25)
                    self.assertLess(np.diff(active).max() / rate, .55)
                    self.assertLess(active[0] / rate, .35)
                    self.assertLess((len(part)-active[-1]) / rate, .4)
                pauses.append((start + np.flatnonzero(abs(x[start:]) > .01)[0]
                               - np.flatnonzero(abs(x[:end]) > .01)[-1]) / rate)
                self.assertTrue(.19 < pauses[-1] < .75, pauses[-1])
        if metro:
            platforms = {
                "H0014": ["H0014", "H0015"],
                "H0016": ["H0016", "H0017"],
                "H0342": ["H0018", "H0019", "H0342"],
                "H0020": ["H0020", "H0021"],
                "H0251": ["H0022", "H0023", "H0251", "H0252", "H0307", "H0308"],
            }
            with gzip.open(metro) as f:
                network = json.load(f)
            stations = {station["id"] for station in network["stations"]}
            for station, key, other, fi, sv in (
                ("1000119", "H0010", "H0011", "Koivusaari", "Björkholmen"),
                ("1000118", "H0012", "H0013", "Lauttasaari", "Drumsö"),
                ("1000106", "H0024", "H0025", "Sörnäinen", "Sörnäs"),
                ("1000107", "H0026", "H0027", "Kalasatama", "Fiskehamnen"),
                ("1000108", "H0028", "H0029", "Kulosaari", "Brändö"),
            ):
                if station in stations:
                    calls = [stop["code"] for direction in network["directions"]
                             for stop in direction["stops"] if stop["station"] == station]
                    self.assertCountEqual(calls, [key, other])
                    platforms[key] = [key, other]
                    self.assertEqual(by_code[key], (fi, sv))
                    self.assertEqual(by_code[other], (fi, sv))
                else:
                    self.assertNotIn(key, by_code)
                    self.assertNotIn(other, by_code)
            by_id = {c["id"]: c["codes"] for c in clips}
            for key, codes in platforms.items():
                self.assertEqual(by_id[key], codes)
        for path in paths:
            with gzip.open(path) as f:
                routes = json.load(f)["routes"]
            self.assertEqual(len(routes), 32 if path == paths[-1] else 30)
            if path == paths[-1]:
                self.assertTrue({"15-0", "15-1"} <= routes.keys())
            for route in routes.values():
                self.assertTrue(route["stops"])
                for stop in route["stops"]:
                    self.assertEqual(by_code[stop["code"]], (stop["name"], stop["name_sv"]))
        print(len(by_code), "platforms,", len(clips), "clips")
        for label, series in [("duration", durations), ("peak", peaks), ("RMS", levels), ("pause", pauses)]:
            print(label, round(min(series), 4), round(max(series), 4))


if __name__ == "__main__":
    if len(sys.argv) >= 3 and sys.argv[1].endswith(".zip"):
        inputs = list(map(Path, sys.argv[1:]))
        del sys.argv[1:]
    unittest.main()
