import copy
import gzip
import hashlib
import json
import os
import subprocess
import sys

import numpy as np
import pytest
import shapely as sh

from compiler.objects import encode
from scripts import area_bake
from scripts.area_store import Store
from scripts.compact_tiles import planes, unpack_heights


class Shape:
    def __init__(self, ident, g, **p):
        self.id, self.g, self.p = ident, g, p


def raw(h, **fields):
    n = area_bake.T+2
    tile = dict(version=1, i=0, k=0, factor=1, h=encode(np.asarray(h, '<i2')), ground=encode(np.zeros((n, n), 'u1')),
                blocked=encode(np.zeros((193*193+7)//8, 'u1')), plants=[], props=[], buildings=[], walls=[], paths=[], roads=[])
    return tile | fields


def packed(tile):
    tile = copy.deepcopy(tile)
    return tile | dict(hPlanes=planes(tile.pop('h')))


@pytest.fixture
def flat():
    return np.full((193, 193), 500)


def test_store_returns_touching_rows_in_order(tmp_path):
    store = Store(tmp_path/'a.sqlite', write=True)
    store.add('ways', [Shape('far', sh.Point(900, 0)), Shape('b', sh.LineString([(0, 0), (30, 0)]), highway='path'),
                       Shape('a', sh.Point(5, 5)), Shape('none', sh.Point())])
    store.add('trees', [Shape('t', sh.Point(1, 1))])
    store.db.commit()
    found = Store(tmp_path/'a.sqlite').near('ways', (4, -1, 6, 6))
    assert [r[0] for r in found] == ['b', 'a']
    assert found[0][2] == {'highway': 'path'} and found[0][1].length == 30


def test_store_must_exist(tmp_path):
    with pytest.raises(FileNotFoundError):
        Store(tmp_path/'missing.sqlite')


def test_an_area_knows_every_part_of_a_tram_tunnel_cover():
    def row(way, x, **more):
        return dict(way=way, outline=[[x, 0], [x+10, 0], [x+10, 10], [x, 10]], **more)
    paths = dict(crossings=[row('tram', 0, lining=[[]]), row('tram/1', 20), row('street', 0), row('tram/tracks', 500)])
    assert [f.id for f in area_bake.tunnel_covers(paths, sh.box(0, 0, 100, 100))] == ['tram', 'tram/1']


def test_only_the_difference_reaches_the_stage(flat):
    # The stage holds a hand-made mound that neither run of the compiler knows.
    mound = flat.copy()
    mound[20:30, 20:30] = 900
    cut = flat.copy()
    cut[100, 100:120] = 460
    staged = packed(raw(mound, plants=[[110., 5., 100., 3., 'birch', 1], [25., 9., 25., 3., 'birch', 2]]))
    report = area_bake.merge(staged, raw(flat), raw(cut), np.ones((193, 193)))
    h = unpack_heights(staged['hPlanes'])
    assert h[25, 25] == 900 and h[100, 110] == 460 and h[50, 50] == 500
    assert report['moved'] == 20 and report['most'] == 40
    assert [p[1] for p in staged['plants']] == [4.6, 9.]


def test_ground_of_a_later_pass_stays(flat):
    # The railway pass has cut a bed that the compiler alone leaves under a hill.
    bed = flat.copy()
    bed[:, 90:100] = 100
    raised = flat+60
    staged = packed(raw(bed))
    area_bake.merge(staged, raw(flat), raw(raised), np.ones((193, 193)))
    h = unpack_heights(staged['hPlanes'])
    assert (h[:, 90:100] == 100).all()
    assert (h[:, 100:103] < 560).all() and (h[:, 104:] == 560).all()


def test_the_rim_keeps_the_neighbours_ground():
    fade = area_bake.rim((0, 0, 1, 1), (0, 0))
    assert fade[0].max() == fade[:, 192].max() == 0 and fade[96, 96] == 1
    inner = area_bake.rim((-1, -1, 2, 2), (0, 0))
    assert inner.min() == 1


def test_a_trial_keeps_the_tiles_that_the_full_bake_keeps(tmp_path, flat, monkeypatch):
    """The client did not open a trial city whose ground had changed below the open trench at Itäkeskus."""
    from scripts import stage_region
    monkeypatch.setattr(stage_region, 'FROZEN', {(0, 0)})
    fade = area_bake.rim((0, 0, 2, 1), (1, 0), stage_region.FROZEN)
    assert not fade[:, 0].any() and fade[96, 96] == 1
    stage = tmp_path/'stage'
    (stage/'city/tiles').mkdir(parents=True)
    (stage/'city/tiles/0_0.rc').write_bytes(area_bake.packed(packed(raw(flat))))
    (stage/'release.json').write_text(json.dumps(dict(files={})))
    runs = [((0, 0, 1, 1), dict(tiles={(0, 0): raw(flat)}, decks={}), dict(tiles={(0, 0): raw(flat+50)}, decks={}))]
    assert area_bake.finish(stage, tmp_path/'new', runs)[0] == []
    assert (tmp_path/'new/city/tiles/0_0.rc').samefile(stage/'city/tiles/0_0.rc')


def test_finish_changes_only_its_own_files(tmp_path, flat):
    stage = tmp_path/'stage'
    (stage/'city/tiles').mkdir(parents=True)
    files = {}
    for key in ('0_0', '1_0'):
        data = area_bake.packed(packed(raw(flat)))
        (stage/f'city/tiles/{key}.rc').write_bytes(data)
        files[f'tiles/{key}.rc'] = hashlib.sha256(data).hexdigest()
    (stage/'release.json').write_text(json.dumps(dict(files=files)))
    before = {p: p.read_bytes() for p in stage.rglob('*') if p.is_file()}
    lifted = flat+30
    old = dict(tiles={(0, 0): raw(flat)}, decks={})
    rows, decks = area_bake.finish(stage, tmp_path/'same', [((0, 0, 1, 1), old, old)])
    assert (rows, decks) == ([], 0)
    rows, decks = area_bake.finish(stage, tmp_path/'new', [((0, 0, 1, 1), old, dict(tiles={(0, 0): raw(lifted)}, decks={}))])
    assert [r['tile'] for r in rows] == ['0_0']
    # The trial shares files with the stage through links, and must never write into one.
    assert before == {p: p.read_bytes() for p in stage.rglob('*') if p.is_file()}
    data = (tmp_path/'new/city/tiles/0_0.rc').read_bytes()
    assert unpack_heights(json.loads(gzip.decompress(data))['hPlanes'])[96, 96] == 530
    release = json.loads((tmp_path/'new/release.json').read_text())
    assert release['files'] == files | {'tiles/0_0.rc': hashlib.sha256(data).hexdigest()}


def test_a_trial_finishes_only_the_tiles_around_a_change(tmp_path, flat, monkeypatch):
    stage = tmp_path/'stage'
    (stage/'city/tiles').mkdir(parents=True)
    (stage/'before/tiles').mkdir(parents=True)
    files = {}
    # Every tile stood at 5 m until the last steps raised it to 6 m.
    for i in range(12):
        name = f'tiles/{i}_0.rc'
        (stage/'before'/name).write_bytes(area_bake.packed(packed(raw(flat, i=i))))
        data = area_bake.packed(packed(raw(flat+100, i=i)))
        (stage/'city'/name).write_bytes(data)
        files[name] = hashlib.sha256(data).hexdigest()
    (stage/'before/doors.json').write_text('[]')
    (stage/'release.json').write_text(json.dumps(dict(files=files)))
    seen = {}

    def height(name, folder=tmp_path/'new/city'):
        return int(unpack_heights(json.loads(gzip.decompress((folder/name).read_bytes()))['hPlanes'])[96, 96])

    def last_steps(output, cells, doors):
        release = json.loads((output/'release.json').read_text())
        for i in range(12):
            seen[i] = height(f'tiles/{i}_0.rc')
        for key in cells:
            tile = json.loads(gzip.decompress((output/f'city/tiles/{key}.rc').read_bytes()))
            h = unpack_heights(tile['hPlanes']).astype(int)+200
            data = area_bake.packed(tile | dict(hPlanes=planes(encode(h.astype('<i2')))))
            (output/f'city/tiles/{key}.rc').unlink()
            (output/f'city/tiles/{key}.rc').write_bytes(data)
            release['files'][f'tiles/{key}.rc'] = hashlib.sha256(data).hexdigest()
        (output/'release.json').write_text(json.dumps(release))
    monkeypatch.setattr('scripts.stage_region.last_steps', last_steps)
    before = {p: p.read_bytes() for p in stage.rglob('*') if p.is_file()}
    old, new = (dict(tiles={(1, 0): raw(h, i=1)}, decks={}) for h in (flat, flat+30))
    area_bake.finish(stage, tmp_path/'new', [((1, 0, 2, 1), old, new)])
    # The steps saw the unfinished tiles near the change and the finished ones far away.
    assert seen == {0: 500, 1: 530, 2: 500, 3: 500, 4: 500, 5: 500} | dict.fromkeys(range(6, 12), 600)
    assert [height(f'tiles/{i}_0.rc') for i in range(12)] == [700, 730, 700]+[600]*9
    release = json.loads((tmp_path/'new/release.json').read_text())['files']
    assert all(hashlib.sha256((tmp_path/'new/city'/n).read_bytes()).hexdigest() == d for n, d in release.items())
    assert before == {p: p.read_bytes() for p in stage.rglob('*') if p.is_file()}


def test_a_trial_loads_every_rule_before_it_starts():
    # A fresh process, because the other tests have loaded them already.
    script = """import sys
from scripts import area_bake
area_bake.Trial = lambda *args: sys.exit('early' if 'scripts.stage_region' in sys.modules else 'late')
area_bake.finish(None, None, [])"""
    run = subprocess.run([sys.executable, '-c', script], cwd=area_bake.ROOT, capture_output=True, text=True,
                         env={**os.environ, 'RATIKKA_LINES': '12,13,11,2,3,5,7,9,1,1T,5T,4,10,6,8'})
    assert run.stderr.strip() == 'early'


def test_areas_take_points_and_tile_names():
    assert list(area_bake.areas(['pasila=-1034,-3848,1', '3_-2,0'])) == [
        ('pasila', (-7, -22, -4, -19)), ('3_-2', (3, -2, 4, -1))]


def mesh(*heights):
    return encode(np.array([[n, y, n] for n, y in enumerate(heights)], '<i2'))


def test_a_house_that_a_later_pass_shaped_stays():
    old = dict(id='b1', tri=mesh(0, 0, 300), base=5, top=9, year=1970)
    new = old | dict(tri=mesh(0, 0, 400), base=4)
    assert area_bake.rebuilt(old | dict(kind='shop'), old, new) == new | dict(kind='shop')
    assert area_bake.rebuilt(old | dict(top=8, cuts=[[1]]), old, new) is None
    assert area_bake.rebuilt(old | dict(tri=mesh(0, 20, 300)), old, new) is None


def test_a_house_on_other_ground_takes_its_new_shape_along():
    old = dict(id='b1', tri=mesh(0, 0, 300), base=5, top=9)
    new = old | dict(tri=mesh(0, 0, 300, -50))
    house = old | dict(tri=mesh(17, 17, 317), base=5.36, top=9.17)
    assert area_bake.rebuilt(house, old, new) == house | dict(tri=mesh(17, 17, 317, -33))


def test_a_new_height_replaces_another_one():
    old = dict(id='b1', tri=mesh(0, 0, 300), base=5, top=8, floors=1)
    house = old | dict(tri=mesh(0, 0, 340), top=8.4)
    new = old | dict(tri=mesh(0, 0, 900), top=14, floors=3)
    assert area_bake.rebuilt(house, old, new) == new
    assert area_bake.rebuilt(old | dict(tri=mesh(0, 40, 300)), old, old | dict(tri=mesh(0, 0, 300, 9))) is None


def test_a_change_that_finds_no_place_in_the_stage_stops_the_bake(tmp_path, flat):
    old = dict(id='b1', tri=mesh(0, 0, 300), base=5, top=9)
    stage = tmp_path/'stage'
    (stage/'city/tiles').mkdir(parents=True)
    (stage/'city/tiles/0_0.rc').write_bytes(area_bake.packed(packed(raw(flat, buildings=[old | dict(tri=mesh(0, 20, 300))]))))
    (stage/'release.json').write_text(json.dumps(dict(files={})))
    runs = [((0, 0, 1, 1), *(dict(tiles={(0, 0): raw(flat, buildings=[b])}, decks={}) for b in (old, old | dict(tri=mesh(0, 0, 400)))))]
    with pytest.raises(SystemExit, match='b1 in tiles/0_0.rc'):
        area_bake.finish(stage, tmp_path/'bad', runs)
    assert not (tmp_path/'bad/release.json').exists()
    assert area_bake.finish(stage, tmp_path/'good', runs, ['b1'])[0][0]['tile'] == '0_0'


def test_only_bridges_that_reach_the_area_change():
    def deck(x0, x1):
        return dict(outline=[[x0, 10], [x1, 10], [x1, 20], [x0, 20]])
    old = {'in': deck(10, 30), 'far': deck(300, 330)}
    new = {'in/0': deck(10, 30), 'edge/0': deck(180, 200), 'edge/1': deck(200, 230), 'far/0': deck(300, 330)}
    assert area_bake.inside((0, 0, 1, 1), old, new) == {'in', 'in/0', 'edge/0', 'edge/1'}


def test_a_cut_can_move_between_unchanged_cell_centres(flat):
    from compiler.edges import _runs
    from compiler.layout import ROAD, TRAM
    g = np.full((194, 194), ROAD, 'u1')
    g[:, :90] = TRAM

    def tile(cut):
        profile = np.full(len(g), cut, 'u1')
        blank = _runs(np.zeros_like(g))
        return raw(flat, ground=encode(g), edges=encode(np.concatenate([profile, blank, blank])))

    for initial, expected in ((7, 23), (12, 12)):
        staged = packed(tile(initial))
        area_bake.merge(staged, tile(7), tile(23), np.ones_like(flat))
        assert staged['edges'] == tile(expected)['edges']

    staged = packed(tile(7))
    staged['ground'] = encode(np.where(g == TRAM, ROAD, TRAM).astype('u1'))
    area_bake.merge(staged, tile(7), tile(23), np.ones_like(flat))
    assert staged['edges'] == tile(7)['edges']
