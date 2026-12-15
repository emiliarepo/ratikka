import unittest

import shapely as sh

from qa.jokeri_walk import links, use, wall_check, review


class ExitTargets(unittest.TestCase):
    def test_explicit_access(self):
        tags = dict(highway='cycleway', foot='designated')
        self.assertEqual(use(tags), 'unknown')
        self.assertEqual(use(dict(tags, segregated='no')), 'shared')
        self.assertEqual(use(dict(tags, segregated='yes')), 'separated')
        self.assertIsNone(use(dict(highway='cycleway', segregated='no')))
        for restriction in [dict(layer='-1'), dict(level='1'), dict(tunnel='yes'),
                            dict(access='private'), dict(foot='no'), dict(bridge='yes')]:
            self.assertIsNone(use(dict(tags, **restriction)))
        self.assertEqual(use(dict(highway='footway')), 'foot')
        self.assertIsNone(use(dict(highway='steps')))

    def test_shared_vertex(self):
        approach = sh.LineString([(0, 0), (3, 0), (4, 1)])
        shared = sh.LineString([(4, 6), (4, 1)])
        origin = sh.Point(1, .2)
        self.assertEqual(list(links(approach, origin, {(4, 1): [('w1', shared)]})),
                         [('w1', [(1, 0), (3, 0), (4, 1), (4, 4)])])
        self.assertEqual(list(links(approach, origin, {(4, 1.01): [('w1', shared)]})), [])

    def test_wall_clearance_at_walk_level(self):
        hits = wall_check({'crossings': [dict(way='bore', lining=True,
                          walls=[[[0, 8, 0], [1, 8, 0], 2]])]})
        self.assertEqual(hits([[.5, 3, -1], [.5, 3, 1]]), {'bore'})
        self.assertEqual(hits([[.5, 9, -1], [.5, 9, 1]]), set())
        self.assertEqual(hits([[.5, 0, -1], [.5, 0, 1]]), set())
        self.assertEqual(hits([[1.31, 3, -1], [1.31, 3, 1]]), {'bore'})
        self.assertEqual(hits([[1.33, 3, -1], [1.33, 3, 1]]), set())

    def test_no_pass_through_wall_or_separated_lane(self):
        row = dict(reached=True, walls=[], role='shared', via=None,
                   trials=[dict(finish='asphalt cycleway', kinds=['platform', 'asphalt cycleway'])])
        self.assertEqual(review(row), 'candidate')
        self.assertEqual(review(dict(row, via='w1')), 'check lane')
        self.assertEqual(review(dict(row, walls=['bore'])), 'wall')
        self.assertEqual(review(dict(row, role='separated')), 'check lane')
        self.assertEqual(review(dict(row, role='foot')), 'check surfaces')
