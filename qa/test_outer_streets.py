import unittest

import shapely as sh

from qa.outer_streets import Feature, enrich, fixture
from compiler.layout import ASPHALT_WALK, PAVE

X = -6144
EXTENT = sh.box(X-90, -100, X+90, -1)


def line(name, z, **tags):
    return Feature(name, sh.LineString([(X-80,z), (X+80,z)]), tags)


def street(**tags):
    return line('road', -50, highway='residential', width='6', **tags)


def added(city):
    return sh.union_all([f.g for f in city.surfaces if f.id.startswith('outer-')])


class Outer(unittest.TestCase):
    def test_seam_and_trees(self):
        ways = [street(), line('path', -40, highway='footway', surface='asphalt', width='2')]
        city = fixture(ways)
        enrich(city, EXTENT)
        self.assertEqual(city.surfaces.by_id['path'].get('material'), ASPHALT_WALK)
        self.assertTrue(added(city).covers(sh.box(X-60,-46.99,X+60,-41.01)))
        self.assertGreater(len(city.trees), 5)
        self.assertTrue(all(added(city).covers(t.g) for t in city.trees))
        self.assertAlmostEqual(sum(f.g.area for f in city.surfaces if f.id.startswith('outer-')),
                               added(city).area)
        other = fixture(ways[::-1])
        enrich(other, EXTENT)
        self.assertEqual(set(city.trees.by_id), set(other.trees.by_id))

    def test_side_and_separate(self):
        city = fixture([street(sidewalk='left')])
        enrich(city, EXTENT)
        self.assertTrue(added(city).covers(sh.Point(X,-54)))
        self.assertFalse(added(city).covers(sh.Point(X,-46)))
        for tags in [dict(sidewalk='separate'), dict(sidewalk='no'), dict(sidewalk='both', tunnel='yes'),
                     dict(sidewalk='both', bridge='yes'), dict(sidewalk='both', layer='1'),
                     dict(sidewalk='both', access='private')]:
            city = fixture([street(**tags)])
            enrich(city, EXTENT)
            self.assertTrue(added(city).is_empty)

    def test_reservations(self):
        obstacles = [dict(railway='rail'), dict(highway='motorway'), dict(barrier='wall'),
                     dict(highway='service', tunnel='yes'), dict(waterway='stream')]
        for tags in obstacles:
            city = fixture([street(sidewalk='both'), line('cut', -54, **tags),
                            line('row', -54, natural='tree_row')])
            enrich(city, EXTENT)
            self.assertFalse(added(city).covers(sh.Point(X,-54)))
            self.assertFalse(len(city.trees))
        for layer in ('streets','sea','buildings'):
            block = Feature('block', sh.box(X-85,-56,X+85,-53), {})
            city = fixture([street(sidewalk='both')], **{layer:[block]})
            enrich(city, EXTENT)
            self.assertEqual(added(city).intersection(block.g).area, 0)

    def test_records_and_core(self):
        row = line('row', -50, natural='tree_row')
        node = Feature('node', sh.Point(X+4,-50), {'natural':'tree'})
        city = fixture([row, line('duplicate', -50, natural='tree_row')], [node])
        enrich(city, EXTENT)
        self.assertEqual(len(city.trees), 19)
        self.assertFalse(city.trees.touches(node.g, 3.99))
        core = Feature('inside', sh.LineString([(10,10),(50,10)]), dict(highway='footway',surface='asphalt'))
        city = fixture([core])
        enrich(city, sh.box(0,0,100,100))
        self.assertEqual(city.surfaces.by_id['inside'].get('material'), PAVE)
