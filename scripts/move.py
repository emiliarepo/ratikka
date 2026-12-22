"""Move files by the tables in docs/cleanup-plan.md and rewrite every path to them.

    python3 scripts/move.py apply STAGE      # rename, rewrite, git add
    python3 scripts/move.py prove STAGE --before REV --after REV
    python3 scripts/move.py carry            # move an open branch and merge main

`apply` starts from the tables each time. A second run changes nothing, and `src` refuses one.
After a conflict, take fresh main and run it again. It stops before touching a
file when a path in code has no known new place. Paths in guides that match nothing are listed.

`prove` builds both revisions apart from the working copy. Outside file names,
module names and paths, every byte of emitted JavaScript and every node of a
Python file must be the same. A search that does not use the rewriting rules
then looks for old paths that stayed behind.
"""
import argparse
import ast
import bisect
import contextlib
import fnmatch
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath
import posixpath
import re
import shutil
import subprocess
import sys
import tempfile
import tokenize

# The working copy you run it in, so a branch can use a newer copy of this script.
ROOT = Path(subprocess.check_output(['git', 'rev-parse', '--show-toplevel'], text=True).strip())
# The last main before the moves.
BEFORE = 'd363e795'

# One rule per line: old, new. `x/` is a folder with everything below it, `*`
# one name or part of one. The longest rule wins. `x/*/` covers folders only,
# so a new loose file in x/ stops the script until it gets a place.
STAGES = {
    'small': '''
browser-tooling/cinema/     browser-tooling/media/film/
changes/                    docs/changes/
cinema/                     media/film/
native/desktop/             desktop/
score/                      media/score/
tooling/native/desktop/     tooling/desktop/
types/                      tests/types/
''',
    'sources': '''
sources/                    compiler/sources/
tooling/sources/            tooling/compiler/sources/
''',
    'mirrors': '''
browser-tooling/*.mts           qa/page/*.mts
browser-tooling/media/film/     media/film/
browser-tooling/qa/             qa/page/
tooling/compiler/               compiler/
tooling/desktop/                desktop/
tooling/qa/                     qa/
tooling/scripts/                scripts/
tooling/tests/                  tests/
tooling/web/contact/test.ts     tests/contact-network.mts
''',
    'src': '''
src/main.ts                     src/main.ts
src/audio/                      src/audio/
src/bridges/                    src/town/bridges/
src/contact/                    src/town/track/wires/
src/core/                       src/core/
src/core/compact.ts             src/vehicles/compact.ts
src/core/courtesy.ts            src/travel/courtesy.ts
src/core/depot.ts               src/travel/depot.ts
src/core/drive.ts               src/travel/drive.ts
src/core/driver-*.ts            src/travel/driver-*.ts
src/core/duties.ts              src/travel/duties.ts
src/core/elevations.ts          src/town/ground/elevations.ts
src/core/files.ts               src/town/ground/files.ts
src/core/helsinki.ts            src/render/helsinki.ts
src/core/kurvi.ts               src/town/buildings/kurvi.ts
src/core/live-service.ts        src/travel/live-service.ts
src/core/live-trains.ts         src/travel/live-trains.ts
src/core/restaurant.ts          src/travel/restaurant.ts
src/core/separation.ts          src/travel/separation.ts
src/core/service.ts             src/travel/service.ts
src/core/session.ts             src/travel/session.ts
src/core/shift.ts               src/travel/shift.ts
src/core/solids.ts              src/town/ground/solids.ts
src/core/spatial.ts             src/town/ground/spatial.ts
src/core/start_slots.ts         src/travel/start-slots.ts
src/core/step-aside.ts          src/travel/step-aside.ts
src/core/stock.ts               src/vehicles/stock.ts
src/core/train-type.ts          src/vehicles/train-type.ts
src/core/trains.ts              src/travel/trains.ts
src/core/vuorikatu.ts           src/town/buildings/vuorikatu.ts
src/core/walls.ts               src/town/buildings/walls.ts
src/core/workcars.ts            src/travel/workcars.ts
src/decks/                      src/town/bridges/raised/
src/desk/                       src/vehicles/desk/
src/edges/                      src/town/ground/edges/
src/finder/                     src/ui/finder/
src/flora/                      src/town/flora/
src/gamepad/                    src/ui/gamepad/
src/gpu/                        src/render/gpu/
src/haakon/                     src/town/places/haakon/
src/hetki/                      src/life/encounters/
src/interior/                   src/vehicles/saloon/
src/itavayla/                   src/town/places/itavayla/
src/jokeri/                     src/town/places/jokeri/
src/junatie/                    src/town/places/junatie/
src/kanava/                     src/town/places/kanava/
src/kansi/                      src/town/ground/decks/
src/karhupuisto/                src/town/places/karhupuisto/
src/kartta/                     src/ui/map/
src/kaukojuna/                  src/vehicles/long-distance/
src/kivitalo/                   src/town/buildings/stone/
src/kohtaukset/                 src/life/sketches/
src/lahijuna/                   src/vehicles/commuter/
src/landmarks/                  src/town/landmarks/
src/landmarks/terminus.ts       src/scene/central-station.ts
src/lento/                      src/ui/photo/
src/leonkatu/                   src/town/places/leonkatu/
src/life/                       src/life/people/
src/linjat/                     src/ui/lines/
src/linjat3/                    src/town/places/kaarlenkatu/
src/marine/                     src/town/water/boats/
src/matkustajat/                src/life/central-passengers/
src/meilahti/                   src/town/places/meilahti/
src/metro/*/                    src/stations/metro/*/
src/metro/access/               src/stations/parts/access/
src/metro/access/local-*.ts     src/stations/metro/admission/local-*.ts
src/metro/access/native-*.ts    src/stations/metro/admission/native-*.ts
src/metro/access/source-*.ts    src/stations/metro/admission/source-*.ts
src/metro/access/whole-map-native-roster.ts src/stations/metro/admission/whole-map-native-roster.ts
src/metro/approach.ts           src/scene/metro-approach.ts
src/metro/bore/                 src/stations/tunnel/
src/metro/camera.ts             src/scene/metro-camera.ts
src/metro/central/university-*.ts src/stations/metro/university/*.ts
src/metro/classic/              src/vehicles/metro-classic/
src/metro/client.ts             src/scene/metro-client.ts
src/metro/crowd/                src/life/metro-crowd/
src/metro/data.ts               src/travel/metro/data.ts
src/metro/dispatch.ts           src/travel/metro/dispatch.ts
src/metro/displays/             src/stations/parts/displays/
src/metro/east-access/          src/stations/metro/admission/
src/metro/east-extension.ts     src/scene/east-extension.ts
src/metro/east-scenery.ts       src/scene/east-scenery.ts
src/metro/east/hakaniemi-*.ts   src/stations/metro/hakaniemi/*.ts
src/metro/east/itis-*.ts        src/stations/metro/itakeskus/*.ts
src/metro/east/kurvi-bank.ts    src/stations/metro/sornainen/kurvi-bank.ts
src/metro/entrances/            src/stations/parts/entrances/
src/metro/escalator/            src/stations/parts/escalator/
src/metro/exchange/             src/life/metro-exchange/
src/metro/fleet.ts              src/scene/metro-fleet.ts
src/metro/journey.ts            src/travel/metro/journey.ts
src/metro/m300/                 src/vehicles/m300/
src/metro/passage/              src/stations/parts/passage/
src/metro/passengers/           src/life/metro-passengers/
src/metro/service.ts            src/travel/metro/service.ts
src/metro/sound/                src/audio/metro/
src/metro/stations/             src/stations/parts/platforms/
src/metro/stock.ts              src/vehicles/metro-stock.ts
src/metro/tapiola-service.ts    src/travel/metro/tapiola-service.ts
src/metro/west-extension.ts     src/scene/west-extension.ts
src/metro/west/harbour*.ts      src/stations/metro/ruoholahti/harbour*.ts
src/metro/west/junction.ts      src/stations/metro/ruoholahti/junction.ts
src/metro/west/koivusaari-*.ts  src/stations/metro/koivusaari/*.ts
src/metro/west/lauttasaari-*.ts src/stations/metro/lauttasaari/*.ts
src/metro/west/ruoholahti-*.ts  src/stations/metro/ruoholahti/*.ts
src/metro/west/urheilupuisto-*.ts src/stations/metro/urheilupuisto/*.ts
src/metro/west/urheilupuisto.ts src/stations/metro/urheilupuisto/index.ts
src/metro/world.ts              src/scene/metro-world.ts
src/metrosilta/                 src/town/bridges/metro/
src/niemi/                      src/town/places/koirasaaret/
src/opastin/                    src/town/streets/signals/
src/optics/                     src/render/optics/
src/pasilansilta/               src/town/bridges/pasila/
src/piers/                      src/town/water/piers/
src/pointwork/                  src/town/track/points/
src/quays/                      src/town/water/quays/
src/raide/                      src/town/landmarks/central-tracks/
src/rainlight/                  src/render/rainlight/
src/rata/                       src/stations/rail/
src/residential/                src/town/buildings/residential/
src/roads/                      src/town/streets/roads/
src/rock/                       src/town/ground/rock/
src/sharing/                    src/travel/sharing/
src/solid/                      src/town/buildings/solid/
src/sompa/                      src/town/places/sompa/
src/sparakoff/                  src/vehicles/sparakoff/
src/steps/                      src/town/streets/steps/
src/stops/                      src/town/stops/
src/streetfront/                src/town/buildings/shopfronts/
src/suojatie/                   src/town/streets/crosswalks/
src/surroundings/               src/town/streets/furniture/
src/talvi/                      src/life/winter/
src/tarkastus/                  src/scene/inspectors/
src/torni/                      src/town/landmarks/pasila-tower/
src/traffic/                    src/life/traffic/
src/tram/                       src/vehicles/artic/
src/trip/                       src/ui/trip/
src/tyovaunut/                  src/vehicles/workcars/
src/ui/                         src/ui/
src/ura/                        src/town/track/groove/
src/vaihto/                     src/life/tripla/
src/vallila/                    src/town/places/vallila/
src/valmet/                     src/vehicles/valmet/
src/verkko/                     src/town/track/wire-supports/
src/view/bob.ts                 src/scene/bob.ts
src/view/buildings.ts           src/town/buildings/index.ts
src/view/cadence.ts             src/render/cadence.ts
src/view/central.ts             src/town/buildings/central.ts
src/view/city.ts                src/scene/city.ts
src/view/clearance.ts           src/scene/clearance.ts
src/view/decoration.ts          src/town/buildings/decoration.ts
src/view/distant.ts             src/town/ground/distant.ts
src/view/drawn.ts               src/render/drawn.ts
src/view/facade.ts              src/town/buildings/facade.ts
src/view/fleet.ts               src/scene/fleet.ts
src/view/glide.ts               src/core/glide.ts
src/view/ground.ts              src/town/ground/shader.ts
src/view/halls.ts               src/town/buildings/halls.ts
src/view/hanging-lamps.ts       src/town/streets/hanging-lamps.ts
src/view/held.ts                src/render/held.ts
src/view/hold.ts                src/render/hold.ts
src/view/horizon*.ts            src/town/ground/horizon*.ts
src/view/land.ts                src/render/land.ts
src/view/lens.ts                src/scene/lens.ts
src/view/lighting.ts            src/render/lighting.ts
src/view/mesh.ts                src/render/mesh.ts
src/view/mobile-startup.ts      src/render/mobile-startup.ts
src/view/nearby.ts              src/scene/nearby.ts
src/view/packed.ts              src/render/packed.ts
src/view/panels.ts              src/render/panels.ts
src/view/passenger.ts           src/scene/passenger.ts
src/view/prime.ts               src/render/prime.ts
src/view/recovery.ts            src/render/recovery.ts
src/view/roof.ts                src/town/buildings/roof.ts
src/view/scene-data.ts          src/scene/scene-data.ts
src/view/sea.ts                 src/render/sea.ts
src/view/shadows.ts             src/render/shadows.ts
src/view/showers.ts             src/render/showers.ts
src/view/sky.ts                 src/render/sky.ts
src/view/snapshot.ts            src/ui/snapshot.ts
src/view/stage.ts               src/scene/stage.ts
src/view/street.ts              src/scene/street.ts
src/view/terrain.ts             src/town/ground/terrain.ts
src/view/track.ts               src/town/track/index.ts
src/view/warm.ts                src/scene/warm.ts
src/view/weather.ts             src/render/weather.ts
src/view/windows.ts             src/town/buildings/windows.ts
src/view/works.ts               src/core/works.ts
src/walkers/                    src/life/walkers/
src/wildlife/                   src/life/wildlife/
src/x34/                        src/vehicles/x34/
web/finder/                     web/ui/finder/
web/lento/                      web/ui/photo/
web/linjat/                     web/ui/lines/
web/trip/                       web/ui/trip/
''',
}

