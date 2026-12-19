import copy
import gzip
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from metro_entrance_registry import read_registry
from metro_grouped_same_map import (
    ARCHIVE_ROLES, CHECKPOINTS, DECKS, IDENTITIES, ZERO, archive_inputs, bind_witness_page, digest,
    station_rows, validate_witnesses,
)

REGISTRY = read_registry()['stations']
ISLAND = [[0, -1, 0], [2, -1, 0], [2, -1, 1], [0, -1, 1]]
ITIS_WEST = [[x, y, z + 10] for x, y, z in ISLAND]


def fixture_pack():
    pack = {'directions': [], 'stations': []}
    for i, station in enumerate(REGISTRY):
        calls = [p for p in station['portals'] if p['pack']]
        entries = [{'id': entry, 'x': i * 10, 'y': 0, 'z': 0, 'landing': ISLAND[0]}
                   for portal in calls for entry in portal['pack']]
        entries += [{'id': p['pack'], 'x': 0, 'y': 0, 'z': 0, 'landing': ISLAND[0]}
                    for p in station.get('packOnly', [])]
        s = {'id': station['id'], 'fi': station['name'], 'platform': ISLAND, 'entrances': entries}
        if s['id'] in ('1000107', '1000111'):
            s['platforms'] = [ISLAND, ITIS_WEST]
            for e in entries:
                e['landings'] = [ISLAND[0], ITIS_WEST[0]]
        if s['id'] == '1000111':
            for e in entries:
                if e['id'] == 'n11947656005':
                    e['landings'][1] = None
                if e['id'] == 'n664811218':
                    e['landings'][0] = None
        pack['stations'].append(s)
    for direction, name in enumerate(DECKS):
        stops = [{'station': s['id'], 's': 10 * i + 1, 'code': name + str(i), 'side': 'left',
                  'stopId': name + s['id']}
                 for i, s in enumerate(REGISTRY[::1 - 2 * direction])]
        pack['directions'].append({'id': direction, 'points': [[0, 0, 0, 0], [165, 165, 0, 0]],
                                   'stops': stops})
    return copy.deepcopy(pack)


def write_archive(root):
    city = root / 'city'
    city.mkdir()
    blob = lambda v: json.dumps(v, sort_keys=True, separators=(',', ':')).encode()
    files = {role: b'fixture' for role in ARCHIVE_ROLES}
    city_sha = digest(files['city.json'])
    compact_sha = digest(blob({role: digest(files[role]) for role in ARCHIVE_ROLES
                               if role not in ('metro.rc', 'metro-world.rc')}))
    pack = fixture_pack()
    pack['releaseWorld'] = dict(manifestSha256=city_sha, inventorySha256=compact_sha)
    files['metro.rc'] = gzip.compress(blob(pack), mtime=0)
    files['metro-world.rc'] = blob({
        'schema': 'ratikka:metro-world-companion:v1',
        'core': dict(schema='ratikka:metro-world-companion-core:v1', appSourceSha256='1' * 64,
                     manifestSha256=city_sha, inventorySha256=compact_sha, metroSha256=digest(files['metro.rc'])),
    })
    for role in ARCHIVE_ROLES:
        (city / role).write_bytes(files[role])
    release = blob({role: digest(files[role]) for role in ARCHIVE_ROLES})
    (root / 'release.json').write_bytes(release)
    return digest(release)


