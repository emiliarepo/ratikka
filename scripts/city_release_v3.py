"""Package the compact regional city and its separate, immutable Metro archive."""
import argparse
from pathlib import Path
import subprocess
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from compiler import short_paths  # noqa: E402
if __package__:
    from . import city_release_v2 as v2
else:
    import city_release_v2 as v2

ROOT = Path(__file__).resolve().parents[1]
TRUNK = '2f817d0861d42d47d9fd37999cb4c313f7437d55098c564b6312f885ef7728fb'
PRODUCER = 'd808e97ba737eedce3c866031d8498053c676ce30ea029ff6f97a90557609bd7'
SUPPLEMENTS = {'matinkyla.json': 3, 'kivenlahti.json': 5, 'vuosaari.json': 4, 'mellunmaki.json': 4}
ARCHIVE = {'release.json', 'city.json', 'metro.rc', 'metro-world.rc'} | {
    f'tiles/{k}.rc' for k in v2.GUARDS}
EXTRAS = v2.EXTRAS - {'metro.rc', 'metro-world.rc'}
# Files that only newer cities have. Name a new one here and nowhere else.
# Cities before the minimap have no file for it, and the client then reads the large map.
OPTIONAL = {'minimap.rc', 'map-index.rc', 'lamps.rc', 'houses.rc', short_paths.NAME}
SQUARE = v2.re.compile(r'(map|land|skyline)--?\d+--?\d+\.rc')
CELLS = 18298  # Tiles of the first regional city. The map has only grown since.
# Fingerprint of the supplied compact inputs, including symlink targets. No deployment authority.
FIRST_REGION = 'f1a77fb76f8a85f436e9ecf68ec59a7c8e4eb6a68be72812d55b5838417fbd29'

# Reviewed successor from scripts/stage_smooth_ground.py. It keeps FIRST_REGION's manifest and Metro archive.
SMOOTH_GROUND = 'b051242118ac7e9b64cc5082553c671f8310754b95c6e996f941e8474fd8ee73'

# The second full bake of the wider city, with cleared railways, and road bridges clear of the trains.
OUTER_CITY = 'bee17157fe236121a3ef0657defc145a9306a1a69aef1c582a8d75bfa8c42bb4'

# The third full bake: the coast line to Kauklahti, the main line to the edge, long-distance trains and new ground.
COAST_CITY = '4bcb20421c49c2af1dd3a3b9f03fbbf05eccd03d9fcf89b61ab12c391362f206'

# The fourth full bake: streets, tunnels, stairs and passages through houses are open.
OPEN_WAYS = 'cedde5beee65ed691a2047c6814445cb516c6f4a3804d1deca1b3aab8dd6f352'

# The fifth full bake: houses stand on the ground, missing bridges are there, and the far view comes in squares.
FAR_SQUARES = '7b2e49795a45f4014d10125c92f45b2fa483adb46973c83c8b7f0c799b574cf9'

# The same city with open Metro tracks: the ground, bridges and a house no longer lie on the rails.
OPEN_METRO = '628552475ccb87f15f475d13e9e843fe2f78a7ce71fb9efbdf9897a8ce4da530'
REGIONAL_STREETS = '713169e7dfe5b70101805f150e0239bbf7f73bd4f9d469f19d7013ec88fead6d'

OPEN_STAIRS = 'c8f556c6681452b0b2117908a1fcc2e54f4ef21a7f6e7f3901b0810674b81515'
OPEN_BANKS = '99ebf5af5e54229c4dea7246d9babbfe913c17501ee77177ba2cbeffdf7db04d'
OPEN_JUNCTIONS = 'd26b435347f473330814302ae0c31ca260e4cac8d019515f0109562de5f527cb'
OPEN_PATHS = '8989dc353ae55e235a2b5cd121e049d09e97cb515620ee47dcc69192d1cce22b'
OPEN_WALLS = '93488413f1f03896457379a8b90f6d9d9e726531766765154db974f6d93100b3'
CLEAR_PATHS = '2a6bfffed24944f1a0eef963f0f14bd2cf75eafde829decb1acfc60a0750c344'
FENCED_PATHS = '21f43c22f1f478227707cf1beffa46763a09c4cb02af7648c307b1b7e157f32f'
ONE_SIDED_LAMPS = 'f71d44dbf3a24269c6761c365b3fa55dbc6ea433386d504c0b2bbfef9ea5f08c'
CANDIDATE = 'ca1b886c37d9c230824b6154e58ea6430a39b6b9fde7c20679986bb48d7e5a9b'