# Settings that hold patterns, not paths. Each old text must occur exactly once.
PATCHES = {
    'small': {
        '.gitignore': [('/cinema/**/*.js\n/native/**/*.js\n/native/**/*.mjs\n/native/**/*.cjs',
                        '/media/film/**/*.js\n/desktop/**/*.js\n/desktop/**/*.mjs\n/desktop/**/*.cjs')],
        'tsconfig.check.json': [('"types/**/*.ts"', '"tests/types/**/*.ts"')],
        'tsconfig.tools.json': [('tooling/native/desktop/electron.d.ts', 'tooling/desktop/electron.d.ts')],
        'tooling/qa/unused.mts': [("'native', 'cinema'", "'desktop', 'media'")],
        'tests/test_speech.py': [("self.git('add', 'score')", "self.git('add', 'media/score')")],
    },
    'sources': {
        '.gitignore': [('/sources/**/*.mjs\n/sources/**/*.cjs\n/compiler/**/*.mjs',
                        '/compiler/**/*.mjs\n/compiler/**/*.cjs')],
        # The compiler copy now brings its sources along. Traffic stays a link.
        'scripts/isolated_extras.py': [
            ("""    for name in ('compiler', 'compiler/sources/fronts', 'compiler/sources/walkers'):
        shutil.copytree(root/name, work/name, ignore=shutil.ignore_patterns('__pycache__'))
""", """    shutil.copytree(root/'compiler', work/'compiler', ignore=lambda folder, names:
                    {'__pycache__', *(['traffic'] if Path(folder) == root/'compiler/sources' else [])})
""")],
        # It also unpacks compilers from before the move.
        'scripts/area_bake.py': [
            ("""        data = subprocess.check_output(['git', 'archive', sha, 'compiler', 'scripts', 'sources'], cwd=ROOT)
""", """        old = subprocess.check_output(['git', 'ls-tree', '--name-only', sha, 'sources'], cwd=ROOT, text=True).split()
        data = subprocess.check_output(['git', 'archive', sha, 'compiler', 'scripts', *old], cwd=ROOT)
""")],
        'tests/test_isolated_extras.py': [
            ("parents[2]/'.local/sources/fronts'", "parents[3]/'.local/sources/fronts'"),
            ("parents[2] / '.local/walkers'", "parents[3] / '.local/walkers'")],
        'tooling/tests/speed-timing.test.mts': [
            ("join(scratch,'sources','speeds')", "join(scratch,'compiler','sources','speeds')")],
    },
    'mirrors': {
        # With sources and output in one tree, TypeScript meets web/x.js before
        # it looks through rootDirs. So the declarations go beside the modules.
        '.gitignore': [('(src/, tooling/, browser-tooling/)', '(.ts, .mts and .cts)'),
                       ('/web/**/*.js\n', '/web/**/*.js\n/web/**/*.d.ts\n')],
        'package.json': [("rmSync('.cache/qa/web',{recursive:true,force:true})",
                          "readdirSync('web',{recursive:true}).filter(f=>f.endsWith('.d.ts')).forEach(f=>require('node:fs').rmSync('web/'+f))")],
        'tsconfig.browser-contracts.json': [('"outDir": ".cache/qa/web"', '"outDir": "web"')],
        'tsconfig.tools.json': [
            ('"rootDir": "tooling"', '"rootDir": "."'),
            ('    "rootDirs": ["tooling", ".cache/qa"],\n', ''),
            ('"include": ["tooling/**/*.mts", "tooling/**/*.cts", "tooling/desktop/electron.d.ts", "tooling/web/contact/test.ts"]',
             '"include": ["compiler/**/*.mts", "compiler/**/*.cts", "desktop/**/*.cts", "desktop/electron.d.ts", "qa/**/*.mts", "scripts/**/*.mts", "tests/**/*.mts"]'),
            ('"exclude": ["node_modules"]', '"exclude": ["node_modules", "qa/page"]')],
        'tsconfig.browser-tools.json': [
            ('"rootDir": "browser-tooling"', '"rootDir": "."'),
            ('"include": ["browser-tooling/**/*.ts"]', '"include": ["media/film/**/*.ts", "qa/page/**/*.ts"]')],
        'qa/check_ignores.py': [('".cache/qa/web/main.d.ts"', '"web/main.d.ts"'),
                                ('"tooling/scripts/new.mts"', '"scripts/new.mts"'),
                                ('"browser-tooling/qa/new.ts"', '"qa/page/new.ts"')],
        'qa/unused.mts': [("'tooling', 'browser-tooling', ", '')],
        'scripts/browser-expressions.mts': [("'qa/traverse.js']", "'qa/page/traverse.js']"),
                                            ("name === 'qa/traverse.js'", "name === 'qa/page/traverse.js'")],
        'tests/test_ignores.py': [('"tooling/scripts/added.mts"', '"scripts/added.mts"'),
                                  ('            (repo / "scripts").mkdir()\n', '')],
    },
    'src': {
        # The old core/ splits, so these load from two folders below web/.
        'compiler/sources/speeds/timing.mts': [
            ("new URL('../../../web/core/'+file,", "new URL('../../../web/'+file,"),
            ("('route.js','Route')", "('core/route.js','Route')"),
            ("('service.js','RunningChart')", "('travel/service.js','RunningChart')")],
        'tests/speed-timing.test.mts': [
            ("const core=fileURLToPath(new URL('../web/core/',", "const web=fileURLToPath(new URL('../web/',"),
            ("await symlink(core,join(scratch,'web','core'))",
             "for(const name of ['core','travel'])await symlink(join(web,name),join(scratch,'web',name))")],
        'scripts/isolated_extras.py': [
            ("""    for name in ('qa', 'compiler/sources/traffic', 'web/core', 'web/town/bridges', 'web/life/traffic'):
""", """    modules = [f'web/{path.name}' for path in (root/'web').iterdir() if path.is_dir() and path.name != 'city']
    for name in ('qa', 'compiler/sources/traffic', *modules):
""")],
        # A comment, a module this test makes up, and folders below its own output.
        'qa/headways.mts': [('lengths in tram/index.js.', 'lengths in vehicles/artic/index.js.')],
        'src/town/ground/spatial.ts': [('emitted by view/terrain.', 'emitted by ground/terrain.')],
        'tests/metro-kulo-island-paving.test.mts': [('// by view/terrain;', '// by ground/terrain;')],
        'tests/test_package_site.py': [
            ("'view/scene.js'", "'render/sample.js'"), ("(dist / 'view' / 'scene.js')", "(dist / 'render' / 'sample.js')"),
            ("(dist / 'view' / 'stage.js')", "(dist / 'scene' / 'stage.js')")],
        'tests/test_verify_traffic_protocol.py': [("/ 'web' / 'traffic'", "/ 'web' / 'life' / 'traffic'")],
        'tests/test_audio_integrity.py': [("ROOT/'src'/'hetki'/'setpieces.ts'", "ROOT/'src'/'life'/'encounters'/'setpieces.ts'")],
    },
}
# Paths that need no new place: files made elsewhere, downloads and examples.
OUTSIDE = ('web/city', 'web/vendor', '.local', '.venv', 'node_modules')
SKIP = {'docs/cleanup-plan.md', 'scripts/move.py', 'tests/test_move.py', 'CHANGELOG.md', 'package-lock.json'}
TEXT = {'.py', '.ts', '.mts', '.cts', '.js', '.mjs', '.cjs', '.md', '.json', '.yml', '.html', '.css', '.toml', '.sh', '.txt', '.tsv', '.sha256', '.rs', ''}
SCRIPT = {'.ts', '.mts', '.cts', '.js', '.mjs', '.cjs'}
EMIT = {'.ts': '.js', '.mts': '.mjs', '.cts': '.cjs'}


