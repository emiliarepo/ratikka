import unittest
from base64 import b64encode, b64decode
from copy import deepcopy

import numpy as np
import shapely as sh

from compiler.jokeri_station import fit, FLIGHTS, WIDTH
from qa.jokeri_walk import wall_check


class StationAccess(unittest.TestCase):
    def setUp(self):
        self.deck = dict(way='w1302561872', walls=[], lining=[], faces=['roof'])
        for _, _, start, end, low, high in FLIGHTS:
            u = np.subtract(end, start)
            u /= np.linalg.norm(u)
            v = np.array([-u[1], u[0]])
            for distance in (-3.5, .6):
                a, b = [start+distance*u+side*v for side in (-4, 4)]
                wall = [[a[0], high+2, a[1]], [b[0], high+2, b[1]]]
                self.deck['walls'].append([*wall, low-1])
                if distance < 0:
                    self.deck['lining'].append(wall)
        self.paths = dict(crossings=[self.deck])
        self.tile = dict(i=-16, k=-29, props=[['light', -2938.07, 17.59, -5439.61, 0, 1, 'lamp'],
                                            ['light', -3000, 17, -5400, 0, 1, 'street']],
                         h=b64encode(np.full((193, 193), 2250, dtype='<i2')).decode())

    def test_only_the_two_flights_open_and_the_sides_stay_closed(self):
        before = wall_check(self.paths)
        fit(self.paths, self.tile)
        after = wall_check(self.paths)
        for street, way, start, end, low, high in FLIGHTS:
            u = np.subtract(end, start)
            u /= np.linalg.norm(u)
            v = np.array([-u[1], u[0]])

            def trace(a, b):
                return [[x, low, z] for x, z in (a, b)]

            approach = trace(start-5*u, end)
            self.assertTrue(before(approach))
            self.assertFalse(after(approach))
            mid = (np.array(start)+end)/2
            for side in (-1, 1):
                self.assertTrue(after(trace(mid, mid+side*v*WIDTH)))
                self.assertTrue(after(trace(start-5*u+side*2*v, start+side*2*v)))
            step, = [f for f in self.tile['steps'] if f['source'] == [street, way]]
            self.assertEqual(step['axis'][:7], [*start, *end, WIDTH, low, high])
        self.assertEqual(self.deck['faces'], ['roof'])
        self.assertEqual(self.deck['stairLights'][0][0], 'lamp')
        self.assertEqual([p[-1] for p in self.tile['props']], ['street'])
        h = np.frombuffer(b64decode(self.tile['h']), dtype='<i2').reshape(193, 193)
        z, x = np.where(h != 2250)
        changed = sh.points(x-16*192, z-29*192)
        self.assertGreater(len(changed), 0)
        self.assertTrue(all(sh.distance(sh.LineString([start, end]), changed).min() < 1
                            for _, _, start, end, *_ in FLIGHTS))
        previous = deepcopy((self.tile, self.paths))
        fit(self.paths, self.tile)
        self.assertEqual(previous, (self.tile, self.paths))

    def test_missing_outer_panel_does_not_create_an_unbounded_exit(self):
        self.deck['walls'].pop()
        with self.assertRaises(ValueError):
            fit(self.paths, self.tile)
