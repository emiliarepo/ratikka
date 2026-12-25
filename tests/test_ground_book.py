"""The stage books what its steps did to the ground, and nothing but two functions writes it."""
import ast
import json
import os
from pathlib import Path

import numpy as np
import shapely as sh

from compiler import height_owners as ho, terrain
from compiler.geo import T, pack
from compiler.height_owners import AUTHORED, SOIL, STREET, TRACK
from scripts import ground_book
from scripts.compact_tiles import heights, put_heights

ROOT = Path(__file__).parents[1]
N = T+1


def change(path, where, value, packed=False):
    """Replace a tile, as every step of the stage does."""
    tile = json.loads(ground_book.gzip.decompress(path.read_bytes()))
    grid = heights(tile).copy()
    grid[where] = value
    if packed:
        tile = dict(hPlanes='')
    put_heights(tile, grid)
    part = path.with_suffix('.part')
    pack(part, tile)
    os.replace(part, path)


def test_the_stage_books_every_step_against_the_owners_of_the_bake(tmp_path, monkeypatch):
    monkeypatch.setattr(terrain, 'VERTICES', terrain.Affine.translation(-.5, -.5))
    raw, work, stage = (tmp_path/n for n in ('raw', 'work', 'stage'))
    land = ho.Ground(h=np.full((N, 2*T+1), 5, 'f4'), water=np.zeros((N, 2*T+1), bool), x0=0, z0=0)
    land.heights = ho.Heights(land)
    land.heights.claim([(sh.box(-.4, 9.6, 400, 14.4), STREET)])
    for folder in (raw, work/'ring', stage/'city'):
        (folder/'tiles').mkdir(parents=True)
        for i in (0, 1):
            tile = {}
            put_heights(tile, np.full((N, N), 500))
            pack(folder/f'tiles/{i}_0.rc', dict(tile, i=i, k=0))
    land.heights.save(raw, [(0, 0), (1, 0)])

    ground_book.start(work, raw)
    ground_book.write(work, 'rails', TRACK, work/'ring', jobs=1)
    ground_book.carry(work, stage)
    # The packed stage writes heights in another form. That alone is no change.
    for i in (0, 1):
        change(stage/f'city/tiles/{i}_0.rc', (0, 0), 500, packed=True)
    change(stage/'city/tiles/1_0.rc', np.s_[10:12, 20:30], 502)
    change(stage/'city/tiles/1_0.rc', np.s_[12:14, 20:30], 650)
    ground_book.write(stage, 'place', AUTHORED, jobs=1)
    change(stage/'city/tiles/1_0.rc', np.s_[8:14, 20:25], 700)
    ground_book.write(stage, 'walls', SOIL, jobs=1)
    rails, place, walls = ground_book.close(stage)

    assert rails['points'] == {} and place['points'] == dict(street=40) and place['apart'] == dict(street=20)
    # Two centimetres take no ground, so the street still owns the upper half.
    assert walls['points'] == dict(soil=10, street=10, authored=10) and walls['refused'] == 20
    assert sorted(p.name for p in stage.iterdir()) == ['city', 'ground.json']
    assert [p['name'] for p in json.loads((stage/'ground.json').read_text())] == ['survey', 'rails', 'place', 'walls']
    # A trial has no book.
    ground_book.write(stage, 'walls', SOIL)
    assert ground_book.close(stage) == []


def test_only_one_function_writes_the_heights_of_a_tile():
    # The far ground of the skyline and tiles that are new have an `h` of their own.
    for path in sorted([*(ROOT/'compiler').glob('*.py'), *(ROOT/'scripts').glob('*.py')]):
        for node in ast.walk(ast.parse(path.read_text())):
            for target in getattr(node, 'targets', ()):
                if isinstance(target, ast.Subscript) and isinstance(target.slice, ast.Constant) and target.slice.value in ('h', 'hPlanes'):
                    assert path.name == 'compact_tiles.py' or ast.unparse(target.value) == 'data', f'{path.name}:{node.lineno}'