def git(*args, cwd=None):
    return subprocess.check_output(['git', *args], cwd=cwd or ROOT)


def tracked(cwd=None):
    return [p for p in git('ls-files', '-z', cwd=cwd).decode().split('\0') if p]


def rules(stage):
    return [tuple(line.split()) for line in STAGES[stage].strip().splitlines()]


def swap(path, ending):
    return path[:-len(PurePosixPath(path).suffix)] + ending


def outputs(path):
    """Names under which code refers to a source file, in a fixed order."""
    suffix = PurePosixPath(path).suffix
    if suffix not in EMIT or path.endswith('.d.ts'):
        return {}
    js = swap(path, EMIT[suffix])
    names = {'beside': js}
    if path.startswith('src/'):
        names['page'] = 'web/' + js[4:]
        names['bare'] = swap(path, '')
        names['shape'] = 'web/' + swap(path[4:], '.d.ts')
        names['types'] = '.cache/qa/web/' + js[4:]
    elif path.startswith('tooling/'):
        names['run'] = js[8:]
    elif path.startswith('browser-tooling/'):
        # Two builds: copies beside the Python callers, and .local/browser-tools.
        names['run'] = 'qa/traverse.mjs' if path.endswith('/traverse.ts') else js[16:]
        names['page'] = '.local/browser-tools/' + js[16:]
    elif path.startswith(('qa/page/', 'media/film/', 'cinema/')):
        names['run'] = 'qa/traverse.mjs' if path.endswith('/traverse.ts') else js
        names['page'] = '.local/browser-tools/' + js
    return names


