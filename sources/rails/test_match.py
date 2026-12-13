"""Run after extraction and matching, against the entire local snapshot."""
import json
import unittest

import numpy as np
from shapely import LineString, Point

from extract import LINES, OUT, PBF, digest
from match import Graph, compile_route, samples, smooth


def read(name):
    return json.loads((OUT/name).read_text())


def node(value):
    return tuple(value) if isinstance(value, list) else value


class RailTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.network = read("network.json")
        cls.graph = Graph(cls.network["ways"])
        cls.report = read("diagnostics.json")
        cls.routes = read("routes.json")["routes"]
        cls.walks = read("walks.json")
        cls.hsl = json.loads(LINES.read_text())["routes"]

    def test_inventory(self):
        self.assertEqual(self.network["sha256"], digest(PBF))
        self.assertEqual(self.report["osm_sha256"], digest(PBF))
        self.assertEqual(self.report["hsl_sha256"], digest(LINES))
        tracks = read("tracks.geojson")
        self.assertEqual(tracks["type"], "FeatureCollection")
        self.assertEqual(len(tracks["features"]), len(self.network["ways"]))
        for w, f in zip(self.network["ways"], tracks["features"]):
            self.assertEqual(f["properties"], dict(w["tags"], id=w["id"]))
            self.assertEqual(f["geometry"], dict(type="LineString", coordinates=w["xy"]))
            self.assertTrue(LineString(w["xy"]).is_valid)

    def test_all_routes(self):
        for data in (self.routes, self.walks, self.report["routes"]):
            self.assertEqual(data.keys(), self.hsl.keys())
        for key, route in self.routes.items():
            with self.subTest(key=key):
                self.assertFalse(route["fallback"])
                original = self.hsl[key]
                walk = self.walks[key]
                guide = samples(LineString(original["points"]), 5)
                coords = []
                for i, (n, way, index) in enumerate(walk):
                    n = node(n)
                    coords.append(self.graph.xy[n])
                    self.assertLessEqual(np.linalg.norm(guide[index]-coords[-1]), 22)
                    if i:
                        prev, _, j = walk[i-1]
                        self.assertGreaterEqual(index, j)
                        self.assertIn((n, way), [(v, w) for v, w, _ in self.graph.adj[node(prev)]])
                points = np.array(route["points"])
                np.testing.assert_array_equal(points, smooth(LineString(coords)))
                steps = np.linalg.norm(np.diff(points, axis=0), axis=1)
                self.assertGreater(steps.min(), 0)
                self.assertLessEqual(steps.max(), 2)
                line = LineString(points)
                self.assertAlmostEqual(line.length, route["length"], places=3)
                self.assertEqual([s["id"] for s in route["stops"]], [s["id"] for s in original["stops"]])
                last = -1
                for stop in route["stops"]:
                    self.assertTrue(last < stop["s"] <= route["length"])
                    last = stop["s"]
                    p = Point(stop["x"], stop["y"])
                    self.assertAlmostEqual(line.interpolate(last).distance(p), stop["offset"], delta=.002)
                report = self.report["routes"][key]
                self.assertLess(report["smoothing_hausdorff"], .3)
                self.assertLess(report["max_turn_deg"], 10)
                if key.startswith("12-"):
                    self.assertIn(576084801 if key == "12-0" else 1024835263, report["bridges"])
                    self.assertFalse(report["service"])
                    self.assertLess(report["hsl_hausdorff"], 7)
                    self.assertLess(report["max_turn_deg"], 5)

    def test_loop(self):
        angles = np.arange(32)*np.pi/16
        ring = np.column_stack((50*np.cos(angles), 50*np.sin(angles))).tolist()
        graph = Graph([dict(id=11, tags=dict(railway="tram", oneway="yes"),
                            nodes=list(range(32))+[0], xy=ring+ring[:1])])
        guide = LineString(ring+ring+ring[:1])
        walk = graph.walk(guide, 22)
        self.assertEqual([n for n, _, _ in walk if n == 16], [16, 16])
        self.assertAlmostEqual(LineString([graph.xy[n] for n, _, _ in walk]).length, guide.length)

    def test_disconnected_and_reverse(self):
        graph = Graph([dict(id=i, tags=dict(railway="tram", oneway="yes"),
                            nodes=[2*i, 2*i+1], xy=[[x, 0], [x+100, 0]])
                       for i, x in enumerate([0, 100], 1)])
        # Coincident endpoints are distinct OSM nodes.
        for points in ([[0, 0], [200, 0]], [[100, 0], [0, 0]]):
            route, report, path = compile_route(graph, dict(points=points, stops=[]))
            self.assertIsNone(path)
            self.assertTrue(route["fallback"] and report["fallback"])


if __name__ == "__main__":
    unittest.main()
