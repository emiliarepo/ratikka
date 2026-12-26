import numpy as np
import pytest
import shapely as sh

from compiler import pasilansilta
from qa import ground_scan as scan


z, x = np.mgrid[:193, :193].astype(float)


def lattice(h):
    """A small city of one ground, heights in metres."""
    lat = object.__new__(scan.Lattice)
    lat.h, lat.shape, lat.x0, lat.z0 = np.rint(h*100).astype('<i2'), h.shape, 0, 0
    lat.known = np.ones((h.shape[0]//scan.T+1, h.shape[1]//scan.T+1), bool)
    return lat


def test_a_house_hides_the_ground_behind_it():
    lat = lattice(np.full((193, 193), 10.))
    lat.houses = sh.STRtree([sh.box(50, 40, 60, 60)])
    assert lat.open(np.array([55, 61, 70]), np.array([50, 50, 50])).tolist() == [False, False, True]
    assert not lat.sees([(20, 12, 50)], 100, 50)
    assert lat.sees([(20, 12, 50), (100, 12, 90)], 100, 50)
    hill = lattice(np.where((x > 40) & (x < 50), 20., 10.))
    hill.houses = lat.houses
    assert not hill.sees([(20, 12, 90)], 100, 90)


def rows(points, half=2.):
    xy, u, at = scan.stations(np.array(points, dtype=float), 4.)
    return np.column_stack((xy, u, np.full(len(xy), half), at))




def test_heights_follow_the_drawn_triangles():
    h = np.zeros((193, 193))
    h[1, 1] = 1
    lat = lattice(h)
    # The cell splits from its north-east to its south-west corner.
    assert np.allclose(lat.at([.25, .5, .75, 1], [.25, .5, .75, 1]), [0, 0, .5, 1])
    assert np.isnan(lat.at(-5, 0))


def test_a_tilted_path_shows_its_cross_fall_and_not_its_grade():
    ok, cross, grade, step = scan.flags(lattice(10+.2*z), rows([(20, 90), (120, 90)]), [])
    assert ok.all() and np.allclose(cross, 20) and np.allclose(grade, 0, atol=1e-6) and step.max() < .25


def test_a_wall_beside_a_street_is_a_step_and_no_cross_fall():
    ok, cross, _, step = scan.flags(lattice(np.where(z > 92.5, 13., 10.)), rows([(20, 90), (120, 90)]), [])
    assert ok.all() and cross.max() == 0 and np.allclose(step, 3)


def test_streets_on_a_deck_are_not_judged():
    ok, *_ = scan.flags(lattice(10+.2*z), rows([(20, 90), (120, 90)]), [sh.box(0, 80, 60, 100)])
    assert not ok[:10].any() and ok[-10:].all()


def test_teeth_need_a_face_that_turns(tmp_path):
    def cells(h):
        (tmp_path/'h').write_bytes(np.rint(h*100).astype('<i2').tobytes())
        (tmp_path/'g').write_bytes(np.full(h.shape, 6, 'u1').tobytes())
        with (tmp_path/'h').open('r+b') as high, (tmp_path/'g').open('r+b') as paint:
            return scan.strip(((high.fileno(), paint.fileno()), h.shape, 0, 0, 0, np.array([True, True])))
    straight = cells(np.where(x > 50, 13., 10.))
    skew = cells(np.where(x+.4*z > 90, 13., 10.))
    assert len(straight) and not straight[:, 4].any()
    assert skew[:, 4].any()


def test_buried_track_and_missing_deck():
    lat = lattice(np.where((x > 60) & (x < 90), 4., 10.))
    found = scan.buried(lat, [('t', [(10, 9.5, 20), (50, 9.5, 20)])], [])
    assert found and all(abs(r[2]-.5) < 1e-6 for r in found)
    line = np.array([(50., 90.), (100., 90.)])
    gap = scan.missing_decks(lat, [('w1', {'highway': 'footway'}, line)], [sh.box(0, 0, 1, 1)])
    assert abs(gap[0][2]-6) < .01
    assert scan.missing_decks(lat, [('w1', {'highway': 'footway'}, line)], [sh.box(50, 80, 100, 100)]) == []


def test_worst_places_stand_apart():
    class Audience:
        def weigh(self, x, z):
            return np.where(np.asarray(x) < 500, 1., .05)
    near = [(10+i, 10, 3.) for i in range(5)]
    out = scan.worst([('step', 1, near+[(60, 10, 3.)]), ('tilt', 1, [(900+i, 10, 9.) for i in range(40)])], Audience(), 5)
    assert [(p['lead'], p['x']) for p in out] == [('step', 10), ('tilt', 912)] and out[0]['score'] == 5


def deck(x0, x1, top, z=90.):
    return dict(way='w1', members=['w1'], axis=[x0, z, 1., 0., x1-x0, top, top, 0.], depth=.5,
                outline=[[x0, z-3], [x1, z-3], [x1, z+3], [x0, z+3]])


def test_a_bridge_must_meet_its_street_and_clear_what_passes_below():
    lat = lattice(np.where((x > 60) & (x < 90), 5., 10.))
    line = lambda *p: np.array(p, dtype=float)
    bridge = [('w1', {'highway': 'residential', 'bridge': 'yes'}, line((60, 90), (90, 90)))]
    street = ('w2', {'highway': 'residential'}, line((90, 90), (120, 90)))
    road, path = (('w3', {'highway': k}, line((75, 60), (75, 120))) for k in ('primary', 'footway'))
    good = scan.Decks([deck(59.2, 90.8, 10)])
    assert scan.loose_ends(lat, bridge, [street], good) == []
    assert scan.low_decks(lat, bridge, [road, path], good, 5.2) == []
    low = scan.Decks([deck(59.2, 90.8, 8)])
    assert np.allclose([r[2] for r in scan.loose_ends(lat, bridge, [street], low)], 2)
    found = scan.low_decks(lat, bridge, [road, path], low, 5.2)
    assert [(r[5], round(r[2], 2)) for r in found] == [('primary', 1.1)]
    # Another deck at the same place says nothing about this bridge.
    other = scan.Decks([dict(deck(59.2, 90.8, 8), members=['w9'])])
    assert scan.loose_ends(lat, bridge, [street], other) == scan.low_decks(lat, bridge, [road], other, 5.2) == []


def test_a_bridge_with_its_own_model_counts_as_drawn():
    row = [0.]*14
    row[13] = 12.
    paths = dict(crossings=[], bridges=[], pasila=dict(rows=[[-60., *row[1:]], [60., *row[1:]]]))
    shape, = scan.deck_shapes(paths)
    assert shape.area == pytest.approx(121*13, rel=.02)
    assert shape.contains(sh.Point(*pasilansilta.world([0., 6.])))


def test_the_west_end_of_junatie_counts_as_drawn():
    straight = [[0., 10., -5., 5.], [60., 10., -5., 5.]]
    further = [[100., 10., -5., 5.], [160., 10., -5., 5.]]
    paths = dict(crossings=[], bridges=[], junatie=dict(road=straight, ramp=straight, spur=further))
    assert len(scan.deck_shapes(paths)) == 3
    assert sh.union_all(scan.deck_shapes(paths)).area == pytest.approx(2*61*11, rel=.02)


def flat(job):
    """One tile as high in centimetres as the name of the city says."""
    city, files, shape, x0, z0, key = job
    scan.lattice(files[0], '<i2', shape)[:] = int(city.name)
    scan.lattice(files[1], 'u1', shape)[:] = 7
    edge = np.full(193, int(city.name), '<i2').tobytes()
    return [], [], [edge]*4


def test_the_lattice_has_no_name_on_the_disk(tmp_path):
    cache = tmp_path/'cache'
    cache.mkdir()
    for high in 300, 500:
        city = tmp_path/str(high)
        city.mkdir()
        (city/'city.json').write_text('{"cells": ["0_0"], "bounds": [0, 0, 192, 192]}')
        # The second city gets the numbers of the files of the first.
        lat = scan.Lattice(city, cache, 1, read=flat)
        assert not list(cache.iterdir())
        assert lat.at(50, 60) == high/100 and lat.g[60, 50] == 7
        del lat


def block(shape, low, high):
    from compiler.canopies import solid
    return solid(sh.orient_polygons(shape), low, high)


def level(x, z):
    return np.full(len(x), 10.)


ROOF = sh.box(0, 0, 10, 10)


def test_a_roof_on_posts_or_on_a_house_does_not_float():
    slab = block(ROOF, 13, 13.4)
    post = block(sh.box(.1, .1, .3, .3), 9.85, 13)
    house = (sh.box(10, 0, 20, 10), 9.8, 20., 10.)
    assert not scan.carried(ROOF, slab, level, [])
    assert scan.carried(ROOF, np.concatenate([slab, post]), level, [])
    assert scan.carried(ROOF, slab, level, [house])
    # A house that ends below the roof, one that floats itself and one that touches a corner carry nothing.
    assert not scan.carried(ROOF, slab, level, [(house[0], 9.8, 12., 10.)])
    assert not scan.carried(ROOF, slab, level, [(house[0], 13., 20., 10.)])
    assert not scan.carried(ROOF, slab, level, [(sh.box(10, 9, 20, 20), 9.8, 20., 10.)])


def test_a_house_floats_beside_another_but_not_inside_a_landmark():
    body = block(ROOF, 11, 20)
    assert not scan.carried(ROOF, body, level, [(sh.box(10, 0, 20, 10), 9.8, 20., 10.)])
    assert scan.carried(ROOF, body, level, [(sh.box(-5, -5, 15, 15), 9.8, 20., 10.)])