def home(path):
    """Where a file sits when its relative paths are resolved."""
    if path.startswith('src/'):
        return 'web/' + path[4:]
    if path.startswith('tooling/'):
        return path[8:]
    return path


class Unknown(Exception):
    pass


class Moves:
    def __init__(self, stage, files):
        self.rules = rules(stage)
        self.stage = stage
        self.guide = False
        self.files = {path: self.place(path) for path in files}
        targets = {}
        for old, new in self.files.items():
            if new in targets:
                raise SystemExit(f'{old} and {targets[new]} would both become {new}')
            targets[new] = old
        self.known = dict(self.files)
        for old, new in self.files.items():
            after = outputs(new)
            for kind, name in outputs(old).items():
                self.known.setdefault(name, after.get(kind, after['beside']))
        if stage == 'mirrors':  # See PATCHES: declarations move beside the modules.
            for name in self.known:
                if name.startswith('.cache/qa/web/'):
                    self.known[name] = self.known[name].removeprefix('.cache/qa/')
        self.folders = {}
        for old, new in self.known.items():
            a, b = PurePosixPath(old).parts, PurePosixPath(new).parts
            for i in range(1, len(a)):
                rest = a[i:]
                keep = b[:-len(rest)] if len(b) > len(rest) and b[-len(rest):] == rest else None
                self.folders.setdefault('/'.join(a[:i]), set()).add('/'.join(keep) if keep else None)
        # Folders with Python in them. `types/` holds declarations, and `types` is Python's own.
        self.packages = {str(p) for old in files if old.endswith('.py') for p in PurePosixPath(old).parents}
        self.seen = {}
        self.places = {'/'.join(p.parts[:i + 1]) for p in map(PurePosixPath, self.known.values()) for i in range(len(p.parts))}
        self.gone = tails(self.known) - tails(self.known.values())
        self.roots = sorted({PurePosixPath(p).parts[0] for p in self.known if '/' in p} - {'.cache', '.local'})

    def place(self, path):
        best = None
        for old, new in self.rules:
            if old.endswith('/*/'):
                base = old[:-2]
                if path.startswith(base) and '/' in path[len(base):]:
                    match = len(base), new[:-2] + path[len(base):]
                else:
                    continue
            elif old.endswith('/'):
                if not path.startswith(old):
                    continue
                match = len(old), new + path[len(old):]
            elif '*' in old:
                left, right = old.split('*')
                middle = path[len(left):len(path) - len(right)]
                if len(path) < len(left) + len(right) or not (path.startswith(left) and path.endswith(right) and '/' not in middle):
                    continue
                match = len(old), new.replace('*', middle)
            elif path == old:
                match = 10_000, new
            else:
                continue
            if best is None or match[0] > best[0]:
                best = match
        if best:
            return best[1]
        if self.stage == 'src' and path.startswith('src/') or self.stage == 'mirrors' and path.startswith(('tooling/', 'browser-tooling/')):
            raise SystemExit(f'No rule places {path}. Add one to the table.')
        return path

    def folder(self, path):
        """A folder has a new place if everything in it moves together. Guides may also
        name one that splits: its rule tells where most of it went."""
        found = self.folders.get(path)
        if not found:
            return None
        if len(found) == 1 and None not in found:
            return next(iter(found))
        for prefix in ('', 'src/') if self.guide else ():
            name = 'src/' + path[4:] if prefix and path.startswith('web/') else path
            for old, new in self.rules:
                if old == name + '/' and not old.endswith('/*/'):
                    new = new[:-1]
                    return 'web/' + new[4:] if name != path else new
        if path in {PurePosixPath(p).parts[0] for p in self.known.values()} and not self.leaves(path):
            return path
        raise Unknown(path)

    def leaves(self, path):
        return any(old.startswith(path + '/') and not new.startswith(path + '/') for old, new in self.files.items())

    def concerns(self, path):
        """Whether an unknown path could be something this stage moves."""
        path = posixpath.normpath(path)
        for page in ('.cache/qa/web/', 'web/'):
            if path.startswith(page):
                path = 'src/' + path[len(page):]
                break
        for old, new in self.rules:
            folder = old.split('*')[0].rpartition('/')[0]
            if old != new and (path + '/').startswith(folder + '/') or folder.startswith(path.split('*')[0].rstrip('/') + '/'):
                return True
        return False

    def find(self, path):
        """The new place of a repository path, or None when it is not ours."""
        key = path, self.guide
        if key not in self.seen:
            try:
                self.seen[key] = self.look(path)
            except Unknown as error:
                self.seen[key] = error
        if isinstance(self.seen[key], Unknown):
            raise self.seen[key]
        return self.seen[key]

    def look(self, path):
        slash = '/' if path.endswith('/') else ''
        path = posixpath.normpath(path)
        if path in self.known:
            return self.known[path] + slash
        for name in OUTSIDE:
            if path == name or path.startswith(name + '/'):
                return path + slash
        if path in self.folders:
            return self.folder(path) + slash
        base, glob, rest = path.partition('/**')
        if glob and base in self.folders:
            return self.folder(base) + glob + rest + slash
        parent, _, name = path.rpartition('/')
        # The start of a file name, or a pattern: it follows its folder if that is whole.
        if parent in self.folders and any(old.startswith(path.split('*')[0]) for old in self.known):
            places = {posixpath.dirname(new) for old, new in self.known.items()
                      if posixpath.dirname(old) == parent and fnmatch.fnmatchcase(old, path if '*' in path else path + '*')
                      and posixpath.basename(old) == posixpath.basename(new)}
            if len(places) == 1:
                return places.pop() + '/' + name + slash
            raise Unknown(path)
        return None


