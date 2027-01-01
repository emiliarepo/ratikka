"""Ground of an older city on a new stage."""
from base64 import b64decode, b64encode
import gzip
import hashlib
import json

import numpy as np

from compiler import far_view
from scripts import restore_ground
from scripts.compact_tiles import fold, unpack_heights
from scripts.retaining_walls import read


def city(folder, height, paint, plants):
    """One flat tile of one paint."""
    (folder/'city/tiles').mkdir(parents=True)
    n = 194
    edges = np.concatenate([np.column_stack([np.full(-(-n*n//256), v), np.r_[np.full(n*n//256, 255), n*n % 256-1]]).ravel()
                            for v in (0, 0)]).astype('u1')
    tile = dict(i=0, k=0, factor=1, ground=b64encode(np.full((n, n), paint, 'u1').tobytes()).decode(),
                edges=b64encode(edges.tobytes()).decode(), hPlanes=fold(np.full((193, 193), height, '<i2')),
                blocked=b64encode(np.packbits(np.full(193*193, paint == 2, 'u1'), bitorder='little').tobytes()).decode(),
                plants=plants, props=[])
    data = {'horizon.rc': dict(skyline={}), 'tiles/0_0.rc': tile, 'paths.rc': dict(crossings=[dict(way='w1'), dict(way='w2')])}
    files = {}
    for name, value in data.items():
        raw = gzip.compress(json.dumps(value).encode(), mtime=0)
        (folder/'city'/name).write_bytes(raw)
        files[name] = hashlib.sha256(raw).hexdigest()
    (folder/'release.json').write_text(json.dumps(dict(format=3, files=files)))
    return folder


def test_a_circle_gets_the_older_ground_and_the_rest_stays(tmp_path):
    stage = city(tmp_path/'new', 1500, 1, [[60, 15., 60], [150, 15., 150]])
    old = city(tmp_path/'old', 1000, 2, [[62, 10., 60], [150, 10., 150]])
    moved = restore_ground.apply(stage, old/'city', [(60, 60, 12)], ['w2'])
    tile = read(stage/'city/tiles/0_0.rc')
    h = unpack_heights(tile['hPlanes'])
    assert moved['tiles/0_0.rc'] and (h[53:68, 60] == 1000).all() and h[60, 73] == 1500 and 1000 < h[60, 70] < 1500
    ground = np.frombuffer(b64decode(tile['ground']), 'u1').reshape(194, 194)
    assert ground[60, 60] == 2 and ground[60, 80] == 1
    solid = np.unpackbits(np.frombuffer(b64decode(tile['blocked']), 'u1'), bitorder='little')[:193*193].reshape(193, 193)
    assert solid[60, 60] and not solid[60, 80]
    assert sorted(p[0] for p in tile['plants']) == [62, 150]
    assert [c['way'] for c in read(stage/'city/paths.rc')['crossings']] == ['w1']
    files = json.loads((stage/'release.json').read_bytes())['files']
    assert all(sha == hashlib.sha256((stage/'city'/name).read_bytes()).hexdigest() for name, sha in files.items())


def test_a_circle_whose_edge_is_a_step_is_reported(tmp_path):
    for name, height, rough in (('low', 1050, []), ('high', 1500, [125])):
        stage, old = city(tmp_path/name/'new', height, 1, []), city(tmp_path/name/'old', 1000, 1, [])
        found = []
        restore_ground.apply(stage, old/'city', [(60, 60, 12)], found=found)
        assert [step for step, *_ in found] == rough


def test_a_bridge_end_is_raised_only_where_the_ground_is_high(tmp_path):
    stage, old = city(tmp_path/'new', 980, 1, [[60, 9.8, 60]]), city(tmp_path/'old', 980, 1, [])
    tile = read(stage/'city/tiles/0_0.rc')
    h = unpack_heights(tile['hPlanes']).astype('<i2')
    h[:, 62:] = 460
    h[50, 58] = 1030
    tile['hPlanes'] = fold(h)
    (stage/'city/tiles/0_0.rc').write_bytes(gzip.compress(json.dumps(tile).encode()))
    moved = restore_ground.apply(stage, old/'city', [], lift=[(56, 48, 66, 62, 9.5, 10.05)])
    tile = read(stage/'city/tiles/0_0.rc')
    now = unpack_heights(tile['hPlanes'])
    assert moved == {'tiles/0_0.rc': 6*15-1}
    assert now[55, 56] == 1005 and now[50, 58] == 1030 and now[55, 62] == 460 and now[55, 55] == 980 and now[63, 60] == 980
    assert abs(tile['plants'][0][1]-10.05) < .02


def slab(way, x, length, y0, y1, depth=1.):
    ring = [[x, 0, 0], [x+length, 0, 0], [x+length, 0, 4], [x, 0, 4]]
    top = [[p[0], y1 if p[0] > x else y0, p[2]] for p in ring]
    return dict(way=way, axis=[x, 2, 1, 0, length, y0, y1, 0], depth=depth, outline=[p[::2] for p in ring], supports=[],
                rim=[[*p, 1] for p in top], faces=[[7, way, [v for p in top[:3] for v in p]]])


def test_a_bridge_comes_from_the_older_city_or_lies_level(tmp_path):
    stage, old = city(tmp_path/'new', 1000, 1, []), city(tmp_path/'old', 1000, 1, [])
    for folder, decks in ((stage, [slab('w1/1', 30, 10, 13, 12), slab('w1/0', 0, 30, 15, 13), slab('w3', 90, 10, 20, 20)]),
                          (old, [slab('w3', 90, 10, 20, 20, .3)])):
        (folder/'city/paths.rc').write_bytes(gzip.compress(json.dumps(dict(crossings=decks)).encode()))
    restore_ground.apply(stage, old/'city', [], deck=['w3'], level=[('w1', 15, 16)])
    last, first, taken = read(stage/'city/paths.rc')['crossings']
    assert first['axis'][5:7] == [15, 15.75] and last['axis'][5:7] == [15.75, 16]
    assert last['faces'][0][2][1::3] == [15.75, 16, 16] and [p[1] for p in last['rim']] == [15.75, 16, 16, 15.75]
    assert taken['depth'] == .3


def test_both_halves_of_a_wide_road_lie_level_together():
    decks = [slab('w1/1', 30, 10, 13, 12), slab('w1/0+1', 0, 30, 15, 13), slab('w1/0', 0, 30, 15, 13)]
    restore_ground.levelled(decks, 15, 16)
    assert [d['axis'][5:7] for d in decks] == [[15.75, 16], [15, 15.75], [15, 15.75]]


def test_the_new_half_of_a_wide_road_goes_with_the_slab_from_the_older_city(tmp_path):
    stage, old = city(tmp_path/'new', 1000, 1, []), city(tmp_path/'old', 1000, 1, [])
    for folder, decks in ((stage, [slab('w3/1', 0, 30, 12, 12), slab('w3/1+1', 0, 30, 12, 12), slab('w3/2+1', 30, 30, 12, 12), slab('w3/tracks', 0, 9, 12, 12)]),
                          (old, [slab('w3/1', 0, 30, 13, 14, .4)])):
        (folder/'city/paths.rc').write_bytes(gzip.compress(json.dumps(dict(crossings=decks)).encode()))
    restore_ground.apply(stage, old/'city', [], deck=['w3/1'])
    decks = read(stage/'city/paths.rc')['crossings']
    assert [(d['axis'][5:7], d['depth']) for d in decks] == [([13, 14], .4), ([13, 14], .4), ([14, 12], 1), ([12, 12], 1)]


def test_a_circle_gets_the_older_walls(tmp_path):
    stage, old = city(tmp_path/'new', 1000, 1, []), city(tmp_path/'old', 1000, 1, [])
    for folder, z in ((stage, 60), (old, 62)):
        name = folder/'city/tiles/0_0.rc'
        body = [[20, z], [100, z], [100, z+1], [20, z+1]]
        name.write_bytes(gzip.compress(json.dumps(dict(read(name), retaining=[[0, [20, z, 8, 10, 100, z, 8, 12], 1]],
                                                       walls=[['rw0_0_0', [body]], ['house', [body]]])).encode()))
    restore_ground.apply(stage, old/'city', [(60, 61, 10)], walls=True)
    tile = read(stage/'city/tiles/0_0.rc')
    west, east, middle = [np.reshape(row[1], (-1, 4)) for row in tile['retaining']]
    assert {*west[:, 1], *east[:, 1]} == {60} and {*middle[:, 1]} == {62}
    assert west[0, 0] == 20 and west[-1, 0] < 51 and 69 < east[0, 0] and middle[0, 0] > 50 and abs(middle[:, 3].mean()-11) < .02
    assert [w[0] for w in tile['walls']] == ['house', 'rw0_0_0', 'rw0_0_1', 'rw0_0_2']


def test_matching_wall_crosses_the_circle_without_a_cut(tmp_path):
    stage, old = city(tmp_path/'new', 1000, 1, []), city(tmp_path/'old', 1000, 1, [])
    wall = ['rw0_0_8', [[[20, 60], [100, 60], [100, 61], [20, 61]]]]
    for folder in (stage, old):
        name = folder/'city/tiles/0_0.rc'
        name.write_bytes(gzip.compress(json.dumps(dict(read(name), walls=[wall])).encode()))
    restore_ground.apply(stage, old/'city', [(60, 61, 10)], walls=True, keep_matching_walls=True)
    assert read(stage/'city/tiles/0_0.rc')['walls'] == [wall]


def test_restore_a_whole_bridge_that_now_has_fewer_slabs(tmp_path):
    stage, old = city(tmp_path/'new', 1000, 1, []), city(tmp_path/'old', 1000, 1, [])
    beside = slab('w2', 30, 10, 5, 6)
    first, last = slab('w1/0', 0, 10, 4, 5), slab('w1/1', 10, 10, 5, 6)
    for folder, decks in ((stage, [slab('w1', 0, 20, 7, 9), beside]), (old, [first, last])):
        (folder/'city/paths.rc').write_bytes(gzip.compress(json.dumps(dict(crossings=decks)).encode()))
    restore_ground.apply(stage, old/'city', [], whole=['w1'])
    assert read(stage/'city/paths.rc')['crossings'] == [beside, first, last]


def test_a_street_meets_the_stop_but_stays_high_over_the_railway(tmp_path):
    stage = city(tmp_path/'new', 1000, 1, [])
    path = stage/'city/paths.rc'
    slab = dict(way='s', source='slab', meshLevels=True, rim=[[1, 11., 0, 1]], flanks=[[[3, 11., 0, 0]]],
                faces=[[6, 'road', [1, 11., 0, 3, 11., 0, 14, 11., 1]]])
    path.write_bytes(gzip.compress(json.dumps(dict(crossings=[slab, dict(way='other')])).encode()))
    restore_ground.apply(stage, stage/'city', [], landing=[(['s'], 0, 0, 10., 2., .1, 'stop')])
    changed, other = read(path)['crossings']
    assert changed['faces'][0][2][1::3] == [10., 10.1, 11.]
    assert changed['rim'][0] == [1, 10., 0, 1] and changed['flanks'][0][0] == [3, 10.1, 0, 0]
    assert other == dict(way='other')


def test_keep_a_fitted_house_on_the_same_footprint_only(tmp_path):
    import pytest
    stage, old = city(tmp_path/'new', 1000, 1, []), city(tmp_path/'old', 1000, 1, [])
    for folder, base in ((old, 10), (stage, 12)):
        path = folder/'city/tiles/0_0.rc'
        tile = read(path)
        tile['buildings'] = [dict(id=name, base=base, rings=[[[[0, 0], [1, 0], [1, 1]]]]) for name in ('a', 'b')]
        path.write_bytes(gzip.compress(json.dumps(tile).encode()))
    restore_ground.apply(stage, old/'city', [], houses=[('0_0', 'a', 'ground below the wall')])
    path = stage/'city/tiles/0_0.rc'
    tile = read(path)
    assert [b['base'] for b in tile['buildings']] == [10, 12]
    tile['buildings'][0]['rings'][0][0][0][0] = -1
    path.write_bytes(gzip.compress(json.dumps(tile).encode()))
    with pytest.raises(ValueError, match='footprint'):
        restore_ground.apply(stage, old/'city', [], houses=[('0_0', 'a', 'ground below the wall')])


def test_restore_missing_bridge_with_its_rail_and_leave_other_decks(tmp_path):
    stage, old = city(tmp_path/'new', 1000, 1, []), city(tmp_path/'old', 1000, 1, [])
    bridge = slab('w3', 10, 12, 4, 5)
    bridge['rim'] = [[10, 4, 0, 1], [22, 5, 0, 1]]
    (old/'city/paths.rc').write_bytes(gzip.compress(json.dumps(dict(crossings=[bridge])).encode()))
    path = stage/'city/paths.rc'
    before = read(path)['crossings']
    for _ in range(2):
        restore_ground.apply(stage, old/'city', [], whole=['w3'])
        assert read(path)['crossings'] == before+[bridge]


def test_finished_ground_keeps_the_checked_parking_and_relists_moved_lamps(tmp_path):
    stage, old = city(tmp_path/'new', 1500, 1, []), city(tmp_path/'old', 1000, 1, [])
    path = stage/'city/tiles/0_0.rc'
    tile = read(path)
    tile['props'] = [['parked_car', 60, 15, 60, 0, 1, 'bay:1'], ['light', 62, 15, 60, 0, 1, 'pole']]
    path.write_bytes(gzip.compress(json.dumps(tile).encode()))
    lamps = stage/'city/lamps.rc'
    lamps.write_bytes(gzip.compress(json.dumps(dict(kinds=[['post', 1]], tiles={})).encode()))
    restore_ground.apply(stage, old/'city', [(60, 60, 12)], finished=True)
    assert [p[2] for p in read(path)['props']] == [10, 10]
    assert read(lamps)['tiles']['0_0'] == [0, 310, 50, 300, 0]
    assert json.loads((stage/'release.json').read_bytes())['files']['lamps.rc'] == hashlib.sha256(lamps.read_bytes()).hexdigest()


def test_restore_mesh_and_cuts_before_and_after_splitting_the_skyline(tmp_path):
    import pytest
    old = city(tmp_path/'old', 1000, 1, [])
    for split in (False, True):
        stage = city(tmp_path/str(split), 1000, 1, [])
        for folder, mesh, cuts in ((old, 'old', [[1]]), (stage, 'new', [[2]])):
            path = folder/'city/tiles/0_0.rc'
            tile = read(path)
            tile['buildings'] = [dict(id='a', rings=[], tri=mesh+'base', cuts=cuts)]
            path.write_bytes(restore_ground.packed(tile))
            rows = [[0, 1, 'wall', [], name, 0, 0, 1, mesh, None, False, cuts] for name in ('a', 'b')]
            horizon = dict(skyline={'0_0': rows}, crowns={'0_0': 'AQI='})
            if split or folder == old:
                (_, _, square), = far_view.skylines(horizon)
                (folder/'city/skyline-0-0.rc').write_bytes(gzip.compress(square))
                horizon = dict(version=2)
            (folder/'city/horizon.rc').write_bytes(restore_ground.packed(horizon))
        houses = [('0_0', 'a', 'ground below the wall')]
        restore_ground.apply(stage, old/'city', [], houses=houses)
        name, result = restore_ground.sky(stage/'city', '0_0')
        assert result['crowns'] == {'0_0': 'AQI='}
        assert [(r[8], r[11]) for r in result['skyline']['0_0']] == [('old', [[1]]), ('new', [[2]])]
        assert read(stage/'city/tiles/0_0.rc')['buildings'][0]['tri'] == 'oldbase'
        assert json.loads((stage/'release.json').read_bytes())['files'][name] == hashlib.sha256(
            (stage/'city'/name).read_bytes()).hexdigest()
        path = old/'city/tiles/0_0.rc'
        tile = read(path)
        tile['buildings'][0]['cuts'] = []
        path.write_bytes(restore_ground.packed(tile))
        with pytest.raises(ValueError, match='Different skyline mesh'):
            restore_ground.apply(stage, old/'city', [], houses=houses)


def test_finished_ground_keeps_a_levelled_peak_but_restores_a_bank(tmp_path):
    stage = city(tmp_path/'new', 840, 1, [])
    old = city(tmp_path/'old', 840, 1, [])
    tile = read(stage/'city/tiles/0_0.rc')
    past = read(old/'city/tiles/0_0.rc')
    h = unpack_heights(past['hPlanes']).astype('<i2')
    h[60, 60] = 891
    h[64, 60:62] = 891
    h[57, 60] = 850
    h[60, 65] = 891
    h[60, 66] = 800
    current = unpack_heights(tile['hPlanes']).copy()
    current[60, 66] = 800
    tile['hPlanes'] = fold(current)
    past['hPlanes'] = fold(h)
    restore_ground.restored(tile, past, [(60, 60, 12)], finished=True)
    result = unpack_heights(tile['hPlanes'])
    assert result[60, 60] == 840
    assert list(result[64, 60:62]) == [891, 891]
    assert result[57, 60] == 850
    assert result[60, 65] == 891


def test_restored_ground_is_refitted_before_the_edge_check(tmp_path, monkeypatch):
    from scripts import ramp_ground
    from compiler.regional_ground import move

    stage, old = tmp_path/'stage', tmp_path/'old'
    city(stage, 300, 1, [])
    city(old, 500, 1, [])

    def profiles(folder, cells, places, keep, doors):
        assert cells == {(0, 0)}
        tile = read(folder/'tiles/0_0.rc')
        h = unpack_heights(tile['hPlanes']).copy()
        assert h[60, 60] == 500
        h[60, 60] = 450
        move(tile, h)
        return {'tiles/0_0.rc': tile}

    def check(i, k, new, past, after, places):
        assert (new[60, 60], past[60, 60], after[60, 60]) == (300, 500, 450)
        return [(1, 60, 60)]

    monkeypatch.setattr(ramp_ground, 'refit', profiles)
    monkeypatch.setattr(restore_ground, 'rough', check)
    found = []
    restore_ground.apply(stage, old/'city', [(60, 60, 12)], profiles=True, found=found)
    assert found == [(1, 60, 60)]


def test_region_build_restores_around_the_last_steps_with_the_same_doors(tmp_path, monkeypatch):
    from scripts import stage_region

    city(tmp_path, 300, 1, [])
    (tmp_path/'city/traffic.rc').write_bytes(b'')
    doors = [[60, 58, 10]]
    order = []

    def restore(output, source, when):
        assert source == tmp_path/'old'
        assert json.loads((output/'before/doors.json').read_text()) == doors
        order.append(when)
        return {}, []

    monkeypatch.setattr(restore_ground, 'restore', restore)
    monkeypatch.setattr(stage_region, 'last_steps', lambda *args: order.append('fit'))
    stage_region.finish(tmp_path, ['0_0'], doors, tmp_path/'old')
    assert order == ['before', 'fit', 'after']


def test_banks_require_and_finish_with_the_wall_repairs(monkeypatch, tmp_path):
    import pytest

    stage = city(tmp_path/'new', 1500, 1, [[60, 15, 60]])
    old = city(tmp_path/'released', 1000, 2, [])
    path = stage/'city/tiles/0_0.rc'
    tile = read(path)
    tile['walls'] = [['house', []], ['rw0_0_1', []]]
    tile['props'] = [['light', 62, 15, 60, 0, 1, 'pole']]
    path.write_bytes(restore_ground.packed(tile))
    lamps = stage/'city/lamps.rc'
    lamps.write_bytes(restore_ground.packed(dict(kinds=[], tiles={})))
    source = old/'city/tiles/0_0.rc'
    fixed = read(source)
    fixed['walls'] = [['old-house', []], ['rw0_0_2', []]]
    fixed['retaining'] = [[0, [10, 0, 0, 3, 10, 60, 0, 3]]]
    source.write_bytes(restore_ground.packed(fixed))
    plan = tmp_path/'places.json'
    digest = hashlib.sha256(json.dumps(restore_ground.wall_ground(tile), separators=(',', ':')).encode()).hexdigest()
    marker = hashlib.sha256((old/'release.json').read_bytes()).hexdigest()
    plan.write_text(json.dumps(dict(banks=dict(at=[]), wall_feet=dict(source=marker, tiles={'0_0': digest}))))
    monkeypatch.setattr(restore_ground, 'PLACES', plan)
    with pytest.raises(ValueError, match='wall feet'):
        restore_ground.restore(stage, old/'city', 'banks')
    with pytest.raises(ValueError, match='released ground'):
        restore_ground.restore(stage, old/'city', 'banks', walls_from=stage/'city')
    with pytest.raises(ValueError, match='changed ground'):
        restore_ground.restore_wall_ground(tile, fixed, 'wrong')
    changed, edges = restore_ground.restore(stage, old/'city', 'banks', walls_from=old/'city')
    assert changed == {'tiles/0_0.rc': 193**2} and not edges
    after = read(path)
    assert restore_ground.wall_ground(after) == restore_ground.wall_ground(fixed)
    assert after['walls'] == [['house', []], ['rw0_0_2', []]]
    assert after['ground'] == tile['ground'] and after['plants'] == [[60, 10, 60]]
    assert read(lamps)['tiles']['0_0'] == [0, 310, 50, 300, 0]
    assert restore_ground.restore_wall_ground(after, fixed, digest) == 0
