"""Streets on the roof of a hall."""
import copy
from types import SimpleNamespace
import unittest

import numpy as np
import shapely as sh

from compiler import road_decks, street_slabs as ss
from compiler.geo import Feature, Layer
from compiler.layout import ROAD, SETT
from qa import streets_on_rails
from scripts import slab_things

GRID = dict(x=0, z=0, step=6, rows=[[1100+10*i-5*k for i in range(12)] for k in range(12)])


def slab(hole=True):
    house = [[20, 20], [30, 20], [30, 30], [20, 30]]
    return ss.Slab(dict(id='test', rings=[[[1, 1], [55, 1], [55, 41], [1, 41]], *([house] if hole else [])], heights=GRID))


def way(name, points, **tags):
    return Feature(name, sh.LineString(points), {'highway': 'residential', **tags})


def city(ways=(), floor=5., **more):
    house = Feature('b1', sh.box(20, 20, 30, 30), {})
    return SimpleNamespace(ways=Layer(ways), streets=Layer([]), buildings=Layer([house]), crossings=Layer([]), counts={},
                           land=SimpleNamespace(height=lambda p: np.full(len(np.atleast_2d(p)), floor)), **more)


def rims(decks):
    return [(a, b) for d in decks for r in (d.p['rim'], *d.p.get('flanks', ())) for a, b in zip(r, r[1:]) if a[3]]


class SlabTest(unittest.TestCase):
    def test_records_cover_the_slab_once_and_follow_its_heights(self):
        own = slab()
        decks = list(ss.decks(city(), own, own.shape))
        self.assertAlmostEqual(sum(d.g.area for d in decks), own.shape.area, places=3)
        area = 0
        for d in decks:
            for _, _, flat in d.p['faces']:
                tri = np.reshape(flat, (-1, 3, 3))
                np.testing.assert_allclose(tri[:, :, 1], own.height(tri[:, :, [0, 2]].reshape(-1, 2)).reshape(-1, 3), atol=.006)
                u, v = tri[:, 1]-tri[:, 0], tri[:, 2]-tri[:, 0]
                area += np.abs(u[:, 0]*v[:, 2]-u[:, 2]*v[:, 0]).sum()/2
        self.assertAlmostEqual(area, own.shape.area, delta=.5)

    def test_a_street_is_asphalt_and_its_way_belongs_to_the_records_that_it_crosses(self):
        own = slab()
        decks = list(ss.decks(city([way('w1', [(-20, 10), (80, 10)]), way('w2', [(54.5, 35), (80, 35)])]), own, own.shape))
        on = [d for d in decks if 'w1' in d.p['members']]
        self.assertEqual({d.id for d in on}, {d.id for d in decks if d.g.intersects(sh.box(0, 10, 60, 10.01))})
        self.assertIn(ROAD, {f[0] for d in on for f in d.p['faces']})
        # Bricks where neither the city nor a way says what it is.
        own.finish = [(SETT, sh.box(1, 1, 55, 9.5))]
        bricks = [np.reshape(f[2], (-1, 3)) for d in ss.decks(city([way('w1', [(-20, 10), (80, 10)])]), own, own.shape)
                  for f in d.p['faces'] if f[0] == SETT]
        self.assertTrue(bricks)
        self.assertLessEqual(max(b[:, 2].max() for b in bricks), 9.5)
        # The second one only comes out from under the edge.
        self.assertFalse(any('w2' in d.p['members'] for d in decks))

    def test_railings_guard_the_drop_but_no_street_and_no_house(self):
        own = slab()
        ways = [way('w1', [(-20, 10), (80, 10)])]
        guarded = rims(ss.decks(city(ways), own, own.shape))
        self.assertTrue(guarded)
        street, house = sh.LineString([(-20, 10), (80, 10)]), sh.box(20, 20, 30, 30)
        for a, b in guarded:
            middle = sh.Point((a[0]+b[0])/2, (a[2]+b[2])/2)
            self.assertGreater(middle.distance(street), 2)
            self.assertGreater(middle.distance(house), 1)
            self.assertLess(own.shape.exterior.distance(middle), .05)
        # On a bank as high as the slab nobody falls.
        self.assertFalse(rims(ss.decks(city(ways, floor=11.6), own, own.shape)))

    def test_a_mapped_bridge_ends_on_the_slab_and_not_on_the_floor_of_the_hall(self):
        own = slab(hole=False)
        place = city([way('w1', [(20, 10), (20, 41)]), way('w2', [(20, 41), (20, 90)], bridge='yes', layer='1'),
                      way('w3', [(20, 90), (20, 140)])])
        place.crossings = Layer(ss.decks(place, own, own.shape))
        bridge = [f for f in place.ways if f.id == 'w2']
        ends = road_decks.levels(place.ways, bridge, place.crossings, place.land)['w2']
        self.assertAlmostEqual(ends[0][1], float(own.height([(20, 41)])[0]), delta=.05)
        self.assertEqual(ends[-1][1], 5.)
        # Without the slab it starts on the floor, like every bridge on ordinary ground.
        self.assertEqual(road_decks.levels(place.ways, bridge, Layer([]), place.land)['w2'][0][1], 5.)

    def test_the_recorded_slabs_are_sound(self):
        for own in ss.load():
            self.assertTrue(own.shape.is_valid)
            x0, z0, x1, z1 = own.shape.bounds
            rows, cols = own.rows.shape
            self.assertTrue(own.grid['x'] <= x0 and own.grid['z'] <= z0)
            self.assertTrue(own.grid['x']+(cols-1)*own.grid['step'] >= x1 and own.grid['z']+(rows-1)*own.grid['step'] >= z1)


