"""Exercise the standard extras pipeline with small stand-ins for the city compilers."""
import json
import shutil
import subprocess
import sys

import pytest

from scripts import isolated_extras


@pytest.mark.parametrize('name', ['web/city', '.local/geometry20', '.local/sources/fronts'])
def test_protected_city_alias(tmp_path, name):
    (tmp_path/name).mkdir(parents=True)
    alias = tmp_path/'alias'
    alias.symlink_to(tmp_path/name)
    with pytest.raises(ValueError, match='separate bake'):
        isolated_extras.refresh(tmp_path, alias)


def test_isolated_cli(tmp_path, monkeypatch):
    def write(name, data):
        path = tmp_path/name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(data)
        return path

    for script in ('scripts/build.py', 'scripts/compact_tiles.py', 'scripts/isolated_extras.py'):
        shutil.copyfile(isolated_extras.ROOT/script, write(script, ''))
    protected = [write(name, 'original') for name in (
        'web/city/city.json', '.local/geometry20/kartta.rc', '.local/sources/fronts/fronts.json',
        '.local/traffic/graph.json', '.local/walkers/walkers.rc')]
    write('.local/sources/signals/lights.json', 'register')
    write('compiler/__init__.py', '')
    write('compiler/geo.py', """import json, os
from pathlib import Path
X0, Z0, X1, Z1 = -12096, -7488, 7488, 2496
OUT = Path(os.environ['RATIKKA_OUT'])
def read(path):
    return json.loads(path.read_bytes())
""")
    write('compiler/cartography.py', """from .geo import OUT
(OUT/'kartta.rc').write_bytes((OUT/'horizon.rc').read_bytes())
""")
    write('compiler/minimap.py', """from .geo import OUT
(OUT/'minimap.rc').write_bytes((OUT/'kartta.rc').read_bytes())
""")
    write('compiler/map_squares.py', """import json
from .geo import OUT
(OUT/'map-index.rc').write_bytes((OUT/'kartta.rc').read_bytes())
meta = json.loads((OUT/'city.json').read_bytes())
meta['extras'].append('map-index.rc')
(OUT/'city.json').write_text(json.dumps(meta))
""")
    write('compiler/lamp_places.py', 'from .geo import OUT\n(OUT/"lamps.rc").write_text("lamps")')
    write('compiler/piers.py', 'import sys\nfrom pathlib import Path\nPath(sys.argv[-1]).write_text("pier")')
    write('compiler/signals.py', """from pathlib import Path
from scripts.compact_tiles import unpack_heights
root = Path(__file__).resolve().parents[1]
(root/'web/city/signals.rc').write_bytes((root/'.local/sources/signals/lights.json').read_bytes())
""")
    write('compiler/sources/fronts/extract.py', """from pathlib import Path
out = Path(__file__).resolve().parents[3]/'.local/sources/fronts'
out.mkdir(parents=True, exist_ok=True)
(out/'fronts.json').write_text('shop')
""")
    write('compiler/sources/traffic/extract.py', """from pathlib import Path
out = Path('.local/traffic')
out.mkdir(parents=True, exist_ok=True)
(out/'graph.json').write_bytes(Path('web/city/city.json').read_bytes())
""")
    write('compiler/sources/traffic/compile.mjs', """import {copyFileSync} from 'node:fs'
copyFileSync('.local/traffic/graph.json', '.local/traffic/traffic.rc')
""")
    write('compiler/sources/walkers/compile.py', """from pathlib import Path
out = Path(__file__).resolve().parents[3] / '.local/walkers'
out.mkdir(parents=True, exist_ok=True)
(out/'walkers.rc').write_bytes(Path('web/city/paths.rc').read_bytes())
""")
    for name in ('web/town/ground/spatial.js', 'web/town/bridges/profile.js', 'web/life/traffic/flow/map.js', 'compiler/sources/walkers/routes.mjs',
                 'compiler/sources/walkers/city.mjs', 'compiler/sources/walkers/squares.mjs', 'compiler/sources/walkers/busy.mjs',
                 'web/town/ground/solids.js', 'web/life/encounters/setpieces.js', 'compiler/sources/traffic/city.mjs'):
        write(name, '')
    city = tmp_path/'trial'
    manifest = write('trial/city.json', '{"partial":false,"bounds":[-12096,-7488,7488,2496]}')
    original = manifest.read_bytes()
    write('trial/horizon.rc', 'terrain')
    write('trial/paths.rc', 'walk')
    write('trial/timetable.rc', 'times')
    write('trial/vehicle-mark.json', 'custom')
    (city/'tiles').mkdir()
    monkeypatch.setenv('RATIKKA_OUT', str(tmp_path/'.local/geometry20'))
    cmd = [sys.executable, '-B', 'scripts/isolated_extras.py', 'trial']
    write('compiler/marine.py', 'raise ValueError("late failure")')
    with pytest.raises(subprocess.CalledProcessError):
        subprocess.run(cmd, cwd=tmp_path, check=True)
    assert manifest.read_bytes() == original
    assert all(path.read_text() == 'original' for path in protected)
    assert not (city/'kartta.rc').exists()
    write('compiler/marine.py', """from .geo import OUT
(OUT/'marine.rc').write_bytes((OUT/'piers.rc').read_bytes())
""")
    subprocess.run(cmd, cwd=tmp_path, check=True)
    assert (city/'traffic.rc').read_bytes() == manifest.read_bytes()
    assert json.loads(manifest.read_bytes())['extras'] == [
        'piers.rc', 'traffic.rc', 'walkers.rc', 'marine.rc', 'minimap.rc', 'signals.rc', 'map-index.rc']
    for name, value in {'kartta.rc': 'terrain', 'minimap.rc': 'terrain', 'map-index.rc': 'terrain', 'fronts.json': 'shop', 'signals.rc': 'register',
                        'walkers.rc': 'walk', 'marine.rc': 'pier', 'vehicle-mark.json': 'custom'}.items():
        assert (city/name).read_text() == value
    assert all(path.read_text() == 'original' for path in protected)
    assert not list(city.glob('.extras-*'))
