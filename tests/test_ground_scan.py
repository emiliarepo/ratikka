import numpy as np
import shapely as sh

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
        return scan.strip((tmp_path, h.shape, 0, 0, 0, np.array([True, True])))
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
