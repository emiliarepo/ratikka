"""Do not open a browser to test rejection of raw or stale release inputs."""
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
import json
import unittest

from metro_relay_preflight import PreflightError, preflight, sha


@contextmanager
def relay(files):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            if self.path not in files:
                self.send_error(404)
                return
            value = files[self.path]
            if value is None:
                self.send_response(302)
                self.send_header('Location', 'https://example.invalid/')
                self.end_headers()
                return
            self.send_response(200)
            self.send_header('Content-Length', len(value))
            self.end_headers()
            self.wfile.write(value)

    with ThreadingHTTPServer(('127.0.0.1', 0), Handler) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f'http://127.0.0.1:{server.server_port}'
        finally:
            server.shutdown()
            thread.join()


def wire(v):
    return json.dumps(v).encode()


class LoopbackPreflightTests(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.pack = Path(directory.name) / 'pack'
        self.dist = Path(directory.name) / 'dist'
        (self.pack / 'city').mkdir(parents=True)
        self.dist.mkdir()
        city = wire({'expected':'frozen'})
        metro = wire({'releaseWorld':{'manifestSha256':sha(city)},'stations':[{}]*16})
        companion = wire({'core':{'metroSha256':sha(metro),'manifestSha256':sha(city),'appSourceSha256':'2'*64}})
        roles = {'city.json':city,'metro.rc':metro,'metro-world.rc':companion}
        marker = wire({f:sha(b) for f,b in roles.items()})
        self.revision = sha(marker)
        self.prefix = '/city/r/'+self.revision+'/'
        self.html = ('<html><head><meta name="ratikka-app" content="'+('1'*40)+'">'
                     '<meta name="ratikka-city" content="'+self.revision+'">'
                     '<meta name="ratikka-metro-source" content="'+('2'*64)+'">'
                     '<script type="importmap">{"imports":{"three":"./vendor/build/three.webgpu.js",'
                     '"three/webgpu":"./vendor/build/three.webgpu.js","three/tsl":"./vendor/build/three.tsl.js"}}</script>').encode()
        self.files = {'/':self.html,'/main.js':b'const proof=1;',self.prefix+'release.json':marker}
        (self.dist/'index.html').write_bytes(self.html)
        (self.dist/'main.js').write_bytes(self.files['/main.js'])
        (self.dist/'vendor'/'build').mkdir(parents=True)
        for name, body in [('three.webgpu.js',b'export * from "./three.core.js";'),('three.tsl.js',b'export * from "./three.core.js";'),('three.core.js',b'export const core=1;')]:
            (self.dist/'vendor'/'build'/name).write_bytes(body)
            self.files['/vendor/build/'+name] = body
        (self.pack/'release.json').write_bytes(marker)
        for f,b in roles.items():
            (self.pack/'city'/f).write_bytes(b)
            self.files[self.prefix+f] = b

    def check(self):
        with relay(self.files) as base:
            return preflight(base, self.pack, self.dist)

    def test_exact_pinned_archive_and_overlay(self):
        got = self.check()
        self.assertEqual(got['cityRevision'], self.revision)
        self.assertEqual(got['stationCount'],16)
        self.assertEqual(got['sha256']['/main.js'],sha(self.files['/main.js']))
        self.assertEqual(len(got['sha256']),9)

    def test_raw_local_or_served_html_fails_before_a_browser(self):
        self.files['/'] = b'<html><head><title>raw web</title>'
        with self.assertRaisesRegex(PreflightError, 'ratikka-app'):
            self.check()
        (self.dist/'index.html').write_bytes(self.files['/'])
        with self.assertRaisesRegex(PreflightError, 'ratikka-app'):
            self.check()

    def test_stale_script_or_archive_bytes_fail_even_with_the_right_html(self):
        clean = self.files.copy()
        self.files['/main.js'] = b'const proof=0;'
        with self.assertRaisesRegex(PreflightError, 'main.js'):
            self.check()
        self.files = clean
        self.files[self.prefix+'metro.rc'] = b'older data'
        with self.assertRaisesRegex(PreflightError, 'metro.rc'):
            self.check()

    def test_vendor_must_exist_and_match_in_both_disk_and_relay(self):
        core = '/vendor/build/three.core.js'
        expected = self.files.pop(core)
        with self.assertRaisesRegex(OSError, '404'):
            self.check()
        self.files[core] = b'stale'
        with self.assertRaisesRegex(PreflightError, 'three.core.js'):
            self.check()
        self.files[core] = expected
        (self.dist/core[1:]).unlink()
        with self.assertRaisesRegex(PreflightError, 'npm run prepare'):
            self.check()

    def test_importmap_cannot_redirect_three_to_a_different_source(self):
        raw = self.html.replace(b'./vendor/build/three.tsl.js', b'https://example.invalid/three.js')
        (self.dist/'index.html').write_bytes(raw)
        self.files['/'] = raw
        with self.assertRaisesRegex(PreflightError, 'importmap'):
            self.check()

    def test_unrelated_archive_or_redirect_is_not_followed(self):
        with self.assertRaisesRegex(PreflightError, 'private'):
            preflight('https://example.invalid', self.pack, self.dist)
        self.files['/'] = self.html.replace(self.revision.encode(), ('3'*64).encode())
        with self.assertRaisesRegex(PreflightError, 'ratikka-city'):
            self.check()
        self.files['/'] = None
        with self.assertRaisesRegex(PreflightError, 'redirect'):
            self.check()


if __name__ == '__main__':
    unittest.main()
