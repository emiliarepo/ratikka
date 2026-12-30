import hashlib
import gzip
from io import BytesIO
import json
from pathlib import Path
import ssl
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import MagicMock, patch
from urllib.error import HTTPError

from scripts import city_release as release, package_site, sync_city_r2 as sync


def test_every_file_of_the_client_may_go_on_the_public_site():
    files = package_site.git('ls-files', 'web/').decode().splitlines()
    skipped = 'web/audio/speech/', 'web/audio/tracks/'
    assert files and [f for f in files if not f.startswith(skipped) and not package_site.known(f)] == []
    assert package_site.known('web/materials/bark.webp') and not package_site.known('web/materials/draft.webp')
    assert not package_site.known('web/city/city.json') and not package_site.known('web/materials/draft.png')


def packed(obj):
    return gzip.compress(json.dumps(obj).encode(), mtime=0)


class CityRelease(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.city = Path(tmp.name)
        self.files = {name: b'asset' for name in set(release.BUNDLES) | release.EXTRAS}
        self.meta = {
            'extras': sorted(release.EXTRAS), 'partial': False, 'tileHeights': 'hPlanes', 'tileSize': 192,
            'cells': sorted(release.WEST), 'counts': {'landcover_hsy': 58370, 'parked_car': 96},
            'service': {'week': '2026-12-14', 'runs': 18827},
        }
        self.files['city.json'] = json.dumps(self.meta).encode()
        self.files['marine.rc'] = packed({'marks': [0]*182})
        for cell in self.meta['cells']:
            i, k = map(int, cell.split('_'))
            self.files[f'tiles/{cell}.rc'] = packed({'i': i, 'k': k, 'hPlanes': 'encoded'})
        routes = {key: [] for key in release.DIRECTIONS}
        routes['12-0'] = [0]*18827
        self.files['network.rc'] = self.files['timetable.rc'] = packed({'routes': routes, 'week': '2026-12-14'})
        self.files['paths.rc'] = packed({'routes': routes, 'platforms': [{'code':'H0872'}, {'code':'H0873'}]})
        self.metro = {
            'week': '2026-12-14',
            'stations': [{'id': key, 'entrances': [{'x': -5041, 'z': 734}]} for key in release.STATIONS],
            'directions': [{'id': i, 'stops': [{'station': key} for key in release.STATIONS[::1-2*i]],
                            'trips': [0]*1919} for i in [0, 1]]
        }
        self.files['metro.rc'] = packed(self.metro)

    def verify(self):
        for name, data in self.files.items():
            dest = self.city / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(data)
        marker = release.inventory(self.city)
        revision = release.sha(marker)
        release.verify_release(lambda name: marker if name == 'release.json' else self.files[name], revision)
        return marker, revision

    def test_partial_and_mixed_city_rejected(self):
        self.verify()
        with self.assertRaisesRegex(ValueError, 'inventory'):
            release.verify_release(lambda name: b'{}', '0'*64)
        with self.assertRaisesRegex(ValueError, 'Digest mismatch'):
            release.verify_release({'release.json': release.inventory(self.city), 'city.json': b'legacy'}.__getitem__,
                                   release.sha(release.inventory(self.city)))
        for key, bad in [
            ('metro.rc', packed(dict(self.metro, stations=self.metro['stations'][2:]))),
            ('marine.rc', packed({'marks': []})),
            ('tiles/-27_3.rc', self.files['tiles/-21_6.rc']),
            ('tiles/-20_5.rc', self.files['tiles/-19_5.rc']),
            ('city.json', json.dumps(dict(self.meta, cells=['-21_6'])).encode()),
            ('network.rc', packed({'routes': {}, 'week': '2026-12-14'})),
            ('network.rc', packed({'routes': {}, 'week': '2026-12-21'})),
        ]:
            with self.subTest(key=key), patch.dict(self.files, {key: bad}), self.assertRaises(ValueError):
                self.verify()

    def test_staged_bytes_and_marker_last(self):
        marker, revision = self.verify()
        writes = []
        with patch.object(sync, 'store', side_effect=lambda key, data, config: writes.append(key)):
            with self.assertRaises(ValueError):
                sync.upload_city(self.city, marker, '0'*64, None)
            self.assertFalse(writes)
            sync.upload_city(self.city, marker, revision, None)
            prefix = 'city/r/' + revision + '/'
            self.assertEqual(writes[-1], prefix+'release.json')
            self.assertEqual(set(writes[:-1]), {prefix+name for name in self.files})
            writes.clear()
            (self.city / 'metro.rc').write_bytes(b'changed')
            with self.assertRaisesRegex(ValueError, 'changed'):
                sync.upload_city(self.city, marker, revision, None)
            self.assertNotIn(prefix+'release.json', writes)

    def test_conditional_upload_requires_byte_match(self):
        config = ('bucket', 'test.invalid', 'test', 'test')
        for actual in [b'new', b'old']:
            response = BytesIO(actual)
            response.status = 200
            with patch.object(sync.urllib.request, 'urlopen', side_effect=[
                HTTPError('https://test.invalid', 412, 'existing', None, None), response
            ]) as send:
                if actual == b'new':
                    sync.store('city/r/test/a', b'new', config)
                else:
                    with self.assertRaisesRegex(ValueError, 'mismatch'):
                        sync.store('city/r/test/a', b'new', config)
                put, get = [call.args[0] for call in send.call_args_list]
                self.assertEqual(put.get_header('If-none-match'), '*')
                self.assertIn('if-none-match', put.get_header('Authorization'))
                self.assertEqual(get.method, 'GET')

    def test_upload_survives_a_dropped_connection(self):
        config = ('bucket', 'test.invalid', 'id', 'secret')
        reply = MagicMock()
        reply.__enter__.return_value = reply
        reply.status, reply.read.return_value = 200, b'new'
        with patch.object(sync.time, 'sleep'):
            with patch.object(sync.urllib.request, 'urlopen', side_effect=[
                    ssl.SSLError('bad record mac'), HTTPError('https://test.invalid', 503, 'busy', None, None),
                    reply, reply]) as send:
                sync.store('city/r/test/a', b'new', config)
                self.assertEqual(send.call_count, 4)
            denied = HTTPError('https://test.invalid', 403, 'denied', None, None)
            with patch.object(sync.urllib.request, 'urlopen', side_effect=denied) as send:
                with self.assertRaises(HTTPError):
                    sync.store('city/r/test/a', b'new', config)
                self.assertEqual(send.call_count, 1)

    def test_selects_pin_from_exact_commit(self):
        rev = 'f'*64
        with patch.object(package_site, 'git', side_effect=[b'', b'deploy/city.sha256\n', rev.encode()]) as git:
            self.assertIsNone(package_site.pinned_city('legacy'))
            self.assertEqual(package_site.pinned_city('candidate'), rev)
            git.assert_called_with('show', 'candidate:deploy/city.sha256')
        for bad in [b'', b'../old', b'abc']:
            with patch.object(package_site, 'git', side_effect=[b'deploy/city.sha256\n', bad]), self.assertRaises(ValueError):
                package_site.pinned_city('bad')
        source = b'100644 blob ' + b'c'*40 + b'\tsrc/main.ts\0'
        pins = (b'100644 blob ' + b'a'*40 + b'\tdeploy/city.sha256\0' +
                b'100644 blob ' + b'b'*40 + b'\tdeploy/metro-release.sha256\0')
        producer = 'd'*64
        with patch.object(package_site, 'git', side_effect=[pins+source, b'deploy/metro-release.sha256',
                                                           f'{rev} {producer}\n'.encode()]):
            html = package_site.pinned_html(b'<head></head>', 'candidate', rev)
        self.assertIn(f'name="ratikka-city-producer" content="{producer}"'.encode(), html)
        self.assertIn(b'name="ratikka-metro-source" content="' + hashlib.sha256(source).hexdigest().encode(), html)
        self.assertIn(b'name="ratikka-city" content="' + rev.encode(), html)
        self.assertIn(b'name="ratikka-app" content="candidate"', html)

    def test_producer_pin_cannot_move_to_another_city(self):
        for pin in ['a'*64+' '+'b'*64, 'f'*64+' bad', 'f'*64+' '+'b'*64+' extra']:
            with patch.object(package_site, 'git', side_effect=[b'pin', pin.encode()]), self.assertRaises(ValueError):
                package_site.city_producer('candidate', 'f'*64, 'c'*64)
        with patch.object(package_site, 'git', return_value=b''):
            self.assertEqual(package_site.city_producer('legacy', 'f'*64, 'c'*64), 'c'*64)

    def test_live_check_compares_every_deployed_script(self):
        dist = self.city / 'dist'
        site = {'index.html': b'front page', 'news.html': b'news', 'again/index.html': b'again',
                'play/index.html': b'<meta name="ratikka-app" content="commit">',
                'data.html': b'<meta name="ratikka-app" content="commit">',
                'identity/ratikka-helsinki.png': b'png', 'app/main-AAAA.js': b'main', 'app/hall-BBBB.js': b'hall'}
        for name, data in site.items():
            (dist / name).parent.mkdir(parents=True, exist_ok=True)
            (dist / name).write_bytes(data)
        live = {**site, '': site['index.html'], 'play/': site['play/index.html'], 'again/': b'again', 'city/city.json': b'{"cells":["0_0"]}', 'city/tiles/0_0.rc': b'0' * 65}
        headers = {('again/', 'Cross-Origin-Opener-Policy'): 'same-origin', ('play/', 'Cache-Control'): 'no-store'}
        with patch.object(release, 'git', return_value=b'commit'), patch.object(release, 'pinned_city', return_value=None), \
                patch.object(release, 'fetch_public', side_effect=lambda _, path: live[path]), \
                patch.object(release, 'fetch_header', side_effect=lambda _, path, name: headers.get((path, name))):
            release.check_pages('https://test.invalid', dist, True)
            # Pages answers a script that is not there yet with a page.
            live['app/hall-BBBB.js'] = b'<!doctype html>'
            with self.assertRaisesRegex(ValueError, 'Stale app/hall-BBBB.js'):
                release.check_pages('https://test.invalid', dist, True)
            headers.pop(('again/', 'Cross-Origin-Opener-Policy'))
            with self.assertRaisesRegex(ValueError, 'shares a process'):
                release.check_pages('https://test.invalid', dist, True)

    def test_pages_pretty_url_only_for_credits(self):
        for path, target in [('data.html', 'data'), ('city/r/abc/metro.rc', 'city/metro.rc')]:
            response = BytesIO(b'ok')
            response.url = 'https://test.invalid/' + target
            response.status = 200
            with patch.object(release.urllib.request, 'urlopen', return_value=response) as send:
                if path == 'data.html':
                    self.assertEqual(release.fetch_public('https://test.invalid/', path), b'ok')
                else:
                    with self.assertRaisesRegex(ValueError, 'Bad response'):
                        release.fetch_public('https://test.invalid', path)
                self.assertEqual(send.call_args.args[0].get_header('User-agent'), 'ratikka-ci-smoke/1.0')
