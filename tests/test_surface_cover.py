import unittest
from types import SimpleNamespace
from unittest.mock import patch

import numpy as np
import shapely as sh

from compiler.geo import Feature, Layer
from compiler.height_owners import Ground
from compiler.surface_cover import bridge_faces, crossing_faces, repair, witnesses
from qa.surface_cover import inspect


def fixture():
    square = sh.box(-4,-4,4,4)
    outline = Feature('bridge',square.exterior,dict(man_made='bridge',layer='1'))
    member = Feature('lane',sh.LineString([(0,-4),(0,4)]),
                     dict(bridge='yes',highway='cycleway',layer='1'))
    deck = dict(way='bridge',name='sample',source='outline',members=['lane'],
                outline=list(square.exterior.coords),faces=[[8,'lane',[-4,3,-4,4,3,-4,0,3,4]]])
    land = Ground(h=np.full((13,13),2.),water=np.zeros((13,13),bool))
    land.h[6,6] = 3.13
    empty = Layer([])
    owner = Feature('survey',square,dict(paatyyppi='Silta'))
    return SimpleNamespace(land=land,ways=Layer([outline,member]),streets=Layer([owner]),
                           crossings=Layer([Feature('bridge',square,deck)]),tracks=empty,
                           platforms=empty,buildings=empty,bridges=empty)