RELATIVE = re.compile(r'''(?<=['"`(])\.{1,2}/[^'"`\n$?#)]*''')
LINK = re.compile(r'\]\(([^)\s#:]+)(?=[)\s#])')
ADDRESS = re.compile(r'''(?<![\w.:/-])/((?:[\w-]+/)*[\w.-]+\.(?:[mc]?js|css))\b''')
MODULE = re.compile(r'''(?<=['"`])(?:\./)?((?:[\w-]+/)+[\w-]+)(\.js)?(?=['"`])''')
SHORT = re.compile(r'(?<![\w/.*-])((?:[\w-]+/)+[\w.-]+\.ts)\b')
PARENTS = re.compile(r'((?:__file__\)(?:\.resolve\(\))?|\b(HERE))\.parents\[)(\d)(\])')
NAMES = re.compile(r'(?:\.?/)?[\w@.-]+(?:/[\w@.-]+)+')
JOINED = re.compile(r"""(?:\b[Rr][Oo][Oo][Tt]|\.parents\[(\d)\])\s*/\s*(['"])([\w-]+)\2""")
PIECES = re.compile(r'''(['"])[\w.@-][\w./@-]*\1(?:\s*[,/]\s*(['"])[\w./@-]+\2)+''')
IMPORT = re.compile(r'(?m)^[ \t]*(?:from|import)[ \t]+([\w.]+)|(?:-m[ \'",]+|[\'"])((?:\w+\.)+\w+)')


def joined(path, text):
    """Top folders joined to the root, as in ROOT/'score' or parents[1] / 'score'."""
    for m in JOINED.finditer(text):
        if not m[1] or int(m[1]) == path.count('/'):
            yield m


def pieces(moves, old, text):
    """Old paths written in parts, like join(root,'web','core'). They are changed by hand, in PATCHES."""
    rooted = {m.start(2): m[3] for m in joined(old, text)}
    for m in PIECES.finditer(text):
        first, *rest = re.findall(r'''['"]([\w./@-]+)['"]''', m[0])
        for n in range(len(rest), 0, -1):
            path = '/'.join([first, *rest[:n]])
            try:
                page = 'web/' + path
                if path not in moves.known and page in moves.known:  # dist/'view'/'stage.js'
                    place = moves.known[page][4:]
                else:
                    place = moves.known.get(path) or path in moves.folders and moves.folder(path)
            except Unknown:
                place = '?'  # Its files go to several folders.
            if not place:
                continue
            # ROOT/'score' is rewritten, which carries what follows it.
            head = m.start() in rooted and moves.concerns(first) and moves.find(first)
            if place != path and place != '/'.join([head or first, *rest[:n]]):
                yield m.start(), m.end()
            break


def relative(target, start):
    slash = '/' if target.endswith('/') else ''
    path = posixpath.relpath(target.rstrip('/') or '.', posixpath.dirname(start) or '.')
    return (path if path.startswith('.') else './' + path) + slash


def quoted(text):
    """Spans of Python strings and comments. `sources/'osm'` divides a variable."""
    lines = [0]
    for line in text.splitlines(keepends=True):
        lines.append(lines[-1] + len(line))
    kinds = {tokenize.STRING, tokenize.COMMENT, getattr(tokenize, 'FSTRING_MIDDLE', None)}
    return [(lines[a - 1] + b, lines[c - 1] + d) for kind, _, (a, b), (c, d), _
            in tokenize.generate_tokens(io.StringIO(text).readline) if kind in kinds]


def edits(moves, old, new, text):
    """Yield (start, end, replacement) and (start, end, None) for unknown paths."""
    if PurePosixPath(old).suffix != '.py':
        yield from (edit and edit[:3] for edit in finds(moves, old, new, text))
        return
    spans = quoted(text)
    starts = [a for a, _ in spans]
    for edit in finds(moves, old, new, text):
        if edit and len(edit) == 4:
            yield edit[:3]  # An import or parents[n], which is code.
        elif edit:
            i = bisect.bisect_right(starts, edit[0]) - 1
            if i >= 0 and edit[0] < spans[i][1]:
                yield edit


def finds(moves, old, new, text):
    suffix = PurePosixPath(old).suffix
    moves.guide = suffix == '.md'
    roots = '|'.join(re.escape(r) for r in [*moves.roots, '.local/browser-tools'])
    here = r'''|(?<=['"`]\./)''' if suffix == '.py' else ''  # Node runs these from the root.
    rooted = re.compile(r'(?:(?<![\w/.$*~@-])' + here + ')(?:' + roots + r')/[\w./@*-]*')

    def ask(path, start, end, render, strict=True):
        try:
            found = moves.find(path)
        except Unknown:
            return start, end, None
        if found is None:
            return (start, end, None) if strict and moves.concerns(path) else None
        return start, end, render(found)

    if suffix in SCRIPT | {'.css', '.html'}:
        for m in RELATIVE.finditer(text):
            path = posixpath.normpath(posixpath.join(posixpath.dirname(home(old)), m[0]))
            if path.startswith('..'):
                # Outside the repository. Only depth matters.
                if home(old).count('/') != home(new).count('/'):
                    yield m.start(), m.end(), None
                continue
            path += '/' if m[0].endswith('/') and path != '.' else ''
            if path == '.':
                yield m.start(), m.end(), relative('./', home(new)) if m[0].endswith('/') else relative('.', home(new))
            else:
                edit = ask(path, m.start(), m.end(), lambda found: relative(found, home(new)))
                if edit and edit[2] is None:
                    # Links and code in page text start from the site root.
                    page = ask(posixpath.normpath('web/' + m[0]) + ('/' if m[0].endswith('/') else ''),
                               m.start(), m.end(), lambda found: './' + found.removeprefix('web/'))
                    edit = page if page and page[2] else edit
                    # A file made later beside this one stays beside it.
                    beside = moves.folders.get(posixpath.dirname(home(old)), {None})
                    if m[0].startswith('./') and '/' not in m[0][2:] and len(beside) == 1 and None not in beside:
                        edit = None
                yield edit
    if suffix == '.md':
        for m in LINK.finditer(text):
            path = posixpath.normpath(posixpath.join(posixpath.dirname(old), m[1]))
            def render(found, spec=m[1]):
                out = relative(found, new)
                return out[2:] if out.startswith('./') and not spec.startswith('./') else out
            yield ask(path + ('/' if m[1].endswith('/') else ''), m.start(1), m.end(1), render)
    if suffix in SCRIPT | {'.py'}:
        for start, end in pieces(moves, old, text):
            yield start, end, None, 'code'
    if suffix == '.py':
        # Page code in a Python string imports from the site root.
        for m in RELATIVE.finditer(text):
            if m[0].endswith('.js'):
                path = posixpath.normpath('web/' + m[0])
                yield ask(path, m.start(), m.end(), lambda found: './' + found.removeprefix('web/'), strict=False)
        for m in PARENTS.finditer(text) if old != new else ():
            up = 1 if m[2] else 0  # HERE is already the folder.
            level = int(m[3]) + up
            was, now = PurePosixPath(old).parents, PurePosixPath(new).parents
            place = str(was[level]) if level < len(was) else None
            want = '.' if place == '.' else place and moves.folder(place)
            if want not in [str(p) for p in now]:
                yield m.start(), m.end(), None, 'code'
            else:
                yield m.start(), m.end(), m[1] + str([str(p) for p in now].index(want) - up) + m[4], 'code'
        for m in joined(old, text):
            if moves.concerns(m[3]):
                yield ask(m[3], m.start(3), m.end(3), lambda found: found, strict=False)
        for m in IMPORT.finditer(text):
            group = 1 if m[1] else 2
            parts = m[group].split('.')
            if posixpath.join(posixpath.dirname(old), parts[0] + '.py') in moves.files:
                continue  # A script imports the module beside it first.
            for i in range(len(parts), 0, -1):
                path = '/'.join(parts[:i])
                if path in moves.packages or path + '.py' in moves.files:
                    try:
                        place = moves.files.get(path + '.py', '')[:-3] or moves.folder(path)
                    except Unknown:
                        break
                    if group == 2 and i == 1:
                        break
                    yield m.start(group), m.end(group), '.'.join(place.split('/') + parts[i:]), 'code'
                    break
    for m in ADDRESS.finditer(text):
        rest = m[1]
        while rest:
            for prefix in ('web/', ''):
                if prefix + rest in moves.known:
                    place = moves.known[prefix + rest].removeprefix(prefix)
                    yield m.end() - len(rest), m.end(), place
                    rest = None
                    break
            else:
                rest = rest.partition('/')[2]
                continue
            break
        else:
            if m[1].split('/')[0] in moves.folders or 'web/' + m[1].split('/')[0] in moves.folders and '/' in m[1]:
                if not ('web/' + m[1]).startswith(OUTSIDE):
                    yield m.start(1), m.end(), None
    for m in rooted.finditer(text):
        path = m[0].rstrip('.')
        end = m.start() + len(path)
        yield ask(path, m.start(), end, lambda found: found)
    if suffix in SCRIPT | {'.py'}:
        for m in MODULE.finditer(text):  # Below web/, loaded from a folder given at run time.
            place = moves.known.get('web/' + m[1] + '.js')
            if place:
                yield m.start(1), m.end(1), place[4:-3]
    if suffix in {'.md', '.py'} | SCRIPT:
        for m in SHORT.finditer(text):
            if 'src/' + m[1] in moves.known:
                yield m.start(), m.end(), moves.known['src/' + m[1]].removeprefix('src/')


