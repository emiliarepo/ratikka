"""Check the boarding fit without requiring a city bake."""
import json
from pathlib import Path

import pytest
from shapely import LineString, Point, Polygon
from shapely.ops import substring

from compiler.laiturit import PLATFORMS, correct


def test_scope_and_lead():
    assert correct("12-0", "H0870", -1, 100, 50) == (-1, 100)
    assert correct("13-0", "unknown", -1, 100, 50) == (-1, 100)
    assert correct("13-0", "H0853", -1, 3089.801 + 70, 70) == (1, 3154.711)
    for lead in (65.4, 101.25):
        for key, code, target in [
            ("13-0", "H0870", -24.49), ("11-0", "H0881", -11.50),
            ("13-1", "H0606", -5.18), ("11-1", "H0606", -5.18),
        ]:
            for projection in (0, target):
                assert correct(key, code, 1, lead + projection, lead) == (1, lead + target)


def test_platforms():
    assert len(PLATFORMS) == 35
    assert PLATFORMS["H0664"]["way"] == ["w1134268524"]
    assert PLATFORMS["H0665"]["way"] == ["w1134268525"]
    for p in PLATFORMS.values():
        assert p["width"] > 0
        assert p["length"] / 2 - abs(p["midOffset"]) >= min(19.99, p["length"] / 2)


def test_cached_fit():
    cache = Path(".local/sources")
    matched = cache / "rails/routes.json"
    osm = cache / "north/osm/features.jsonl"
    if not matched.exists() or not osm.exists():
        pytest.skip("Needs the rail match and north OSM cache")
    routes = json.loads(matched.read_text())["routes"]
    lines = {k: LineString(routes[k]["points"]) for k in
             ("11-0", "11-1", "13-0", "13-1", "12-0", "12-1")}
    wanted = {p["way"][0] for p in PLATFORMS.values()}
    with osm.open() as stream:
        ways = {i: LineString(coords) for i, _, coords in map(json.loads, stream) if i in wanted}
    locations = {}
    for key in ("13-0", "13-1", "11-0", "11-1"):
        line = lines[key]
        before, after = {
            "13-0": ("12-0", "13-1"), "13-1": ("13-0", "12-1"),
            "11-0": ("11-1", "11-1"), "11-1": ("11-0", "11-0"),
        }[key]
        prev, following = lines[before], lines[after]
        a = prev.project(Point(line.coords[0]))
        b = following.project(Point(line.coords[-1]))
        start = list(substring(prev, a - 70, a).coords)[:-1]
        end = list(substring(following, b, b + 70).coords)[1:]
        lead = LineString(start + [line.coords[0]]).length
        full = LineString(start + list(line.coords) + end)
        for stop in routes[key]["stops"]:
            code = stop["code"]
            side, s = correct(key, code, -1, stop["s"] + lead, lead)
            p = PLATFORMS[code]
            way = ways[p["way"][0]]
            pos = full.interpolate(s)
            assert pos.distance(locations.setdefault(code, pos)) < .06, code
            spans = [full.project(Point(z)) for z in way.coords]
            mid = s + p["midOffset"]
            assert abs((min(spans) + max(spans)) / 2 - mid) < .08, code
            assert abs(max(spans) - min(spans) - p["length"]) < (.4 if code == "H0880" else .1), code
            centre = Polygon(way).centroid if way.is_ring else way.centroid
            u, v = full.interpolate(mid - 1), full.interpolate(mid + 1)
            assert side == 1
            assert (v.y-u.y)*(centre.x-u.x) > (v.x-u.x)*(centre.y-u.y), code
    assert locations.keys() == PLATFORMS.keys()
