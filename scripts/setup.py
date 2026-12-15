"""Set up a local RATIKKA checkout, acquire missing data and build the game."""
import argparse
import os
from pathlib import Path
import shutil
import subprocess
import sys
import venv

ROOT = Path(__file__).resolve().parents[1]


def install():
    if sys.version_info < (3, 11):
        raise SystemExit('Run this command with Python 3.11 or newer.')
    node = shutil.which('node')
    npm = shutil.which('npm')
    if not node or not npm:
        raise SystemExit('Install Node.js 20+ with npm, then run setup again.')
    if int(subprocess.check_output([node, '-p', 'process.versions.node.split(".")[0]'])) < 20:
        raise SystemExit('Update Node.js to 20 or newer, then run setup again.')
    folder = ROOT / '.venv'
    py = folder / ('Scripts/python.exe' if os.name == 'nt' else 'bin/python')
    if not py.is_file():
        venv.create(folder, with_pip=True)
    subprocess.run([py, '-m', 'pip', 'install', '-r', 'requirements.txt'], cwd=ROOT, check=True)
    subprocess.run([npm, 'ci'], cwd=ROOT, check=True)
    return py


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--colours', action='store_true', help='Sample optional municipal wall and roof colours')
    parser.add_argument('--week', help='Service Monday in the downloaded HSL feed')
    parser.add_argument('--metro', nargs='?', const='extended', choices=['central', 'extended'],
                        help='Include Ruoholahti to Hakaniemi, or central for Kamppi to Helsingin yliopisto')
    parser.add_argument('--mac', action='store_true', help='Also build the local macOS app')
    args = parser.parse_args()
    command = [install(), '-B', 'scripts/build.py', '--fetch']
    if args.colours:
        command.append('--colours')
    if args.week:
        command.extend(['--week', args.week])
    if args.metro:
        command.extend(['--metro', args.metro])
    if args.mac:
        command.append('--mac')
    subprocess.run(command, cwd=ROOT, check=True)
    print('\nReady. Run npm start from the project directory.')


if __name__ == '__main__':
    main()