def reviewed_cities():
    """The exact inventories above, never a pattern. qa/check_city.py keeps the client's copy equal."""
    return CANDIDATE, ONE_SIDED_LAMPS, FENCED_PATHS, CLEAR_PATHS, OPEN_WALLS, OPEN_PATHS, OPEN_JUNCTIONS, OPEN_BANKS, OPEN_STAIRS, FIRST_REGION, SMOOTH_GROUND, OUTER_CITY, COAST_CITY, OPEN_WAYS, FAR_SQUARES, OPEN_METRO, REGIONAL_STREETS


def reviewed(revision):
    return revision in reviewed_cities()


def optional(extras):
    """The files among these that a city may lack, with every square of the full map and of the far view."""
    return {name for name in extras if name in OPTIONAL or SQUARE.fullmatch(name)}


def names(meta):
    cells = meta['cells']
    v2.require(len(cells) == len(set(cells)) >= CELLS and all(v2.CELL.fullmatch(k) for k in cells),
               'Invalid regional cells')
    return (set(v2.BASE) | EXTRAS | optional(meta['extras']) | {'service.rc'} | set(SUPPLEMENTS) |
            {'trunk/' + n for n in ARCHIVE} | {f'tiles/{k}.rc' for k in cells})


def marker(files):
    return v2.canonical({'format': 3, 'files': files})


def check_service(meta, paths, timetable, network, service):
    """The trams, the Ring Rail and any other trains run in one week with matching tables."""
    routes, runs = paths['routes'], timetable['routes']
    ring = {'P-0': 747, 'I-0': 728}
    v2.require(service['week'] == network['week'] == timetable['week'] == meta['service']['week'] == '2026-12-14' and
               service['feed'] == meta['service']['feed'] and
               set(routes) == set(runs) >= v2.DIRECTIONS | ring.keys() and
               runs.keys() | network['routes'].keys() <= service['routes'].keys() and
               all(service['routes'][k] == trips for k, trips in runs.items()), 'Mixed regional service')
    v2.require(sum(len(runs[k]) for k in v2.DIRECTIONS) == meta['service']['runs'] == 18827 and
               len(runs['15-0']) + len(runs['15-1']) == 1840 and
               {'H0872', 'H0873'} <= {p['code'] for p in paths['platforms']}, 'Missing tram service')
    # A line whose trains use different tracks has a route for each choice, and `of` names the first.
    trains = {k: routes[k].get('of', k) for k in runs.keys() - v2.DIRECTIONS}
    # Only trains that players cannot board may be missing from the line list.
    v2.require(all(k in network['routes'] or routes[k].get('passing') for k in trains.values()),
               'A train without a line')
    for k, count in ring.items():
        parts = [name for name, line in trains.items() if line == k]
        v2.require(routes[k]['vehicle'] == 'sm5' and all(len(routes[name]['stops']) == 26 for name in parts) and
                   sum(len(runs[name]) for name in parts) == count, 'Wrong Sm5 service for ' + k)


