"""Rebuild RATIKKA locally from attributable sources. All outputs stay outside Git."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import gzip
import os
import json
from pathlib import Path
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / '.local/sources'
CITY = ROOT / 'web/city'


def run(*command):
    print('\n→', *command, flush=True)
    subprocess.run(command, cwd=ROOT, check=True)


def python(*args):
    run(sys.executable, '-B', *args)


def inputs(args):
    python('compiler/sources/acquire.py')
    python('compiler/sources/osm/extract.py')
    python('compiler/sources/hsl/convert.py', *(['--week', args.week] if args.week else []))
    python('compiler/sources/helsinki/normalize.py')
    python('compiler/sources/rails/extract.py')
    python('compiler/sources/rails/match.py')
    active = os.environ.get('RATIKKA_LINES')
    if not active or '13' in active.split(','):
        python('compiler/sources/north/build.py','all')
    if not active or '2' in active.split(','):
        python('compiler/sources/etela/build.py','all')
    if not active or '5' in active.split(','):
        python('compiler/sources/kaari/build.py','all')
    if active and '15' in active.split(','):
        python('compiler/sources/region/normalize.py','--buildings')
        python('compiler/sources/extent/build.py')
        python('compiler/sources/buildings/fetch.py')
        python('compiler/sources/roofs/fetch.py')
    # The active LoD2 index belongs to the extended city when line 13 is
    # enabled. Build both extents before resolving the finer leaf meshes.
    python('-m', 'compiler.leikkaus')
    python('compiler/sources/rails/test_match.py')
    if not (CACHE/'signals/lights.json').is_file():
        python('compiler/sources/signals/fetch.py')
    if not (CACHE/'lamps/lamps.json').is_file():
        python('compiler/sources/lamps/fetch.py')
    if not (CACHE/'kerbside/kerbside.json').is_file():
        python('compiler/sources/kerbside/fetch.py')
    if not (CACHE/'kerbside/parking.json').is_file():
        python('-m','compiler.sources.kerbside.parking')
    if not (CACHE/'kerbside/verges.json').is_file():
        python('-m','compiler.sources.kerbside.verges')
    if not (CACHE/'kerbside/utilities.json').is_file():
        python('-m','compiler.sources.kerbside.utilities')


def decoder():
    # The optional city palette uses the original Basis decoder offline.
    path = CACHE / 'textured'
    path.mkdir(parents=True, exist_ok=True)
    if not (path / 'node_modules/three/examples/jsm/libs/basis/basis_transcoder.js').is_file():
        run('npm', 'install', '--prefix', str(path), '--ignore-scripts',
            '--no-audit', '--no-fund', 'three@0.180.0')


def local_decal():
    # Keep the optional local comparison asset out of the distributable city.
    # A null record represents an unbranded vehicle. Never replace a supplied file.
    path = CITY / 'vehicle-mark.json'
    if not path.exists():
        path.write_text('null\n')


METRO_SECTIONS = {'central': 'metro', 'extended': 'metro-five', 'east': 'metro-east',
                  'daylight': 'metro-daylight', 'kulosaari': 'metro-kulosaari',
                  'lauttasaari': 'metro-lauttasaari', 'koivusaari': 'metro-koivusaari'}


def metro_option(parser):
    parser.add_argument('--metro', nargs='?', const='koivusaari', choices=METRO_SECTIONS,
                        help='Include Koivusaari to Kulosaari, or select an earlier section')


def install_metro(meta, section='central'):
    folder = METRO_SECTIONS[section]
    flags = [] if section == 'central' else ['--' + section]
    if section in ('lauttasaari', 'koivusaari'):
        flags = ['--west', section]
    python('-m', 'compiler.metro', *flags)
    packed = ROOT / '.local' / folder / 'metro.rc'
    with gzip.open(packed) as stream:
        week = json.load(stream)['week']
    if week != meta['service']['week']:
        raise ValueError('Metro and tram service weeks must match.')
    shutil.copyfile(packed, CITY / 'metro.rc')
    meta['extras'].append('metro.rc')


def together(*jobs):
    """Run jobs that read nothing of each other side by side. The first failure stops the build once all have ended."""
    with ThreadPoolExecutor(len(jobs)) as pool:
        for job in [pool.submit(job) for job in jobs]:
            job.result()


def minimap():
    # The manifest already lists the small map, so this leaves city.json alone.
    python('-m', 'compiler.minimap')


def traffic():
    python('compiler/sources/traffic/extract.py','web')
    run('node','compiler/sources/traffic/compile.mjs','web')


def walkers():
    python('compiler/sources/walkers/compile.py','--city','web/city')


def extras(metro=False):
    python('-m', 'compiler.piers', '--output', 'web/city/piers.rc')
    python('compiler/sources/fronts/extract.py', '--city', 'web/city')
    shutil.copyfile(CACHE / 'fronts/fronts.json', CITY / 'fronts.json')
    source = CITY/'city.json'
    meta = json.loads(source.read_text())
    meta['extras'] = ['piers.rc', 'traffic.rc', 'walkers.rc', 'marine.rc', 'minimap.rc']
    if (CACHE/'signals/lights.json').is_file():
        meta['extras'].append('signals.rc')
    if metro:
        install_metro(meta, metro)
    source.write_text(json.dumps(meta, separators=(',', ':'), ensure_ascii=False))
    # The squares are cut from the large map. They and the lamps go into the manifest, which traffic and walkers hash.
    python('-m', 'compiler.cartography')
    python('-m', 'compiler.map_squares', 'web/city')
    python('-m', 'compiler.lamp_places', 'web/city')
    meta = json.loads(source.read_text())
    if 'signals.rc' in meta['extras']:
        python('-m','compiler.signals')
    together(minimap, traffic, walkers)
    for layer in ('traffic','walkers'):
        shutil.copyfile(ROOT/'.local'/layer/(layer+'.rc'), CITY/(layer+'.rc'))
    python('-m','compiler.marine','--city','web/city')
    local_decal()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--fetch', action='store_true', help='Acquire and normalise missing source inputs')
    parser.add_argument('--week', help='GTFS service Monday for --fetch, e.g. 2026-12-14')
    parser.add_argument('--simple', action='store_true', help=argparse.SUPPRESS)  # legacy no-op
    parser.add_argument('--colours', action='store_true', help='Fetch and sample the optional citywide photographic palette')
    parser.add_argument('--extras-only', action='store_true', help='Refresh map and decorations for an existing city')
    metro_option(parser)
    args = parser.parse_args()
    if args.extras_only and (args.fetch or args.colours):
        parser.error('Refresh city inputs separately from --extras-only')
    if args.week and not args.fetch:
        parser.error('--week applies to --fetch')
    run('npm', 'run', 'build')
    run('node', 'scripts/vendor.mjs')
    if args.fetch:
        inputs(args)
    if not args.extras_only:
        python('-m', 'compiler.bake')
        if args.colours:
            decoder()
            for task in ('acquire', 'sample', 'fit'):
                python('compiler/sources/colours/'+task+'.py')
            python('-m', 'compiler.bake')
    extras(args.metro)
    # Everything above reads the far view as one file.
    python('-m', 'compiler.far_view', 'web/city')
    python('-m', 'compiler.far_houses', 'web/city')
    python('-m', 'compiler.short_paths', 'web/city')
    python('-m', 'compiler.validate')
    python('-m', 'qa.far_houses', 'web/city')
    python('scripts/receipt.py')


if __name__ == '__main__':
    main()
