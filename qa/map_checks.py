"""Every check of a finished city that needs no browser, with results kept for the next time. See docs/map-checks.md.

    gh workflow run map-checks.yml -f city=REVISION                     # all of it on GitHub

    python -m qa.map_checks fetch REVISION .local/new                   # NEW and OLD below, from storage
    python -m qa.map_checks first NEW OLD                               # lost houses, seams and bridges, about a minute
    python -m qa.map_checks run quality NEW .local/checks/new           # one check on one city
    python -m qa.map_checks report .local/checks/new .local/checks/old  # what got worse
    python -m qa.map_checks finish RUN                                  # what GitHub had no Mac for, and then the report

NEW and OLD are folders with release.json beside city/.
"""
import argparse
from concurrent.futures import ProcessPoolExecutor
from dataclasses import dataclass
from fnmatch import fnmatch
from functools import cache
import gzip
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parents[1]
LINES = '12,13,11,2,3,5,7,9,1,1T,5T,4,10,6,8,15'
FAR = ('land-*.rc', 'skyline-*.rc', 'horizon.rc', 'kartta.rc', 'map.webp')


@dataclass(frozen=True)
class Check:
    """`command` fills in {city}, {out}, {jobs} and {cells}. `entry` names the files whose imports decide when to measure again."""
    command: tuple
    entry: tuple
    # Files of the city that it never opens. It runs without them, so a wrong name here shows at once.
    unread: tuple = FAR
    compare: tuple = ()  # Without it, the lines of the log are compared
    sources: bool = False  # Needs the map and the survey
    graphics: bool = False
    cells: bool = False  # Can measure some tiles only


def world(*groups):
    return Check(('python', '-m', 'qa.world', '{city}', '--groups', *groups, '--workers', '{jobs}', '--json', '{out}/report.json', '{cells}'),
                 ('qa/world/__main__.py',), sources=True, cells=True,
                 compare=('python', '-m', 'qa.world', '{new}/report.json', '--against', '{old}/report.json', '--strict', '--top', '40'))


CHECKS = {
    'network': Check(('node', 'qa/network.mjs', '{city}'), ('qa/network.mts',)),
    'service': Check(('node', 'qa/ajot.mjs', '{city}'), ('qa/ajot.mts',)),
    'house-cuts': Check(('python', 'scripts/house_cuts.py', '{city}'), ('scripts/house_cuts.py',), unread=('kartta.rc', 'map.webp')),
    'wall-openings': Check(('python', 'qa/wall_openings.py', '{city}'), ('qa/wall_openings.py',), sources=True),
    'rail-clearance': Check(('node', 'qa/rail-clearance.mjs', '{city}'), ('qa/rail-clearance.mts',)),
    'leaning-fronts': Check(('node', 'qa/leaning_fronts.mjs', '{city}', '{out}/report.json'), ('qa/leaning_fronts.mts',),
                            compare=('python', 'qa/leaning_fronts.py', '{new}/report.json', '{old}/report.json')),
    # One walk gives both, so two jobs would each do all of the work.
    'ways': world('get through', 'vehicle clearance'),
    'land': world('height', 'structure', 'looks'),
    'quality': Check(('python', '-m', 'qa.city_quality', '{city}', '--jobs', '{jobs}', '--json', '{out}/report.json'),
                     ('qa/city_quality.py', 'qa/anchors.mts', 'qa/overlaps.mts'), unread=('kartta.rc', 'map.webp'),
                     compare=('python', '-m', 'qa.city_quality', '{new}/report.json', '--baseline', '{old}/report.json', '--strict',
                              '--json', '{new}/compared.json')),
    'streets': Check(('python', '-m', 'qa.street_scan', '{city}', '--json', '{out}/report.json', '{cells}'),
                     ('qa/street_scan/__main__.py', 'qa/street_scan/scan.mts'), sources=True, graphics=True, cells=True,
                     compare=('python', '-m', 'qa.street_scan', '{new}/report.json', '--json', '{new}/compared.json',
                              '--against', '{old}/report.json', '--strict')),
}


# Quick ones that read both cities at once
FIRST = {
    'wall-feet': ('python', '-m', 'qa.wall_feet', '{new}', '{old}'),
    'tile-edges': ('python', 'qa/tile_edges.py', '{new}'),
    'far-houses': ('python', '-m', 'qa.far_houses', '{new}'),
    'bridge-room': ('python', 'qa/bridge_room.py', '{new}', '{old}'),
    'walls-beside-tracks': ('python', 'qa/walls_beside_tracks.py', '{new}', '{old}'),
    'streets-on-rails': ('python', 'qa/streets_on_rails.py', '{new}', '{old}'),
}


