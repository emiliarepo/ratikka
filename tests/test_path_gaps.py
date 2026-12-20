from base64 import b64decode
import unittest
from unittest.mock import patch
import gzip
import json
from types import SimpleNamespace
import numpy as np
import shapely as sh
from compiler.geo import Feature, Layer
from compiler.layout import MATERIALS, ROAD, CYCLE, PAVE, GRASS, GROUND
from compiler.path_gaps import sections, repair, complete
from qa.path_gaps import window, audit

BOUNDS = (0,0,1/3,3)


def fixture(material=ROAD):
    banks = [Feature(str(i),g,dict(material=material,priority=14))
             for i,g in enumerate((sh.box(-3,-1,0,4),sh.box(1/3,-1,3,4)))]
    empty = Layer([])
    land = SimpleNamespace(sea=empty,height=lambda xy:xy[:,1]*.03,
                           in_water=lambda xy:np.zeros(len(xy),bool))
    return SimpleNamespace(land=land,surfaces=Layer(banks),streets=Layer(banks),
                           tracks=empty,platforms=empty,crossings=empty,bridges=empty,
                           buildings=empty,trees=empty,grass_beds=empty,nodes=empty,ways=empty)


class Gaps(unittest.TestCase):
    def test_modes_and_ends(self):
        for m in (ROAD,CYCLE,PAVE):
            grid = np.full((24,36),m,np.uint8)
            grid[7:16,15] = GROUND
            self.assertEqual(list(sections(grid,0,0)),[('x',m,(5,7/3,16/3,16/3))])
            grid[:,16:] = GRASS
            self.assertEqual(list(sections(grid,0,0)),[])
            self.assertEqual(repair(fixture(m),'x',m,BOUNDS).get('material'),m)

    def test_one_metre_municipal_walk_packed(self):
        from compiler.objects import encode
        from compiler.space import Space

        city = fixture(PAVE)
        city.counts = {}
        banks = [Feature(str(i), g, dict(material=PAVE, priority=14))
                 for i, g in enumerate((sh.box(1, 3, 4, 4), sh.box(14/3, 3, 8, 4)))]
        city.streets = city.surfaces = Layer(banks)
        self.assertIsNone(repair(city, 'x', PAVE, (4, 3, 5, 4)))
        space = SimpleNamespace(city=city, trackbeds=Layer([]))

        def packed():
            raw = encode(Space.textures(space, 0, 0, 3))
            return np.frombuffer(b64decode(raw), np.uint8).reshape(32, 32)

        with patch('compiler.path_gaps.T', 10), patch('compiler.space.T', 10), \
                patch('compiler.path_gaps.cells', return_value=[(0, 0, sh.box(0, 0, 10, 10))]):
            expected = packed().copy()
            self.assertTrue((expected[10:13, 13:15] == GROUND).all())
            city.tracks = Layer([Feature('track', sh.Point(4.5, 3.5), {})])
            complete(city)
            np.testing.assert_array_equal(packed(), expected)
            city.tracks = Layer([])
            expected[10:13, 13:15] = PAVE
            complete(city)
            np.testing.assert_array_equal(packed(), expected)
            self.assertEqual(city.counts['path_gaps'], 1)

    def test_narrow_walk_limits(self):
        grid = np.full((24, 36), PAVE, np.uint8)
        grid[7:10, 15:17] = GROUND
        self.assertEqual(list(sections(grid.T, 0, 0)), [('z', PAVE, (7/3, 5, 10/3, 17/3))])
        for material in (ROAD, CYCLE):
            self.assertFalse(list(sections(np.where(grid == PAVE, material, grid), 0, 0)))
        grid[9, 15:17] = PAVE
        self.assertFalse(list(sections(grid, 0, 0)))

        city = fixture(PAVE)
        bounds = (0, 0, 1/3, 1)
        self.assertIsNotNone(repair(city, 'x', PAVE, bounds))
        left, right = city.streets
        left.p['source'] = 'way'
        city.ways = Layer([Feature('way', sh.LineString([(-2, .5), (0, .5)]), {})])
        city.streets = Layer([right])
        self.assertIsNone(repair(city, 'x', PAVE, bounds))

    def test_seam(self):
        def load(key):
            a = np.zeros((38,38),np.uint8)
            a[1:-1,1:-1] = CYCLE
            a[12:20,36 if key=='-1_0' else 1] = GROUND
            return {},(None,a.tobytes(),None,3)
        city = SimpleNamespace(size=12,keys={'-1_0','0_0'},load=load)
        rows = list(sections(window(city,0,0),-4,-4))
        self.assertEqual(len(rows),1)
        self.assertEqual(rows[0][:2],('x',CYCLE))
        np.testing.assert_allclose(rows[0][2],(-1/3,11/3,1/3,19/3))
        paths = dict(routes={k:dict(points=[[-10,0,11],[10,0,11]]) for k in ('12-0','12-1')},
                     crossings=[],platforms=[],bridges=[])
        city.names = MATERIALS
        city.manifest_hash = 'test'
        city.read = lambda _:gzip.compress(json.dumps(paths).encode(),mtime=0)
        city.at = lambda x,z:('ground' if abs(x)<1/3 else 'cycle',3,False)
        report = audit(city,20)
        self.assertEqual(report,audit(city,20))
        self.assertEqual(len(report['findings']),1)
        row = report['findings'][0]
        self.assertEqual(row['tiles'],['-1_0','0_0'])
        self.assertEqual(row['status'],'candidate')
        paths['routes']={'15-1':dict(points=[[-10,0,320],[10,0,320]])}
        self.assertEqual(audit(city,150,'15')['findings'],[])
        remote=audit(city)['findings'][0]
        self.assertEqual(remote['id'],row['id'])
        self.assertEqual(remote['nearestRoute'],'15-1')
        self.assertGreater(remote['distanceM'],300)
        with self.assertRaisesRegex(ValueError,'Unknown line'):
            audit(city,150,'12')
        paths['routes']={'12-0':dict(points=[[-10,0,11],[10,0,11]])}
        city.at = lambda x,z:('ground',3 if x<0 else 6,False)
        self.assertEqual(audit(city,20)['findings'][0]['status'],'unknown')
        city.keys.remove('-1_0')
        self.assertFalse(list(sections(window(city,0,0),-4,-4)))

    def test_hazards(self):
        for name in ('tracks','platforms','crossings','bridges','buildings','trees','grass_beds'):
            city = fixture()
            setattr(city,name,Layer([Feature('hazard',sh.Point(.1,1),{})]))
            self.assertIsNone(repair(city,'x',ROAD,BOUNDS),name)
        for tags in (dict(highway='steps'),dict(barrier='gate'),dict(tunnel='yes'),
                     dict(layer='1'),dict(bridge='yes')):
            city = fixture()
            city.nodes = Layer([Feature('node',sh.Point(.1,1),tags)])
            self.assertIsNone(repair(city,'x',ROAD,BOUNDS),tags)
        city = fixture()
        city.land.in_water = lambda xy:xy[:,0]>0
        self.assertIsNone(repair(city,'x',ROAD,BOUNDS))
        city = fixture()
        city.land.height = lambda xy:np.where(xy[:,0]<0,1,1.2)
        self.assertIsNone(repair(city,'x',ROAD,BOUNDS))

    def test_mapped_banks_across_seam(self):
        city = fixture()
        left,right = city.streets
        left.p.update(source='way',priority=8)
        city.streets = Layer([right])
        city.ways = Layer([Feature('way',sh.LineString([(-2,-1),(-2,4)]),dict(highway='service'))])
        city.mainline = sh.LineString([(-20,530),(20,530)])
        city.counts = {}
        # The clipped banks continue past both ends of the 3 m test segment.
        with patch('compiler.path_gaps.cells',return_value=[
                (i,k,sh.box(i*192,k*192,(i+1)*192,(k+1)*192)) for i in (-1,0) for k in (-1,0)]):
            complete(city)
            self.assertEqual(city.counts['path_gaps'],1)
            ids = list(city.surfaces.by_id)
            complete(city)
            self.assertEqual(list(city.surfaces.by_id),ids)

    def test_authority(self):
        city = fixture()
        cover = Feature('green',sh.box(*BOUNDS),dict(priority=0,material=GRASS))
        city.surfaces = Layer([cover,*city.streets])
        patch = repair(city,'x',ROAD,BOUNDS)
        self.assertGreater(patch.get('priority'),0)
        self.assertLess(patch.get('priority'),1)
        cover.p['priority'] = 12
        self.assertIsNone(repair(city,'x',ROAD,BOUNDS))
        self.assertIsNone(repair(fixture(),'x',ROAD,(0,0,1,3)))

    def test_wider_and_mixed_walk_cycle_gaps(self):
        from compiler.layout import ASPHALT_WALK, ASPHALT_CYCLE
        # 1.0 m (3-texel) gap between PAVE and ASPHALT_WALK closes cleanly.
        grid = np.full((24, 36), PAVE, np.uint8)
        grid[7:16, 15:18] = GRASS
        grid[:, 18:] = ASPHALT_WALK
        found = list(sections(grid, 0, 0))
        self.assertEqual(found, [('x', PAVE, (5.0, 7/3, 6.0, 16/3))])
        banks = [Feature('0', sh.box(-3, -1, 0, 4), dict(material=PAVE, priority=14)),
                 Feature('1', sh.box(1, -1, 4, 4), dict(material=ASPHALT_WALK, priority=14))]
        city = fixture(PAVE)
        city.surfaces = Layer(banks)
        city.streets = Layer(banks)
        patch = repair(city, 'x', PAVE, (0, 0, 1, 3))
        self.assertIsNotNone(patch)
        self.assertEqual(patch.get('material'), PAVE)
        # Mixed CYCLE <-> ASPHALT_CYCLE up to 1.67 m also closes.
        cbanks = [Feature('c0', sh.box(-3, -1, 0, 4), dict(material=CYCLE, priority=14)),
                  Feature('c1', sh.box(4/3, -1, 4, 4), dict(material=ASPHALT_CYCLE, priority=14))]
        city.surfaces = Layer(cbanks)
        city.streets = Layer(cbanks)
        cpatch = repair(city, 'x', CYCLE, (0, 0, 4/3, 3))
        self.assertIsNotNone(cpatch)
        self.assertEqual(cpatch.get('material'), CYCLE)
