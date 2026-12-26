"""The stage steps see every change that matters to them, also with kept results."""
from base64 import b64encode
import gzip
import hashlib
import json

import numpy as np
import pytest

from compiler.layout import PAVE, ROAD
from scripts import house_feet, ramp_ground, remember, retaining_walls as rw
from scripts.compact_tiles import fold

NAMES = ['0_0', '0_1']


def write(stage, rows=(), crossings=()):
    """A fresh stage of two tiles with a drop of four metres, and the map beside it."""
    (stage/'city/tiles').mkdir(parents=True, exist_ok=True)
    h = np.full((193, 193), 1000, '<i2')
    h[:, 101:] = 600
    ground = np.full((194, 194), PAVE, 'u1')
    ground[:, 102:] = ROAD
    files = {}

    def put(name, data):
        data = gzip.compress(json.dumps(data).encode(), mtime=0)
        (stage/'city'/name).write_bytes(data)
        files[name] = hashlib.sha256(data).hexdigest()
    for k in (0, 1):
        put(f'tiles/0_{k}.rc', dict(i=0, k=k, factor=1, ground=b64encode(ground.tobytes()).decode(), hPlanes=fold(h),
                                    buildings=[], walls=[], plants=[], props=[]))
    put('paths.rc', dict(routes={'12-0': dict(points=[[-500., 0., float(z), 0, 1] for z in range(3)])}, crossings=list(crossings)))
    (stage/'release.json').write_text(json.dumps(dict(format=3, files=files)))
    source = stage/'features.jsonl'
    source.write_text(''.join(json.dumps([name, tags, [(25497000+x, 6673000-z) for x, z in points]])+'\n'
                              for name, tags, points in rows))
    return source


@pytest.fixture
def walls(tmp_path, monkeypatch):
    """Runs the walls on a fresh stage and returns the tiles. One cache serves all runs, and no block is checked."""
    memory = remember.Memory(tmp_path/'kept.sqlite')
    monkeypatch.setattr(remember, 'CHECKED', 0)
    # Seams are never kept, and their worker processes are slow to start.
    monkeypatch.setattr(rw, 'seams', lambda *args: {})

    def run(rows=(), crossings=(), kept=True):
        monkeypatch.setattr(rw, 'default', lambda: memory if kept else None)
        rw.apply(tmp_path, NAMES, jobs=1, source=write(tmp_path, rows, crossings))
        return [(tmp_path/f'city/tiles/{name}.rc').read_bytes() for name in NAMES]
    return run


ALONG = [(99.5, 30), (101.5, 80)]
ACROSS = [(90, 50), (112, 50)]
FAR = [(900, 900), (950, 950)]


@pytest.mark.parametrize('line, old, new', [
    # A stair can be as wide as a path, but no wall runs up its middle.
    (ALONG, dict(highway='footway', width='2'), dict(highway='steps', width='2')),
    (ACROSS, dict(highway='footway', width='2'), dict(highway='footway', width='4')),
    (ALONG, dict(barrier='hedge'), dict(barrier='retaining_wall')),
    (ALONG, dict(barrier='fence'), dict(barrier='guard_rail'))])
def test_a_map_change_beside_a_wall_reaches_the_stage(walls, line, old, new):
    first = walls([('w1', old, line)])
    assert walls([('w1', new, line)]) == walls([('w1', new, line)], kept=False) != first


def test_a_wider_path_opens_a_wall_wider(walls):
    assert walls([('w1', dict(highway='footway', width='2'), ACROSS)]) != walls([('w1', dict(highway='footway', width='4'), ACROSS)])


def test_the_entrance_of_a_tunnel_reaches_the_stage(walls):
    tunnel = [('w1', dict(highway='footway', tunnel='yes', layer='-1'), [(105, 60), (60, 60)])]
    first, opened = walls(tunnel), [dict(way='w1-mouth-0')]
    assert walls(tunnel, opened) == walls(tunnel, opened, kept=False) != first


def test_only_the_tiles_near_a_change_are_made_again(walls, capsys):
    path = ('w1', dict(highway='steps'), ACROSS)
    walls([path])
    capsys.readouterr()
    walls([('w0', dict(barrier='fence'), FAR), ('w0b', dict(highway='steps'), FAR), path])
    assert '2 of 2 blocks as before' in capsys.readouterr().out


@pytest.mark.parametrize('step', [rw, ramp_ground, house_feet])
def test_an_edit_during_a_stage_does_not_rename_its_results(tmp_path, monkeypatch, step):
    keys = []

    def reuse(memory, name, known, compute):
        keys.append(known)
        return list(compute(range(len(known))))
    monkeypatch.setattr(step, 'reuse', reuse)
    monkeypatch.setattr(step, 'seams', lambda *args: {}, raising=False)
    step.apply(tmp_path, NAMES, jobs=1, source=write(tmp_path))
    # The files on disk change, but the loaded code still runs.
    monkeypatch.setattr(remember, 'reachable', lambda path, names: {(remember.ROOT/'edited.py', 'rule'): 'new'})
    step.apply(tmp_path, NAMES, jobs=1, source=write(tmp_path))
    assert keys[0] == keys[1]