def sha(data):
    return hashlib.sha256(data).hexdigest()


# --- What a result depends on

QUOTED = re.compile(r'''['"`]([\w@./-]+)['"`]''')
TYPES = re.compile(r'^\s*(?:import|export) type [^;\'"]*?from\s*[\'"][^\'"]+[\'"]', re.M)
IMPORT = re.compile(r'^\s*(?:from\s+(\.*[\w.]*)\s+import\s+(.+)|import\s+(.+))', re.M)


def source(path):
    """The file of the repository behind a path of the compiled client."""
    if path.is_relative_to(ROOT/'web'):
        path = ROOT/'src'/path.relative_to(ROOT/'web')
    if not path.is_relative_to(ROOT) or path == ROOT:
        return None
    path = path.with_suffix({'.js': '.ts', '.mjs': '.mts'}.get(path.suffix, path.suffix))
    return path if path.is_file() and path.suffix in ('.py', '.ts', '.mts', '.json') else None


@cache
def named(path):
    """Files that a file imports or names. One too many only measures a city once more."""
    text, out = path.read_text(errors='replace'), set()
    if path.suffix in ('.ts', '.mts'):
        text = TYPES.sub('', text)
    for name in QUOTED.findall(text):
        if '/' in name or name.endswith(('.json', '.mjs')):
            out |= {source((base/name).resolve()) for base in (path.parent, ROOT, ROOT/'web', ROOT/'qa')}
    if path.suffix == '.py':
        for module, names, plain in IMPORT.findall(text):
            dots = len(module)-len(module.lstrip('.'))
            base = path.parents[dots-1] if dots else ROOT
            base = base.joinpath(*[p for p in module.lstrip('.').split('.') if p])
            words = re.findall(r'[\w.]+', names or plain)
            for tried in (base, *(base.joinpath(*w.split('.')) for w in words)):
                out |= {source(tried.with_name(tried.name+'.py')), source(tried/'__init__.py')}
    return out-{None, path}


def closure(entry):
    """All files of the repository that a check can run."""
    found, left = set(), [ROOT/name for name in entry]
    while left:
        path = left.pop()
        if path not in found:
            found.add(path)
            left += named(path)
    return sorted(found)


# The lists of published cities, which every release makes longer. They decide what players may load, never what a check finds.
PINS = {
    'src/stations/metro/admission/release.ts': re.compile(r'(?<=reviewedRegional:readonly string\[\]=\[)[^\]]*'),
    'scripts/city_release_v3.py': re.compile(r"(?m)(?:^#.*\n)*^[A-Z_]+ = '[0-9a-f]{64}'\n+|(?<=^    return )CANDIDATE, .*"),
}


def content(name, text):
    """The part of a source file that can change a result."""
    return PINS[name].sub('', text) if name in PINS else text


def key(check, release, sources='', cells=()):
    """Changes when a file of the city that the check opens changes, or the check itself."""
    rule = CHECKS[check]
    files = {name: digest for name, digest in release['files'].items() if opened(rule, name)}
    names = [p.relative_to(ROOT).as_posix() for p in closure(rule.entry)]
    code = {name: sha(content(name, (ROOT/name).read_text()).encode()) for name in names}
    parts = [check, rule.command, files, code, sha((ROOT/'requirements.txt').read_bytes()), sha((ROOT/'package-lock.json').read_bytes()),
             sources if rule.sources else '', sorted(cells) if rule.cells else []]
    return f'map-{check}-'+sha(json.dumps(parts, sort_keys=True).encode())[:32]


def opened(rule, name):
    return not any(fnmatch(name, pattern) for pattern in rule.unread)


# --- The first look

def houses(job):
    path, name = job
    tile = json.loads(gzip.decompress((path/f'tiles/{name}.rc').read_bytes()))
    return [b['id'] for b in tile['buildings']]


def contents(city, jobs=4):
    names = json.loads((city/'city.json').read_bytes())['cells']
    with ProcessPoolExecutor(jobs) as pool:
        found = pool.map(houses, [(city, name) for name in names], chunksize=100)
        return set(names), {ident for row in found for ident in row}


def lost(new, old, jobs=4):
    """Tiles and houses of the old city that the new one lacks. Works on the output of the compiler too."""
    (tiles, buildings), (had, stood) = contents(new, jobs), contents(old, jobs)
    return dict(tiles=sorted(had-tiles), buildings=sorted(stood-buildings))


