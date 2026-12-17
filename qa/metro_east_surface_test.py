"""Small regressions for the old-city threshold explanation."""
import base64
import unittest

import numpy as np

from qa.metro_east_surface import approach, triangle_hit

class SurfaceTests(unittest.TestCase):
    def test_ray_only_counts_faces_in_front_and_same_height(self):
        lo=np.array([[[0,0,0],[0,2,0],[0,1,2]]])
        self.assertAlmostEqual(triangle_hit(np.array([-1.,1,.6]),np.array([3.,1,.6]),lo)[0],.25)
        self.assertEqual(len(triangle_hit(np.array([1.,1,.6]),np.array([3.,1,.6]),lo)),0)
        self.assertEqual(len(triangle_hit(np.array([-1.,3,.6]),np.array([3.,3,.6]),lo)),0)

    def test_nearest_horizontal_grid_is_not_raised_footing(self):
        class Surface:
            size=192
            keys=()
            def at(self,x,z): return 'pavement',5.067,False
        row=approach(Surface(),['Itäkeskus','C','n664811218',(10.,10.90,30.),(16.,10.9,30.)])
        self.assertTrue(row['nearestGrid']['passesDistanceOnly'])
        self.assertFalse(row['nearestGrid']['sameLevelCandidate'])
        self.assertEqual(row['belowThresholdCount'],30)
        self.assertEqual(row['shellHits'],[])

    def test_narrow_physical_wall_is_reported_despite_clear_raster(self):
        triangles=np.array([[[1,11,30],[1,14,30],[1,14,32]],[[1,11,30],[1,14,32],[1,11,32]]])
        raw=np.round((triangles-[96,0,96])*100).astype('<i2').tobytes()
        class Surface:
            size=192
            keys=('0_0',)
            def at(self,x,z): return 'pavement',11.85,False
            def load(self,key): return {'buildings':[dict(id='b743328',tri=base64.b64encode(raw).decode())]}, None
        row=approach(Surface(),['Herttoniemi','A','n418089230',(0.3,11.85,31.),(6.3,11.85,31.)])
        self.assertTrue(row['nearestGrid']['sameLevelCandidate'])
        self.assertEqual(row['blockedCount'],0)
        self.assertEqual(row['shellHits'],[dict(id='b743328',tile='0_0',rayCount=12,firstMetresFromThreshold=.7)])

if __name__=='__main__':
    unittest.main()
