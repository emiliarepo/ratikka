"""Build an offline QA fixture with a compact city and a separate archived trunk.

Run python -m scripts.stage_matinkyla LOCAL SUPPLEMENT NEW_DIRECTORY.
The trunk subset is for archivedTrunk() only. No city release marker is issued.
"""
import argparse
from collections import Counter
from pathlib import Path
from tempfile import TemporaryDirectory

from . import city_release_v2 as v2
from .compact_tiles import compact
from . import fit_matinkyla_hertsi as hertsi

ARCHIVE = '2f817d0861d42d47d9fd37999cb4c313f7437d55098c564b6312f885ef7728fb'
PRODUCER = 'd808e97ba737eedce3c866031d8498053c676ce30ea029ff6f97a90557609bd7'
TERRAIN = 'ec99cdce941eac2fc3e56ea8db886646a88bff750aa0dd641c71c0875ed319c3'
SUPPLEMENT = '88170567afbef46fb7d4774e4ee60735711559025c4cbe98c089d0055585e15d'
# Exact stdout of node qa/metro-matinkyla-entrances.mjs, including its newline.
WEST_DOORS = 'b4ae726982f2b134bc18b6da28839511c6678952a1cc9dcf0deaca6fc4819980'
TILE_COUNT = 4732
WEST = ['2000106', '2000105', '2000104']
EXTRAS = v2.EXTRAS - {'metro.rc', 'metro-world.rc'}
TRUNK = {'release.json', 'city.json', 'metro.rc', 'metro-world.rc'} | {
    f'tiles/{key}.rc' for key in v2.GUARDS}


def pack_tile(data, key):
    tile = v2.body(data)
    v2.require(f"{tile['i']}_{tile['k']}" == key, 'Misplaced tile ' + key)
    return compact(data)


def stage(local, supplement, output, *, fit_hertsi=False, west_doors=None):
    city, archive = local / 'matin40', local / 'geometry20'
    for source in (city, archive):
        v2.require(not output.resolve().is_relative_to(source.resolve()), 'Output inside input')
    if output.exists() or output.is_symlink():
        raise FileExistsError(output)
    raw = (city / 'city.json').read_bytes()
    inner = supplement.read_bytes()
    v2.require(v2.sha(raw) == TERRAIN and v2.sha(inner) == SUPPLEMENT, 'Wrong terrain or supplement')
    doors = west_doors.read_bytes() if west_doors is not None else None
    if doors is not None:
        v2.require(v2.sha(doors) == WEST_DOORS, 'Wrong western door export')
    meta = v2.strict(raw)
    cells = set(meta['cells'])
    v2.require(len(cells) == len(meta['cells']) == TILE_COUNT and not meta['partial'] and
               set(meta['extras']) == EXTRAS and all(v2.CELL.fullmatch(k) for k in cells),
               'Incomplete terrain')

    def read(name):
        return (archive / name).read_bytes()

    v2.verify_v2(read, ARCHIVE, deep=True, expected_app=PRODUCER)
    meta['attribution'] = v2.strict(read('city.json'))['attribution']
    meta['tileHeights'] = 'hPlanes'
    with TemporaryDirectory(dir=output.parent) as tmp:
        root = Path(tmp) / 'candidate'
        hashes = {}

        def put(name, data):
            path = root / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
            hashes[name] = v2.sha(data)

        put('matinkyla.json', inner)
        if doors is not None:
            put('west-doors.json', doors)
        for name in sorted(TRUNK):
            put('trunk/' + name, read(name))
        put('city/city.json', v2.canonical(meta))
        for name in sorted((set(v2.BASE) | EXTRAS) - {'city.json'}):
            put('city/' + name, (city / name).read_bytes())
        for key in sorted(cells):
            name = f'tiles/{key}.rc'
            data = pack_tile((city / name).read_bytes(), key)
            if fit_hertsi and key == hertsi.TILE:
                data = hertsi.fit(data, read(name))
            put('city/' + name, data)
        finish(root, hashes, fit_hertsi=fit_hertsi)
        root.rename(output)