class GroupedTopoTests(unittest.TestCase):
    def test_unique_calls_and_named_station_rooms(self):
        rows = station_rows(REGISTRY, fixture_pack())
        self.assertEqual(len(rows), 16)
        self.assertEqual(sum(len(s['worldGroups']) for s in rows), 18)
        self.assertEqual(sum(r['packedThresholdCount'] for r in rows), 38)
        west_park = rows[0]
        self.assertEqual(west_park['worldGroups'], ['2000103/island'])
        self.assertNotEqual(west_park['calls']['east']['stopId'], west_park['calls']['west']['stopId'])
        itis = rows[-1]
        self.assertEqual(itis['worldGroups'], ['1000111/east', '1000111/west'])
        self.assertEqual(itis['calls']['east']['stopId'], 'east1000111')

    def test_distinct_approaches_and_lift_stay_separate(self):
        rows = station_rows(REGISTRY, fixture_pack())
        kulo = next(r for r in rows if r['id'] == '1000108')
        self.assertEqual({(a['id'].split('/')[2], a['mode']) for a in kulo['approaches']},
                         {('1', 'walk'), ('1', 'lift'), ('2', 'walk'), ('2', 'lift')})
        self.assertTrue(all(a['physicalAcceptance'] == 'not measured by this audit' for a in kulo['approaches']))
        self.assertEqual(rows[7]['proxyIds'], ['n1369465775'])
        self.assertEqual([a['label'] for a in rows[9]['restrictedOrUnclear']], ['C', 'D', 'E', 'F', 'market-hall-link'])

    def test_itis_ordinary_east_is_not_ordinary_west(self):
        rows = station_rows(REGISTRY, fixture_pack())
        east = [a for a in rows[-1]['approaches'] if a['label'] == 'D']
        west = [a for a in rows[-1]['approaches'] if a['label'] == 'C']
        self.assertTrue(east and west)
        self.assertTrue(all(a['packedDecks'] == a['requiredDecks'] == ['east'] for a in east))
        self.assertTrue(all(a['packedDecks'] == a['requiredDecks'] == ['west'] for a in west))
        changed = fixture_pack()
        next(e for e in changed['stations'][-1]['entrances'] if e['id'] == 'n11947656005')['landings'].reverse()
        actual_d = next(a for a in station_rows(REGISTRY, changed)[-1]['approaches'] if a['label'] == 'D')
        self.assertIn('packed threshold has no east landing', actual_d['reasons'])

    def test_wrong_stop_repeats_or_skips_fail_by_named_station(self):
        changed = fixture_pack()
        changed['directions'][1]['stops'][1]['stopId'] = changed['directions'][0]['stops'][0]['stopId']
        with self.assertRaisesRegex(ValueError, '1000110 west .*duplicate'):
            station_rows(REGISTRY, changed)
        changed['directions'][0]['stops'].pop()
        with self.assertRaisesRegex(ValueError, 'ordered service calls for east'):
            station_rows(REGISTRY, changed)

    def test_mismatched_packed_threshold_names_station(self):
        changed = fixture_pack()
        changed['stations'][12]['entrances'][0]['id'] = 'missing'
        with self.assertRaisesRegex(ValueError, 'Kulosaari: unreconciled'):
            station_rows(REGISTRY, changed)

    def test_false_second_deck_rejected(self):
        changed = fixture_pack()
        changed['stations'][-1]['platforms'][0] = changed['stations'][-1]['platforms'][1]
        with self.assertRaisesRegex(ValueError, 'Itäkeskus: two-direction platform collapsed'):
            station_rows(REGISTRY, changed)

    def test_archive_identity_needs_exact_world_and_assets(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            expected = write_archive(root)
            pack, identity = archive_inputs(root, expected)
            self.assertEqual(len(station_rows(REGISTRY, pack)), 16)
            self.assertEqual(identity['companionAppSourceSha256'], '1' * 64)
            with self.assertRaisesRegex(ValueError, 'Wrong archived release.json'):
                archive_inputs(root, '0' * 64)
            (root / 'city' / 'traffic.rc').write_bytes(b'changed')
            with self.assertRaisesRegex(ValueError, 'Wrong archived traffic.rc'):
                archive_inputs(root, expected)

    def test_matching_hashes_still_need_agreeing_companion(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            write_archive(root)
            path = root / 'city' / 'metro-world.rc'
            world = json.loads(path.read_bytes())
            world['core']['inventorySha256'] = '0' * 64
            data = json.dumps(world).encode()
            path.write_bytes(data)
            rev = root / 'release.json'
            roles = json.loads(rev.read_bytes())
            roles['metro-world.rc'] = digest(data)
            rev.write_text(json.dumps(roles))
            with self.assertRaisesRegex(ValueError, 'do not match'):
                archive_inputs(root, digest(rev.read_bytes()))


class GroupedWitnessTests(unittest.TestCase):
    def setUp(self):
        self.rows = station_rows(REGISTRY, fixture_pack())
        self.identity = {'releaseSha256': '1' * 64, 'companionAppSourceSha256': '2' * 64}
        self.tmp = TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.logs = Path(self.tmp.name)
        sample = b'synthetic test only; not hardware evidence'
        proof = digest(sample)
        (self.logs / f'{proof}.log').write_bytes(sample)
        place = self.rows[-1]
        self.witness = {
            'group': '1000111/east', 'deck': 'east', 'stopId': place['calls']['east']['stopId'],
            'entered': next(a['id'] for a in place['approaches'] if a['label'] == 'D'),
            'exited': next(a['id'] for a in place['approaches'] if a['label'] == 'A'),
            'ordinaryInput': True, 'qaEnabled': False, 'rawSha256': proof,
            'zeroEvents': dict.fromkeys(ZERO, 0),
            'checkpoints': [
                dict(phase=p, identities={k: 'original-' + k for k in IDENTITIES}, stageRendered=True,
                     nativeActorRenderObserved=True, correctContact=True)
                for p in CHECKPOINTS
            ],
        }

    def audit(self, witness=None, identity=None):
        return validate_witnesses(self.rows, self.identity, dict(
            identity=identity or self.identity, groups=[self.witness if witness is None else witness]),
            self.logs)

    def test_archived_page_must_pin_the_matching_world_and_source(self):
        page = self.logs / 'index.html'
        page.write_text(
            f'<meta name="ratikka-city" content="{self.identity["releaseSha256"]}">'
            f'<meta name="ratikka-metro-source" content="{self.identity["companionAppSourceSha256"]}">')
        bind_witness_page(page, self.identity)
        with self.assertRaisesRegex(ValueError, 'not the source paired'):
            bind_witness_page(page, {**self.identity, 'companionAppSourceSha256': '3' * 64})
        with self.assertRaisesRegex(ValueError, 'different city release'):
            bind_witness_page(page, {**self.identity, 'releaseSha256': '3' * 64})

    def test_one_east_group_does_not_mark_west_or_other_station(self):
        self.assertEqual(set(self.audit()), {'1000111/east'})

    def test_late_camera_or_depth_change_fails_named_phase(self):
        self.witness['checkpoints'][2]['identities']['camera'] = 'teleport-camera'
        with self.assertRaisesRegex(ValueError, '1000111/east: original Stage'):
            self.audit()
        self.witness['checkpoints'][2]['identities']['camera'] = 'original-camera'
        self.witness['zeroEvents']['depthClears'] = 1
        with self.assertRaisesRegex(ValueError, 'actor continuity failed'):
            self.audit()

    def test_actor_and_contact_have_to_be_witnessed_in_depth(self):
        self.witness['checkpoints'][1]['nativeActorRenderObserved'] = False
        with self.assertRaisesRegex(ValueError, 'real draw/contact at hall'):
            self.audit()

    def test_qa_or_edited_receipt_cannot_bind(self):
        with self.assertRaisesRegex(ValueError, 'identity is stale'):
            self.audit(identity={**self.identity, 'companionAppSourceSha256': '3' * 64})
        self.witness['qaEnabled'] = True
        with self.assertRaisesRegex(ValueError, 'ordinary no-QA'):
            self.audit()
        self.witness['qaEnabled'] = False
        (self.logs / f"{self.witness['rawSha256']}.log").write_bytes(b'replaced')
        with self.assertRaisesRegex(ValueError, 'changed raw witness log'):
            self.audit()

    def test_sibling_door_and_wrong_call_are_not_witnesses(self):
        self.witness['stopId'] = self.rows[-1]['calls']['west']['stopId']
        with self.assertRaisesRegex(ValueError, 'wrong platform or directional call'):
            self.audit()
        self.witness['stopId'] = self.rows[-1]['calls']['east']['stopId']
        self.witness['entered'] = next(a['id'] for a in self.rows[-1]['approaches'] if a['label'] == 'C')
        with self.assertRaisesRegex(ValueError, 'wrong/unknown physical approach'):
            self.audit()
        self.witness['entered'] = '1000103/I/proxy'
        with self.assertRaisesRegex(ValueError, 'aliases and closed doors'):
            self.audit()


if __name__ == '__main__':
    unittest.main()
