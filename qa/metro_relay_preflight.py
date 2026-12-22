"""Read-only localhost check before booking Chromium/Metal.

Requires the already-built private dist and exact existing archive. Never
patches HTML, relaxes the game validator, or contacts a remote hostname.
"""
from argparse import ArgumentParser
from hashlib import sha256
from html.parser import HTMLParser
from pathlib import Path, PurePosixPath
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener
import gzip
import json
import re


class PreflightError(ValueError):
    pass


THREE = {'three': 'three.webgpu.js', 'three/webgpu': 'three.webgpu.js', 'three/tsl': 'three.tsl.js'}
BOOT_MODULES = ('main.js', 'vendor/build/three.webgpu.js', 'vendor/build/three.tsl.js', 'vendor/build/three.core.js')


class Stamps(HTMLParser):
    known = ('ratikka-app', 'ratikka-city', 'ratikka-metro-source')

    def __init__(self, raw):
        super().__init__(convert_charrefs=True)
        self.values = {}
        self.importmaps = []
        self.importmap = None
        self.feed(raw.decode('utf-8'))
        self.close()

    def handle_starttag(self, tag, attrs):
        at = dict(attrs)
        if tag == 'script' and at.get('type') == 'importmap':
            self.importmap = []
        if tag != 'meta':
            return
        key = at.get('name')
        if key in Stamps.known:
            if key in self.values:
                raise PreflightError('Duplicate HTML marker '+key)
            self.values[key] = at.get('content') or ''

    def handle_data(self, data):
        if self.importmap is not None:
            self.importmap.append(data)

    def handle_endtag(self, tag):
        if tag == 'script' and self.importmap is not None:
            self.importmaps.append(''.join(self.importmap))
            self.importmap = None

    def require(self, revision, source):
        if not re.fullmatch(r'[0-9a-f]{40}', self.values.get('ratikka-app', '')):
            raise PreflightError('Missing or malformed ratikka-app; use the stamped private HTML, not raw web/index.html')
        if self.values.get('ratikka-city') != revision:
            raise PreflightError('ratikka-city does not bind the intended archive revision')
        if self.values.get('ratikka-metro-source') != source:
            raise PreflightError('ratikka-metro-source does not bind the archived Metro companion')
        if len(self.importmaps) != 1:
            raise PreflightError('Expected exactly one inline Three.js importmap in stamped HTML')
        try:
            three = json.loads(self.importmaps[0])['imports']
            sources = {name: three[name] for name in THREE}
        except (ValueError, KeyError, TypeError) as e:
            raise PreflightError('Missing valid Three.js importmap') from e
        for name, source in sources.items():
            if source not in ('./vendor/build/'+THREE[name], '/vendor/build/'+THREE[name]):
                raise PreflightError('The Three.js importmap must bind the checked local vendor/build/'+THREE[name])



class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise PreflightError('Unexpected HTTP redirect (preflight never follows one)')


def sha(raw):
    return sha256(raw).hexdigest()


def decoded(raw):
    return json.loads(gzip.decompress(raw) if raw.startswith(b'\x1f\x8b') else raw)


def preflight(base, archive, dist, modules=(), expected_stations=16):
    """Raise a readable failure, or return observed hashes and metadata."""
    at = urlsplit(base)
    if (at.scheme != 'http' or at.hostname not in ('localhost', '127.0.0.1', '::1') or
            at.username is not None or at.password is not None or at.query or at.fragment or at.path not in ('', '/')):
        raise PreflightError('Use the private http://127.0.0.1:PORT relay root')
    base = base.rstrip('/')
    archive, dist = Path(archive), Path(dist)
    marker = (archive / 'release.json').read_bytes()
    manifest, revision = json.loads(marker), sha(marker)
    roles = {}
    for name in ('city.json', 'metro.rc', 'metro-world.rc'):
        raw = (archive / 'city' / name).read_bytes()
        if sha(raw) != manifest.get(name):
            raise PreflightError('Local archive role hash differs from release.json: '+name)
        roles[name] = raw
    metro = decoded(roles['metro.rc'])
    companion = decoded(roles['metro-world.rc'])['core']
    source = companion['appSourceSha256']
    if (not re.fullmatch(r'[0-9a-f]{64}', source) or
            companion['manifestSha256'] != sha(roles['city.json']) or
            companion['metroSha256'] != sha(roles['metro.rc']) or
            metro['releaseWorld']['manifestSha256'] != companion['manifestSha256']):
        raise PreflightError('Local archive Metro companion does not pin these exact roles')
    station_count = len(metro['stations'])
    if station_count != expected_stations:
        raise PreflightError(f'Expected {expected_stations} stations, found {station_count}')
    index = (dist / 'index.html').read_bytes()
    stamps = Stamps(index)
    stamps.require(revision, source)
    opener = build_opener(ProxyHandler({}), NoRedirect())

    def read_exact(path, expected):
        request = Request(base+path, headers={'Accept-Encoding': 'identity', 'Cache-Control': 'no-cache'})
        with opener.open(request, timeout=8) as response:
            if response.status != 200:
                raise PreflightError(f'Unexpected HTTP {response.status} for {path}')
            if response.headers.get('Content-Encoding', 'identity') != 'identity':
                raise PreflightError('Expected archive bytes without transfer content coding: '+path)
            observed = response.read(len(expected)+1)
        if path == '/':
            Stamps(observed).require(revision, source)
        if observed != expected:
            raise PreflightError(f'Served bytes differ from intended local copy: {path}')
        return sha(observed)

    observed = {'/':read_exact('/', index)}
    for module in dict.fromkeys((*BOOT_MODULES, *modules)):
        safe = PurePosixPath(module)
        if (safe.is_absolute() or str(safe) != module or '..' in safe.parts or
                not re.fullmatch(r'[A-Za-z0-9_.\-/]+[.]js', module)):
            raise PreflightError('Use a relative compiled JavaScript module under --dist: '+module)
        target = dist / safe
        if not target.is_file():
            note = ' (run npm run prepare and copy the compiled vendor assets to the private dist)' if module in BOOT_MODULES[1:] else ''
            raise PreflightError('Missing local compiled file: '+module+note)
        observed['/'+module] = read_exact('/'+module, target.read_bytes())
    prefix = '/city/r/'+revision+'/'
    observed[prefix+'release.json'] = read_exact(prefix+'release.json', marker)
    for name, raw in roles.items():
        observed[prefix+name] = read_exact(prefix+name, raw)
    return {'preflight':'pass', 'url':base, 'cityRevision':revision, 'stationCount':station_count,
            'htmlMarkers':stamps.values, 'sha256':observed}


def main():
    p = ArgumentParser(description=__doc__)
    p.add_argument('base')
    p.add_argument('archive', type=Path)
    p.add_argument('dist', type=Path)
    p.add_argument('--module', action='append', default=[])
    p.add_argument('--stations', type=int, default=16)
    a = p.parse_args()
    try:
        receipt = preflight(a.base, a.archive, a.dist, a.module, a.stations)
    except (OSError, ValueError, KeyError, TypeError) as e:
        p.exit(1, f'Preflight failed (no Chromium started): {e}\n')
    print(json.dumps(receipt, sort_keys=True))


if __name__ == '__main__':
    main()
