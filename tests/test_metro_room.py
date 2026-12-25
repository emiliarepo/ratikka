"""The open Metro keeps its own ground, and its bridges lie under its rails."""
from base64 import b64decode
import gzip
import json

import numpy as np
import pytest
import shapely as sh
from scipy.spatial import cKDTree

from compiler.crossings import grade
from compiler.layout import PAVE, SOIL
from compiler.objects import encode
from scripts.city_release_v3 import marker
from scripts.compact_tiles import fold, unpack_heights
from scripts.metro_room import BED, BESIDE, DECK, HALL, T, apart, apply, aside, cut, kept, under
from scripts.train_room import ROOM, WIRES, fitted


def line(y=2., a=0, b=100, z=96.):
    s = np.arange(a, b+.1, .5)
    return np.column_stack((s, np.full(len(s), y), np.full(len(s), z)))


def opened(height, rail, roof=None, **more):
    roofed = cKDTree(roof[:, ::2] if roof is not None else np.zeros((0, 2)))
    return cut(0, 0, np.full((T+1, T+1), height, '<i2'), rail, cKDTree(rail[:, ::2]), roofed, **more)


def test_ground_over_a_track_opens_with_a_bank_beside_it():
    h = opened(450, line())
    assert h[96, 50] == h[98, 50] == round((2-BED)*100)
    assert h[96, 50] < h[99, 50] < h[101, 50] < 450 == h[104, 50]


def test_ground_below_the_ballast_stays_and_water_too():
    assert (opened(160, line()) == 160).all()
    assert (opened(-160, line(-3.)) == -160).all()


def test_a_bridge_high_above_stays_and_so_does_the_hill_over_a_tunnel():
    assert (opened(900, line()) == 900).all()
    h = opened(500, line(b=50), line(a=50))
    assert h[96, 49] == 165 and (h[:, 51:] == 500).all()


def test_a_shared_edge_can_keep_its_height():
    held = np.zeros((T+1, T+1), bool)
    held[:, 0] = True
    h = opened(450, line(), held=held)
    assert (h[:, 0] == 450).all() and h[96, 1] == 165


def test_a_street_beside_the_track_keeps_its_ground():
    paved = kept(0, 0, sh.STRtree([sh.LineString([(0, 101), (100, 101)])]), np.array([1.5]), sh.STRtree([]))
    h = opened(450, line(), paved=paved)
    assert h[98, 50] == 165 and (h[99:, 50] == 450).all() and h[93, 50] < 450


def deck(y, rise=1., members=('w1', 'w2')):
    ring = [[20, 90], [70, 90], [70, 102], [20, 102]]
    axis = [20., 96., 1., 0., 50., y, y, rise]
    up = lambda x, z: float(grade(np.array(axis), np.array([[x, z]]))[0])
    return dict(way='w9', source='outline', axis=axis, outline=ring, members=list(members), rim=[[x, up(x, z), z, 1] for x, z in ring],
                faces=[[13, 'w1', [v for x, z in ring[:3] for v in (x, up(x, z), z)]]])


def test_a_metro_bridge_goes_under_its_rails():
    new = under(deck(2.), line())
    axis = np.array(new['axis'])
    assert grade(axis, line()[50:140, ::2]) == pytest.approx(2-DECK)
    assert new['faces'][0][2][1::3] == pytest.approx([2-DECK]*3) and new['rim'][0][1] == pytest.approx(2-DECK)
    assert under(new, line()) is None and under(deck(8.), line()) is None


def test_a_lamp_on_the_track_moves_beside_it():
    rail, lamp = line(), lambda z, y=2.: ['light', 50., y, z, 0., 1., 'n1']
    lamps = [lamp(96.7), lamp(99.), lamp(96.7, 8.), ['seat', 50., 2., 96., 0., 1., 'n2']]
    assert aside(lamps, rail, cKDTree(rail[:, ::2])) == 1
    assert [p[3] for p in lamps] == [96+BESIDE, 99., 96.7, 96.]


def test_a_guard_rail_loses_only_the_pieces_on_the_track():
    rail = line()
    tree, ground = cKDTree(rail[:, ::2]), np.full((T+1, T+1), 2.)
    row = [0, 75, [5000, 8000, 0, 1000, 0, 1000, 0, 1000]]
    assert apart(0, 0, ground, [row], tree, rail) == [[0, 75, [5000, 8000, 0, 1000]], [0, 75, [5000, 10000, 0, 1000]]]
    assert apart(0, 0, ground+4, [row], tree, rail) == [row]


def house():
    from base64 import b64encode
    # One wall across the track, in centimetres from the middle of the tile.
    wall = [[-4600, y, z] for y, z in ((200, -1000), (200, 1000), (900, 1000), (200, -1000), (900, 1000), (900, -1000))]
    return dict(id='b1', mesh=False, base=2., top=9., rings=[[[[50, 86], [70, 86], [70, 106], [50, 106]]]],
                tri=b64encode(np.array(wall, '<i2').tobytes()).decode())


