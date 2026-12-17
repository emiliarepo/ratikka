"""Negative checks for the local-only 13-station preview guard."""
from copy import deepcopy
import gzip
from hashlib import sha256
import json
from pathlib import Path
import tempfile
import unittest

from metro_corridor import CORRIDOR, checked
from metro_tapiola_inventory import ROOT, H_DOOR, overlay, station_set, verify_candidate


WEST = ('M2', 'drop-off only')
EAST = ('M2', 'pick-up only')
FIXTURE = ROOT / '.local/metro-aalto/metro.rc'


@unittest.skipUnless(FIXTURE.is_file(), 'Private Aalto archive needed')
class PreviewTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.base = checked('aalto', FIXTURE)
        cls.preview = deepcopy(cls.base)
        cls.preview['experimental'] = {'id': 'tapiola-local-v1', 'surveyed': False, 'baseSha': sha256(FIXTURE.read_bytes()).hexdigest()}
        cls.preview['stations'].insert(0, {
            'id': CORRIDOR[0][0], 'fi': 'Tapiola', 'platform': cls.base['stations'][0]['platform'],
            'entrances': [{'id': H_DOOR, 'label': 'H', 'x': -7841, 'z': -554}]
        })
        for i, d in enumerate(cls.preview['directions']):
            end = i*len(d['stops'])
            d['stops'].insert(end, {'station': CORRIDOR[0][0], 'code': CORRIDOR[0][i+1], 'side': 'left'})
            terminal = 0
            for t in d['trips']:
                disposition = 'through'
                if t['line'] == 'M2' and (i == 1 or terminal < 876):
                    terminal += 1
                    disposition = (WEST if i else EAST)[1]
                t['tapiolaCall'] = disposition
                for k in ('arrivals','departures'):
                    t[k].insert(end, t[k][-1]+60 if i else t[k][0]-60)

    def decode(self, fixture=None, digest=None):
        with tempfile.TemporaryDirectory() as name:
            file = Path(name) / 'metro.rc'
            data = gzip.compress(json.dumps(self.preview if fixture is None else fixture).encode(), mtime=0)
            file.write_bytes(data)
            return verify_candidate(file, digest or sha256(data).hexdigest(), self.base, [(H_DOOR, 'H')])

    def test_self_consistency_is_not_claimed_playable(self):
        # Synthetic append tests the data gate only; not even a real platform.
        self.assertEqual(len(self.decode()['stations']), 13)

    def test_unknown_digest_rejected(self):
        with self.assertRaisesRegex(ValueError, 'Unexpected Tapiola candidate rail bytes'):
            self.decode(digest='f'*64)

    def test_missing_modeled_door_rejected(self):
        data = deepcopy(self.preview)
        data['stations'][0]['entrances'] = []
        with self.assertRaisesRegex(ValueError, 'Wrong signed Tapiola walk-up'):
            self.decode(fixture=data)

    def test_changed_existing_timetable_rejected_even_with_new_digest(self):
        data = deepcopy(self.preview)
        data['directions'][0]['trips'][2]['departures'][2] += 1
        with self.assertRaisesRegex(ValueError, 'Changed service on shared section'):
            self.decode(fixture=data)

    def test_wrong_access_rejected_even_with_monotone_schedule(self):
        data = deepcopy(self.preview)
        t = next(t for t in data['directions'][0]['trips'] if t['tapiolaCall'] == 'pick-up only')
        t['tapiolaCall'] = 'through'
        with self.assertRaisesRegex(ValueError, 'Wrong Tapiola pick-up/drop-off counts'):
            self.decode(fixture=data)

    def test_old_platform_order_cannot_move(self):
        data = deepcopy(self.preview)
        data['stations'][1], data['stations'][2] = data['stations'][2], data['stations'][1]
        with self.assertRaisesRegex(ValueError, 'Wrong Tapiola'):
            station_set(data, [(H_DOOR, 'H')])

    def test_overlay_leaves_source_pack_byte_identical(self):
        with tempfile.TemporaryDirectory() as name:
            p = Path(name)
            old, candidate = p/'metro.rc', p/'candidate.rc'
            old.write_bytes(b'old metro')
            candidate.write_bytes(b'local new metro')
            with overlay(p, candidate) as city:
                self.assertEqual((city/'metro.rc').read_bytes(), b'local new metro')
                self.assertTrue((city/'metro.rc').is_symlink())
            self.assertFalse(city.exists())
            self.assertEqual(old.read_bytes(), b'old metro')


if __name__ == '__main__':
    unittest.main()
