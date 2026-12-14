"""Small packed fixtures for the built corridor command."""
import base64
import gzip
import json
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import unittest


def encode(data):
    return base64.b64encode(data).decode()


class Corridor(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.city = Path(temp.name)
        (self.city/'tiles').mkdir()
        (self.city/'city.json').write_text(json.dumps(dict(version=1, tileSize=192,
            materials=['street'], cells=['0_0'], sea=0)))
        self.height = 195
        stops = [dict(code=code, side=1, s=s) for code, s in [('A', 30), ('B', 100)]]
        route = dict(line='15', first=30, last=100, length=130, stops=stops,
                     points=[[20+s, 2, 60] for s in range(131)], speed=[10]*131)
        platforms = [dict(**stop, track='15-0', width=3, start=stop['s']-20, end=stop['s']+20,
                          points=[[20+stop['s']+u, 2, 60, 1, 0] for u in range(-20, 21)]) for stop in stops]
        self.paths = dict(version=1, routes={'15-0': route}, platforms=platforms, bridges=[], crossings=[])

    def review(self, expected):
        tile = dict(version=1, i=0, k=0, factor=1, h=encode(struct.pack('<h', self.height)*193**2),
                    ground=encode(bytes(194**2)), blocked=encode(bytes((193**2+7)//8)),
                    buildings=[], plants=[], props=[])
        for name, value in [('paths', self.paths), ('tiles/0_0', tile)]:
            (self.city/(name+'.rc')).write_bytes(gzip.compress(json.dumps(value).encode()))
        run = subprocess.run(['node', Path(__file__).with_name('corridor_review.mjs'), self.city, '15-0'],
                             capture_output=True, text=True)
        self.assertEqual(run.returncode, expected, run.stderr or run.stdout[:400])
        return json.loads(run.stdout)[0]

    def test_platform_and_raised_terrain(self):
        report = self.review(0)
        self.assertTrue(report['ok'])
        self.assertEqual([w['hz'] for w in report['stops'][0]['walks']], [15, 60])
        self.height = 201
        self.assertIn('terrainMm', [f['name'] for f in self.review(1)['failures']])

    def test_missing_tunnel_in_inventory(self):
        self.review(0)
        inventory = self.city/'profile.json'
        span = dict(start=48, end=50, kind='tunnel', ways=['roof'])
        inventory.write_text(json.dumps({'crossings': {'15-0': [span]}}))
        run = subprocess.run([sys.executable, Path(__file__).with_name('corridor_review.py'),
                              '--city', self.city, '--keys', '15-0', '--inventory', inventory,
                              '--out', self.city, '--headless-only'], capture_output=True, text=True)
        self.assertEqual(run.returncode, 1, run.stderr)
        row = json.loads((self.city/'geometry.json').read_text())[0]
        self.assertEqual(row['unmatched'], [span])
        self.assertFalse(row['ok'])

    def test_wrong_door_side(self):
        self.paths['routes']['15-0']['stops'][0]['side'] = -1
        self.assertEqual(len(self.review(1)['stops'][0]['missed']), 5)

    def test_low_overhead(self):
        top = [65, 6, 55, 75, 6, 55, 75, 6, 65, 65, 6, 55, 75, 6, 65, 65, 6, 65]
        self.paths['crossings'].append(dict(way='test', depth=1, axis=[65, 60, 1, 0, 10, 6, 6, 0],
            outline=[[65, 55], [75, 55], [75, 65], [65, 65]], faces=[[0, 'test', top]], rim=[]))
        report = self.review(1)
        self.assertIn('overheadDeficitM', [f['name'] for f in report['failures']])
        self.assertIn('under-test', [s['id'] for s in report['sections']])

    def test_broken_strip_between_doors(self):
        points = self.paths['platforms'][0]['points']
        points[15][1] += 30
        stop = self.review(1)['stops'][0]
        self.assertFalse(stop['missed'])
        self.assertTrue(all('blocked' in w for w in stop['walks']))


if __name__ == '__main__':
    unittest.main()