def test_a_stage_changes_only_where_the_metro_runs(tmp_path):
    city = tmp_path/'city'
    (city/'tiles').mkdir(parents=True)
    (city/'trunk').mkdir()
    put = lambda name, data: (city/name).write_bytes(gzip.compress(json.dumps(data).encode()))
    rows = [[float(s), *p] for s, p in zip(np.arange(0, 100.1, .5), line().tolist())]
    put('trunk/metro.rc', dict(directions=[dict(points=rows, corridorSections=[dict(kind='open', fromS=0, toS=100, way=1)])]))
    for i in (0, 3):
        put(f'tiles/{i}_0.rc', dict(i=i, k=0, factor=1, ground=encode(np.full(194*194, PAVE, 'u1')), hPlanes=fold(np.full((T+1, T+1), 400, '<i2')), plants=[], props=[], walls=[], buildings=[] if i else [house()]))
    put('paths.rc', dict(crossings=[deck(2., members=['w1']), dict(deck(2.), way='w8', members=['w1', 'w5'])]))
    (tmp_path/'release.json').write_bytes(marker({}))
    source = tmp_path/'features.jsonl'
    source.write_text('')
    far = (city/'tiles/3_0.rc').read_bytes()
    lowered, houses, decks = apply(tmp_path, source=source)
    assert list(lowered) == ['0_0'] and houses == ['b1'] and decks == ['w9'] and (city/'tiles/3_0.rc').read_bytes() == far
    tile = json.loads(gzip.decompress((city/'tiles/0_0.rc').read_bytes()))
    assert tile['buildings'][0]['base'] == 2+HALL
    h = unpack_heights(tile['hPlanes'])
    assert h[96, 50] == 165 and h[96, 50+T//2] == 400
    paint = np.frombuffer(b64decode(tile['ground']), 'u1').reshape(194, 194)
    assert paint[97, 91] == paint[100, 91] == SOIL and paint[120, 91] == paint[97, 150] == PAVE
    assert apply(tmp_path, source=source) == ({}, [], [])


def test_a_bridge_needs_less_room_over_the_metro_than_over_a_railway():
    from tests.test_train_room import slab
    paths = dict(routes={}, crossings=[slab(f'w1/{n}', 20.*n, 5., depth=1.3) for n in range(3)])
    track = [[30., 0., float(z)] for z in range(-40, 41)]
    assert fitted(paths) == ({}, {})
    fresh, moved = fitted(paths, track)
    assert not moved and fresh['w1/1']['depth'] == pytest.approx(5-ROOM+WIRES)


def test_a_repainted_tile_can_still_be_read():
    from compiler.edges import _runs, _unpack, repaint
    ground = np.full((8, 8), PAVE, 'u1')
    ground[:, 5:] = 1
    ao, bevel = np.arange(64, dtype='u1').reshape(8, 8), np.full((8, 8), 9, 'u1')
    tile = dict(ground=encode(ground), edges=encode(np.concatenate([np.full(8, 20, 'u1'), _runs(ao), _runs(bevel)])))
    out = ground.copy()
    out[2:4, 1:3] = SOIL
    repaint(tile, out)
    assert (np.frombuffer(b64decode(tile['ground']), 'u1').reshape(8, 8) == out).all()
    h, v, shade, kerb = _unpack(out, np.frombuffer(b64decode(tile['edges']), 'u1'))
    assert (h[:, 4] == 20).all() and h[2, 0] == h[3, 2] == v[1, 1] == v[3, 2] == 17
    assert (shade == ao).all() and kerb[2, 1] == 0 and kerb[0, 0] == 9


def test_trunk_bridges_only_fill_gaps_between_existing_decks(tmp_path):
    city = tmp_path/'city'
    (city/'trunk').mkdir(parents=True)
    rows = [[float(x), float(x), 9+x/100, 0.] for x in range(101)]
    sections = [dict(kind='bridge', fromS=x, toS=x+20, way=i+1) for i, x in enumerate((0, 40, 80))]
    sections.insert(1, dict(kind='bridge', fromS=20, toS=40, way=6268482))  # Siilitie entrance deck
    trunk = dict(points=rows, bridge=[0, 20], corridorSections=sections)
    (city/'trunk/metro.rc').write_bytes(gzip.compress(json.dumps(dict(directions=[trunk])).encode()))
    # Branch bridges and the first trunk bridge have their own client meshes.
    (city/'mellunmaki.json').write_text(json.dumps(dict(directions=[dict(points=rows, corridorSections=[
        dict(kind='bridge', fromS=20, toS=40, way=4)])])))
    existing = [deck(9., members=['w2'])]
    (city/'paths.rc').write_bytes(gzip.compress(json.dumps(dict(crossings=existing)).encode()))
    (tmp_path/'release.json').write_bytes(marker({}))
    source = tmp_path/'features.jsonl'
    source.write_text('')
    assert apply(tmp_path, source=source) == ({}, [], ['metro-w3'])
    packed = (city/'paths.rc').read_bytes()
    old, slab = json.loads(gzip.decompress(packed))['crossings']
    assert old == existing[0] and slab['members'] == ['w3']
    assert sh.Polygon(slab['outline']).contains(sh.Point(90., 1.57))
    xyz = np.asarray(slab['faces'][0][2]).reshape(-1, 3)
    np.testing.assert_allclose(xyz[:, 1], 9+xyz[:, 0]/100-DECK, atol=.001)
    assert apply(tmp_path, source=source) == ({}, [], [])
    assert (city/'paths.rc').read_bytes() == packed
