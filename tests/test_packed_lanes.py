from base64 import b64encode
from collections import Counter
import gzip
import json
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import unittest

from qa.packed_lanes import City, audit, stations, tile_key


MATERIALS = ['asphalt pavement', 'crossing', 'meadow', 'asphalt', 'roadsetts']


def pack(key, ground, obstacle, lanes):
    i, k = map(int, key.split('_'))
    size = 4
    h = b64encode(struct.pack('<25h', *([500] * 25))).decode()
    raster = [MATERIALS.index(ground(i*size+x-1, k*size+z-1))
              for z in range(size+2) for x in range(size+2)]
    bitmap = sum(int(obstacle(i*size+x, k*size+z)) << (z*(size+1)+x)
                 for z in range(size+1) for x in range(size+1))
    return gzip.compress(json.dumps(dict(i=i, k=k, factor=1, h=h,
        blocked=b64encode(bitmap.to_bytes(4, 'little')).decode(),
        ground=b64encode(bytes(raster)).decode(),
        paths=lanes.get('paths', []), roads=lanes.get('roads', []))).encode())


def fixture(ground, obstacle=lambda x, z: False, keys=('0_0', '1_0'), lanes=None):
    lanes = {'paths': [[19, [[.5, 5, 2], [7, 5, 2]]]]} if lanes is None else lanes
    return {'city.json': json.dumps(dict(tileSize=4, cells=keys, materials=MATERIALS)).encode(),
            **{f'tiles/{key}.rc': pack(key, ground, obstacle, lanes if key == '0_0' else {})
               for key in keys}}


class PackedLanes(unittest.TestCase):
    def run_audit(self, files, owners=('0_0',)):
        return audit(City(files.__getitem__), owners)

    def test_pavement_gap_spanning_tile_boundary_then_repair(self):
        def torn(x, z):
            return 'meadow' if 3 <= x < 5 else 'asphalt pavement'
        report = self.run_audit(fixture(torn))
        row, = report['findings']
        self.assertEqual((row['kind'], row['lengthM'], row['tiles']),
                         ('surface', 2, ['0_0', '1_0']))
        self.assertEqual(row['id'], 'walk:0_0:19:surface:2.5')
        self.assertEqual(report['coverage']['walk'], {'lanes': 1, 'matched': 10, 'surface': 4})
        fixed = self.run_audit(fixture(lambda x, z: 'asphalt pavement'))
        self.assertFalse(fixed['findings'])
        self.assertEqual(tile_key(-.01, 0, 4), '-1_0')

    def test_permitted_material_changes_and_real_dead_end(self):
        self.assertFalse(self.run_audit(fixture(lambda x, z:
            'crossing' if 3 <= x < 5 else 'asphalt pavement'))['findings'])
        self.assertFalse(self.run_audit(fixture(lambda x, z:
            'meadow' if x >= 5 else 'asphalt pavement'))['findings'])
        self.assertFalse(self.run_audit(fixture(lambda x, z: 'meadow'))['findings'])

    def test_road_gap_and_occupancy_are_distinct(self):
        def torn(x, z):
            return 'meadow' if 1 <= x < 3 else 'asphalt'
        lanes = {'roads': [[27, [[.5, 5, 2], [7, 5, 2]]]]}
        files = fixture(torn, lambda x, z: x in (4, 5), lanes=lanes)
        report = self.run_audit(files)
        self.assertEqual(Counter(row['kind'] for row in report['findings']),
                         {'surface': 1, 'occupancy': 1})
        self.assertEqual(report['coverage']['road']['occupancy'], 4)

    def test_runtime_bitmap_uses_rounded_vertices_including_tile_edge(self):
        files = fixture(lambda x, z: 'asphalt', lambda x, z: x == 4 and z == 3)
        city = City(files.__getitem__)
        self.assertTrue(city.at(3.75, 2.75)[2])
        self.assertTrue(city.at(4, 2.75)[2])
        self.assertFalse(city.at(3.25, 2.75)[2])

    def test_missing_neighbor_and_different_level_are_not_surface_failures(self):
        missing = self.run_audit(fixture(lambda x, z: 'asphalt pavement', keys=('0_0',)))
        self.assertFalse(missing['findings'])
        self.assertGreater(missing['coverage']['walk']['outside-coverage'], 0)
        elevated = self.run_audit(fixture(lambda x, z: 'meadow',
            lanes={'paths': [[21, [[.5, 8, 2], [7, 8, 2]]]]}))
        self.assertFalse(elevated['findings'])
        self.assertEqual(elevated['coverage']['walk']['other-level'], 14)
        with self.assertRaisesRegex(ValueError, 'not present'):
            self.run_audit(fixture(lambda x, z: 'meadow'), ('3_0',))

    def test_arc_length_samples_not_weighted_by_vertices_and_cli(self):
        self.assertEqual([s for s, _ in stations([(0, 0, 0), (0, 0, 0),
                         (.25, 0, 0), (.7, 0, 0)])], [0, .5, .7])
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for name, content in fixture(lambda x, z: 'asphalt pavement').items():
                p = root / name
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_bytes(content)
            cli = subprocess.check_output([sys.executable, '-m', 'qa.packed_lanes', tmp, '--tile', '0_0'])
            self.assertEqual(json.loads(cli), self.run_audit(fixture(lambda x, z: 'asphalt pavement')))


if __name__ == '__main__':
    unittest.main()
