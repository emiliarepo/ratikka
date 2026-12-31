"""Fitting a fresh bake around the tiles that keep the published ground."""
from base64 import b64decode, b64encode

import numpy as np

from scripts import stage_region as stage

T = 192


def test_kept_tiles_share_exact_edges_and_the_rest_fades_out():
    z, x = np.mgrid[-T:2*T+1, -T:2*T+1]
    fresh = {(i, k): (500+x+z)[(k+1)*T:(k+2)*T+1, (i+1)*T:(i+2)*T+1] for i in (-1, 0, 1) for k in (-1, 0, 1)}
    kept = {key: grid+40+(np.arange(T+1)+key[0]*T)//4 for key, grid in fresh.items() if key in ((0, 0), (1, 0))}
    out = stage.ease(set(kept), kept.get, fresh.get)
    assert out.keys() == fresh.keys()-kept.keys()
    np.testing.assert_array_equal(out[-1, 0][:, -1], kept[0, 0][:, 0])
    np.testing.assert_array_equal(out[0, 1][0], kept[0, 0][-1])
    np.testing.assert_array_equal(out[-1, -1][:, -1], out[0, -1][:, 0])
    np.testing.assert_array_equal(out[-1, -1][-1], out[-1, 0][0])
    np.testing.assert_array_equal(out[-1, 0][:, :T-stage.FADE], fresh[-1, 0][:, :T-stage.FADE])
    assert np.abs(np.diff(out[-1, 0]-fresh[-1, 0], axis=1)).max() <= 4


def test_open_water_and_missing_tiles_stay_as_baked():
    sea = np.full((T+1, T+1), -160)
    fresh = {(0, 0): np.full((T+1, T+1), 300), (1, 0): sea}
    out = stage.ease({(0, 0)}, lambda k: np.full((T+1, T+1), 350), fresh.get)
    assert out.keys() == {(1, 0)}
    assert np.all(out[1, 0][:, 0] == 350) and np.all(out[1, 0][:, 1:] == -160)


def test_distant_kept_tiles_form_separate_windows():
    assert sorted(map(sorted, stage.clusters({(0, 0), (2, 0), (9, 9)}))) == [[(0, 0), (2, 0)], [(9, 9)]]


def test_far_ground_packs_to_five_centimetres_ahead_of_the_skyline():
    h = np.random.default_rng(4).integers(-160, 9000, (25, 49), dtype='<i2')
    out = stage.coarse(dict(version=1, step=8, h='', ground='', skyline={}), h)
    assert list(out) == ['version', 'step', 'side', 'unit', 'planes', 'ground', 'skyline'] and out['side'] == 49
    bits = np.frombuffer(b64decode(out['planes']), 'u1').reshape(16, -1)
    folded = sum(np.unpackbits(row, count=h.size, bitorder='little').astype('u2') << n for n, row in enumerate(bits))
    grid = ((folded >> 1) ^ -(folded & 1)).astype('i2').reshape(h.shape)
    grid = grid.cumsum(0, dtype='i2').cumsum(1, dtype='i2')*out['unit']
    assert np.abs(grid-h).max() <= 2


def building(name, x, lift=0):
    corners = np.array([[x, 0], [x+10, 0], [x+10, 10], [x, 10]])
    mesh = np.array([[a*100, h+lift, b*100] for a, b in corners for h in (0, 900)], '<i2')
    return dict(id=name, base=lift/100, rings=[[corners.tolist()]], tri=b64encode(mesh.tobytes()).decode())


def test_values_that_barely_changed_and_station_shells_stay_published():
    def tile(ground, *buildings):
        return dict(i=0, k=0, hPlanes=stage.fold(ground), plants=[], props=[], buildings=list(buildings))
    ground = np.full((T+1, T+1), 300)
    moved = ground.copy()
    moved[:50], moved[50:] = 302, 330
    old = tile(ground, building('still', 20), building('far', 40), building('door', 100), building('gone', 150))
    new = tile(moved, building('still', 20, 8), building('far', 40, 20), building('door', 100, 20), building('new', 150))
    kept = stage.familiar(new, old, [(135, 5)])
    assert kept == ['still', 'door']
    assert [b['base'] for b in new['buildings']] == [0, .2, 0, 0]
    out = stage.unpack_heights(new['hPlanes'])
    assert np.all(out[:50] == 300) and np.all(out[50:] == 330)


def test_a_station_door_keeps_its_ground_on_both_sides_of_a_tile_edge():
    door, out = [(T+1, 60)], []
    for i in (0, 1):
        grid = np.full((T+1, T+1), 500)
        tile = dict(i=i, k=0, hPlanes=stage.fold(grid+40), plants=[], props=[], buildings=[])
        stage.familiar(tile, dict(hPlanes=stage.fold(grid), buildings=[]), [], door)
        out.append(stage.unpack_heights(tile['hPlanes']))
    west, east = out
    np.testing.assert_array_equal(west[:, -1], east[:, 0])
    assert np.all(east[58:63, :4] == 500) and np.all(east[:, 12:] == 540) and np.all(west[:, :T-10] == 540)
    assert 500 < east[60, 8] < 540


def test_a_house_the_client_knows_stays_published(monkeypatch):
    monkeypatch.setattr(stage.house_feet, 'named', lambda: {'fitted'})
    old, new = building('fitted', 40), building('fitted', 40, 60)
    assert stage.same_shell(old, new, [])
    assert not stage.same_shell(old | {'id': 'plain'}, new, [])
    assert stage.same_shell(old | {'id': 'plain', 'sompa': {}}, new, [])


def house(name, tilt=0):
    """A house of 20 by 20 m whose west wall leans in by `tilt` centimetres."""
    corners = [(0, 0), (2000, 0), (2000, 2000), (0, 2000)]
    walls = []
    for (a, b), (c, d) in zip(corners, corners[1:]+corners[:1]):
        top = [(x+tilt*(x == 0), 1500, z) for x, z in ((a, b), (c, d))]
        walls += [[(a, 0, b), (c, 0, d), top[1]], [(a, 0, b), top[1], top[0]]]
    return dict(id=name, base=0, mesh=True, rings=[[[[0, 0], [20, 0], [20, 20], [0, 20]]]],
                tri=b64encode(np.array(walls, '<i2').tobytes()).decode())


def test_a_door_nearby_does_not_bring_leaning_walls_back(monkeypatch):
    beside = [(21, 10)]
    assert not stage.same_shell(house('b1', 90), house('b1'), beside)
    # Neither a new lean nor walls that stood before change what is published.
    assert stage.same_shell(house('b1'), house('b1', 90), beside)
    monkeypatch.setattr(stage.house_feet, 'named', lambda: {'b1'})
    monkeypatch.setattr(stage, 'admitted', lambda name, tri: False)
    assert stage.same_shell(house('b1', 90), house('b1'), [])
    monkeypatch.setattr(stage, 'admitted', lambda name, tri: tri == house('b1')['tri'])
    assert not stage.same_shell(house('b1', 90), house('b1'), beside)


def test_a_kept_tile_takes_only_the_houses_that_were_put_upright():
    published = dict(buildings=[house('b1', 90), house('b2'), house('b3', 90)])
    fresh = dict(buildings=[house('b1'), house('b2', 90), house('b4')])
    assert stage.refresh_houses(published, fresh) == {'b1'}
    assert published['buildings'] == [house('b1'), house('b2'), house('b3', 90)]


def test_the_newest_folder_wins_and_the_first_city_has_everything(tmp_path):
    for folder, names in (('coast', ['paths.rc']), ('rail', ['paths.rc', 'tiles.rc']), ('ring', ['paths.rc', 'tiles.rc', 'map.rc'])):
        (tmp_path/folder).mkdir()
        for name in names:
            (tmp_path/folder/name).touch()
    folders = [tmp_path/n for n in ('coast', 'rail', 'ring')]
    assert [stage.newest(n, *folders).parent.name for n in ('paths.rc', 'tiles.rc', 'map.rc')] == ['coast', 'rail', 'ring']


def test_a_tile_where_the_map_has_grown_keeps_its_bake(tmp_path, monkeypatch):
    raw = tmp_path/'raw.rc'
    raw.write_bytes(b'')
    monkeypatch.setattr(stage, 'compact_tile', lambda data: stage.packed_json({'i': -101, 'k': -10}))
    digest, kept = stage.convert((raw, tmp_path/'missing.rc', tmp_path/'out.rc', [], [], None))
    assert kept == [] and stage.v2.sha((tmp_path/'out.rc').read_bytes()) == digest


def test_a_kept_tile_opens_for_a_new_tunnel_mouth():
    def tile(h):
        return dict(i=1, k=0, hPlanes=stage.fold(h.astype('<i2')), plants=[], props=[])
    published, baked = np.full((T+1, T+1), 850), np.full((T+1, T+1), 840)
    baked[60:80, 40:46] = 560
    mouth = [[T+40, 55], [T+45, 55], [T+45, 90], [T+40, 90]]
    kept = tile(published)
    stage.dig(kept, tile(baked), [dict(way='w1-mouth-0', outline=mouth), dict(way='w2', outline=[[T, 0], [T+T, 0], [T, T]])])
    h = stage.unpack_heights(kept['hPlanes'])
    assert (h[60:80, 41:45] == 560).all() and h[70, 60] == 850 and h[20, 20] == 850


def test_a_stage_and_a_trial_run_every_last_step_in_order(monkeypatch, tmp_path):
    done = []

    def step(name, result):
        def run(*args, **kwargs):
            done.append(name)
            return result
        return run
    for name, result in dict(rail_bridge_ends={}, under_decks=[], metro_room=([], [], []), ground_planes=(0, 0), ramp_ground=([], 0), retaining_walls=(0, 0), house_passages=(0, 0), house_feet=(0, 0), slab_things=0,
                             train_room=({}, {}), bridge_rails=0, fences=(0, {})).items():
        monkeypatch.setattr(getattr(stage, name), 'apply', step(name, result))
    monkeypatch.setattr(stage.house_cuts, 'mend', step('house_cuts', {}))
    stage.last_steps(tmp_path, [], [])
    assert done == ['rail_bridge_ends', 'under_decks', 'metro_room', 'ground_planes', 'ramp_ground', 'retaining_walls', 'ramp_ground', 'house_passages', 'house_feet', 'slab_things',
                    'train_room', 'bridge_rails', 'house_cuts', 'fences']


def test_a_bank_that_reaches_the_kept_level_is_not_lowered_twice():
    # The wall beside Itäväylä has moved two metres between surveys. The old tile
    # already ends at street level. The new one drops to the same street just beyond it.
    edge = np.full((T+1, T+1), 1044)
    street = np.full_like(edge, 550)
    street[:, :2] = [1044, 714]
    for sign in (-1, 1):
        fresh = {(0, 0): sign*edge, (1, 0): sign*street}
        out = stage.ease({(0, 0)}, lambda key: np.full_like(edge, sign*548), fresh.get)
        fitted = sign*out[1, 0]
        assert fitted[:, 0].min() == 548
        assert fitted.min() >= 548 and fitted.max() <= 550
        np.testing.assert_array_equal(fitted[:, stage.FADE:], street[:, stage.FADE:])


def test_a_small_change_under_rails_survives_on_both_sides_of_a_tile_edge():
    beds = stage.rail_ground(dict(routes={'1-0': dict(points=[[T+.7, 5., 60.2]])}))
    grid = np.full((T+1, T+1), 500)
    for i in (0, 1):
        tile = dict(i=i, k=0, hPlanes=stage.fold(grid-2), plants=[], props=[], buildings=[])
        stage.familiar(tile, dict(hPlanes=stage.fold(grid), buildings=[]), [], bed=beds[f'{i}_0'])
        h = stage.unpack_heights(tile['hPlanes'])
        assert h[60, T-i*T] == 498 and h[70, T-i*T] == 500


def test_kept_metro_ground_takes_only_the_fresh_parking_and_lamps():
    def tile(cm, props):
        return dict(i=0, k=0, hPlanes=stage.fold(np.full((193, 193), cm, dtype='<i2')), props=props)

    bench = ['bench', 1, 2, 1, 0, 1, 'kept']
    kept = tile(200, [bench, ['parked_car', 6, 2, 7, 0, 1, 'offroute-car:old']])
    fresh = tile(150, [['parked_car', 9, 1.5, 7, 0, 1, 'bay:new'], ['light', 3, 1.5, 4, 0, 1, 'pole']])
    stage.refresh_props(kept, fresh)
    assert kept['props'] == [bench, ['parked_car', 9, 2, 7, 0, 1, 'bay:new'], ['light', 3, 2, 4, 0, 1, 'pole']]


def test_new_banks_go_with_facing_road_decks_in_a_kept_tile():
    def tile(h):
        return dict(i=1, k=0, hPlanes=stage.fold(h.astype('<i2')), plants=[], props=[])

    def deck(x, sign):
        return dict(source='road', axis=[T+x, 70, sign, 0, 12, 9, 9, 0],
                    outline=[[T+x, 65], [T+x+sign*12, 65], [T+x+sign*12, 75], [T+x, 75]])

    low = np.full((T+1, T+1), 750)
    high = np.full_like(low, 897)
    high[62, :] = 550  # A wall separates the approach from the other high ground to its north.
    pair = [deck(40, -1), deck(60, 1)]
    kept = tile(low)
    assert stage.approaches(kept, tile(high), pair)
    out = stage.unpack_heights(kept['hPlanes'])
    assert (out[65:76, 40:61] == 897).all()
    assert (out[:63] == 750).all() and (out[:, 63:] == 750).all()
    assert out[79, 50] == 897  # The cycle path shares the bank.
    assert not stage.approaches(kept, tile(high), pair)
    # A doorway, a crossing on the lower level and a road turning away each keep the old ground.
    assert not stage.approaches(tile(low), tile(high), pair, [[T+50, 77]])
    assert not stage.approaches(tile(low), tile(high), pair, bed=np.array([[45, 70]]))
    assert not stage.approaches(tile(low), tile(high), [pair[0], dict(pair[1], axis=[T+60, 70, 0, 1, 12, 9, 9, 0])])
    high[:, 50] = 550
    assert not stage.approaches(tile(low), tile(high), pair)


def test_preserved_ground_keeps_its_street_lines_but_takes_new_deck_lines():
    ground = [5, 10, 2, 2, 40, 0, [0, 0, 300, 300, 900, 0, 0, 0]]
    bridge = [*ground, [], [], [], [500, 530]]
    kept = dict(streets=[ground, [*bridge[:-1], [400, 440]]])
    fresh = dict(streets=[ground, bridge])
    for _ in range(2):
        stage.refresh_deck_lines(kept, fresh)
        assert kept['streets'] == [ground, bridge]
    stage.refresh_deck_lines(kept, {})
    assert kept['streets'] == [ground]
