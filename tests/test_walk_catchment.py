import unittest

from qa.walk_catchment import audit, flood, nearest_vertex


class Scene:
    manifest_hash = 'synthetic'

    def __init__(self, sample):
        self.at = sample


class CatchmentTests(unittest.TestCase):
    def test_components_do_not_join_diagonally_or_across_a_steep_step(self):
        points = {(0,0): 2, (1,0): 2.3, (2,0): 2.7, (2,1): 2.3}
        self.assertEqual(flood(points, (0,0)), {(0,0), (1,0)})
        points[2,0] = 2.65
        self.assertEqual(flood(points, (0,0)), set(points))
        self.assertEqual(nearest_vertex(-2.51, 3.49), (-3, 3))

    def test_unreached_target_stays_separate_until_crossing_exists(self):
        def layout(crossing):
            def at(x, z):
                material = ('asphalt pavement' if z == 0 and x != 1
                            else 'crossing' if crossing and (x,z)==(1,0) else 'asphalt')
                return material, 5, False
            return Scene(at)
        targets = [('plaza', (2,5,0))]
        before = audit(layout(False), (0,5,0), 3, targets)
        after = audit(layout(True), (0,5,0), 3, targets)
        self.assertEqual(before['targets'][0]['result'], 'not-reached-in-window')
        self.assertEqual(after['targets'][0]['result'], 'reached-in-window')
        self.assertGreater(after['reachedVertices'], before['reachedVertices'])
        self.assertTrue(after['reachesWindowEdge'])

    def test_missing_coverage_occupied_and_different_level_are_distinct(self):
        city = Scene(lambda x, z: None if x < 0 else ('pavement', 5, x==1))
        targets = [('unpacked', (-1,5,0)), ('wall', (1,5,0)),
                   ('other level', (0,7,0)), ('outside', (5,5,0))]
        report = audit(city, (0,5,0), 3, targets)
        self.assertEqual([r['result'] for r in report['targets']],
                         ['outside-coverage', 'blocked', 'other-level', 'outside-window'])
        self.assertEqual(report['coverage']['outside-coverage'], 21)
        unresolved = audit(city, (0,7,0), 3, [('ground', (0,5,0))])
        self.assertEqual(unresolved['startStatus'], 'other-level')
        self.assertEqual(unresolved['targets'][0]['result'], 'start-unresolved')

    def test_footprint_with_no_exit_reports_boundary_and_extent_separately(self):
        city = Scene(lambda x, z: ('pavement' if abs(x)+abs(z)<=1 else 'meadow', 5, False))
        r = audit(city, (0,5,0), 4, [])
        self.assertEqual((r['reachedVertices'], r['furthestReachM']), (5, 1))
        self.assertFalse(r['reachesWindowEdge'])


if __name__ == '__main__':
    unittest.main()