def service(base, track):
    east = base['id'] == 0
    v2.require(track['id'] == base['id'] and
               track['points'][-1 if east else 0] == base['points'][0 if east else -1] and
               [s['station'] for s in track['stops']] == (WEST if east else WEST[::-1]),
               'Wrong track seam or station order')
    trips = [trip for pattern in track['patterns'] for trip in pattern['trips']]
    runs = {(t['date'], t['id']): t for t in trips}
    v2.require(len(runs) == len(trips) == len(base['trips']), 'Missing or duplicate trip')
    counts = Counter()
    for old in base['trips']:
        trip = runs.pop((old['date'], old['id']), None)
        v2.require(trip and all(old[k] == trip[k] for k in ('line', 'tapiolaCall', 'fi', 'sv')),
                   'Changed trunk trip')
        through = trip['tapiolaCall'] == 'through'
        counts['through' if through else 'turnback'] += 1
        offset = 3 if east and through else 0
        for field in ('arrivals', 'departures'):
            times = trip[field]
            v2.require(len(times) == (19 if through else 16) and times == sorted(times) and
                       times[offset:offset+16] == old[field], 'Changed trunk timing or call count')
    return dict(counts)


def inspect(root):
    def read(name):
        return (root / 'city' / name).read_bytes()

    meta = v2.strict(read('city.json'))
    trunk = v2.body((root / 'trunk/metro.rc').read_bytes())
    west = v2.strict((root / 'matinkyla.json').read_bytes())
    v2.require(west['week'] == trunk['week'] == meta['service']['week'] and
               [s['id'] for s in west['stations']] == WEST, 'Wrong western supplement')
    counts = [service(d, t) for d, t in zip(trunk['directions'], west['tracks'], strict=True)]
    v2.require(counts == [{'through': 1043, 'turnback': 876}] * 2, 'Wrong Tapiola service')
    archived = v2.strict((root / 'trunk/release.json').read_bytes())
    for name in ('network.rc', 'timetable.rc'):
        v2.require(v2.sha(read(name)) == archived[name], 'Changed tram service')
    paths = v2.body(read('paths.rc'))
    v2.require(set(paths['routes']) == v2.DIRECTIONS and
               {'H0872', 'H0873'} <= {p['code'] for p in paths['platforms']} and
               len(v2.body(read('marine.rc'))['marks']) >= 182, 'Lost tram or water coverage')
    return {'directions': counts, 'missingEntrances': [
        s['id'] for s in west['stations'] + trunk['stations'] if not s['entrances']]}


def verify(root, digest):
    raw = (root / 'candidate.json').read_bytes()
    v2.require(v2.sha(raw) == digest, 'Changed candidate inventory')
    files = v2.strict(raw)['files']
    actual = set()
    for path in root.rglob('*'):
        v2.require(not path.is_symlink(), 'Linked candidate file')
        if path.is_file():
            actual.add(path.relative_to(root).as_posix())
    v2.require(actual == set(files) | {'candidate.json'}, 'Missing or surplus candidate files')
    for name, expected in files.items():
        v2.require(v2.sha((root / name).read_bytes()) == expected, 'Changed candidate file ' + name)


def finish(root, hashes, *, fit_hertsi=False):
    archive = (root / 'trunk/release.json').read_bytes()
    v2.require(v2.sha(archive) == ARCHIVE, 'Changed archive')
    index = v2.strict(archive)
    for name in TRUNK - {'release.json'}:
        v2.require(hashes['trunk/' + name] == index[name], 'Changed archived file ' + name)
    report = {'schema': 'ratikka:matinkyla-offline:v1', 'notDeployable': True,
              'sourceManifestSha256': TERRAIN, 'files': hashes, **inspect(root)}
    if fit_hertsi:
        report['hertsiOpenings'] = True
    raw = v2.canonical(report)
    (root / 'candidate.json').write_bytes(raw)
    verify(root, v2.sha(raw))
    print(len(hashes), 'offline files, candidate SHA-256', v2.sha(raw))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('local', type=Path)
    parser.add_argument('supplement', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--fit-hertsi', action='store_true', help='restore archived A/B openings before hashing')
    parser.add_argument('--west-doors', type=Path, help='include the exact metro-matinkyla-entrances export')
    args = parser.parse_args()
    stage(args.local, args.supplement, args.output, fit_hertsi=args.fit_hertsi, west_doors=args.west_doors)