def first(new, old, folder, accepted=(), jobs=4, sources=None):
    """Faults that need no long measurement. Stop for losses or new spikes at walls.
    What the scripts find goes into the report."""
    folder.mkdir(parents=True, exist_ok=True)
    missing = {what: [name for name in names if name not in accepted] for what, names in lost(new/'city', old/'city', jobs).items()}
    for what, names in missing.items():
        print(f'Lost {what}: {len(names)}', *names, flush=True)
    found = {}
    for name, command in FIRST.items():
        done = subprocess.run(filled(command, new=(new/'city').resolve(), old=(old/'city').resolve()), cwd=ROOT, env=environment(sources),
                              stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        print(f'\n{name}\n{done.stdout}', flush=True)
        found[name] = dict(look=done.returncode != 0, text=done.stdout)
    (folder/'first.json').write_text(json.dumps(found)+'\n')
    return not any(missing.values()) and not ('wall-feet' in found and found['wall-feet']['look'])


# --- Measuring

def arrange(stage, folder, rule):
    """The city with only the files that the check names, so that nothing else can change its result."""
    release = json.loads((stage/'release.json').read_bytes())
    for name in release['files']:
        if opened(rule, name):
            link = folder/'city'/name
            link.parent.mkdir(parents=True, exist_ok=True)
            link.symlink_to((stage/'city'/name).resolve())
    (folder/'release.json').symlink_to((stage/'release.json').resolve())
    # The network check loads the compiled client from beside the city.
    for part in (ROOT/'web').iterdir():
        if part.name != 'city':
            (folder/part.name).symlink_to(part)
    return folder/'city'


def filled(command, **values):
    cells = values.pop('cells', ())
    out = []
    for word in command:
        if word == '{cells}':
            out += ['--cells', *cells] if cells else []
        else:
            out.append(sys.executable if word == 'python' else word.format(**values))
    return out


CRASH = re.compile(r'^(?:Traceback \(most recent|Node\.js v\d)', re.M)


def environment(sources=None):
    env = dict(os.environ, PYTHONPATH=str(ROOT), RATIKKA_LINES=LINES, PYTHONUNBUFFERED='1')
    env.setdefault('NODE_OPTIONS', '--max-old-space-size=6000')
    if sources:
        env['RATIKKA_GEODATA'] = str(sources.resolve())
    return env


def run(check, stage, results, *, cells=(), jobs=None, sources=None):
    rule, out = CHECKS[check], results/check
    out.mkdir(parents=True, exist_ok=True)
    env = environment(sources)
    command = rule.command
    if rule.cells and rule.sources:
        command = (*command, '--map', str(sources.resolve()/'osm/features.jsonl'))
    city = arrange(stage.resolve(), (results/('.'+check)).resolve(), rule)
    start = time.monotonic()
    with (out/'log.txt').open('w') as log:
        code = subprocess.run(filled(command, city=city, out=out.resolve(), jobs=jobs or os.cpu_count(), cells=cells if rule.cells else ()),
                              cwd=ROOT, env=env, stdout=log, stderr=subprocess.STDOUT).returncode
    # A check that stops early has no result to compare, and must never look like a good one.
    done = code in (0, 1) and not CRASH.search((out/'log.txt').read_text()) and (not rule.compare or (out/'report.json').is_file())
    (out/'result.json').write_text(json.dumps(dict(check=check, exit=code, done=done, seconds=round(time.monotonic()-start),
                                                   cells=sorted(cells) if rule.cells else []))+'\n')
    return done


# --- Comparing

def worse(check, new, old, sources=None):
    """What the check says about the new city beside the old one, and whether somebody has to look."""
    for folder in (new, old):
        if not (folder/check/'result.json').is_file():
            return True, 'It broke before it measured anything. The log of its job says why.'
    a, b = (json.loads((folder/check/'result.json').read_text()) for folder in (new, old))
    if not (a['done'] and b['done']):
        folder = old if a['done'] else new
        return True, 'It did not finish.\n'+tail((folder/check/'log.txt').read_text())
    if CHECKS[check].compare:
        command, env = filled(CHECKS[check].compare, new=(new/check).resolve(), old=(old/check).resolve()), environment(sources)
        if CHECKS[check].sources:
            command += ['--map', str(sources.resolve()/'osm/features.jsonl')]
        done = subprocess.run(command, cwd=ROOT, env=env,
                              stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        return done.returncode != 0, done.stdout
    mine, theirs = ((folder/check/'log.txt').read_text().splitlines() for folder in (new, old))
    fresh = [line for line in mine if line not in set(theirs)]
    return a['exit'] != 0 and bool(fresh), '\n'.join(fresh) if fresh else 'The same as the other city.'


def tail(text, most=6000):
    return text if len(text) <= most else '...\n'+text[-most:]


def report(new, old, summary=None, sources=None, quick=None, run=None):
    """Print what got worse. Returns the checks to look at, and those that no computer took."""
    rows, bad, missing = [], [], []
    for check, found in (json.loads(quick.read_text()) if quick else {}).items():
        bad += [check] if found['look'] else []
        rows.append((check, '**look at it**' if found['look'] else 'good', ['-', '-'], found['text']))
    for check in CHECKS:
        # A job makes this folder as soon as it has a computer.
        absent = [side for side, folder in (('new', new), ('old', old)) if not (folder/check).is_dir()]
        seconds = [json.loads(p.read_text())['seconds'] if p.is_file() else '-' for p in (folder/check/'result.json' for folder in (new, old))]
        if absent:
            missing.append(check)
            rows.append((check, 'not run', seconds, f'Not run for the {" and the ".join(absent)} city, so this says nothing about it. Finish the round on a Mac with\n'
                         f'python3 qa/turn.py heavy python -m qa.map_checks finish {run or "RUN"}'))
            continue
        look, text = worse(check, new, old, sources)
        bad += [check] if look else []
        rows.append((check, '**look at it**' if look else 'good', seconds, text))
    head = ['| Check | Result | New city, s | Old city, s |', '| --- | --- | ---: | ---: |']
    head += [f'| {check} | {result} | {a} | {b} |' for check, result, (a, b), _ in rows]
    body = [f'\n## {check}\n\n```\n{text.strip()}\n```' for check, _, _, text in rows]
    print('\n'.join(head+body))
    if summary:
        with summary.open('a') as stream:
            stream.write('\n'.join(head+[f'\n## {check}\n\n```\n{tail(text).strip()}\n```' for check, _, _, text in rows])+'\n')
    return bad, missing


def verdict(bad, missing):
    print('\nLook at: '+', '.join(bad) if bad else '\nNothing that was measured got worse.' if missing else '\nNothing got worse.')
    if missing:
        print('Not run, so this round is not complete: '+', '.join(missing))
        if os.environ.get('GITHUB_ACTIONS'):
            print('::warning title=Not complete::Nothing measured '+', '.join(missing)+'. The report has the command that finishes this round.')
    return int(bool(bad))


def collect(artifacts, folder):
    """Sort the results of a run into new/ and old/."""
    for path in sorted(artifacts.glob('result-*')):
        side, check = path.name.removeprefix('result-').split('-', 1)
        (folder/side).mkdir(parents=True, exist_ok=True)
        path.rename(folder/side/check)
    return folder/'new', folder/'old', artifacts/'map-plan'


def finish(number, folder, sources):
    """Measure here what no computer of GitHub took, and give the whole report."""
    if folder.exists():
        raise SystemExit(f'{folder} is there from an earlier time. Remove it first')
    subprocess.run(['gh', 'run', 'download', number, '--dir', str(folder/'in'), '--pattern', 'result-*', '--pattern', 'map-plan'], cwd=ROOT, check=True)
    new, old, planned = collect(folder/'in', folder)
    cities, cells = json.loads((planned/'cities.json').read_text()), (planned/'cells.txt').read_text().split()
    if not sources.is_dir():
        subprocess.run([sys.executable, 'scripts/check_sources.py', 'fetch', str(sources)], cwd=ROOT, check=True)
    for side, results in (('new', new), ('old', old)):
        absent = [check for check in CHECKS if not (results/check).is_dir()]
        stage = folder/'maps'/side
        if absent:
            fetch(cities[side], stage)
        for check in absent:
            print(f'{check}, {side} city', flush=True)
            run(check, stage, results, cells=cells, sources=sources)
    return report(new, old, sources=sources, quick=planned/'first.json')


def changed(new, old):
    """The tiles that differ, with those around them."""
    names = {n for n in new.keys() | old.keys() if n.startswith('tiles/') and new.get(n) != old.get(n)}
    tiles = {tuple(map(int, n[6:-3].split('_'))) for n in names}
    around = {(i+a, k+b) for i, k in tiles for a in (-1, 0, 1) for b in (-1, 0, 1)}
    return sorted(f'{i}_{k}' for i, k in around if f'tiles/{i}_{k}.rc' in new)


def fetch(revision, stage):
    """A city from storage, laid out as release.json beside city/."""
    from scripts import fetch_city
    if not re.fullmatch('[a-f0-9]{64}', revision):
        raise SystemExit(f'{revision!r} is not the digest of a city')
    fetch_city.fetch(revision, stage/'city')
    (stage/'city/release.json').rename(stage/'release.json')


def plan(new, old, small, folder):
    """The jobs of the workflow. Each measures one city with one check, or finds its result under `key`."""
    releases = [json.loads((stage/'release.json').read_bytes()) for stage in (new, old)]
    cells = changed(*(r['files'] for r in releases)) if small else []
    folder.mkdir(parents=True, exist_ok=True)
    (folder/'cells.txt').write_text(' '.join(cells))
    (folder/'cities.json').write_text(json.dumps({side: sha((stage/'release.json').read_bytes()) for side, stage in (('new', new), ('old', old))}))
    from scripts.check_sources import SET
    return [dict(check=name, side=side, key=key(name, release, SET, cells), sources=rule.sources, graphics=rule.graphics)
            for name, rule in CHECKS.items() for side, release in zip(('new', 'old'), releases)]


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest='what', required=True)
    look = sub.add_parser('first', help='lost tiles and houses, seams, bridges and walls beside tracks')
    look.add_argument('new', type=Path)
    look.add_argument('old', type=Path)
    look.add_argument('--accept', nargs='*', default=[], help='houses that may be gone')
    look.add_argument('--sources', type=Path)
    look.add_argument('--out', type=Path, default=ROOT/'.local/checks', help='folder for first.json, which the report takes')
    gone = sub.add_parser('lost', help='only lost tiles and houses, also of a city without release.json')
    gone.add_argument('new', type=Path)
    gone.add_argument('old', type=Path)
    gone.add_argument('--accept', nargs='*', default=[])
    one = sub.add_parser('run')
    one.add_argument('check', choices=CHECKS)
    one.add_argument('stage', type=Path)
    one.add_argument('results', type=Path)
    one.add_argument('--sources', type=Path, help='the map and the survey, extent/ of scripts/check_sources.py')
    one.add_argument('--cells', type=Path, help='a file with the tiles to measure')
    one.add_argument('--jobs', type=int)
    both = sub.add_parser('report')
    both.add_argument('new', type=Path)
    both.add_argument('old', type=Path)
    both.add_argument('--summary', type=Path)
    both.add_argument('--sources', type=Path)
    both.add_argument('--first', type=Path, help='first.json of the first look')
    both.add_argument('--run', help='number of the run, for the command that finishes it')
    sort = sub.add_parser('collect', help='the results of a run, from its artifacts')
    sort.add_argument('artifacts', type=Path)
    sort.add_argument('folder', type=Path)
    rest = sub.add_parser('finish', help='measure here what GitHub had no computer for, then the report')
    rest.add_argument('run')
    rest.add_argument('--folder', type=Path, help='.local/map-checks/RUN when empty')
    rest.add_argument('--sources', type=Path, default=ROOT/'.local/sources/extent')
    get = sub.add_parser('fetch', help='a city from storage')
    get.add_argument('revision')
    get.add_argument('stage', type=Path)
    jobs = sub.add_parser('plan', help='the jobs of the workflow as JSON')
    jobs.add_argument('new', type=Path)
    jobs.add_argument('old', type=Path)
    jobs.add_argument('folder', type=Path)
    jobs.add_argument('--small', action='store_true', help='only the changed tiles, where a check can do that')
    args = parser.parse_args()
    if args.what == 'first':
        return int(not first(args.new, args.old, args.out, args.accept, sources=args.sources))
    if args.what == 'lost':
        missing = {k: [n for n in v if n not in args.accept] for k, v in lost(args.new, args.old).items()}
        print(json.dumps(missing))
        return int(any(missing.values()))
    if args.what == 'run':
        cells = args.cells.read_text().split() if args.cells and args.cells.is_file() else ()
        good = run(args.check, args.stage, args.results, cells=cells, jobs=args.jobs, sources=args.sources)
        print(tail((args.results/args.check/'log.txt').read_text()))
        return int(not good)
    if args.what == 'fetch':
        fetch(args.revision, args.stage)
        return 0
    if args.what == 'plan':
        print(json.dumps(dict(include=plan(args.new, args.old, args.small, args.folder))))
        return 0
    if args.what == 'collect':
        collect(args.artifacts, args.folder)
        return 0
    if args.what == 'finish':
        return verdict(*finish(args.run, args.folder or ROOT/'.local/map-checks'/args.run, args.sources))
    return verdict(*report(args.new, args.old, args.summary, args.sources, args.first, args.run))


if __name__ == '__main__':
    sys.exit(main())