class ThingsTest(unittest.TestCase):
    def test_lamps_and_trees_stand_on_the_slab(self):
        tile = dict(props=[['light', 10, 5, 10, 0, 1, 'n1'], ['light', 70, 5, 10, 0, 1, 'n2'], ['light', 25, 5, 25, 0, 1, 'n3']],
                    plants=[[10, 5, 12, 8, 'linden', 1, 'n4'], [12, 5, 12, 1, 'bush', 1], [12, 10.5, 14, 8, 'linden', 1, 'n5']])
        own = slab()
        self.assertEqual(slab_things.stand(tile, own), 2)
        self.assertAlmostEqual(tile['props'][0][2], float(own.height([(10, 10)])[0]), delta=.01)
        # Beside the slab, in the hole of a hall, on the floor below and on the bank nothing moves.
        self.assertEqual([p[2] for p in tile['props'][1:]], [5, 5])
        self.assertEqual([p[1] for p in tile['plants'][1:]], [5, 10.5])
        self.assertEqual(slab_things.stand(tile, own), 0)


    def test_a_zebra_crossing_is_painted_on_the_slab_once(self):
        own = slab()
        decks = [d.p for d in ss.decks(city(), own, own.shape)]
        tile = dict(i=0, k=0, crosswalks={'n1': ['w1', 'w2', False, [[2200, 500, 2600, 500, 2600, 550, 2200, 550]]],
                                          'n2': ['w1', 'w2', False, [[9000, 500, 9400, 500, 9400, 550, 9000, 550]]]})
        slab_things.painted(decks, list(slab_things.stripes(tile)))
        paint = np.concatenate([np.reshape(f[2], (-1, 3)) for d in decks for f in d['faces'] if f[1] == 'zebra'])
        np.testing.assert_allclose(paint[:, 1], own.height(paint[:, [0, 2]])+slab_things.PAINT, atol=.016)
        self.assertEqual((paint[:, 0].min(), paint[:, 0].max()), (22, 26))
        tri = np.reshape(next(f[2] for d in decks for f in d['faces'] if f[1] == 'zebra'), (-1, 3, 3))
        up = np.cross(tri[:, 1]-tri[:, 0], tri[:, 2]-tri[:, 0])[:, 1]
        self.assertTrue((up > 0).all())
        was = copy.deepcopy(decks)
        slab_things.painted(decks, list(slab_things.stripes(tile)))
        self.assertEqual(decks, was)

    def test_the_edge_of_a_slab_meets_the_ground_beside_it(self):
        own = slab()
        decks = [d.p for d in ss.decks(city(), own, own.shape)]
        # Level with the street in the west, and a wall in the east.
        ground = SimpleNamespace(at=lambda p: np.where(p[:, 0] < 30, own.height(p)-.2, 5.))
        slab_things.meet(decks, own, ground)
        points = np.concatenate([np.reshape(f[2], (-1, 3)) for d in decks for f in d['faces']]+[np.array(d['rim'])[:, :3] for d in decks])
        off = points[:, 1]-own.height(points[:, [0, 2]])
        west, east = points[:, 0] < 1.01, points[:, 0] > 54.99
        np.testing.assert_allclose(off[west], -.2, atol=.011)
        np.testing.assert_allclose(off[east], 0, atol=.011)
        np.testing.assert_allclose(off[(points[:, 0] > 4) & (points[:, 0] < 17) & (points[:, 2] > 4) & (points[:, 2] < 38)], 0, atol=.011)

    def test_the_mapped_trees_on_the_square_of_a_station_go(self):
        own = slab()
        own.finish = [(SETT, sh.box(5, 5, 15, 15))]
        tile = dict(props=[['light', 10, 5, 10, 0, 1, 'n1']], plants=[[10, 5, 12, 8, 'linden', 1, 'n4'], [18, 5, 12, 8, 'linden', 1, 'n5']])
        self.assertEqual(slab_things.stand(tile, own), 3)
        self.assertEqual([p[6] for p in tile['plants']], ['n5'])


class RailsTest(unittest.TestCase):
    def found(self, ground, decks=()):
        rail = np.array([[x, 5., 0.] for x in np.arange(0, 40, 2.)])
        surface = SimpleNamespace(ground=lambda x, z: ground, at=lambda x, z: max(decks, default=None))
        return streets_on_rails.lying(rail, surface, [['w1', 'road', None, 0, 3, 'Street', [20, -30, 20, 30]]])

    def test_a_street_on_the_rails_is_found(self):
        self.assertEqual([q[3:] for q in self.found(5.4)], [('w1', 'Street')])
        self.assertTrue(self.found(5.4, [5.2]))

    def test_a_street_on_a_deck_a_hill_or_below_the_track_is_not(self):
        for ground, decks in ((5.4, [10.9]), (11., ()), (1., ())):
            self.assertFalse(self.found(ground, decks))


if __name__ == '__main__':
    unittest.main()
