import json
import math
import unittest
from datetime import date

from convert import CACHE, locate, remove_spikes, seconds, service_days


class ConversionTests(unittest.TestCase):
    def test_calendar_exceptions(self):
        day = date(2026, 12, 14)
        regular = dict(service_id="a", start_date="20261214", end_date="20261214", monday="1")
        exceptions = [dict(service_id=k, date="20261214", exception_type=e)
                      for k, e in [("a", "2"), ("b", "1")]]
        result = service_days([regular], exceptions, [day])
        self.assertEqual(result["a"], set())
        self.assertEqual(result["b"], {day.isoformat()})
        self.assertEqual(seconds("25:10:30"), 90630)

    def test_loop(self):
        points = [[0, 0], [100, 0], [100, 100], [0, 100], [0, 0]]
        matches, length = locate(points, [(0, 0), (100, 101), (0, 0)])
        self.assertEqual(matches, [(0, 0), (200, 1), (400, 0)])
        self.assertEqual(length, 400)

    def test_backtracking(self):
        points = [[0, 0], [50, 0], [40, 0], [70, 0]]
        self.assertEqual(remove_spikes(points), [[0, 0], [40, 0], [70, 0]])
        corner = [[0, 0], [50, 0], [50, 10], [0, 10]]
        self.assertEqual(remove_spikes(corner), corner)

    @unittest.skipUnless((CACHE / "schedule.json").exists(), "run converter for integration check")
    def test_week(self):
        lines, schedule = [json.loads((CACHE / f"{n}.json").read_text(encoding="utf-8"))
                           for n in ("lines", "schedule")]
        self.assertEqual(lines["sha256"], schedule["sha256"])
        routes = lines["routes"] | schedule["variants"]
        self.assertEqual(routes.keys(), schedule["routes"].keys())
        for line in [*range(1, 14), 15]:
            for direction in (0, 1):
                self.assertIn(f"{line}-{direction}", lines["routes"])
        for key, route in routes.items():
            with self.subTest(key=key):
                pts, stops = route["points"], route["stops"]
                self.assertTrue(all(0 < math.dist(a, b) < 500 for a, b in zip(pts, pts[1:])))
                self.assertTrue(all(a["s"] < b["s"] for a, b in zip(stops, stops[1:])))
                self.assertTrue(all(0 <= p["s"] <= route["length"] and p["offset"] < 30 for p in stops))
                for run in schedule["routes"][key]:
                    self.assertEqual(len(run["arrivals"]), len(stops))
                    self.assertEqual(len(run["departures"]), len(stops))
                    times = [t for pair in zip(run["arrivals"], run["departures"]) for t in pair]
                    self.assertEqual(times, sorted(times))
        for direction in (0, 1):
            stops = routes[f"12-{direction}"]["stops"][::1 if direction == 0 else -1]
            self.assertEqual(stops[0]["name"], "Rautatientori")
            self.assertEqual(stops[-1]["name"], "Yliskylän keskusta")
            self.assertIn("Korkeasaari", [s["name"] for s in stops])
