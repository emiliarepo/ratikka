"""Check an immutable city release locally or across the real Pages route."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
import re
import time
import urllib.request

if __package__:
    from .package_site import BUNDLES, city_producer, git, metro_source_digest, pinned_city
    from .city_release_v2 import is_v2, verify_v2
    from .city_release_v3 import verify_v3
else:
    from package_site import BUNDLES, city_producer, git, metro_source_digest, pinned_city
    from city_release_v2 import is_v2, verify_v2
    from city_release_v3 import verify_v3

EXTRAS = {'signals.rc', 'metro.rc', 'piers.rc', 'traffic.rc', 'walkers.rc', 'marine.rc'}
STATIONS = ['1000119', '1000118', *(f'100010{i}' for i in range(1, 9))]
# Lauttasaari B lies on a cell edge. Its adjusted walk-up crosses into -20_5.
WEST = {'-27_3', '-21_6', '-20_5', '-19_5'}
DIRECTIONS = {f'{line}-{i}' for line in (*range(1, 14), '1T', '5T', 15) for i in (0, 1)}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def inventory(city):
    """Only take files emitted by the packager, not raw city/private assets."""
    files = {}
    for path in sorted(city.rglob('*')):
        require(not path.is_symlink(), 'Unexpected link in staged release')
        if path.is_file():
            files[path.relative_to(city).as_posix()] = sha(path.read_bytes())
    return json.dumps(files, sort_keys=True, separators=(',', ':')).encode()


def verify_release(read, revision, *, expected_app=None):
    """Verify the completion marker, contents and features the metro update relies on."""
    require(re.fullmatch('[a-f0-9]{64}', revision), 'Invalid release SHA-256')
    release = read('release.json')
    require(sha(release) == revision, 'Missing or mismatched release inventory')
    files = json.loads(release)
    if 'format' in files:
        return verify_v3(read, revision, expected_app=expected_app)

    def checked(name):
        data = read(name)
        require(sha(data) == files[name], 'Digest mismatch: ' + name)
        return json.loads(gzip.decompress(data) if name.endswith('.rc') else data)

    meta = checked('city.json')
    if is_v2(meta):
        return verify_v2(read, revision, expected_app=expected_app)
    cells = set(meta['cells'])
    require(len(cells) == len(meta['cells']) and WEST <= cells and
            all(re.fullmatch(r'-?\d+_-?\d+', k) for k in cells), 'Missing or invalid western coverage')
    require(meta['partial'] is False and meta['tileHeights'] == 'hPlanes' and
            meta['tileSize'] == 192 and set(meta['extras']) == EXTRAS, 'Incomplete city')
    require(set(files) == set(BUNDLES) | EXTRAS | {f'tiles/{k}.rc' for k in cells},
            'Inventory differs from manifest')
    # Preserve the shipped HRI layers. The older 10-stop archive lacks all three.
    require(meta['counts'].get('landcover_hsy', 0) >= 58370 and
            meta['counts'].get('parked_car', 0) >= 96 and
            len(checked('marine.rc').get('marks', [])) >= 182, 'Missing HRI layers')

    metro = checked('metro.rc')
    require([s['id'] for s in metro['stations']] == STATIONS and
            [d['id'] for d in metro['directions']] == [0, 1], 'Wrong metro section')
    for d in metro['directions']:
        ids = STATIONS[::-1] if d['id'] else STATIONS
        require([s['station'] for s in d['stops']] == ids and len(d['trips']) == 1919,
                'Wrong metro calls or service')
    for station in metro['stations']:
        require(station['entrances'], 'Missing station entrance')
        for door in station['entrances']:
            cell = f"{int(door['x']//192)}_{int(door['z']//192)}"
            require(cell in cells, 'Missing entrance tile: ' + cell)
    for cell in sorted(WEST):
        tile = checked('tiles/' + cell + '.rc')
        require(f"{tile['i']}_{tile['k']}" == cell and tile.get('hPlanes'), 'Invalid tile ' + cell)

    paths, timetable, network = (checked(n + '.rc') for n in ('paths', 'timetable', 'network'))
    require(network['week'] == timetable['week'] == metro['week'] ==
            meta['service']['week'] == '2026-12-14', 'Mixed service weeks')
    require(set(paths['routes']) == set(timetable['routes']) == DIRECTIONS and
            DIRECTIONS <= set(network['routes']) and
            sum(map(len, timetable['routes'].values())) == meta['service']['runs'] == 18827,
            'Missing tram paths or service')
    require({'H0872', 'H0873'} <= {p['code'] for p in paths['platforms']}, 'Missing Korkeasaari')
    print(f'City {revision}: {len(cells)} tiles, 10 stations, 32 tram directions')
    return cells


def validated_pages_preview(origin, project):
    require(re.fullmatch(r"[a-z0-9][a-z0-9-]{0,62}", project), "Invalid Pages project")
    require(re.fullmatch(r"https://[a-f0-9]{6,64}[.]"+re.escape(project)+r"[.]pages[.]dev/?", origin),
            "Require exact hash-based Pages preview URL for this project (no alias/redirect/query)")
    return origin.rstrip("/")


def fetch_public(origin, path):
    url = origin.rstrip('/') + '/' + path
    # Pages redirects data.html to /data. City objects must *never* redirect.
    allowed = {url, url.removesuffix('.html')} if path in ('data.html', 'news.html') else {url}
    request = urllib.request.Request(url, headers={'User-Agent': 'ratikka-ci-smoke/1.0'})
    with urllib.request.urlopen(request, timeout=40) as response:
        require(response.status == 200 and response.url in allowed, 'Bad response: ' + path)
        return response.read()


def fetch_header(origin, path, name):
    request = urllib.request.Request(origin.rstrip('/') + '/' + path, headers={'User-Agent': 'ratikka-ci-smoke/1.0'})
    with urllib.request.urlopen(request, timeout=40) as response:
        require(response.status == 200, 'Bad response: ' + path)
        return response.headers.get(name)


def check_pages(origin, dist, live, *, client_only=False):
    commit = git('rev-parse', 'HEAD').decode().strip()
    revision = pinned_city(commit)

    def fetch(path):
        return fetch_public(origin, path)

    if revision and client_only:
        # The full check has just read this city from the live address. Both read
        # the same storage, so the marker shows that this deployment reaches it.
        app_source = metro_source_digest(commit)
        producer = city_producer(commit, revision, app_source)
        require(sha(fetch(f'city/r/{revision}/release.json')) == revision,
                'Missing or mismatched release inventory')
    elif revision:
        # Keep every playable cell from the legacy deployment, including
        # hand-built landmarks and walkable areas outside tram corridors.
        legacy = json.loads(fetch('city/city.json'))
        get_city = lambda name: fetch(f'city/r/{revision}/{name}')
        app_source = metro_source_digest(commit)
        producer = city_producer(commit, revision, app_source)
        candidate = verify_release(get_city, revision, expected_app=producer)
        # Verify the exact same ordinary URLs again with a warm edge path.
        # HEAD/cache-busters can report new bytes while normal clients get old.
        require(verify_release(get_city, revision, expected_app=producer)==candidate,
                'Warmed city inventory drift')
        require(set(legacy['cells']) <= candidate, 'Missing legacy city tiles')
    for name in ('play/index.html', 'data.html'):
        html = (dist / name).read_bytes()
        require(f'name="ratikka-app" content="{commit}"'.encode() in html, 'Wrong app commit')
        if revision:
            require(f'name="ratikka-city" content="{revision}"'.encode() in html, 'Wrong city pin')
            require(f'name="ratikka-metro-source" content="{app_source}"'.encode() in html,
                    'Wrong Metro client identity')
            require(f'name="ratikka-city-producer" content="{producer}"'.encode() in html,
                    'Wrong city producer identity')
    if live:
        # Without these an iPhone starts a second game on top of the first.
        require(fetch_header(origin, 'again/', 'Cross-Origin-Opener-Policy') == 'same-origin', 'A second game shares a process')
        require(fetch_header(origin, 'play/', 'Cache-Control') == 'no-store', 'A left game is kept')
        # With it here, the old game is cut off before it has let go of the graphics card.
        require(not fetch_header(origin, 'play/', 'Cross-Origin-Opener-Policy'), 'A left game is cut off')
        for name in ('index.html', 'play/index.html', 'again/index.html', 'data.html', 'news.html'):
            require(fetch(name.removesuffix('index.html')) == (dist / name).read_bytes(), 'Stale ' + name)
        scripts = sorted(path.relative_to(dist).as_posix() for path in (dist / 'app').glob('*.js'))
        require(scripts, 'Missing scripts')
        for name in ('identity/ratikka-helsinki.png', *scripts):
            require(fetch(name) == (dist / name).read_bytes(), 'Stale ' + name)
        # Legacy clients and already-open tabs must keep streaming their original tiles.
        first = json.loads(fetch('city/city.json'))['cells'][0]
        require(len(fetch(f'city/tiles/{first}.rc')) > 64, 'Legacy tile unavailable')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('origin')
    parser.add_argument('--dist', type=Path, default=Path('.local/cloudflare/dist'))
    parser.add_argument('--live', action='store_true', help='Also verify the newly deployed Pages client')
    parser.add_argument('--client-only', action='store_true',
                        help='Check the client and the city marker, after a full check of the same city')
    parser.add_argument("--pages-preview-project", help="Require a hash-addressed deployment on this Pages project")
    args = parser.parse_args()
    if args.pages_preview_project:
        require(args.live, "Preview preflight must compare the exact live app and city pair")
        args.origin = validated_pages_preview(args.origin, args.pages_preview_project)
    # A new Pages deployment can answer 404 for a minute or two before it is everywhere.
    waits = [5, 10, 15, 30, 30, 30, 30, 30] if args.live else [5, 5, 5]
    for wait in [*waits, None]:
        try:
            check_pages(args.origin, args.dist, args.live, client_only=args.client_only)
            print('Pages check passed:', args.origin)
            break
        except Exception as error:
            if wait is None:
                raise
            print('Retrying:', error)
            time.sleep(wait)
