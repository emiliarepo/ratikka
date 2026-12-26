"""Measured roofs reach only the building that the model describes."""
import json

import numpy as np
import pytest
import shapely as sh

from compiler.geo import ORIGIN
from compiler.roofs import Roofs
from compiler.sources.roofs.fetch import buildings, current, roof


def row(x, z, width, depth, low, top, spread=0., high=None):
    e, n = ORIGIN[0]+x, ORIGIN[1]-z
    return dict(low=low, roof=top, high=high or top, spread=spread, outline=sh.box(e, n-depth, e+width, n).wkt)


def test_the_roof_is_measured_from_the_lowest_wall():
    roofs = Roofs([row(0, 0, 40, 20, 9., 27.4)])
    assert roofs.heights(sh.box(.5, .3, 40.4, 20.2)) == (18.4, 18.4, False)
    assert roofs.heights(sh.box(100, 0, 140, 20)) is None
    assert Roofs().heights(sh.box(0, 0, 40, 20)) is None


def test_a_wall_from_zero_has_no_ground():
    assert Roofs([row(0, 0, 40, 20, 0., 35.)]).heights(sh.box(0, 0, 40, 20)) is None


def test_the_parts_of_a_building_count_by_their_area():
    roofs = Roofs([row(0, 0, 30, 20, 10., 20.), row(30, 0, 10, 20, 12., 40.)])
    assert roofs.heights(sh.box(0, 0, 40, 20)) == (15., 30., False)


def test_an_outline_that_the_model_half_knows_stays_unmeasured():
    assert Roofs([row(0, 0, 20, 20, 10., 20.)]).heights(sh.box(0, 0, 40, 20)) is None


def test_a_tower_in_a_larger_building_needs_a_level_roof():
    tower = sh.box(0, 0, 20, 20)
    assert Roofs([row(0, 0, 100, 20, 10., 20., spread=30.)]).heights(tower) is None
    assert Roofs([row(0, 0, 100, 20, 10., 20., spread=1.)]).heights(tower) == (10., 10., True)


def test_a_neighbour_that_touches_the_outline_does_not_lower_the_ground():
    roofs = Roofs([row(0, 0, 40, 20, 10., 20.), row(39.5, 0, 40, 20, 2., 8.)])
    assert roofs.heights(sh.box(0, 0, 40, 20))[0] == pytest.approx(10., abs=.2)


def box_faces(x, y, w, d, low, top):
    a, b, c, e = (x, y), (x+w, y), (x+w, y+d), (x, y+d)
    ring = lambda z: np.array([(*p, z) for p in (a, b, c, e, a)], float)
    wall = np.array([(*a, low), (*b, low), (*b, top), (*a, top), (*a, low)], float)
    return [ring(low), ring(top), wall]


def test_a_roof_is_the_highest_face_at_each_place():
    found = roof(box_faces(0, 0, 30, 20, 5., 15.)+box_faces(0, 0, 15, 20, 5., 25.))
    assert found['low'] == 5 and found['roof'] == pytest.approx(20., abs=.3) and found['spread'] == 10
    assert found['high'] == 25
    assert sh.from_wkt(found['outline']).area == pytest.approx(600, rel=.02)
    assert roof(box_faces(0, 0, 30, 20, 5., 15.)[2:]) is None


def test_a_reply_is_read_building_by_building():
    face = '<gml:posList>0 0 1 9 0 1 9 9 1 0 0 1</gml:posList>'
    data = f'<x><gml:featureMember>{face}{face}</gml:featureMember><gml:featureMember>{face}</gml:featureMember></x>'
    assert [len(faces) for faces in buildings(data.encode())] == [2, 1]


def test_a_file_of_an_older_version_is_fetched_again(tmp_path):
    path, new = tmp_path/'espoo.json', roof(box_faces(0, 0, 30, 20, 5., 15.))
    assert not current(path)
    path.write_text(json.dumps([new]))
    assert current(path)
    path.write_text(json.dumps([{k: v for k, v in new.items() if k != 'high'}]))
    assert not current(path)


def test_tower_levels_follow_the_plan_of_each_roof():
    from compiler.sources.roofs.parts import tiers
    base = box_faces(0, 0, 40, 30, 5, 16)
    middle = box_faces(2, 1, 25, 28, 5, 39)
    tower = box_faces(3, 5, 12, 15, 5, 80)
    assert [(y, p.area) for y, p in tiers(base+middle+tower, 5)] == [(11, 1200), (34, 700), (75, 180)]
    assert tiers(base, 5) is None
    assert tiers(base+box_faces(2, 5, 5, 6, 5, 40), 5) is None
    assert tiers(base+box_faces(2, 5, 15, 15, 5, 21), 5) is None


def test_an_upper_storey_stays_inside_its_own_street_walls():
    from hashlib import sha256
    base = row(0, 0, 40, 30, 5, 32, 50, 70)
    tower = row(0, 4, 17, 15, 5, 70)
    key = sha256(base['outline'].encode()).hexdigest()
    model = Roofs([base], {key: [(11, base['outline']), (65, tower['outline'])]})
    street = sh.box(1, 0, 40, 30)
    (low, lobby), (high, upper) = model.parts(street)
    assert (low, high) == (11, 65)
    assert lobby.equals(street) and lobby.covers(upper)
    assert upper.area == pytest.approx(240)
    assert model.parts(sh.box(1, 0, 16, 20)) is None
    assert model.parts(sh.box(1, 0, 90, 30)) is None
    assert Roofs([base]).parts(street) is None
