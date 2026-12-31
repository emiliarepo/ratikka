"""Build tram extras for a separate, complete bake using the compiled client."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]


def stage(root, city, work):
    # These tools resolve their output directories relative to __file__.
    shutil.copytree(root/'compiler', work/'compiler', ignore=lambda folder, names:
                    {'__pycache__', *(['traffic'] if Path(folder) == root/'compiler/sources' else [])})
    (work/'scripts').mkdir()
    # The compiler reads packed heights through compact_tiles.
    for name in ('build.py', 'compact_tiles.py'):
        shutil.copyfile(root/'scripts'/name, work/'scripts'/name)
    modules = [f'web/{path.name}' for path in (root/'web').iterdir() if path.is_dir() and path.name != 'city']
    for name in ('qa', 'compiler/sources/traffic', *modules):
        (work/name).parent.mkdir(exist_ok=True)
        (work/name).symlink_to(root/name, target_is_directory=True)
    cache = work/'.local/sources'
    cache.mkdir(parents=True)
    for entry in (root/'.local/sources').iterdir():
        if entry.name != 'fronts':
            (cache/entry.name).symlink_to(entry, target_is_directory=entry.is_dir())
    staged = work/'web/city'
    staged.mkdir()
    for name in ('paths.rc', 'timetable.rc', 'horizon.rc', 'tiles', *squares(city)):
        (staged/name).symlink_to(city/name, target_is_directory=name == 'tiles')
    shutil.copyfile(city/'city.json', staged/'city.json')
    return staged


def squares(city):
    """The squares of the far view, if the city has them."""
    return sorted(path.name for kind in ('land', 'skyline') for path in city.glob(kind+'-*.rc'))


def refresh(root, city):
    city = city.resolve(strict=True)
    for protected in ('web/city', '.local/sources', '.local/geometry20'):
        if city.is_relative_to((root/protected).resolve()):
            raise ValueError(f'Choose a separate bake outside {protected}')
    meta = json.loads((city/'city.json').read_bytes())
    if meta['partial'] or (city/'release.json').exists() or 'metro.rc' in meta.get('extras', []):
        raise ValueError('Expected a complete tram bake before Metro installation or release')
    if not (city/'tiles').is_dir():
        raise FileNotFoundError(city/'tiles')
    for path in (city/'paths.rc', city/'horizon.rc', root/'compiler/sources/traffic/compile.mjs',
                 root/'compiler/sources/traffic/city.mjs', root/'compiler/sources/walkers/routes.mjs',
                 root/'compiler/sources/walkers/city.mjs', root/'compiler/sources/walkers/squares.mjs',
                 root/'compiler/sources/walkers/busy.mjs', root/'web/town/ground/solids.js',
                 root/'web/life/encounters/setpieces.js', root/'web/town/ground/spatial.js', root/'web/town/bridges/profile.js',
                 root/'web/life/traffic/flow/map.js'):
        if not path.is_file():
            raise FileNotFoundError(path)
    with tempfile.TemporaryDirectory(dir=city, prefix='.extras-') as tmp:
        work = Path(tmp)
        staged = stage(root, city, work)
        env = dict(os.environ, RATIKKA_OUT=str(staged), PYTHONPATH=str(work))
        if env.get('RATIKKA_GEODATA'):
            env['RATIKKA_GEODATA'] = str(Path(env['RATIKKA_GEODATA']).resolve())
        subprocess.run([sys.executable, '-B', '-c', '''
from scripts.build import CITY, extras
from compiler.geo import X0, Z0, X1, Z1, read
if read(CITY/'city.json')['bounds'] != [X0, Z0, X1, Z1]:
    raise ValueError('Use the same RATIKKA_LINES and geodata as the bake')
extras()
'''], cwd=work, env=env, check=True)
        meta = json.loads((staged/'city.json').read_bytes())
        files = ['kartta.rc', 'fronts.json', *meta['extras']]
        # The far view does not change here.
        if far := squares(city):
            meta['extras'] += [*far, *(['houses.rc'] if (city/'houses.rc').is_file() else [])]
            (staged/'city.json').write_text(json.dumps(meta, separators=(',', ':'), ensure_ascii=False))
        if not (city/'vehicle-mark.json').exists():
            files.append('vehicle-mark.json')
        for name in files:
            if not (staged/name).is_file():
                raise FileNotFoundError(staged/name)
        for name in [*files, 'city.json']:
            (staged/name).replace(city/name)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city', type=Path)
    refresh(ROOT, parser.parse_args().city)