def verify_v3(read, revision, *, deep=False, expected_app=None):
    raw = read('release.json')
    v2.require(v2.sha(raw) == revision and reviewed(revision), 'Wrong regional inventory digest')
    files = v2.strict(raw)['files']
    v2.require(isinstance(files, dict) and marker(files) == raw and all(v2.identity(h) for h in files.values()),
               'Invalid regional inventory')
    seen = set()

    def exact(name):
        data = read(name)
        v2.require(data and v2.sha(data) == files[name], 'Regional digest mismatch: ' + name)
        seen.add(name)
        return data

    meta = v2.strict(exact('city.json'))
    v2.require(set(files) == names(meta), 'Regional inventory differs from manifest')
    cells = set(meta['cells'])
    v2.require(meta['version'] == 1 and meta['partial'] is False and meta['tileSize'] == 192 and
               meta['tileHeights'] == 'hPlanes' and len(meta['extras']) == len(set(meta['extras'])) and
               set(meta['extras']) - optional(meta['extras']) == EXTRAS and meta['counts']['landcover_hsy'] >= 58370 and
               meta['counts']['parked_car'] >= 96 and len(v2.body(exact('marine.rc'))['marks']) >= 182,
               'Missing compact regional city or HRI layers')

    archive = exact('trunk/release.json')
    v2.require(v2.sha(archive) == TRUNK, 'Wrong archived release')
    index = v2.strict(archive)
    v2.require(all(files['trunk/' + n] == index[n] for n in ARCHIVE - {'release.json'}),
               'Changed archived trunk file')
    v2.require(expected_app in (None, PRODUCER), 'Wrong archived Metro producer')

    def archived(name):
        return exact('trunk/' + name)

    old, metro = v2.verify_trunk(archived, index, expected_app=PRODUCER, expected_approval=None)
    v2.require(set(old['cells']) <= cells, 'Missing previous city coverage')
    v2.verify_tiles(archived, v2.GUARDS)
    v2.verify_tiles(exact, v2.GUARDS | v2.WEST | {'10_-5'})
    for name in sorted(SUPPLEMENTS):
        branch = v2.strict(exact(name))
        v2.require(branch['week'] == metro['week'] and len(branch['stations']) == SUPPLEMENTS[name],
                   'Wrong Metro supplement: ' + name)
        # Western entrances live in client station modules, outside the track supplements.
        if name in {'matinkyla.json', 'kivenlahti.json'}:
            v2.require(all(s['entrances'] == [] for s in branch['stations']), 'Unexpected western doors')
            continue
        for station in branch['stations']:
            doors = station['entrances']
            v2.require(doors and all(f"{int(p['x']//192)}_{int(p['z']//192)}" in cells for p in doors),
                       'Missing entrance coverage for ' + station['id'])

    paths, timetable, network, service = (v2.body(exact(n + '.rc')) for n in
                                           ('paths', 'timetable', 'network', 'service'))
    if short_paths.NAME in files:
        short = v2.body(exact(short_paths.NAME))
        v2.require(short['of'] == files['paths.rc'] and short_paths.same(short_paths.restore(short['paths']), paths),
                   'The short paths differ from paths.rc')
    v2.require(metro['week'] == '2026-12-14', 'Mixed regional service')
    check_service(meta, paths, timetable, network, service)
    # The road network drives motor vehicles, but a city with no surveyed
    # cycle circuits would silently lose every cyclist.
    traffic = v2.body(exact('traffic.rc'))
    modes = traffic.get('modes') if isinstance(traffic, dict) else None
    cycles = modes.get('cycle') if isinstance(modes, dict) else None
    v2.require(isinstance(cycles, list) and cycles, 'Missing cycle circuits in traffic.rc')
    for name in sorted(files.keys() - seen):
        if deep or not name.startswith('tiles/'):
            exact(name)
    print(f'V3 city {revision}: {len(cells)} tiles, {len(seen)} exact body checks')
    return cells


def package(source, output):
    v2.require(not output.exists() and not output.is_symlink(), 'Choose a new stage directory')
    source = source.resolve(strict=True)
    v2.require(not output.resolve().is_relative_to(source), 'Keep staging outside the input')
    meta = v2.strict((source / 'city/city.json').read_bytes())
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output.parent) as tmp:
        stage = Path(tmp) / 'stage'
        city = stage / 'city'
        (city / 'tiles').mkdir(parents=True)
        (city / 'trunk/tiles').mkdir(parents=True)
        files = {}
        for name in sorted(names(meta)):
            root = source if name.startswith('trunk/') or name in SUPPLEMENTS else source / 'city'
            data = (root / name).read_bytes()
            files[name] = v2.sha(data)
            (city / name).write_bytes(data)
        release = marker(files)
        revision = v2.sha(release)
        v2.require(revision == CANDIDATE, 'Unexpected regional input bytes')
        (stage / 'release.json').write_bytes(release)
        subprocess.run(['node', 'qa/packed_elevations.mjs', source / 'city/tiles', city / 'tiles',
                        '--compact-source'], cwd=ROOT, check=True)
        verify_v3(lambda n: (stage if n == 'release.json' else city).joinpath(n).read_bytes(),
                  revision, deep=True, expected_app=PRODUCER)
        stage.rename(output)
    print(f'Local V3 only: {revision} in {output}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    package(args.source, args.output)
