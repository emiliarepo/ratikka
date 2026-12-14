"""Line 4 and 10 checks without a city build."""
import json

import numpy as np
import pytest
import shapely as sh
from shapely.ops import substring

from compiler import korkeus, laiturit, nelonen
from compiler.geo import CACHE, ORIGIN, read, xz
from test_kolmonen import jambs


@pytest.fixture(scope="module")
def circuit():
    if not all((CACHE / f).exists() for f in ("rails/routes.json", "rails/tracks.geojson")):
        pytest.skip("Needs matched rail cache")
    services = read(CACHE / "rails/routes.json")["routes"]
    routes = nelonen.routes(services)
    for key, r in routes.items():
        for t, source in zip(r.stops, r.props["stops"], strict=True):
            estimate = source["s"] + r.lead
            lo = max(0, estimate-65)
            raw = lo + substring(r.line, lo, estimate+65).project(sh.Point(t["x"], t["z"]))
            side, s = nelonen.correct(key, t["code"], -1, raw, r.lead)
            assert side == 1 and min(abs(t["s"]-raw), abs(t["s"]-s)) < .003
            t["side"], t["s"] = side, round(s, 3)
        r.h = korkeus._surface(r, lambda xy: np.zeros(len(xy)), nelonen.CONTROLS[key])
        r.finish()
    return services, routes


def test_circuits(circuit):
    services, routes = circuit
    assert set(routes) == {"4-0", "4-1", "10-0", "10-1"}
    assert sum(len(r.stops) for r in routes.values()) == 82
    assert len(services["4-1"]["stops"]) == 23
    assert nelonen.correct("2-0", "H0148", -1, 150., 65.) == (-1, 150.)
    table = {"2-0": {}}
    nelonen.turns(table)
    assert table["2-0"] == {}
    for key, r in routes.items():
        turn = table[key]
        assert not turn["reverse"]
        assert bool(turn.get("connector")) == (key == "4-1")
        other = routes[turn["to"]]
        last, first = r.stops[-1], other.stops[0]
        assert last["id"] == first["id"]
        assert r.line.interpolate(last["s"]).distance(other.line.interpolate(first["s"])) < .01
        assert all(t["side"] == 1 for t in r.stops)
        assert np.min(np.diff([t["s"] for t in r.stops])) > 50
        offsets = np.arange(-30, 30.01, .25)
        a = r.pose(last["s"]+offsets)[:, [0, 2]]
        b = other.pose(first["s"]+offsets)[:, [0, 2]]
        assert np.max(np.linalg.norm(a-b, axis=1)) < .025
    assert 180 < routes["4-1"].loop.sum() < 220


def test_platforms(circuit, monkeypatch):
    from compiler import layout
    from compiler.terrain import Land
    _, routes = circuit
    land = Land.__new__(Land)
    land.routes = list(routes.values())
    monkeypatch.setattr(layout, "BOUND", sh.box(-4608, -5568, 7104, 2496))
    monkeypatch.setattr(laiturit, "PLATFORMS", {**laiturit.PLATFORMS, **nelonen.PLATFORMS})
    tracks = layout.City.collect_tracks(land)
    spans = layout.platform_geometry(land, [], tracks)
    assert len(spans) == 66
    for r in land.routes:
        for t in r.stops:
            c, s = t["code"], t["s"]
            f = spans.by_id[c]
            assert f.g.is_valid and not f.g.is_empty
            path = substring(r.line, s-20, s+20)
            for point in jambs(r, s, f.g):
                d = path.project(point) - 20
                assert f.get("start") <= f.get("s")+d <= f.get("end"), (c, d)
                assert point.distance(f.g) < .41, (c, point.distance(f.g))


def test_crossings_and_sources(circuit):
    osm = CACHE / "kaari/osm/features.jsonl"
    streets = CACHE / "kaari/helsinki/normalized/streets.geojson"
    if not osm.exists() or not streets.exists():
        pytest.skip("Needs kaari OSM and Helsinki caches")
    _, routes = circuit
    crossings, ways, nodes = [], {}, {}
    with osm.open() as stream:
        for ident, tags, coords in map(json.loads, stream):
            if ident.startswith("n"):
                if tags.get("highway") == "crossing" or "crossing" in tags.get("railway", ""):
                    crossings.append(sh.Point(xz(coords)))
                if tags.get("railway") == "tram_stop" and tags.get("ref"):
                    nodes[tags["ref"]] = sh.Point(xz(coords))
            elif ident.startswith("w"):
                if "platform" in tags.values():
                    ways[ident] = sh.LineString(xz(coords))
                if "crossing" in tags.values():
                    crossings.append(sh.LineString(xz(coords)))
    tree = sh.STRtree(crossings)
    ids = {row[1] for row in nelonen._EDGES.values()}
    parts = {f["properties"]["source_id"]: sh.geometry.shape(f["geometry"])
             for f in read(streets)["features"] if f["properties"]["source_id"] in ids}
    for r in routes.values():
        for t in r.stops:
            c, s = t["code"], t["s"]
            path = substring(r.line, s-25, s+25)
            for j in tree.query(path, predicate="dwithin", distance=2):
                near = sh.shortest_line(path, crossings[j])
                d = path.project(sh.Point(near.coords[0])) - 25
                assert abs(d) > 13.26 + 1.5, (c, d)
            p = nelonen.PLATFORMS[c]
            source = ways[p["way"][0]] if p["way"] else nodes[c]
            assert source.distance(substring(path, 12, 38)) < 8, c
            q = sh.Point(sh.shortest_line(path.interpolate(25), source).coords[-1])
            at = path.project(q)
            a, b = path.interpolate(at-1), path.interpolate(at+1)
            assert (b.x-a.x)*(q.y-a.y) > (b.y-a.y)*(q.x-a.x), c
            if c in nelonen._EDGES:
                part = nelonen._EDGES[c][1]
                if part:
                    hsl = sh.Point(ORIGIN + np.array([t["x"], -t["z"]]))
                    assert parts[part].distance(hsl) < 7, c

def test_service_week(circuit):
    if not (CACHE/"hsl/schedule.json").exists():
        pytest.skip("Needs HSL cache")
    services, _ = circuit
    schedule = read(CACHE/"hsl/schedule.json")["routes"]
    for key in nelonen.CALLS:
        assert schedule[key]
        for trip in schedule[key]:
            assert len(trip["arrivals"]) == len(trip["departures"]) == len(services[key]["stops"])
