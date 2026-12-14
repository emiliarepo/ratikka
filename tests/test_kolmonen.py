"""Horizontal 2/3 boarding checks. No grade, terrain bake or rendering needed."""
import json

import numpy as np
import pytest
import shapely as sh
from shapely.ops import substring

from compiler import kierros, kolmonen, laiturit
from compiler.geo import CACHE, ORIGIN, read, xz, SOUTH


def test_scope_and_doors():
    assert len(kolmonen.PLATFORMS) == 81
    for key, code in (("12-1", "H0306"), ("13-0", "H0664"), ("3-0", "unknown")):
        assert kolmonen.correct(key, code, -1, 150., 65.) == (-1, 150.)
    for code, p in kolmonen.PLATFORMS.items():
        assert 1.4 < p["width"] < 5
        assert p["midOffset"] - p["length"]/2 <= -12.56
        assert p["midOffset"] + p["length"]/2 >= 12.41
        if p["length"] >= 34:
            assert p["length"]/2 - abs(p["midOffset"]) >= 17
    assert kolmonen.correct("3-1", "H0816", -1, 150., 65.) == (1, 135.)
    for code in kolmonen.PASILA:
        assert kolmonen.PLATFORMS[code] == laiturit.PLATFORMS[code]


@pytest.fixture(scope="module")
def circuit():
    if not all((CACHE / f).exists() for f in ("rails/routes.json", "rails/tracks.geojson")):
        pytest.skip("Needs matched rail cache")
    services = read(CACHE / "rails/routes.json")["routes"]
    routes = kierros.routes(services)
    for key, r in routes.items():
        r.h = np.zeros_like(r.station)
        r.finish()
        if SOUTH:  # Alignment already applied the measured boarding centres.
            continue
        for stop in r.stops:
            stop["side"], stop["s"] = kolmonen.correct(key, stop["code"], stop["side"],
                                                       stop["s"], r.lead)
    return services, routes


def test_handoffs_and_shared(circuit):
    services, routes = circuit
    kierros.verify(routes)
    positions = {}
    repeated = set()
    for r in routes.values():
        assert np.all(np.diff([t["s"] for t in r.stops]) > 0)
        for t in r.stops:
            c, s = t["code"], t["s"]
            assert t["side"] == 1 and 17 < s < r.line.length-17
            p = r.line.interpolate(s)
            if c in positions:
                repeated.add(c)
                assert positions[c].distance(p) < .002
            positions[c] = p
    assert repeated == {*kierros.TERMINALS, "H0639", "H0640"}
    assert positions.keys() == kolmonen.PLATFORMS.keys()
    for line, codes in (("11", kolmonen.PASILA), ("13", kolmonen.PASILA),
                        ("12", kolmonen.SHARED_12)):
        found = set()
        for key in (line+"-0", line+"-1"):
            path = sh.LineString(xz(services[key]["points"]))
            for t in services[key]["stops"]:
                c = t["code"]
                if c not in positions:
                    continue
                found.add(c)
                s = path.project(sh.Point(xz([t["x"], t["y"]])))
                correct = kolmonen.shared_12 if line == "12" else laiturit.correct
                side, s = correct(key, c, -1, s, 0)
                assert side == 1 and positions[c].distance(path.interpolate(s)) < .012, c
        assert found == set(codes)


def jambs(r, s, platform):
    # Straight truck chords as in route.sections and valmetSections.
    at = s + 9.6
    nose = r.pose(at)[[0, 2]]
    for offset, doors in ((1.83, (3.39, -2.88)), (0., (0.,)), (-1.83, (2.88, -3.54))):
        step = 6.4
        for _ in range(3):
            tail = r.pose(at-step)[[0, 2]]
            step += 6.4 - np.linalg.norm(nose-tail)
        u = (nose-tail)/np.linalg.norm(nose-tail)
        edge = (nose+tail)/2 + u*offset + 1.15*np.array([-u[1], u[0]])
        # Tapered ends from the Valmet body model at its widest depth.
        start, end = (-3.2, 4.18) if offset > 0 else (-4.33, 3.2) if offset < 0 else (-3.2, 3.2)
        wall = [edge + u*start, edge + u*end]
        if offset:
            inset = .355 if offset > 0 else .326
            tip = edge + np.sign(offset)*4.861*u - inset*np.array([-u[1], u[0]])
            wall.insert(2 if offset > 0 else 0, tip)
        assert sh.LineString(wall).disjoint(platform)
        for door in doors:
            half = .79 if offset else .76
            for z in (door-half, door+half):
                yield sh.Point(edge + z*u)
        at -= step
        nose = tail


def test_horizontal_fit(circuit, monkeypatch):
    from compiler import layout
    from compiler.terrain import Land

    _, routes = circuit
    land = Land.__new__(Land)
    land.routes = list(routes.values())
    monkeypatch.setattr(layout, "BOUND", sh.box(-3500, -4500, 7500, 3000))
    monkeypatch.setattr(laiturit, "PLATFORMS", {**laiturit.PLATFORMS, **kolmonen.PLATFORMS})
    tracks = layout.City.collect_tracks(land)
    spans = layout.platform_geometry(land, [], tracks)
    assert len(spans) == 81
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
    osm = CACHE / "etela/osm/features.jsonl"
    streets = CACHE / "etela/helsinki/normalized/streets.geojson"
    if not osm.exists() or not streets.exists():
        pytest.skip("Needs etelä OSM and Helsinki caches")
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
    ids = {row[1] for row in kolmonen._EDGES.values()}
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
            p = kolmonen.PLATFORMS[c]
            source = ways[p["way"][0]] if p["way"] else nodes[c]
            assert source.distance(substring(path, 12, 38)) < 8, c
            q = sh.Point(sh.shortest_line(path.interpolate(25), source).coords[-1])
            at = path.project(q)
            a, b = path.interpolate(at-1), path.interpolate(at+1)
            assert (b.x-a.x)*(q.y-a.y) > (b.y-a.y)*(q.x-a.x), c
            if c in kolmonen._EDGES:
                part = kolmonen._EDGES[c][1]
                if part:
                    hsl = sh.Point(ORIGIN + np.array([t["x"], -t["z"]]))
                    assert parts[part].distance(hsl) < 7, c
