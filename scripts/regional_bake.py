"""Bake the whole region into a new folder, then build and check its extras.

    python scripts/regional_bake.py .local/region-next --against LIVE/city

Fetches the building register (180 MB), the roof heights of Espoo (18 MB, about five minutes) and
the upright walls of the houses (155 MB) first. Later runs reuse them.
Uses the regional line profile, low priority and single-threaded BLAS. It
spreads the work over --workers processes that share the loaded city, with the
same result for any number. The bake stops itself when the machine runs short of
disk or memory. --disk, --swap and --memory move those limits and change nothing in the city.
It also stops when a tile or a house of the published city is gone. Logs go next to the output
folder. --from extras repeats the later steps, also after houses that may be gone.
"""
import argparse
import os
from pathlib import Path
import re
import shutil
import signal
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parents[1]
LINES = '12,13,11,2,3,5,7,9,1,1T,5T,4,10,6,8,15'
STEPS = ('register', 'roofs', 'houses', 'bake', 'lost', 'extras', 'validate', 'network', 'ajot')


def room(folder):
    """Free disk in GB, used swap in GB and free memory in per cent. Swap and memory need macOS."""
    free = shutil.disk_usage(folder).free/2**30
    if sys.platform != 'darwin':
        return free, 0., 100

    def ask(pattern, *command):
        return float(re.search(pattern, subprocess.check_output(command, text=True))[1])
    return (free, ask(r'used = *([\d.]+)M', 'sysctl', 'vm.swapusage')/1024,
            ask(r'(\d+)%', 'memory_pressure', '-Q'))


def healthy(folder, limits):
    free, swap, memory = state = room(folder)
    print(time.strftime('%H:%M:%S'), 'disk %.0f GB, swap %.1f GB, memory %.0f%% free' % state, flush=True)
    return free > limits.disk and swap < limits.swap and memory > limits.memory


def web_folder(output):
    """The network check wants the compiled client beside the city, so link both into one folder."""
    web = output.with_name(f'{output.name}-web')
    web.mkdir(exist_ok=True)
    for source in [*(p for p in (ROOT/'web').iterdir() if p.name != 'city'), output]:
        link = web/('city' if source == output else source.name)
        link.unlink(missing_ok=True)
        link.symlink_to(source)
    return web


def commands(output, workers, against):
    python = sys.executable
    return dict(register=[python, 'compiler/sources/buildings/fetch.py'],
                roofs=[python, 'compiler/sources/roofs/fetch.py'],
                houses=[python, '-m', 'compiler.leikkaus'],
                bake=[python, '-Bu', '-m', 'compiler.bake', '--workers', str(workers)],
                lost=[python, '-m', 'qa.map_checks', 'lost', str(output), str(against)],
                extras=[python, 'scripts/isolated_extras.py', str(output)],
                validate=[python, '-m', 'compiler.validate'],
                network=['node', 'qa/network.mjs', str(web_folder(output)/'city')],
                ajot=['node', 'qa/ajot.mjs', str(output)])


def run(step, command, env, output, limits):
    log = output.with_name(f'{output.name}-{step}.log')
    with log.open('w') as stream:
        child = subprocess.Popen(['nice', '-n', '15', *command], cwd=ROOT, env=env, stdout=stream,
                                 stderr=subprocess.STDOUT, start_new_session=True)
        try:
            while child.poll() is None:
                try:
                    child.wait(timeout=30)
                except subprocess.TimeoutExpired:
                    if not healthy(output.parent, limits):
                        raise SystemExit(f'Stopped {step}: too little disk or memory')
        finally:
            if child.poll() is None:
                os.killpg(child.pid, signal.SIGTERM)
                child.wait()
    print(step, 'exit', child.returncode, log, flush=True)
    return child.returncode


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('output', type=Path)
    parser.add_argument('--against', type=Path, required=True, help='folder city/ of the published city, whose tiles and houses must all be there')
    parser.add_argument('--from', dest='first', choices=STEPS, default='register')
    parser.add_argument('--workers', type=int, default=3)
    parser.add_argument('--checkpoints', type=Path, help='reuse a private raw checkpoint folder with a fresh output')
    parser.add_argument('--hsy-cache', type=Path, help='reuse fitted HSY patches in this folder')
    parser.add_argument('--refresh-hsy', action='store_true', help='refit every HSY patch and refresh the cache')
    parser.add_argument('--disk', type=float, default=25, help='least free disk in GB')
    parser.add_argument('--swap', type=float, default=18, help='most used swap in GB')
    parser.add_argument('--memory', type=float, default=10, help='least free memory in per cent')
    args = parser.parse_args()
    output = args.output.resolve()
    if args.first in ('register', 'roofs', 'houses', 'bake') and output.exists():
        parser.error('Choose a new folder')
    if not (ROOT/'web/town/ground/spatial.js').is_file() or not (ROOT/'compiler/sources/walkers/routes.mjs').is_file():
        parser.error('Run npm ci first. The extras and checks use the compiled client')
    if not healthy(output.parent, args):
        parser.error('Too little disk or memory')
    env = dict(os.environ, RATIKKA_LINES=LINES, RATIKKA_OUT=str(output), OPENBLAS_NUM_THREADS='1',
               OMP_NUM_THREADS='1', VECLIB_MAXIMUM_THREADS='1', GDAL_CACHEMAX='64', PROJ_NETWORK='OFF',
               NODE_OPTIONS='--max-old-space-size=12288')
    failed = []
    for step in STEPS[STEPS.index(args.first):]:
        command = commands(output, args.workers, args.against.resolve())[step]
        if step == 'bake' and args.checkpoints:
            command.extend(['--checkpoints', str(args.checkpoints.resolve())])
        if step == 'bake' and args.hsy_cache:
            command.extend(['--hsy-cache', str(args.hsy_cache.resolve())])
            if args.refresh_hsy:
                command.append('--refresh-hsy')
        if run(step, command, env, output, args):
            failed.append(step)
            # Later checks still say something about a finished city.
            if step in ('register', 'roofs', 'houses', 'bake', 'lost', 'extras'):
                break
    sys.exit(f'Failed: {", ".join(failed)}' if failed else 0)


if __name__ == '__main__':
    main()