class Cover(unittest.TestCase):
    def test_exact_diagonal_and_interior(self):
        points = list(witnesses((-.8,1,.1),(-.1,2,.8),(-.1,3,.1)))
        self.assertTrue(any(abs(x+.45)<1e-8 and abs(z-.45)<1e-8 and abs(y-1.5)<1e-8
                            for x,y,z in points))
        self.assertIn((-1,3,0),list(witnesses((-4,3,-4),(4,3,-4),(0,3,4))))
        self.assertEqual(list(witnesses((0,0,1),(0,1,1),(0,2,1))),[])
        with self.assertRaises(ValueError):
            list(crossing_faces(dict(way='bad',faces=[[7,'x',[0]*8]])))

    def test_swept_grade(self):
        b = dict(way='way',a=10,b=14,points=[[0,1,0,2,0],[4,2,0,2,0]],
                 surface=dict(rows=[[0,1,2,0,.2],[4,2,3,0,.2]],bands=[['walk',0,'pave']]))
        a,c = list(bridge_faces(b))
        self.assertEqual(a[2],((0,1,1),(4,2,2),(4,2.2,3)))
        self.assertEqual(c[2],((0,1,1),(4,2.2,3),(0,1.2,2)))

    def test_missing_and_negative_tiles(self):
        city = SimpleNamespace(size=192,at=lambda x,z:None if x>=0 else ('rock',3.2,False))
        deck = fixture().crossings.by_id['bridge'].p
        row, = inspect(city,dict(bridges=[],crossings=[deck]))
        self.assertGreater(row['missing'],0)
        self.assertAlmostEqual(row['peaks'][0]['depth'],.2)
        self.assertEqual(row['peaks'][0]['tile'],'-1_-1')

    @patch.multiple('compiler.geo',X0=-6,Z0=-6)
    def test_only_under_supported_fan(self):
        city = fixture()
        city.land.h[2,2] = 3.1
        expected = city.land.h.copy()
        expected[6,6] = 2.98
        self.assertEqual(repair(city),{'bridge':{(0,0):2.98}})
        np.testing.assert_array_equal(city.land.h,expected)
        self.assertEqual(repair(city),{})

    @patch.multiple('compiler.geo',X0=-6,Z0=-6)
    def test_contradictions_and_other_levels(self):
        for attrs in [dict(tunnel='yes'),dict(layer='-1'),dict(covered='yes'),
                      dict(incline='4%'),dict(level='1'),dict(railway='platform')]:
            city = fixture()
            city.ways.by_id['lane'].p.update(attrs)
            self.assertEqual(repair(city),{},attrs)
        for key in ['platforms','tracks','bridges','buildings']:
            city = fixture()
            setattr(city,key,city.streets)
            self.assertEqual(repair(city),{},key)
        for bad in [dict(meshLevels=True),dict(source='estimated-width'),
                    dict(outline=[(0,0),(1,1),(0,1),(1,0)])]:
            city = fixture()
            city.crossings.by_id['bridge'].p.update(bad)
            self.assertEqual(repair(city),{},bad)
        city = fixture()
        city.land.h[6,6] = 4
        self.assertEqual(repair(city),{})
        city = fixture()
        city.land.water[6,6] = True
        self.assertEqual(repair(city),{})
        city = fixture()
        city.streets = Layer([])
        self.assertEqual(repair(city),{})

    @patch.multiple('compiler.geo',X0=-6,Z0=-6)
    def test_underpass_and_park_boundary(self):
        for f in [Feature('lower',sh.LineString([(-4,0),(4,0)]),dict(highway='footway')),
                  Feature('park',sh.box(0,0,2,2).exterior,dict(leisure='park'))]:
            city = fixture()
            city.ways = Layer([*city.ways,f])
            self.assertEqual(repair(city),{})

    def test_source_scan_excludes_grade_separation(self):
        import json
        from pathlib import Path
        from tempfile import TemporaryDirectory
        from qa.surface_cover import ordinary, snap

        self.assertEqual(snap(-1e-15),0)
        self.assertLess(snap(-1e-6),0)
        city = SimpleNamespace(size=192,keys={'-1_0'},meta={'sea':.2},
                               at=lambda x,z:('gravel',.24,False))
        coords = [[25496999,6673000],[25497001,6673000]]
        tags = [{},{'layer':'1'},{'covered':'yes'},{'bridge':'yes'},{'tunnel':'yes'}]
        with TemporaryDirectory() as temp:
            path = Path(temp)/'features.jsonl'
            path.write_text(''.join(json.dumps([f'w{i}',dict(highway='path',**t),coords])+'\n'
                                    for i,t in enumerate(tags)))
            result = ordinary(city,path)
        self.assertEqual(result['counts']['excludedWays'],4)
        self.assertEqual(result['counts']['outside'],2)
        self.assertEqual(result['wet'][0]['source'],'w0')

    @patch.multiple('compiler.geo',X0=-6,Z0=-6)
    def test_mesh_hole_and_inconsistent_faces(self):
        city = fixture()
        deck = city.crossings.by_id['bridge'].p
        deck['faces'] = [[8,'lane',[-.2,3,-.2,.2,3,-.2,0,3,.2]]]
        self.assertEqual(repair(city),{})
        deck['faces'].append([8,'lane',[-4,3.1,-4,4,3.1,-4,0,3.1,4]])
        self.assertEqual(repair(city),{})

    @patch.multiple('compiler.geo',X0=-6,Z0=-6)
    def test_inferred_edge_requires_exact_municipal_road_owner(self):
        city = fixture()
        deck = city.crossings.by_id['bridge'].p
        deck.update(way='lane',source='estimated-width')
        deck['faces'][0][:2] = [7,'survey']
        city.ways.by_id['lane'].p.update(highway='tertiary',lanes='2')
        city.ways = Layer([city.ways.by_id['lane']])
        self.assertEqual(repair(city),{})
        city.streets.by_id['survey'].p.update(alatyyppi='Ajorata (Silta)')
        city.ways.by_id['lane'].p['lanes'] = 'unknown'
        self.assertEqual(repair(city),{})
        city.ways.by_id['lane'].p['lanes'] = '2'
        self.assertEqual(repair(city),{'bridge':{(0,0):2.98}})

    def test_overlap_uses_shared_samples_once(self):
        from qa.surface_cover import overlap
        deck = fixture().crossings.by_id['bridge'].p
        deck['faces'] *= 2
        city = SimpleNamespace(at=lambda x,z:None if x<0 else ('ground',3.2,False))
        result = overlap(city,deck)
        self.assertEqual(result['areaM2'],32)
        self.assertEqual(result['missingM2'],16)
        self.assertEqual(result['above10cmM2'],16)


@patch.multiple('compiler.geo', X0=-6, Z0=-6)
def test_ground_path_beneath_surveyed_span_is_not_excavated():
    for path in (sh.box(-.5, -.5, .5, .5), sh.box(.75, -.25, 2., .25)):
        city = fixture()
        competing = Feature('lower', path, dict(paatyyppi='Kevyen liikenteen väylä',
                                                 alatyyppi='Jalkakäytävä'))
        city.streets = Layer([*city.streets, competing])
        before = city.land.h.copy()
        assert repair(city) == {}
        np.testing.assert_array_equal(city.land.h, before)
