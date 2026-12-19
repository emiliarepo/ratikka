"""Contract checks for the official inventory; not browser acceptance."""
import gzip
from hashlib import sha256
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from metro_entrance_registry import bind_receipts, cases, read_registry, validate_receipts, verify_pack


class MetroEntranceRegistryTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.stations = read_registry()['stations']
        cls.by_station = {station['id']: station for station in cls.stations}
        cls.rows = {row['id']: row for row in cases(cls.stations)}

    def test_exact_corridor_and_no_duplicate_generated_cases(self):
        self.assertEqual(len(self.stations), 16)
        self.assertEqual(len(self.rows), len(list(cases(self.stations))))
        self.assertEqual(sum(len(s['portals']) for s in self.stations), 73)
        each_direction = ('in', 'out')
        for case in self.rows.values():
            if case['test'] == 'physical-route':
                self.assertIn(case['leg'], each_direction)
                self.assertTrue(all(case['id'].rsplit('/', 1)[0] + '/' + leg in self.rows for leg in each_direction))

    def test_future_western_branch_is_not_a_public_route(self):
        row = self.rows['1000119/nonpublic/future-west']
        self.assertEqual(row['test'], 'planned-nonpublic')
        self.assertEqual(row['source'], 'https://www.lansimetro.fi/asemat/koivusaari/')
        self.assertFalse(any(case.get('place') == row['place'] and case['test'] == 'physical-route'
                             for case in self.rows.values()))

    def test_central_b_is_missing_and_kaivopiha_never_proves_it(self):
        central = self.by_station['1000103']
        actual_b = next(row for row in central['portals'] if row['label'] == 'B')
        self.assertEqual(actual_b['match'], 'missing')
        self.assertEqual(actual_b['pack'], [])
        self.assertIn('1000103/B/1/east/lift/in', self.rows)
        self.assertIn('1000103/n1369465775/proxy', self.rows)
        forum = next(row for row in central['portals'] if row['label'] == 'I')
        self.assertEqual(forum['kind'], 'shared-indoor-connection')

    def test_restrictions_and_conflicts_do_not_generate_fake_routes(self):
        for label in ('C', 'F', 'market-hall-link'):
            self.assertEqual(self.rows[f'1000105/{label}/restricted']['test'], 'closed')
        for label in ('D', 'E'):
            self.assertEqual(self.rows[f'1000105/{label}/restricted']['test'], 'retail-only')
        self.assertEqual(self.rows['1000105/D/restricted']['gameMatch'], 'wrong-availability')
        self.assertEqual(self.rows['1000107/B/evidence']['test'], 'resolve-current-access')
        self.assertFalse(any(row.startswith('1000107/B/') and row != '1000107/B/evidence' for row in self.rows))
        self.assertTrue(self.rows['1000107/B/evidence']['additionalSources'])

    def test_physical_approaches_do_not_borrow_modes_or_pack_matches(self):
        first = self.rows['1000103/A/1/east/walk/in']
        second = self.rows['1000103/A/2/east/walk/in']
        lift = self.rows['1000103/A/3/east/lift/in']
        self.assertEqual(first['pack'], ['n189437356'])
        self.assertEqual(second['pack'], [])
        self.assertEqual(lift['pack'], [])
        self.assertNotIn('1000103/A/1/east/lift/in', self.rows)
        self.assertNotIn('1000103/A/3/east/walk/in', self.rows)

    def test_multiple_approaches_and_directional_guard_are_distinct(self):
        for approach in (1, 2):
            for leg in ('in', 'out'):
                self.assertIn(f'1000109/C/{approach}/west/lift/{leg}', self.rows)
        self.assertIn('1000111/C/1/east/deny-unsupported', self.rows)
        self.assertIn('1000111/D/1/west/deny-unsupported', self.rows)
        self.assertNotIn('1000111/D/1/west/walk/in', self.rows)

    def test_strict_witness_requires_real_lift_continuity_and_no_teleport(self):
        case = self.rows['1000103/A/3/east/lift/in']
        witness = dict(id=case['id'], passed=True, evidence='artifacts/central-lift.mp4',
                       ordinaryInput=True, correctDeck=True, continuousContact=True, continuousRender=True,
                       posePreserved=True, continueVerified=True, teleported=False, actualLift=True)
        for modify, expected in (({'actualLift': False}, 'Lift was not exercised'),
                                 ({'teleported': True}, 'Shortcut used'),
                                 ({'continuousRender': False}, 'Incomplete physical witness'),
                                 ({'continueVerified': False}, 'Incomplete physical witness')):
            with self.subTest(modify=modify), self.assertRaisesRegex(ValueError, expected):
                validate_receipts([case], self.receipt({**witness, **modify}))
        self.assertEqual(validate_receipts([case], self.receipt(witness)), {case['id']})

    def test_retail_witness_must_preserve_shop_access(self):
        case = self.rows['1000105/D/restricted']
        witness = dict(id=case['id'], passed=True, evidence='artifacts/hakaniemi-retail.mp4',
                       negativeControl=True, metroAccessBlocked=True)
        with self.assertRaisesRegex(ValueError, 'Missing negative control'):
            validate_receipts([case], self.receipt(witness))
        self.assertEqual(validate_receipts([case], self.receipt(dict(witness, retailAccessPreserved=True))), {case['id']})

    def test_unresolved_access_cannot_be_waived_by_receipt(self):
        case = self.rows['1000107/B/evidence']
        with self.assertRaisesRegex(ValueError, 'Resolve official evidence'):
            validate_receipts([case], self.receipt({'id': case['id'], 'passed': True}))

    def test_pack_reconciliation_rejects_unknown_key(self):
        data = {
            'stations': [{'id': s['id'], 'entrances': [{'id': pack_id} for r in s['portals'] for pack_id in r['pack']]
                          + [{'id': r['pack']} for r in s.get('packOnly', [])]} for s in self.stations],
            'directions': [dict(id=d, stops=[{'station': s['id']} for s in self.stations[::1-2*d]]) for d in range(2)],
        }
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / 'metro.rc'
            with gzip.open(path, 'wt') as stream:
                json.dump(data, stream)
            self.assertEqual(verify_pack(self.stations, path), 38)
            data['stations'][0]['entrances'].append({'id': 'unreconciled'})
            with gzip.open(path, 'wt') as stream:
                json.dump(data, stream)
            with self.assertRaisesRegex(ValueError, 'Unreconciled pack at Tapiola'):
                verify_pack(self.stations, path)

    def test_receipt_identity_rejects_mixed_app_city_or_metro(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            pack, manifest, app = (root / n for n in ('metro.rc', 'release.json', 'index.html'))
            pack.write_bytes(b'actual tested archive')
            manifest.write_text(json.dumps({'metro.rc': sha256(pack.read_bytes()).hexdigest()}))
            city_sha = sha256(manifest.read_bytes()).hexdigest()
            app.write_text(f'<meta name="ratikka-metro-source" content="{"a" * 64}">'
                           f'<meta name="ratikka-city" content="{city_sha}">')
            receipt = dict(self.receipt(), citySha256=city_sha)
            bind_receipts(receipt, app, manifest, pack)
            with self.assertRaisesRegex(ValueError, 'another city revision'):
                bind_receipts(self.receipt(), app, manifest, pack)
            with self.assertRaisesRegex(ValueError, 'another app revision'):
                bind_receipts(dict(receipt, appSourceSha256='f' * 64), app, manifest, pack)
            pack.write_bytes(b'wrong pack')
            with self.assertRaisesRegex(ValueError, 'Metro pack is not in this city release'):
                bind_receipts(receipt, app, manifest, pack)
            manifest.write_text('{}')
            with self.assertRaisesRegex(ValueError, 'This app did not use this city release'):
                bind_receipts(receipt, app, manifest, pack)

    @staticmethod
    def receipt(*results):
        return dict(appSourceSha256='a' * 64, citySha256='b' * 64, results=list(results))