def rewrite(moves, old, new, text):
    done, unknown, spans = [], [], set()
    for edit in edits(moves, old, new, text):
        if edit is None:
            continue
        start, end, value = edit
        if any(a < end and start < b for a, b in spans):
            continue
        spans.add((start, end))
        if value is None:
            unknown.append((text.count('\n', 0, start) + 1, text[start:end]))
        elif value != text[start:end]:
            done.append((start, end, value))
    for start, end, value in sorted(done, reverse=True):
        text = text[:start] + value + text[end:]
    return text, unknown


def read(path):
    data = path.read_bytes()
    try:
        return data.decode()
    except UnicodeDecodeError:
        return None


def patches(stage, path, name):
    return any(name in a for a, _ in PATCHES[stage].get(path, ()))


def allowed(path, name):
    """Examples, and guides, which may name files that are long gone."""
    return PurePosixPath(path).suffix == '.md' or name in EXAMPLES


EXAMPLES = {
    'browser-tooling/**/*.ts', 'browser-tooling/qa/new.ts', 'src/**/*.ts', 'src/metro', 'src/metro/example/README.md',
    'src/metro/example/index.ts', 'src/wild', 'tooling/**/*.cts', 'tooling/**/*.mts', 'tooling/scripts/added.mts',
    'tooling/scripts/new.mts', 'web/audio/tracks/song.mp3', 'web/audio/tracks/unknown.mp3', 'web/core/spatial.elevation',
    'web/old-qa/test.js', 'web/tile.rc',
    # A download below .local/sources, joined to a folder given at run time.
    'sources/extent/osm/Helsinki.osm.pbf',
}


def refresh_speech(root, before):
    """score/speech.json pins its own scripts. Renew pins of files that only moved."""
    file = next((root / p for p in ('media/score/speech.json', 'score/speech.json') if (root / p).is_file()), None)
    if not file:
        return
    lock = json.loads(file.read_text())
    text = file.read_text()
    for name, pin in lock['sources'].items():
        data = (file.parent / name).read_bytes()
        now = hashlib.sha256(data).hexdigest()
        if now != pin:
            if before.get('score/' + name) != pin:
                raise SystemExit(f'score/{name} did not match its pin before the move')
            text = text.replace(pin, now)
    file.write_text(text)


def apply(stage, root=ROOT):
    if git('status', '--porcelain', cwd=root).strip():
        raise SystemExit('Commit or set aside your changes first.')
    files = tracked(root)
    moves = Moves(stage, files)
    texts, unknown, before = {}, [], {}
    for old, new in moves.files.items():
        path = root / old
        if old in PATCHES[stage] and PurePosixPath(old).suffix in ('', '.json'):
            continue
        if path.is_symlink() or old in SKIP or PurePosixPath(old).suffix not in TEXT:
            continue
        if old.startswith('score/'):
            before[old] = hashlib.sha256(path.read_bytes()).hexdigest()
        text = read(path)
        if text is None:
            continue
        after, missed = rewrite(moves, old, new, text)
        unknown += [(old, line, name) for line, name in missed]
        texts[new] = after
        if after == text:
            del texts[new]
    code = [row for row in unknown if not allowed(row[0], row[2]) and not patches(stage, moves.files[row[0]], row[2])]
    for path, line, name in unknown:
        print(('unknown ' if (path, line, name) in code else 'left    ') + f'{path}:{line} {name}')
    if code:
        raise SystemExit(f'{len(code)} unknown paths in code. Nothing was changed.')
    moved = {old: new for old, new in moves.files.items() if old != new}
    if not moved:
        print('Everything is already in place.')
        return
    # Generated files beside the old sources would keep old addresses alive.
    stale = {name for old in moved for name in outputs(old).values()} - set(files)
    ignored = subprocess.run(['git', 'check-ignore', '-z', '--stdin'], cwd=root, input='\0'.join(sorted(stale)),
                             text=True, stdout=subprocess.PIPE).stdout.split('\0')
    for name in filter(None, ignored):
        (root / name).unlink(missing_ok=True)
    for old, new in moved.items():
        (root / new).parent.mkdir(parents=True, exist_ok=True)
        os.rename(root / old, root / new)
    for new, text in texts.items():
        (root / new).write_text(text)
    for name, pairs in PATCHES[stage].items():
        text = (root / name).read_text()
        for a, b in pairs:
            if text.count(a) != 1:
                raise SystemExit(f'{name} no longer contains {a!r} exactly once')
            text = text.replace(a, b)
        (root / name).write_text(text)
    refresh_speech(root, before)
    for folder in sorted({str(PurePosixPath(p).parent) for p in [*moved, *stale]}, key=len, reverse=True):
        while folder != '.' and (root / folder).is_dir() and not any((root / folder).iterdir()):
            (root / folder).rmdir()
            folder = str(PurePosixPath(folder).parent)
    git('add', '-A', cwd=root)
    print(f'{len(moved)} files moved, {len(texts)} files rewritten.')


