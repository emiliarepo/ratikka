"""Navigation geometry, exclusion zones and optional local bake."""
import unittest

import numpy as np
import shapely as sh

from compiler.geo import OUT, HEL
from compiler.marine import FLEET, clearance, compile_marine, curve


class Marine(unittest.TestCase):
    def test_sweeps(self):
        occupied = []
        for key, _, radius, _, _, points in FLEET:
            line, segments = curve(points)
            area = line.buffer(radius+1)
            self.assertTrue(all(area.disjoint(other) for other in occupied), key)
            occupied.append(area)
            for i, segment in enumerate(segments):
                a,b,c,d = np.reshape(segment, (4,2))
                np.testing.assert_allclose(a+b+c+d, points[(i+1)%len(points)], atol=1e-8)
                np.testing.assert_allclose(3*a+2*b+c, segments[(i+1)%len(points)][4:6], atol=1e-8)

    def test_bridge(self):
        bridge = dict(way='test',kind='cable',points=[[0,21,0],[400,21,0]],
                      a=0,b=400,left=7,right=8,pylon=100,piers=[200])
        paths = dict(bridges=[bridge],crossings=[])
        clearance(sh.Point(300,0).buffer(10), 10, paths, .2)
        for x in [100,200]:
            with self.assertRaisesRegex(ValueError, 'support'):
                clearance(sh.Point(x,0).buffer(10), 10, paths, .2)
        with self.assertRaisesRegex(ValueError, 'soffit'):
            clearance(sh.Point(300,0).buffer(10), 18, paths, .2)

    @unittest.skipUnless((OUT/'piers.rc').exists() and (HEL/'water.geojson').exists(),
                         'requires local city and source cache')
    def test_real_city(self):
        data = compile_marine()
        self.assertEqual(len(data['routes']),len(FLEET))
        self.assertEqual(len(data['sha256']),64)
