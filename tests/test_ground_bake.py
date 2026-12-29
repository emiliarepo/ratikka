"""The ground of the whole region on top of a finished bake."""
import json
import subprocess
from pathlib import Path
import sys
from types import SimpleNamespace
import zipfile

import numpy as np
import pytest

from compiler import geo
from compiler.geo import T, pack
from compiler.height_owners import FILE, Ground
from compiler.objects import encode
from scripts import ground_bake
from scripts.ground_bake import paving

ROOT = Path(__file__).resolve().parents[1]


@pytest.mark.parametrize('factor', [1, 2, 4])
def test_the_paving_comes_back_from_the_tiles_of_an_older_bake(tmp_path, monkeypatch, factor):
    for name, value in dict(X0=-T, Z0=0, GRID=(T+1, 2*T+1)).items():
        monkeypatch.setattr(geo, name, value)
    want = np.random.default_rng(1).integers(0, 9, (T, 2*T), 'u1')
    with zipfile.ZipFile(tmp_path/FILE, 'w') as out:
        out.writestr('passes.json', '{}')
        for name in ('-1_0', '0_0'):
            out.writestr(name, bytes(32+2*(T+1)**2))
    for i in (-1, 0):
        part = np.pad(want[:, (i+1)*T:(i+2)*T].repeat(factor, 0).repeat(factor, 1), 1)
        pack(tmp_path/f'tiles/{i}_0.rc', dict(factor=factor, ground=encode(part)))
    assert (paving(tmp_path, ['-1_0', '0_0'])[:-1, :-1] == want).all()


def test_a_bake_of_another_area_is_refused(tmp_path, monkeypatch):
    extent = geo.CACHE/'extent'
    if not (extent/'manifest.json').is_file():
        pytest.skip('Requires the regional extent manifest')
    monkeypatch.setenv('RATIKKA_LINES', ','.join((*geo.CENTRAL, '15')))
    monkeypatch.setenv('RATIKKA_GEODATA', str(extent))
    (tmp_path/'city.json').write_text(json.dumps(dict(bounds=[0, 0, T, T], cells=['0_0'])))
    run = subprocess.run([sys.executable, str(ROOT/'scripts/ground_bake.py'), str(tmp_path), str(tmp_path/'out')],
                         capture_output=True, text=True, cwd=ROOT)
    assert run.returncode and 'The bake covers' in run.stderr and not (tmp_path/'out').exists()


def test_a_kept_city_goes_on_only_with_the_same_compiler(tmp_path, monkeypatch):
    land = Ground(h=np.full((5, 5), 3., 'f4'))
    land.h.flags.writeable = False
    ground_bake.save_city(tmp_path/'streets.bin', SimpleNamespace(land=land, routes=['12-0']))
    city = ground_bake.load_city(tmp_path/'streets.bin')
    assert city.routes == ['12-0'] and (city.land.h == 3).all() and not city.land.h.flags.writeable
    city.land.put((1, 2), 4.)
    assert city.land.h[1, 2] == 4 and not city.land.h.flags.writeable
    monkeypatch.setattr(ground_bake, 'compiler_hash', lambda: 'other')
    with pytest.raises(SystemExit, match='another compiler'):
        ground_bake.load_city(tmp_path/'streets.bin')


@pytest.mark.parametrize('mode', ['full', 'ground', 'save-streets'])
def test_worker_limit_reaches_street_grading(tmp_path, monkeypatch, mode):
    from contextlib import nullcontext
    from compiler import bake, graded_streets, layout

    empty = geo.Layer([])
    land = SimpleNamespace(routes=[], bridges=[], heights=SimpleNamespace(claim=lambda _: None),
                           writing=lambda *_: nullcontext())
    monkeypatch.setattr(layout, 'osm', lambda: (empty, empty))
    monkeypatch.setattr(layout, 'Land', lambda _: land)
    monkeypatch.setattr(layout, 'registry', lambda _: empty)
    monkeypatch.setattr(layout.City, 'collect_tracks', lambda _: empty)
    monkeypatch.setattr(layout.City, 'collect_buildings', lambda _: empty)

    class GradingStarted(Exception):
        pass

    def start(work, blocks, workers, **kwargs):
        assert workers == 1
        raise GradingStarted

    monkeypatch.setattr(graded_streets, 'spread', start)
    monkeypatch.setattr(bake, 'OUT', tmp_path/'out')
    monkeypatch.setattr(bake.robust, 'inputs', None)
    monkeypatch.setenv('RATIKKA_OUT', str(bake.OUT))
    with pytest.raises(GradingStarted):
        if mode == 'full':
            bake.build(workers=1)
        else:
            folder = tmp_path/'base'
            folder.mkdir()
            bounds = [geo.X0, geo.Z0, geo.X1, geo.Z1]
            (folder/'city.json').write_text(json.dumps(dict(bounds=bounds, cells=[])))
            args = ['ground_bake.py', str(folder), str(bake.OUT), '--workers', '1']
            if mode == 'save-streets':
                args += ['--streets', str(tmp_path/'streets.bin')]
            monkeypatch.setattr(sys, 'argv', args)
            ground_bake.main()
