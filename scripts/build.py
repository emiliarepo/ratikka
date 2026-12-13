"""Rebuild RATIKKA locally from attributable sources. All outputs stay outside Git."""
import argparse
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
    python('sources/acquire.py')
    python('sources/osm/extract.py')
    python('sources/hsl/convert.py', *(['--week', args.week] if args.week else []))
    python('sources/helsinki/normalize.py')
    python('-m', 'compiler.leikkaus')
    python('sources/rails/extract.py')
    python('sources/rails/match.py')
    python('sources/rails/test_match.py')
    if not args.simple:
        # Keep the older Basis offline decoder isolated from the game dependency.
        path = CACHE / 'textured'
        path.mkdir(parents=True, exist_ok=True)
        if not (path / 'node_modules/three/examples/jsm/libs/basis/basis_transcoder.js').is_file():
            run('npm', 'install', '--prefix', str(path), '--ignore-scripts',
                '--no-audit', '--no-fund', 'three@0.180.0')
        python('sources/textured/extract.py')


def extras():
    python('-m', 'compiler.cartography')
    python('-m', 'compiler.piers', '--output', 'web/city/piers.rc')
    python('sources/fronts/extract.py', '--city', 'web/city')
    shutil.copyfile(CACHE / 'fronts/fronts.json', CITY / 'fronts.json')
    source = CITY/'city.json'
    meta = json.loads(source.read_text())
    meta['extras'] = ['piers.rc']
    source.write_text(json.dumps(meta, separators=(',', ':'), ensure_ascii=False))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--fetch', action='store_true', help='Acquire and normalise missing source inputs')
    parser.add_argument('--week', help='GTFS service Monday for --fetch, e.g. 2026-12-14')
    parser.add_argument('--simple', action='store_true', help='Skip fetching photographic landmark models')
    parser.add_argument('--colours', action='store_true', help='Fetch and sample the optional citywide photographic palette')
    parser.add_argument('--extras-only', action='store_true', help='Refresh map and decorations for an existing city')
    parser.add_argument('--mac', action='store_true', help='Also build the local macOS app')
    args = parser.parse_args()
    if args.extras_only and (args.fetch or args.colours):
        parser.error('Refresh city inputs separately from --extras-only')
    if args.week and not args.fetch:
        parser.error('--week applies to --fetch')
    run('node', 'scripts/vendor.mjs')
    if args.fetch:
        inputs(args)
    if not args.extras_only:
        python('-m', 'compiler.bake')
        if args.colours:
            for task in ('acquire', 'sample', 'fit'):
                python('sources/colours/'+task+'.py')
            python('-m', 'compiler.bake')
    extras()
    python('-m', 'compiler.validate')
    if shutil.which('ffmpeg') and shutil.which('ffprobe'):
        python('score/install.py')
    else:
        print('FFmpeg unavailable. The score is optional for local builds.')
    if args.mac:
        run('native/macos/build.sh')


if __name__ == '__main__':
    main()