TOKEN = re.compile(r'[\w./@*~-]+')


def folder_of(path):
    return posixpath.dirname(home(path))


def explained(moves, old, new, was, now, before):
    """Whether the tables alone turn the word `was` in `old` into `now` in `new`."""
    def same(path, target):
        try:
            found = moves.find(path)
        except Unknown:
            return False
        return found is not None and posixpath.normpath(found) == posixpath.normpath(target)
    if before.endswith('parents[') and was.isdigit() and now.isdigit():
        for up in (0, 1):
            a, b = PurePosixPath(old).parents, PurePosixPath(new).parents
            if max(int(was), int(now)) + up < max(len(a), len(b)) and int(was) + up < len(a) and int(now) + up < len(b):
                place = str(a[int(was) + up])
                if place == str(b[int(now) + up]) == '.':
                    return True
                if place != '.' and moves.folders.get(place) == {str(b[int(now) + up])}:
                    return True
        return False
    if was.startswith('.') or now.startswith('.'):
        roots = [(folder_of(old), folder_of(new)), ('web', 'web'), (posixpath.dirname(old), posixpath.dirname(new)),
                 *([('', '')] if old.endswith('.py') else [])]
        for root in roots:
            a, b = root
            a, b = posixpath.normpath(posixpath.join(a, was)), posixpath.normpath(posixpath.join(b, now))
            if same(a, b) or a == b and root is roots[0] and moves.find(a) is None:
                return True
        if was.startswith(('./', '../')):
            return False
    # A path inside a longer word: the same start, then an old path and its new place.
    starts = [0, *(m.end() for m in re.finditer('/', was))]
    for i in starts:
        for prefix in ('', 'web/', 'src/'):
            if now.startswith(was[:i]) and same(prefix + was[i:].rstrip('.'), prefix + now[i:].rstrip('.')):
                return True
    if '/' not in was + now:
        parts = was.split('.')
        for i in range(len(parts), 0, -1):
            path = '/'.join(parts[:i])
            for ending in ('.py', ''):
                if path + ending in moves.files or not ending and path in moves.packages:
                    place = moves.find(path + ending)
                    if '.'.join([*place.removesuffix('.py').split('/'), *parts[i:]]) == now:
                        return True
    return False


def compare(moves, old, new, a, b):
    """Differences the tables do not explain, and old paths that stayed behind."""
    moves.guide = PurePosixPath(old).suffix == '.md'
    if TOKEN.split(a) != TOKEN.split(b):
        x, y = TOKEN.split(a), TOKEN.split(b)
        at = next((i for i, (p, q) in enumerate(zip(x, y)) if p != q), min(len(x), len(y)))
        return [f'text differs near {(x + [""])[at]!r} and {(y + [""])[at]!r}']
    suffix = PurePosixPath(old).suffix
    spans = quoted(a) if suffix == '.py' else None
    starts = [p for p, _ in spans or ()]
    faults = []
    for m, now in zip(TOKEN.finditer(a), TOKEN.findall(b)):
        was = m[0]
        if was != now:
            if not explained(moves, old, new, was, now, a[max(0, m.start() - 20):m.start()]):
                faults.append(f'{was} became {now}')
            continue
        if '/' not in was or was in EXAMPLES:
            continue
        if spans is not None:
            i = bisect.bisect_right(starts, m.start()) - 1
            if i < 0 or m.start() >= spans[i][1]:
                continue
        if was == './' and re.search(r'\bfetch\([\'"`]$', a[:m.start()][-20:]):
            continue  # Read from the page address, wherever the module is.
        if was.startswith(('./', '../')) and suffix in SCRIPT and a[m.start() - 1:m.start()] in {'"', "'", '`'}:
            path = posixpath.normpath(posixpath.join(folder_of(old), was))
            try:
                stale = folder_of(old) != folder_of(new) and moves.find(path) and not explained(moves, old, new, was, now, '')
            except Unknown:
                stale = True
            if stale:
                faults.append(f'{was} still points from the old folder')
        else:
            path = 'web' + was if was.startswith('/') else was.rstrip('.')
            if path in moves.known and moves.known[path] != path:
                faults.append(f'{was} still names the old place')
    return faults


def leftovers(moves, path, text):
    """Old names in the finished text, looked for without the rules that rewrote it:
    the last parts of any path that is gone, and quoted modules that went elsewhere."""
    for m in NAMES.finditer(text):
        name = m[0].rstrip('.')
        parts = name.split('/')
        stale = any('/'.join(parts[i:]) in moves.gone for i in range(len(parts) - 1)) and name not in moves.places
        if text[m.start() - 1:m.start()] in {'"', "'", '`'} and not (
                name.startswith('.') and PurePosixPath(path).suffix in SCRIPT):
            module = 'web/' + name.removeprefix('./').removesuffix('.js') + '.js'
            stale |= module in moves.known and module not in moves.places
        if stale and name not in EXAMPLES:
            yield f'{path}:{text.count(chr(10), 0, m.start()) + 1} still says {name}'
    for m in joined(path, text):
        if m[3] in moves.folders and m[3] not in moves.places:
            yield f'{path}:{text.count(chr(10), 0, m.start()) + 1} still says {m[0]}'


def tails(paths):
    return {path.split('/', i)[i] for path in paths for i in range(path.count('/'))}


def export(revision):
    """Unpack and build a revision once. Returns its folder, blobs and compiled files."""
    commit = git('rev-parse', '--verify', revision + '^{commit}').decode().strip()
    folder = ROOT / '.local/move' / commit[:12]
    blobs = {}
    for row in filter(None, git('ls-tree', '-r', '-z', commit).decode().split('\0')):
        about, name = row.split('\t', 1)
        blobs[name] = about.split()[2]
    done = folder / '.local/built'
    if not done.is_file():
        shutil.rmtree(folder, ignore_errors=True)
        folder.mkdir(parents=True)
        archive = subprocess.Popen(['git', 'archive', commit, '--', '.', ':!*.mp3'], cwd=ROOT, stdout=subprocess.PIPE)
        subprocess.run(['tar', '-x', '-C', folder], stdin=archive.stdout, check=True)
        if archive.wait():
            raise SystemExit(f'Cannot read {revision}')
        (folder / 'node_modules').mkdir()
        for entry in (ROOT / 'node_modules').iterdir():
            (folder / 'node_modules' / entry.name).symlink_to(entry.resolve())
        subprocess.run(['npm', 'run', '--silent', 'build'], cwd=folder, check=True)
        built = [name for suffix in ('js', 'mjs', 'cjs') for path in folder.rglob('*.' + suffix)
                 if (name := str(path.relative_to(folder))) not in blobs
                 and not name.startswith(('node_modules/', '.local/', '.cache/'))]
        done.parent.mkdir(exist_ok=True)
        done.write_text('\n'.join(sorted(built)))
    return folder, blobs, set(done.read_text().split('\n'))


