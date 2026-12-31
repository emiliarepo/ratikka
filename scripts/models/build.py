"""Make web/models/NAME.bin from scripts/models/NAME.py with Blender, and say what it costs.

    python3 scripts/models/build.py artic                      the file of the game
    python3 scripts/models/build.py artic --check              whether the script still gives the file in the tree
    python3 scripts/models/build.py artic --look DIR [VIEW..]  grey pictures with light from the side, and no file

Set BLENDER if the program is not in its usual place. The same version of it (5.3) gives the same bytes.
"""
import argparse
import importlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
MODELS = ROOT/'web/models'


def blender():
    """The program, or nothing on a computer without it."""
    for place in (os.environ.get('BLENDER'), shutil.which('blender'), '/Applications/Blender.app/Contents/MacOS/Blender'):
        if place and Path(place).exists():
            return place
    return None


def make(name, out, look=None, views=()):
    """Run Blender for one family. Gives its cost, or the pictures it made."""
    program = blender()
    if not program:
        raise SystemExit('Blender is not here. Set BLENDER to its path')
    order = json.dumps(dict(name=name, out=str(out), look=look and str(Path(look).resolve()), views=views))
    ran = subprocess.run([program, '-b', '--factory-startup', '--python-exit-code', '1', '-P', str(Path(__file__).resolve()), '--', order],
                         capture_output=True, text=True, env=os.environ | dict(PYTHONHASHSEED='0', PYTHONDONTWRITEBYTECODE='1'))
    answer = [line[6:] for line in ran.stdout.splitlines() if line.startswith('MODEL ')]
    if ran.returncode or not answer:
        raise SystemExit((ran.stdout+ran.stderr)[-3000:])
    return json.loads(answer[-1])


def inside(order):
    """What Blender does."""
    import bpy
    sys.path.insert(0, str(HERE))
    import kit
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    script = HERE/(order['name']+'.py')
    model = importlib.import_module(order['name'])
    # A picture of the finest level needs no others.
    looks = [model.LOOKS[view] for view in order['views'] or model.LOOKS] if order['look'] else []
    finest = looks and not any(look.get('level') for look in looks) and 'levels' in model.shapes.__code__.co_varnames
    parts = model.shapes(levels=1) if finest else model.shapes()
    for o in {o.name: o for levels in parts.values() for level in levels for o in level}.values():
        kit.finished(o)
    if not order['look']:
        answer = kit.save(parts, Path(order['out']), script, around=getattr(model, 'around', None), reach=getattr(model, 'REACH', .5),
                          beside=getattr(model, 'BESIDE', None), sheets=getattr(model, 'SHEETS', ()))
    else:
        answer = []
        for view in order['views'] or model.LOOKS:
            asked = dict(model.LOOKS[view])
            shown, level = asked.pop('parts', None), asked.pop('level', 0)
            if asked.pop('whole', False):
                objects = model.assembled(parts, level)
            else:
                objects = [o for name, levels in parts.items() if not shown or name in shown for o in levels[level]]
            out = Path(order['look'])/f'{order["name"]}-{view}.png'
            kit.look(objects, out, **asked)
            answer.append(str(out))
    print('MODEL '+json.dumps(answer), flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('names', nargs='+', help='Families, or with --look one family and the names of its views')
    parser.add_argument('--check', action='store_true')
    parser.add_argument('--look', metavar='DIR')
    args = parser.parse_intermixed_args()
    if args.look:
        print(*make(args.names[0], '', args.look, args.names[1:]), sep='\n')
        return
    for name in args.names:
        kept = MODELS/f'{name}.bin'
        with tempfile.TemporaryDirectory() as folder:
            out = Path(folder)/kept.name if args.check else kept
            cost = make(name, out)
            print(name, f'{cost["bytes"]/1024:.1f} KB', f'{cost["points"]} points', cost['sha256'])
            for part, triangles in cost['triangles'].items():
                print(f'  {part}: {" / ".join(map(str, triangles))} triangles')
            if args.check and out.read_bytes() != kept.read_bytes():
                raise SystemExit(f'{name}: the script gives another file than the one in web/models. Build it again')


if __name__ == '__main__':
    if '--' in sys.argv and '-P' in sys.argv:
        inside(json.loads(sys.argv[sys.argv.index('--')+1]))
    else:
        main()