def prove(stage, before, after):
    old_root, old_files, old_built = export(before)
    new_root, new_files, new_built = export(after)
    moves = Moves(stage, sorted(old_files))
    faults = []
    expected = set(moves.files.values())
    faults += [f'missing {p}' for p in sorted(expected - set(new_files))]
    faults += [f'unexpected {p}' for p in sorted(set(new_files) - expected)]
    built = {name: moves.known.get(name) for name in old_built}
    faults += [f'no new place for output {p}' for p, to in sorted(built.items()) if to is None]
    faults += [f'output missing {p}' for p in sorted(set(filter(None, built.values())) - new_built)]
    faults += [f'output unexpected {p}' for p in sorted(new_built - set(built.values()))]
    patched, trees = 0, 0
    source = {name: path for path in moves.files for name in outputs(path).values()}
    for old, new in sorted([*moves.files.items(), *built.items()]):
        if not new or old not in built and new not in new_files or old in built and new not in new_built:
            continue  # Reported above.
        if old in SKIP or PurePosixPath(old).suffix not in TEXT:
            if old_files[old] != new_files[new]:
                faults.append(f'{old}: bytes differ')
            continue
        x, y = (old_root / old).read_bytes(), (new_root / new).read_bytes()
        try:
            x, y = x.decode(), y.decode()
        except UnicodeDecodeError:
            if x != y:
                faults.append(f'{old}: bytes differ')
            continue
        origin = source.get(old, old) if old in built else old
        place = moves.files[origin]
        if old not in built and PurePosixPath(old).suffix != '.md':
            faults += leftovers(moves, place, y)
        if x != y and place in PATCHES[stage] or origin in PATCHES[stage]:
            patched += 1
            if old in built:
                continue  # Its source is compared below.
            pairs = PATCHES[stage].get(place) or PATCHES[stage][origin]
            if not (origin in PATCHES[stage] and PurePosixPath(origin).suffix in ('', '.json')):
                x = rewrite(moves, old, new, x)[0]
            for a, b in pairs:
                x = x.replace(a, b)
            if x != y:
                faults.append(f'{old}: more than its patch changed')
            continue
        if old not in built and PurePosixPath(old).suffix != '.md':
            faults += [f'{old}: {x[a:b]} still names an old path' for a, b in pieces(moves, old, x)]
        if old.endswith('score/speech.json'):
            for name, pin in json.loads(y)['sources'].items():
                if hashlib.sha256((new_root / new).parent.joinpath(name).read_bytes()).hexdigest() != pin:
                    faults.append(f'{new}: stale pin for {name}')
                x = x.replace(json.loads(x)['sources'][name], pin)
        faults += [f'{old}: {fault}' for fault in compare(moves, origin, place, x, y)]
        if old.endswith('.py') and x != y:
            trees += 1
            if [type(n) for n in ast.walk(ast.parse(x))] != [type(n) for n in ast.walk(ast.parse(y))]:
                faults.append(f'{old}: syntax tree differs')
    for fault in faults[:60]:
        print(fault)
    print(f'{len(moves.files)} files, {len(built)} compiled files and {trees} changed Python trees compared. '
          f'{patched} files have settings changed by hand. {len(faults)} differences left.')
    return bool(faults)


def settle(root):
    """Commit every stage in this working copy as one step."""
    start = git('rev-parse', 'HEAD', cwd=root).decode().strip()
    for stage in STAGES:
        print(f'{stage}: ', end='')
        apply(stage, root)
        git('commit', '-qm', f'chore: apply {stage}', cwd=root)
    git('reset', '-q', '--soft', start, cwd=root)
    git('commit', '-qm', 'chore: move the files of this branch to their new places', cwd=root)
    return git('rev-parse', 'HEAD', cwd=root).decode().strip()


def carry(before, after, root=ROOT):
    """Move an open branch, then merge the main that has moved.

    A plain merge would compare both moved sides with unmoved files and stop at
    every import that sits beside a change. So the last main before the moves is
    moved in the same way first, and serves as the common ancestor.
    """
    if git('status', '--porcelain', cwd=root).strip():
        raise SystemExit('Commit or set aside your changes first.')
    if subprocess.run(['git', 'merge-base', '--is-ancestor', before, 'HEAD'], cwd=root).returncode:
        raise SystemExit(f'Merge {before} first. It is the last main before the moves.')
    if subprocess.run(['git', 'cat-file', '-e', f'{after}:src/scene/stage.ts'], cwd=root, stderr=subprocess.DEVNULL).returncode:
        raise SystemExit(f'{after} has not moved yet.')
    theirs = git('rev-parse', f'{after}^{{commit}}', cwd=root).decode().strip()
    with tempfile.TemporaryDirectory() as folder:
        place = Path(folder)/'before'
        git('worktree', 'add', '-q', '--detach', str(place), before, cwd=root)
        try:
            with contextlib.redirect_stdout(io.StringIO()) as known:
                base = settle(place)
        finally:
            git('worktree', 'remove', '--force', str(place), cwd=root)
    with contextlib.redirect_stdout(io.StringIO()) as said:
        ours = settle(root)
    # Leave out what main left behind too. Its own pull requests dealt with that.
    left = set(re.findall('left    (.*?):.* (.*)', known.getvalue()))
    for path, name in re.findall('left    (.*?):.* (.*)', said.getvalue()):
        if (path, name) not in left:
            print(f'Still names an old path: {path}, {name}')
    done = subprocess.run(['git', 'merge-recursive', base, '--', ours, theirs], cwd=root, stdout=subprocess.PIPE, text=True)
    if done.returncode > 1:
        raise SystemExit(done.stdout)
    inside = lambda name: root/git('rev-parse', '--git-path', name, cwd=root).decode().strip()
    inside('MERGE_HEAD').write_text(theirs + '\n')
    inside('MERGE_MSG').write_text(f'Merge {after} after the folder moves\n')
    clashes = git('diff', '--name-only', '--diff-filter=U', cwd=root).decode().split()
    if clashes:
        print('Resolve these, then git add and git commit:', *clashes, sep='\n    ')
        return True
    git('commit', '-q', '--no-edit', cwd=root)
    print(f'Merged {after} without conflicts.')


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest='command', required=True)
    for name in ('apply', 'prove'):
        command = commands.add_parser(name)
        command.add_argument('stage', choices=STAGES)
        if name == 'prove':
            command.add_argument('--before', required=True)
            command.add_argument('--after', required=True)
    command = commands.add_parser('carry')
    command.add_argument('--before', default=BEFORE, help='last main before the moves')
    command.add_argument('--after', default='origin/main', help='main with all four moves')
    args = parser.parse_args()
    if args.command == 'apply':
        return apply(args.stage)
    if args.command == 'carry':
        return carry(args.before, args.after)
    return prove(args.stage, args.before, args.after)


if __name__ == '__main__':
    sys.exit(main())
