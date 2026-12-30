"""Walls written into a small stage."""
from base64 import b64encode
import gzip
import hashlib
import json

import numpy as np
import pytest
import shapely as sh

from compiler.layout import ASPHALT_WALK, ASPHALT_CYCLE, PAVE, ROAD
from scripts import retaining_walls as rw
from scripts.compact_tiles import fold, unpack_heights


@pytest.fixture
def ways(tmp_path, monkeypatch):
    """Puts the ways on the map, as (id, tags, points)."""
    source = tmp_path/'features.jsonl'
    monkeypatch.setattr(rw.apply, '__defaults__', (*rw.apply.__defaults__[:-1], source))

    def put(*rows):
        source.write_text(''.join(json.dumps([name, tags, [(25497000+x, 6673000-z) for x, z in points]])+'\n'
                                  for name, tags, points in rows))
    put()
    return put


@pytest.fixture
def stage(tmp_path, ways):
    """Two tiles with one four metre drop from north to south across both."""
    city = tmp_path/'city'
    (city/'tiles').mkdir(parents=True)
    h = np.full((193, 193), 1000, '<i2')
    h[:, 101:] = 600
    ground = np.full((194, 194), PAVE, 'u1')
    ground[:, 102:] = ROAD
    files = {}

    def put(name, data):
        data = gzip.compress(json.dumps(data).encode(), mtime=0)
        (city/name).write_bytes(data)
        files[name] = hashlib.sha256(data).hexdigest()
    for k in (0, 1):
        put(f'tiles/0_{k}.rc', dict(i=0, k=k, factor=1, ground=b64encode(ground.tobytes()).decode(), hPlanes=fold(h),
                                    buildings=[], walls=[['w', [[[0, 0], [1, 0], [1, 1]]]]], plants=[], props=[]))
    track = [[-500., 0., float(z), 0, 1] for z in range(3)]
    put('paths.rc', dict(routes={'12-0': dict(points=track), 'P-0b': dict(of='P-0')}, crossings=[]))
    (tmp_path/'release.json').write_text(json.dumps(dict(format=3, files=files)))
    return tmp_path


def tiles(stage):
    return [rw.read(stage/f'city/tiles/0_{k}.rc') for k in (0, 1)]


def test_a_stage_gets_walls_that_meet_at_the_border(stage):
    length, _ = rw.apply(stage, ['0_0', '0_1'], jobs=1)
    assert length == pytest.approx(384, abs=10)
    a, b = tiles(stage)
    for tile in (a, b):
        (kind, points, guard), = tile['retaining']
        p = np.reshape(points, (-1, 4))
        # The far ends lie on the edge of the world.
        p = p[(p[:, 1] > 8) & (p[:, 1] < 376)]
        assert len(p) and kind == 0 and guard == rw.PARAPET
        assert np.abs(p[:, 0]-100.5).max() < .3
        assert p[:, 3] == pytest.approx(10.12, abs=.05) and p[:, 2] == pytest.approx(5.6, abs=.05)
        assert [w[0][:2] for w in tile['walls']] == ['w', 'rw']
    files = json.loads((stage/'release.json').read_bytes())['files']
    assert files['tiles/0_0.rc'] == hashlib.sha256((stage/'city/tiles/0_0.rc').read_bytes()).hexdigest()
    # A second run finds the same walls.
    before = [(stage/f'city/tiles/0_{k}.rc').read_bytes() for k in (0, 1)]
    rw.apply(stage, ['0_0', '0_1'], jobs=1)
    assert before == [(stage/f'city/tiles/0_{k}.rc').read_bytes() for k in (0, 1)]


def test_a_kept_tile_stays_as_it_is(stage):
    before = (stage/'city/tiles/0_1.rc').read_bytes()
    old = unpack_heights(tiles(stage)[0]['hPlanes'])
    rw.apply(stage, ['0_0', '0_1'], jobs=1, keep={(0, 1)})
    assert (stage/'city/tiles/0_1.rc').read_bytes() == before
    tile = tiles(stage)[0]
    ends = np.concatenate([np.reshape(r[1], (-1, 4))[:, 1] for r in tile['retaining']])
    assert 180 < ends.max() < 190
    assert np.array_equal(unpack_heights(tile['hPlanes'])[-1], old[-1])


def test_the_ground_of_a_stair_stays(stage):
    path = stage/'city/tiles/0_0.rc'
    tile = rw.read(path)
    # A stair climbs through a gap in the wall.
    tile['steps'] = [dict(source=['s1', 'w1'], axis=[107., 60., 97., 60., 3., 6., 10., 24.], bed=[])]
    h = unpack_heights(tile['hPlanes']).copy()
    h[58:63, 97:108] = np.linspace(1000, 600, 11)
    tile['hPlanes'] = fold(h)
    path.write_bytes(rw.packed(tile))
    rw.apply(stage, ['0_0'], jobs=1)
    tile = rw.read(path)
    assert np.array_equal(unpack_heights(tile['hPlanes'])[57:64, 95:110], h[57:64, 95:110])
    ends = sorted(z for r in tile['retaining'] for z in np.reshape(r[1], (-1, 4))[[0, -1], 1])
    assert ends[1] < 60 < ends[2] and ends[2]-ends[1] < 14


def test_a_wall_ends_below_the_deck_of_a_bridge(stage):
    deck = dict(outline=[[90, 50], [110, 50], [110, 54], [90, 54]], axis=[90., 52., 1., 0., 20., 10., 10., 0.])
    paths = rw.read(stage/'city/paths.rc')
    (stage/'city/paths.rc').write_bytes(rw.packed(dict(paths, crossings=[deck])))
    rw.apply(stage, ['0_0'], jobs=1)
    points = np.concatenate([np.reshape(r[1], (-1, 4)) for r in tiles(stage)[0]['retaining']])
    top = np.interp([40, 51, 52, 53, 64], *points[np.argsort(points[:, 1])][:, [1, 3]].T)
    assert top[1:4].max() < 10 and top[[0, 4]].min() > 10.05


def test_two_tiles_agree_at_every_shared_point(stage):
    path = stage/'city/tiles/0_0.rc'
    rw.apply(stage, ['0_0', '0_1'], jobs=1)
    want = rw.layers(rw.read(path))
    tile, other = tiles(stage)
    grid = want.copy()
    grid[-1, 8], grid[-1, 100] = (59, 0, 0), grid[-1, 100]+(0, 2, 0)
    tile.update(hPlanes=fold(grid[..., 0].copy()), shift=rw.encode(grid[..., 1]/100, grid[..., 2]/100))
    path.write_bytes(rw.packed(tile))
    changed = rw.seams(stage/'city', ['0_0', '0_1'], 1)
    assert list(changed) == ['0_0']
    fixed = rw.layers(json.loads(gzip.decompress(changed['0_0'])))
    assert np.array_equal(fixed, want) and np.array_equal(fixed[-1], rw.layers(other)[0])
    assert not rw.seams(stage/'city', ['0_0', '0_1'], 1, keep={(0, 0)})


def test_a_wall_opens_for_the_ways_that_go_through_it(stage, ways):
    ways(('w1', dict(highway='steps'), [(90, 50), (112, 50)]), ('w2', dict(highway='steps', bridge='yes'), [(90, 90), (112, 90)]),
         ('w3', dict(highway='footway'), [(101.2, 120), (102, 160)]), ('w4', dict(highway='residential'), [(80, 192), (120, 192)]))
    rw.apply(stage, ['0_0', '0_1'], jobs=1)
    a, b = tiles(stage)
    bodies = sh.union_all([sh.Polygon(rings[0]) for t in (a, b) for name, rings in t['walls'] if name.startswith('rw')])
    assert not bodies.intersects(sh.LineString([(90, 50), (112, 50)]).buffer(.9))
    assert not bodies.intersects(sh.LineString([(80, 192), (120, 192)]).buffer(2))
    # A bridge goes over the wall, which stops nobody up there, and the footway runs along it.
    lines = sh.union_all([sh.LineString(np.reshape(r[1], (-1, 4))[:, :2]) for r in a['retaining']])
    over = sh.LineString([(90, 90), (112, 90)])
    assert lines.intersects(over) and not bodies.intersects(over)
    assert bodies.intersection(sh.box(90, 122, 112, 158)).bounds[1::2] == pytest.approx((122, 158))
    assert np.array_equal(rw.layers(a)[-1], rw.layers(b)[0])


def test_a_wall_stays_away_from_a_station_door(stage):
    before = rw.layers(tiles(stage)[0])
    rw.apply(stage, ['0_0', '0_1'], jobs=1, doors=[(101, 60, 10)])
    a = tiles(stage)[0]
    assert np.array_equal(rw.layers(a)[52:69, 97:106], before[52:69, 97:106])
    assert not any(sh.Polygon(rings[0]).dwithin(sh.Point(101, 60), 8) for name, rings in a['walls'] if name.startswith('rw'))


def test_a_wall_that_keeps_coming_back_is_cut_at_the_way(stage, ways, monkeypatch):
    ways(('w1', dict(highway='steps'), [(90, 50), (112, 50)]))
    monkeypatch.setattr(rw, 'burned', lambda shapes, i, k: np.zeros((rw.SIZE, rw.SIZE), bool))
    rw.apply(stage, ['0_0', '0_1'], jobs=1)
    a = tiles(stage)[0]
    bodies = sh.union_all([sh.Polygon(rings[0]) for name, rings in a['walls'] if name.startswith('rw')])
    stair = sh.LineString([(90, 50), (112, 50)]).buffer(.9)
    assert not bodies.intersects(stair) and bodies.distance(stair) < 1


def bodies(tile):
    return sh.union_all([sh.Polygon(rings[0]) for name, rings in tile['walls'] if name.startswith('rw')])


def test_no_wall_comes_between_a_platform_and_its_track(stage):
    # The drop follows a track of the terminal, whose platform stands on the upper side.
    paths = rw.read(stage/'city/paths.rc')
    paths['rata'] = dict(lines=[dict(points=[[104.6, 6, 0], [104.6, 6, 100]])],
                         islands=[dict(points=[[95., 10, 20], [102.9, 10, 20], [102.9, 10, 80], [95., 10, 80]])])
    (stage/'city/paths.rc').write_bytes(rw.packed(paths))
    rw.apply(stage, ['0_0'], jobs=1)
    tile = tiles(stage)[0]
    assert not bodies(tile).intersects(sh.box(95, 21, 106, 79))
    # Past the end of the track the wall is still there.
    assert bodies(tile).intersects(sh.box(95, 110, 106, 180))


def test_a_mapped_track_without_a_line_keeps_walls_away(stage, ways):
    ways(('w1', dict(railway='rail'), [(101, 40), (101, 90)]), ('w2', dict(railway='rail', tunnel='yes'), [(101, 120), (101, 160)]))
    rw.apply(stage, ['0_0'], jobs=1)
    wall = bodies(tiles(stage)[0])
    assert not wall.intersects(sh.box(95, 42, 106, 88)) and wall.intersects(sh.box(95, 125, 106, 155))


@pytest.mark.parametrize(('metres', 'opens'), [(4, True), (9, False)])
def test_a_wall_too_high_to_climb_stays_closed(stage, ways, metres, opens):
    for k in (0, 1):
        path = stage/f'city/tiles/0_{k}.rc'
        tile = rw.read(path)
        h = unpack_heights(tile['hPlanes']).copy()
        h[:, 101:] = 1000-100*metres
        tile['hPlanes'] = fold(h)
        path.write_bytes(rw.packed(tile))
    ways(('w1', dict(highway='footway'), [(80, 50), (120, 50)]))
    rw.apply(stage, ['0_0', '0_1'], jobs=1)
    assert bodies(tiles(stage)[0]).intersects(sh.LineString([(80, 50), (120, 50)])) != opens


def test_a_path_that_climbs_through_a_wall_keeps_its_slope(stage, ways):
    path = stage/'city/tiles/0_0.rc'
    tile = rw.read(path)
    h = unpack_heights(tile['hPlanes']).copy()
    h[47:54, 90:113] = np.interp(np.arange(90, 113), [92, 95, 99, 102], [1000, 800, 800, 600])
    tile['hPlanes'] = fold(h)
    path.write_bytes(rw.packed(tile))
    ways(('w1', dict(highway='footway'), [(80, 50), (120, 50)]))
    rw.apply(stage, ['0_0'], jobs=1)
    assert np.array_equal(unpack_heights(tiles(stage)[0]['hPlanes'])[50, 90:112], h[50, 90:112])


def test_a_path_to_a_house_keeps_its_ground(stage, ways):
    path = stage/'city/tiles/0_0.rc'
    tile = rw.read(path)
    # The path climbs a metre behind the door.
    h = np.full((193, 193), 900, '<i2')
    h[40:61, 20:41] = np.minimum(900+60*np.arange(21), 1000)
    tile.update(hPlanes=fold(h), buildings=[dict(base=8.9, rings=[[[[20, 40], [40, 40], [40, 60], [20, 60], [20, 40]]]])])
    path.write_bytes(rw.packed(tile))
    ways(('w1', dict(highway='footway'), [(5, 50), (35, 50)]))
    rw.apply(stage, ['0_0'], jobs=1)
    assert np.array_equal(unpack_heights(tiles(stage)[0]['hPlanes'])[50, 6:35], h[50, 6:35])


def test_no_railing_crosses_a_bridge_that_only_the_map_knows(stage, ways):
    ways(('w1', dict(highway='footway', bridge='yes', layer='1'), [(80, 50), (100.4, 50), (130, 50)]),
         ('w2', dict(railway='tram', bridge='yes'), [(80, 90), (130, 90)]),
         ('w3', dict(highway='footway', tunnel='yes', layer='-1'), [(80, 140), (130, 140)]))
    rw.apply(stage, ['0_0'], jobs=1)
    tile = tiles(stage)[0]
    fence = sh.union_all([sh.LineString(np.reshape(r[1], (-1, 4))[:, :2]) for r in tile['retaining'] if len(r) > 2])
    wall = sh.union_all([sh.LineString(np.reshape(r[1], (-1, 4))[:, :2]) for r in tile['retaining']])
    for z in (50, 90):
        across = sh.LineString([(80, z), (130, z)])
        assert wall.intersects(across) and not fence.intersects(across) and not bodies(tile).intersects(across)
    # The railing goes on above a tunnel.
    assert fence.intersects(sh.LineString([(80, 140), (130, 140)]))


def test_no_railing_closes_a_tram_line_that_goes_on_over_a_wall(stage):
    path = stage/'city/paths.rc'
    paths = rw.read(path)
    # The line leaves the terrace on a bridge of its own, and another one runs in the street below.
    paths['routes']['11-0'] = dict(points=[[float(x), 10.3, 60., 1, 0] for x in range(60, 140)])
    paths['routes']['11-1'] = dict(points=[[float(x), 6.3, 130., 1, 0] for x in range(60, 140)])
    path.write_bytes(rw.packed(paths))
    rows = rw.finish(rw.Stage(stage/'city'), 0, 0)[1]
    guarded = [np.reshape(r[1], (-1, 4))[:, 1] for r in rows if len(r) > 2]
    assert not any(z.min() < 60 < z.max() for z in guarded) and any(z.min() < 130 < z.max() for z in guarded)


def test_a_bridge_that_starts_in_front_of_a_wall_takes_its_railing(stage):
    def deck(z, y):
        return dict(outline=[[101.3, z], [125, z], [125, z+8], [101.3, z+8]], axis=[101.3, z+4., 1., 0., 23.7, y, y, 0.])
    path = stage/'city/paths.rc'
    path.write_bytes(rw.packed(dict(rw.read(path), crossings=[deck(50, 10.1), deck(120, 8.5)])))
    rows = rw.finish(rw.Stage(stage/'city'), 0, 0)[1]
    walls = [(np.reshape(r[1], (-1, 4)), len(r) > 2) for r in rows]
    fence = sh.union_all([sh.LineString(p[:, :2]) for p, guard in walls if guard])
    assert fence.intersection(sh.box(90, 51, 110, 57)).is_empty
    # From a wall to a roof well below it is a real drop.
    assert fence.intersection(sh.box(90, 120, 110, 128)).length == pytest.approx(8, abs=.1)
    points = np.concatenate([p for p, _ in walls])
    top = np.interp([40, 52, 54, 56, 70], *points[np.argsort(points[:, 1])][:, [1, 3]].T)
    assert top[1:4].max() < 10 and top[[0, 4]].min() > 10.05


def test_decks_with_a_shape_of_their_own_have_its_height():
    bend = [[0, 5, 0], [4, 5, 0], [0, 6, 4]]
    paths = dict(crossings=[dict(meshLevels=True, faces=[[8, 's1', [v for p in bend for v in p]]])],
                 bridges=[dict(left=1, right=3, points=[[100, 3, 0, 1, 0], [110, 4, 0, 1, 0]])],
                 junatie=dict(road=[[0, 11, -2, 3, 16, 29, 35], [10, 12, -2, 3, 16, 29, 35]]))
    mesh, tram, road = rw.modelled(paths)
    assert rw.grade(np.array(mesh[1]), np.array([[1., 2.], [0., 4.]])) == pytest.approx([5.5, 6])
    # South is on the right of a way that runs east.
    assert tram[0].bounds == (100, -1, 110, 3) and rw.grade(np.array(tram[1]), np.array([[105., 0.]])) == pytest.approx([3.5])
    middle = rw.world([[5., 16.]])
    assert road[0].contains(sh.Point(*middle[0])) and rw.grade(np.array(road[1]), middle) == pytest.approx([11.5])


def test_a_wall_never_runs_up_the_middle_of_a_way():
    # The way turns back on itself, and the wall meets it nearly along its first flight.
    points = [(0, 0), (3, 3), (4, 2), (1, -1)]
    wall = np.array([[-3., -3.6, 5, 7], [6., 6.4, 5, 7]])
    line = sh.LineString(points)
    for stairs in ((), (0,)):
        gap, = rw.Ways([line], [.9], stairs=stairs).through(wall)
        assert gap.contains(line.interpolate(2))


def test_a_street_reaches_its_bridge_on_the_ground(stage, ways):
    # The survey has the end of the bridge a step before the deck.
    ways(('w1', {'highway': 'residential'}, [(60, 60), (100, 60)]))
    deck = dict(way='w9', outline=[[100, 55], [130, 55], [130, 65], [100, 65]], axis=[100., 60., 1., 0., 30., 10.6, 10.6, 0.], faces=[])
    paths = rw.read(stage/'city/paths.rc')
    (stage/'city/paths.rc').write_bytes(rw.packed(dict(paths, crossings=[deck])))
    before = unpack_heights(tiles(stage)[0]['hPlanes'])
    rw.apply(stage, ['0_0'], jobs=1)
    tile = tiles(stage)[0]
    assert np.array_equal(unpack_heights(tile['hPlanes'])[58:63, 90:101], before[58:63, 90:101])
    assert all(sh.LineString(np.reshape(r[1], (-1, 4))[:, :2]).distance(sh.Point(100, 60)) > 2 for r in tile['retaining'])


def test_a_wall_leaves_a_street_its_width(stage, ways):
    # The foot of the slope lies 1.5 m from the middle of the first street and 3 m from that of the second.
    for middle, stands in ((102.5, False), (104, True)):
        ways(('w1', {'highway': 'residential'}, [(middle, -40), (middle, 240)]))
        rw.apply(stage, ['0_0'], jobs=1)
        assert bool(tiles(stage)[0].get('retaining')) == stands


def test_the_entrance_of_a_dug_tunnel_stays_open_between_its_side_walls(tmp_path):
    source = tmp_path/'features.jsonl'
    points = [(25497000+x, 6673000) for x in (0, 60)]
    source.write_text(json.dumps(['w1', dict(highway='primary', tunnel='yes', layer='-1'), points])+'\n')
    ways = rw.Ways.mapped(source)
    across, beside, far = (np.array([[*a, 0, 8], [*b, 0, 8]], float) for a, b in (
        ((3, -9), (3, 9)), ((1, 5), (20, 5)), ((18, -9), (18, 9))))
    # Without a room behind it, the wall closes a tunnel that the city leaves out.
    assert not ways.through(across)
    ways = ways.entered([dict(way='w1-mouth-0'), dict(way='w2-mouth-0'), dict(way='w1/1')])
    gap, = ways.through(across)
    assert gap.contains(sh.Point(3, 3)) and not ways.through(beside) and not ways.through(far)
    # A tunnel that opens to its other end has no wall across it anywhere.
    whole = ways.entered([dict(way='w1-mouth-0'), dict(way='w1-mouth-2')])
    assert whole.through(far) and not whole.through(beside)


def test_a_wall_close_to_a_track_is_found(stage):
    # Three metres and a half from the middle of the track, as beside many cuttings.
    paths = rw.read(stage/'city/paths.rc')
    paths['rata'] = dict(lines=[dict(points=[[104., 6, float(z)] for z in range(0, 193, 4)])])
    (stage/'city/paths.rc').write_bytes(rw.packed(paths))
    length, _ = rw.apply(stage, ['0_0', '0_1'], jobs=1)
    assert length == pytest.approx(384, abs=10)


def test_a_wall_takes_the_earth_that_leans_on_a_path(stage, ways):
    for k in (0, 1):
        path = stage/f'city/tiles/0_{k}.rc'
        tile = rw.read(path)
        h = np.interp(np.arange(193.), [97, 100], [1000, 600])[None]*np.ones((193, 1))
        tile['hPlanes'] = fold(np.rint(h).astype('<i2'))
        path.write_bytes(rw.packed(tile))
    ways(('w1', dict(highway='cycleway', width='3'), [(99.4, 10), (99.4, 180)]))
    rw.apply(stage, ['0_0', '0_1'], jobs=1)
    tile = tiles(stage)[0]
    assert sum(np.hypot(*np.diff(np.reshape(r[1], (-1, 4))[:, :2], axis=0).T).sum() for r in tile['retaining']) > 150
    assert unpack_heights(tile['hPlanes'])[20:170, 100] == pytest.approx(600, abs=5)


def test_only_ground_that_stops_people_is_lost():
    line = sh.LineString([(20, 50), (120, 50)])
    ways = rw.Ways([line], [1.5])
    flat = np.full((rw.SIZE, rw.SIZE), 10.)
    lower, step = flat.copy(), flat.copy()
    lower[:, :] = 9.
    step[:, 70:] = 11.5
    assert not ways.lost(0, 0, flat, lower)
    assert sh.union_all(ways.lost(0, 0, flat, step)).intersects(sh.Point(70-rw.HALO, 50))
    # A wall on ground that people climb opens, one at a cliff stays.
    wall = np.array([[80., 40., 5, 12], [80., 60., 5, 12]])
    bank, cliff = flat.copy(), flat.copy()
    bank[:, 96:98], bank[:, 98:] = 11.2, 12.4
    cliff[:, 97:] = 16.
    assert not ways.lost(0, 0, flat, flat, [wall]) and len(ways.level(0, 0, flat, wall)) == 1
    assert ways.lost(0, 0, bank, bank, [wall]) and not ways.lost(0, 0, cliff, cliff, [wall])


def test_every_field_of_the_ways_can_be_compared(ways, tmp_path):
    """A set or a dict in here has no fixed order, so nothing could tell whether the map beside a wall changed."""
    ways(('w1', dict(highway='steps'), [(90, 50), (112, 50)]), ('w2', dict(highway='footway'), [(90, 70), (112, 70)]),
         ('w3', dict(highway='footway', tunnel='yes'), [(105, 60), (60, 60)]), ('w4', dict(barrier='fence'), [(100, 0), (100, 90)]))
    found = rw.Ways.mapped(tmp_path/'features.jsonl').entered([dict(way='w3-mouth-0')])
    assert found.stairs.tolist() == [True, False] and len(found.mouths) == len(found.tunnels) == 1
    assert all(len(getattr(found, name)) == len(getattr(found, tree)) for tree, names in found.EACH.items() for name in names)
    assert {type(value) for value in vars(found).values()} <= {list, np.ndarray, np.float64, sh.STRtree}


def test_no_row_of_teeth_stays_beside_a_wall(stage):
    path = stage/'city/tiles/0_0.rc'
    tile = rw.read(path)
    h = unpack_heights(tile['hPlanes']).copy()
    for n in range(4):
        h[60+n, 107-n] = 1000
    tile['hPlanes'] = fold(h)
    path.write_bytes(rw.packed(tile))
    rw.apply(stage, ['0_0'], jobs=1)
    ground = unpack_heights(tiles(stage)[0]['hPlanes'])
    assert (ground[:, 102:] == 600).all() and (ground[:, :100] == 1000).all()


def test_a_stair_with_a_flight_of_its_own_opens_no_wall():
    stair, path = sh.LineString([(0, 10), (0, -10)]), sh.LineString([(20, 10), (20, -10)])
    ways = rw.Ways([stair, path], [1.1, 1.1], stairs=[0], tunnels={'w9': (sh.LineString([(40, 0), (60, 0)]), 2.)})
    wall = np.array([[x, 0., 5., 8.] for x in range(-10, 31)])
    flight = dict(way='stair-w1', source='stair', outline=[[-1.1, 9], [1.1, 9], [1.1, -10], [-1.1, -10]])
    assert len(ways.entered([]).through(wall)) == 2
    # A flight laid on a bank still needs the wall and the ground opened for its steps.
    assert len(ways.entered([dict(flight, onBank=True)]).through(wall)) == 2
    found = ways.entered([flight])
    assert [round(g.centroid.x, 3) for g in found.through(wall)] == [20]
    assert len(found.open.geometries) == len(found.wide) == len(found.modelled) == 2 and not found.stairs.any()
    # A flight for something else changes nothing.
    assert len(ways.entered([{**flight, 'source': 'road'}]).through(wall)) == 2


def test_only_a_bridge_needs_level_ground_at_its_end(stage):
    """The foot of a stair is on the ground already, and once took the wall beside it away."""
    path, was = stage/'city/paths.rc', rw.read(stage/'city/paths.rc')
    way = rw.Ways([sh.LineString([(60, 52), (90, 52)])], [1.])

    def ends(source):
        flat = [90, 10, 51, 99, 10, 53, 99, 10, 51, 90, 10, 51, 90, 10, 53, 99, 10, 53]
        deck = dict(way='d', source=source, meshLevels=True, axis=[90., 52., 1., 0., 9., 10., 10., 0.],
                    outline=[[90, 51], [99, 51], [99, 53], [90, 53]], faces=[[6, 'd', flat]])
        path.write_bytes(rw.packed(dict(was, crossings=[deck])))
        found = rw.Stage(stage/'city', ways=way)
        assert len(found.decks.geometries) == 2
        return len(found.landings.geometries)
    assert ends('road') == 1 and ends('stair') == 0


@pytest.mark.parametrize('factor', (1, 3))
@pytest.mark.parametrize('finish', (PAVE, ASPHALT_WALK, ASPHALT_CYCLE))
def test_paving_stops_at_a_bank_but_follows_a_ramp_and_stair(stage, ways, factor, finish):
    from base64 import b64decode
    from compiler.layout import CONCRETE, GRASS

    ways(('w1', {'highway': 'footway', 'incline': 'up'}, [(20, 40), (60, 40)]),
         ('w2', {'barrier': 'retaining_wall'}, [(35, 100), (35, 120)]))
    path = stage/'city/tiles/0_0.rc'
    tile = rw.read(path)
    tile['steps'] = [dict(axis=[25., 70., 45., 70., 3., 6., 10., 24.])]
    x = np.arange(193)
    h = np.broadcast_to(3000 - 5*x - 40*np.clip(x-30, 0, 10), (193, 193))
    n = 192*factor+2
    paint = np.full((n, n), finish, 'u1')
    paint[130*factor:] = CONCRETE
    paint[150*factor:] = ROAD
    tile.update(hPlanes=fold(h), factor=factor, ground=b64encode(paint).decode())
    path.write_bytes(rw.packed(tile))
    rw.apply(stage, ['0_0'], jobs=1)
    result = rw.read(path)
    ground = np.frombuffer(b64decode(result['ground']), 'u1').reshape(n, n)[1:-1:factor, 1:-1:factor]
    assert ground[20, 35] == ground[140, 35] == GRASS
    assert ground[20, 20] == ground[40, 35] == ground[70, 35] == ground[110, 35] == finish
    assert ground[160, 35] == ROAD


@pytest.mark.parametrize('factor', (1, 3))
def test_grass_needs_twelve_square_metres_unless_the_bank_continues_over_the_edge(factor):
    from compiler.layout import GRASS

    n = 192*factor+2
    paint = np.full((n, n), ROAD, 'u1')
    for start, width in [(0, 2), (25, 3), (40, 4)]:
        paint[10*factor+1:13*factor+1, start*factor+1:(start+width)*factor+1] = PAVE
    tile = dict(i=0, k=0, factor=factor, ground=b64encode(paint).decode())
    heights = np.broadcast_to(np.arange(197, dtype=float), (197, 197))
    ground = rw.bank_cover(tile, heights, rw.Ways([], []), [], rw.EASY)
    assert ground[11*factor+1, 26*factor+1] == PAVE
    assert ground[11*factor+1, 41*factor+1] == ground[11*factor+1, 1] == GRASS


def test_grass_follows_a_diagonal_slope_inside_a_metre_square():
    from compiler.layout import GRASS

    z, x = np.indices((197, 197))
    heights = 10 + .5*np.maximum(x+z-104, 0)
    paint = np.full((578, 578), PAVE, 'u1')
    tile = dict(i=0, k=0, factor=3, ground=b64encode(paint).decode())
    ground = rw.bank_cover(tile, heights, rw.Ways(), [], rw.EASY)
    edge = (ground[145:157] == GRASS).argmax(axis=1)
    assert np.all(np.diff(edge) == -1)


def test_a_kept_station_tile_can_grow_grass_without_moving_its_floor(stage):
    from base64 import b64decode
    from compiler.layout import GRASS

    path = stage/'city/tiles/0_0.rc'
    tile = rw.read(path)
    tile['hPlanes'] = fold(np.tile(1000 - 70*np.clip(np.arange(193)-35, 0, 8), (193, 1)))
    path.write_bytes(rw.packed(tile))
    rw.apply(stage, ['0_0'], jobs=1, keep={(0, 0)})
    result = rw.read(path)
    ground = np.frombuffer(b64decode(result.pop('ground')), 'u1').reshape(194, 194)
    assert ground[40, 40] == GRASS and ground[40, 30] == PAVE
    tile.pop('ground')
    assert result == tile


def test_a_mapped_wall_alone_does_not_hold_paving_on_a_cliff():
    from compiler.layout import GRASS

    paint = np.full((194, 194), PAVE, 'u1')
    tile = dict(i=0, k=0, factor=1, ground=b64encode(paint).decode())
    h = np.tile(20-np.clip(np.arange(197)-30, 0, 8), (197, 1))
    ways = rw.Ways([sh.LineString([(10, 55), (70, 55)])], [1.5], [sh.LineString([(33, 10), (33, 80)])])
    drawn = [[0, [33, 60, 12, 20, 33, 80, 12, 20]]]
    out = rw.bank_cover(tile, h, ways, drawn, rw.EASY)
    assert out[40, 33] == GRASS and out[55, 33] == out[70, 33] == PAVE


def test_a_path_along_a_mapped_wall_keeps_its_level_and_the_wall():
    from types import SimpleNamespace
    z, x = np.mgrid[:rw.SIZE, :rw.SIZE].astype(float)-rw.HALO
    h = 7+np.clip((x-70-.2*(z-12)+1)*1.25+2.5, 0, 5)
    wall = sh.LineString([(70, 12), (102.6, 175)])
    path = sh.affinity.translate(wall, xoff=-1.4)
    ways = rw.Ways([path], [1.05], walls=[wall])
    stage = SimpleNamespace(ways=ways, landings=sh.STRtree([]),
                            window=lambda i, k: (h, np.full(x.shape, PAVE), np.ones(x.shape, bool)))
    _, _, (rows, dx, dz, ground) = rw.opened(stage, 0, 0)
    lines = [q-np.array([rw.HALO, rw.HALO, 0, 0]) for q in rows]
    assert not ways.lost(0, 0, h, ground, lines)
    assert any(sh.LineString(q[:, :2]).intersection(wall.buffer(.1)).length > 160 for q in lines)
    # The walking surface meets the wall on the diagonal, including beside the path.
    distance = x-70-.2*(z-12)
    beside = (z > 20) & (z < 160) & (abs(distance) < .95)
    assert np.max(abs(distance+dx-.2*dz)[beside]) < .08


def test_siniviiva_opens_at_the_last_centimetres_of_the_approach():
    # w5231855 misses the wall by 2 cm where w5231865 enters its tunnel.
    end = (-783.838, -3602.652)
    approach = sh.LineString([(-785.05, -3607), end])
    tunnel = sh.LineString([end, (-775.486, -3570.344)])
    ways = rw.Ways([approach], [.95], tunnels={'w5231865': (tunnel, .95)})
    wall = np.array([[-782.04, -3603.05, 21.52, 23.78], [-783.51, -3602.72, 21.35, 23.25],
                     [-784.47, -3602.45, 21.4, 23.12], [-786.85, -3601.71, 21.94, 23.88]])
    pieces = rw.parted(wall, ways.openings(wall))
    assert pieces and all(rw.outline(piece[:, :2]).distance(sh.Point(end)) > .95 for piece in pieces)
    # A wall along the bank and another over the buried stretch both stay.
    assert not ways.openings(np.array([[-787, -3603, 21, 24], [-786, -3599, 21, 24]]))
    assert not ways.openings(np.array([[-786, -3585, 23, 26], [-775, -3585, 23, 26]]))


def test_a_path_to_a_tunnel_keeps_the_ground_at_the_end_of_the_way(stage, ways):
    ways(('w1', dict(highway='footway', layer='1'), [(82, 50), (100.85, 50)]),
         ('w2', dict(highway='footway', layer='-1', tunnel='yes'), [(100.85, 50), (120, 50)]))
    before = rw.layers(tiles(stage)[0])
    rw.apply(stage, ['0_0'], jobs=1)
    tile = tiles(stage)[0]
    assert np.array_equal(rw.layers(tile)[50, 82:111], before[50, 82:111])
    assert bodies(tile).distance(sh.Point(100.85, 50)) >= .95
    assert bodies(tile).intersects(sh.LineString([(85, 70), (115, 70)]))


def test_mapped_faces_do_not_pull_a_diagonal_stair_into_the_bank(stage, ways):
    ways(('w1', {'highway': 'steps', 'width': '2'}, [(95, 55), (105, 65)]),
         ('w2', {'barrier': 'retaining_wall'}, [(90, 52), (110, 72)]),
         ('w3', {'barrier': 'retaining_wall'}, [(90, 48), (110, 68)]))
    path = stage/'city/tiles/0_0.rc'
    tile = rw.read(path)
    z, x = np.indices((193, 193))
    h = np.where(z-x > -39, 1000, 600)
    tile['hPlanes'] = fold(h.astype('<i2'))
    path.write_bytes(rw.packed(tile))
    rw.apply(stage, ['0_0'], jobs=1)
    result = rw.read(path)
    assert result['retaining']
    assert not rw.layers(result)[(abs(z-x+40) <= 1) & (x >= 95) & (x <= 105), 1:].any()


def test_a_level_stair_landing_only_replaces_the_path_it_carries():
    landing = sh.LineString([(0, 0), (4, 0)])
    street = sh.LineString([(4, -10), (4, 10)])
    ways = rw.Ways([landing, street], [1., 2.])
    slab = dict(way='stair-w1', source='stair', outline=[[-1, -1], [4, -1], [4, 1], [-1, 1]])
    assert list(ways.entered([slab]).tree.geometries) == [street]
    assert list(ways.entered([dict(slab, meshLevels=True)]).tree.geometries) == [landing, street]


def test_paving_under_a_rail_crossing_preserves_only_the_mapped_path(stage):
    city = stage/'city'
    tile = tiles(stage)[0]
    h = unpack_heights(tile['hPlanes']).copy()
    h[40:100, 54:57] = h[40:100, 64:67] = 1600
    tile['hPlanes'] = fold(h)
    (city/'tiles/0_0.rc').write_bytes(rw.packed(tile))
    paths = rw.read(city/'paths.rc')
    paths['rata'] = dict(lines=[dict(points=[[48, 10, 0], [48, 10, 150]])])
    paths['crossings'] = [dict(way='w1', source='road', axis=[30, 70, 1, 0, 60, 19, 19, 0],
                               outline=[[30, 55], [90, 55], [90, 85], [30, 85]])]
    (city/'paths.rc').write_bytes(rw.packed(paths))
    ways = rw.Ways([sh.LineString([(65, 40), (65, 99)])], [1.6])
    ground = rw.Stage(city, ways=ways).window(0, 0)[0][rw.HALO:-rw.HALO, rw.HALO:-rw.HALO]
    assert ground[70, 55] == 10
    assert ground[70, 65] == ground[45, 55] == 16


def test_a_station_cut_leaves_no_point_of_earth_sticking_out_over_the_track(stage):
    city = stage/'city'
    tile = tiles(stage)[0]
    h = unpack_heights(tile['hPlanes']).copy()
    # The upper terrace meets the station at an angle. Clearing ground from
    # inside its wall takes the last support from the point at (50, 50).
    h[40:51, 50:61] = 1500
    h[40:50, 49] = 1500
    h[51:53, 51:61] = 1500
    tile['hPlanes'] = fold(h)
    tile['buildings'] = [dict(base=10, rings=[[[[46.1, 40], [65, 40], [65, 58], [55.1, 58]]]])]
    (city/'tiles/0_0.rc').write_bytes(rw.packed(tile))
    track = sh.LineString([(10, 52), (90, 52)])

    def bank(rails, **kwargs):
        scene = rw.Stage(city, railway=(rails, [], []), **kwargs)
        return scene.window(0, 0)[0][rw.HALO:-rw.HALO, rw.HALO:-rw.HALO]

    assert bank([])[50, 50] == 15
    assert bank([track])[50, 50] == 10
    assert bank([track], doors=[(50, 50, 1)])[50, 50] == 15


def test_only_the_low_verge_below_the_railway_gets_a_slope(stage):
    city = stage/'city'
    tile = tiles(stage)[0]
    h = unpack_heights(tile['hPlanes']).copy()
    h[40:70, 50:55] = 1200
    h[40:70, 60:65] = 1500
    tile['hPlanes'] = fold(h)
    (city/'tiles/0_0.rc').write_bytes(rw.packed(tile))
    paths = rw.read(city/'paths.rc')
    span = dict(id='w1', points=[[40, 18, 50], [70, 18, 50], [70, 18, 62], [40, 18, 62]])
    paths['rata'] = dict(spans=[span])
    (city/'paths.rc').write_bytes(rw.packed(paths))
    ways = rw.Ways([sh.LineString([(x, 40), (x, 70)]) for x in (52, 62)], [2.4, 2.4])
    ground = rw.Stage(city, ways=ways).window(0, 0)[0][rw.HALO:-rw.HALO, rw.HALO:-rw.HALO]
    assert 12 == ground[56, 54] > ground[56, 55] > ground[56, 56] > 10
    assert ground[56, 59] == ground[46, 55] == 10
    assert ground[56, 60] == 15


def test_trimming_a_rail_cut_leaves_the_road_up_to_its_bridge(stage):
    city = stage/'city'
    tile = tiles(stage)[0]
    h = unpack_heights(tile['hPlanes']).copy()
    h[40:71, 54:57] = h[40:71, 59:62] = h[40:71, 64:67] = 1600
    tile['ground'] = b64encode(np.full((194, 194), rw.GRASS, 'u1').tobytes()).decode()
    tile['hPlanes'] = fold(h)
    (city/'tiles/0_0.rc').write_bytes(rw.packed(tile))
    paths = rw.read(city/'paths.rc')
    paths['rata'] = dict(lines=[dict(points=[[0, 10, 76], [150, 10, 76]])])
    paths['crossings'] = [dict(way='d', outline=[[50, 70], [60, 70], [60, 90], [50, 90]],
                               axis=[55., 70., 0., 1., 20., 16., 16., 0.], faces=[])]
    (city/'paths.rc').write_bytes(rw.packed(paths))
    approach = sh.LineString([(55, 40), (55, 70)])
    beside = sh.LineString([(58, 68), (92, 68)])
    ways = rw.Ways([approach, beside], [3., 2.])
    ground = rw.Stage(city, ways=ways).window(0, 0)[0][rw.HALO:-rw.HALO, rw.HALO:-rw.HALO]
    assert ground[67:71, 55] == pytest.approx(16)
    assert ground[68, 60] == 10  # The street beside the approach keeps no fin.
    assert ground[70, 65] == 10


def test_a_footway_keeps_its_last_step_onto_a_railway_span(stage):
    city = stage/'city'
    tile = tiles(stage)[0]
    h = unpack_heights(tile['hPlanes']).copy()
    h[40:71, 54:57] = h[40:71, 64:67] = 1600
    tile['hPlanes'] = fold(h)
    (city/'tiles/0_0.rc').write_bytes(rw.packed(tile))
    paths = rw.read(city/'paths.rc')
    span = dict(id='w1', points=[[50, 16, 69], [70, 16, 69], [70, 16, 85], [50, 16, 85]])
    paths['rata'] = dict(lines=[dict(points=[[48, 16, 0], [48, 16, 150]])], spans=[span])
    paths['crossings'] = [dict(way='w2', source='road', axis=[30, 70, 1, 0, 60, 23, 23, 0],
                               outline=[[30, 55], [90, 55], [90, 85], [30, 85]])]
    (city/'paths.rc').write_bytes(rw.packed(paths))
    ways = rw.Ways([sh.LineString([(x, 40), (x, 69.8)]) for x in (55, 65)], [1., 1.])
    bridges = rw.Ways([sh.LineString([(65, 69.8), (65, 84)])], [1.])
    ground = rw.Stage(city, ways=ways, bridges=bridges).window(0, 0)[0][rw.HALO:-rw.HALO, rw.HALO:-rw.HALO]
    assert ground[70, 65] == 16
    assert ground[70, 55] == ground[71, 65] == 10


def test_a_folded_deck_outline_still_covers_both_sides_of_the_crossing(stage):
    city = stage/'city'
    paths = rw.read(city/'paths.rc')
    paths['rata'] = dict(lines=[dict(points=[[48, 10, 0], [48, 10, 150]])])
    paths['crossings'] = [dict(way='w1', source='road', axis=[30, 70, 1, 0, 60, 19, 19, 0],
                               outline=[[30, 55], [90, 85], [90, 55], [30, 85]])]
    (city/'paths.rc').write_bytes(rw.packed(paths))
    tile = tiles(stage)[0]
    h = unpack_heights(tile['hPlanes']).copy()
    h[40:100, 50:53] = h[40:100, 68:71] = 1600
    tile['hPlanes'] = fold(h)
    (city/'tiles/0_0.rc').write_bytes(rw.packed(tile))
    ground = rw.Stage(city).window(0, 0)[0][rw.HALO:-rw.HALO, rw.HALO:-rw.HALO]
    assert ground[70, 51] == ground[70, 69] == 10


def test_a_level_way_at_the_foot_of_a_wall_loses_the_hump_but_keeps_its_ends():
    line = sh.LineString([(10, 20), (40, 20)])
    ways = rw.Ways([line], [1.75])
    survey = np.full((rw.SIZE, rw.SIZE), 2.6)
    fitted = survey.copy()
    row = rw.HALO+20
    # The upper bank crosses the middle for two metres. The same drop at
    # the end has no lower way beyond it to say where the ground belongs.
    survey[row, rw.HALO+20:rw.HALO+22] = 9.1
    survey[row, rw.HALO+39:rw.HALO+41] = 9.1
    mask = ways.protected(0, 0)
    ways.clear_humps(0, 0, survey, fitted, mask)
    assert not mask[row, rw.HALO+20:rw.HALO+22].any()
    assert mask[row, rw.HALO+39:rw.HALO+41].all()
    # A cut which itself leaves a step is no improvement.
    fitted[row, rw.HALO+20] -= 1
    mask = ways.protected(0, 0)
    ways.clear_humps(0, 0, survey, fitted, mask)
    assert mask[row, rw.HALO+20:rw.HALO+22].all()


@pytest.mark.parametrize('entrance', ['stairs', 'tunnel'])
def test_a_lower_way_never_cuts_a_stair_or_tunnel_mouth(entrance):
    line = sh.LineString([(10, 20), (40, 20)])
    across = sh.LineString([(20, 20), (20, 40)])
    ways = (rw.Ways([line, across], [.95, 1.05], stairs=[1]) if entrance == 'stairs' else
            rw.Ways([line], [.95], tunnels={'w2': (across, 1.)}))
    survey = np.ones((rw.SIZE, rw.SIZE))
    fitted = survey.copy()
    survey[rw.HALO+20, rw.HALO+20] = 2.6
    mask = ways.protected(0, 0)
    ways.clear_humps(0, 0, survey, fitted, mask)
    assert mask[rw.HALO+20, rw.HALO+20]
    assert np.array_equal(ways.keep_surface(0, 0, survey, fitted, mask), survey)


def test_a_level_path_does_not_restore_an_isolated_tip_of_the_bank_at_its_edge():
    line = sh.LineString([(10, 20), (40, 20)])
    ways = rw.Ways([line], [1.75])
    fitted = np.full((rw.SIZE, rw.SIZE), 14.42)
    survey = fitted.copy()
    row, col = rw.HALO+21, rw.HALO+20
    # The centre line stays level. One metre to its side, a corner of
    # the original bank falls inside the path after the rest was cut.
    survey[row:row+4, col] = 17.28
    mask = ways.protected(0, 0)
    ways.clear_humps(0, 0, survey, fitted, mask)
    joined = ways.keep_surface(0, 0, survey, fitted, mask)
    assert joined[row, col] == fitted[row, col]
    # A supported ledge is part of the bank.
    fitted[row+1, col:col+2] = 17.28
    survey[row:row+2, col:col+2] = 17.28
    mask = ways.protected(0, 0)
    ways.clear_humps(0, 0, survey, fitted, mask)
    joined = ways.keep_surface(0, 0, survey, fitted, mask)
    assert np.array_equal(joined[row, col:col+2], survey[row, col:col+2])


def test_a_narrow_way_across_a_cut_keeps_its_own_height():
    ways = rw.Ways([sh.LineString([(10, 20), (40, 20)])], [.95])
    fitted = np.full((rw.SIZE, rw.SIZE), 14.42)
    survey = fitted.copy()
    survey[rw.HALO+20, rw.HALO+10:rw.HALO+41] = 17.28
    mask = ways.protected(0, 0)
    ways.clear_humps(0, 0, survey, fitted, mask)
    assert np.array_equal(ways.keep_surface(0, 0, survey, fitted, mask), survey)


def test_a_stair_loses_a_fold_at_the_side_but_keeps_both_landings_and_a_crossing():
    line = sh.LineString([(10, 20), (30, 20)])
    across = sh.LineString([(17, 15), (17, 25)])
    ways = rw.Ways([line, across], [1.2, 1.], stairs=[0])
    h = np.indices((rw.SIZE, rw.SIZE))[1]*.5
    row, col = rw.HALO+21, rw.HALO+10
    h[row, col:col+21] += 1.
    free = np.ones_like(h, bool)
    fresh = ways.stair_edges(0, 0, h, free)
    assert fresh[row, col+10] == h[row-1, col+10]
    assert np.array_equal(fresh[row, col+np.array([0, 7, 20])], h[row, col+np.array([0, 7, 20])])
    assert np.array_equal(ways.stair_edges(0, 0, h, ~free), h)
    assert np.array_equal(ways.stair_edges(0, 0, fresh, free), fresh)


def test_a_restored_tip_can_have_a_short_tail_but_a_true_ridge_keeps_its_height():
    line = sh.LineString([(10, 20), (40, 20)])
    ways = rw.Ways([line], [1.75])
    fitted = np.full((rw.SIZE, rw.SIZE), 16.)
    survey = fitted.copy()
    row, col = rw.HALO+20, rw.HALO+20
    survey[row:row+2, col:col+3] = 16.7
    survey[row, col] = 17.5
    mask = ways.protected(0, 0)
    assert np.allclose(ways.keep_surface(0, 0, survey, fitted, mask), fitted)
    survey[row:row+2, col-8:col+9] = 16.7
    assert np.array_equal(ways.keep_surface(0, 0, survey, fitted, mask), survey)


def test_a_fold_outside_a_stair_leaves_its_even_paving_alone():
    line = sh.LineString([(10, 20), (30, 20)])
    ways = rw.Ways([line], [1.7], stairs=[0])
    h = np.indices((rw.SIZE, rw.SIZE))[1]*.4
    h[rw.HALO+21, rw.HALO+20] += .15
    h[rw.HALO+22, rw.HALO+20] += 2.
    assert np.array_equal(ways.stair_edges(0, 0, h, np.ones_like(h, bool)), h)


def test_paving_under_a_bridge_reaches_the_wall_but_the_approach_stays_put(stage):
    scene = rw.Stage(stage/'city')
    scene.decks = sh.STRtree([sh.box(95, 10, 106, 90), sh.box(95, 60, 106, 90)])
    scene.axes = [np.array([95, 10, 0, 1, 80, y, y, 0]) for y in (10, 6)]
    tile = tiles(stage)[0]
    tile['retaining'] = [[0, [100.5, 90, 5.6, 10.1, 100.5, 10, 5.6, 10.1]]]
    before = rw.layers(tile)
    rw.meet_paving(scene, tile)
    after = rw.layers(tile)
    np.testing.assert_array_equal(after[..., 0], before[..., 0])
    # At the first crossing the pavement lies four metres below the bridge.
    assert -50 < after[50, 101, 1] < -20
    # Neither the upper approach nor a second deck at pavement level may move.
    np.testing.assert_array_equal(after[50, 100], before[50, 100])
    np.testing.assert_array_equal(after[70], before[70])


def test_a_long_diagonal_does_not_carry_the_bank_across_a_walk(stage):
    tile = tiles(stage)[0]
    tile['retaining'] = [[0, [101, 38, 6, 10, 101, 43, 6, 10]],
                         [0, [99, 43, 6, 10, 99, 38, 6, 10]]]
    h = np.full((193, 193), 600, dtype='<i2')
    h[40, 101] = 1000
    dx = np.zeros_like(h, dtype=float)
    dx[40, 100], dx[40, 101], dx[41, 101], dx[41, 100] = .88, .12, -.12, -.88
    tile.update(hPlanes=fold(h), shift=rw.encode(dx, np.zeros_like(dx)))
    ways = rw.Ways(paths=[sh.LineString([(100, 39), (100, 42)])])
    point = np.array([[100, 40.56]])
    assert rw.face_heights(tile, point)[0] > 7
    assert not rw.walk_diagonals(tile, ways)  # raised path
    ways.on_ground[:] = True
    assert not rw.walk_diagonals(dict(tile, retaining=tile['retaining'][:1]), ways)
    assert rw.walk_diagonals(tile, ways)
    assert rw.face_heights(tile, point)[0] == pytest.approx(6)
    assert len(tile['splitGround']) == 2
    for _, *face in tile['splitGround']:
        a, b, c = np.reshape(face, (3, 3))
        assert np.cross(b-a, c-a)[2] < 0  # faces point up in the client


def test_only_spare_room_outside_the_rail_margin_can_be_used(stage):
    scene = rw.Stage(stage/'city')
    scene.rails = sh.STRtree([sh.box(102.4, 10, 106, 90)])
    tile = tiles(stage)[0]
    tile['retaining'] = [[0, [100.5, 90, 5.6, 10.1, 100.5, 10, 5.6, 10.1]]]
    dx = np.zeros((193, 193))
    dx[40:61, 101] = -.26
    tile['shift'] = rw.encode(dx, np.zeros_like(dx))
    rw.meet_paving(scene, tile)
    after = rw.layers(tile)
    # The unshifted row still belongs to the track margin. Where the first
    # fit already cleared it, there is room to hide the last bit of pavement.
    assert after[30, 101, 1] == 0
    assert -50 < after[50, 101, 1] < -26


def test_wall_foot_finds_a_shift_without_a_height_change(stage):
    from qa.wall_feet import spikes

    tile = tiles(stage)[0]
    tile['retaining'] = [[0, [100.5, 90, 5.6, 10.1, 100.5, 10, 5.6, 10.1]]]
    fitted = tile.copy()
    edge = sh.LineString([(102.33, 25), (102.33, 35)])
    rw.meet_paving(rw.Stage(stage/'city', ways=rw.Ways([edge], [1.325])), fitted)
    assert tile['hPlanes'] == fitted['hPlanes']
    assert list(spikes(fitted, tile))
    assert not list(spikes(tile, fitted))
    assert not list(spikes(fitted, fitted))


def test_a_bridge_drawn_by_the_station_keeps_its_landing(stage):
    scene = rw.Stage(stage/'city', bridges=rw.Ways([sh.LineString([(101, 50), (110, 50)])], [1.2]))
    tile = tiles(stage)[0]
    tile['retaining'] = [[0, [100.5, 90, 5.6, 10.1, 100.5, 10, 5.6, 10.1]]]
    before = rw.layers(tile)
    rw.meet_paving(scene, tile)
    after = rw.layers(tile)
    np.testing.assert_array_equal(after[47:54], before[47:54])
    assert -50 < after[54, 101, 1] < -20


def test_quay_paving_carries_a_path_across_the_tile_edge(stage, ways):
    from compiler.layout import QUAY

    ways(('w1', {'highway': 'footway'}, [(100.8, 184), (100.8, 200)]),
         ('w2', {'highway': 'steps'}, [(100.8, 155), (100.8, 165)]),
         ('w3', {'highway': 'footway', 'layer': '1'}, [(100.8, 210), (100.8, 220)]))
    for tile in tiles(stage):
        h = unpack_heights(tile['hPlanes'])
        h[:, :101] = 125
        h[:, 101:] = rw.WET
        tile['hPlanes'] = fold(h)
        paint = np.zeros((194, 194), 'u1')
        paint[:, 100:102] = QUAY
        tile['ground'] = b64encode(paint.tobytes()).decode()
        (stage/f"city/tiles/0_{tile['k']}.rc").write_bytes(rw.packed(tile))
    rw.apply(stage, ['0_0', '0_1'], jobs=1)
    a, b = [unpack_heights(tile['hPlanes']) for tile in tiles(stage)]
    assert np.array_equal(a[-1], b[0])
    assert np.all(a[184:, 101] == 125) and np.all(b[:9, 101] == 125)
    assert a[160, 101] == b[23, 101] == rw.WET
    assert np.all(a[:, 102:] == rw.WET) and np.all(b[:, 102:] == rw.WET)


def fitted(scene, tile):
    """Run the last wall fit on the packed input, including its earlier wall records."""
    rw.write(scene.city/'tiles/0_0.rc', rw.packed(tile))
    for name, data, _ in rw.paved_faces(scene, ['0_0']):
        assert name == '0_0'
        return json.loads(gzip.decompress(data))
    return tile


def test_a_cycle_ramp_keeps_its_bank_but_loses_the_fin_beside_it(stage):
    scene = rw.Stage(stage/'city', ways=rw.Ways([sh.LineString([(104, 35), (104, 80)])], [1.3]))
    scene.decks = sh.STRtree([sh.box(103, 40, 105, 70)])
    scene.axes = [np.array([104, 40, 0, 1, 30, 11., 11., 0])]
    tile = tiles(stage)[0]
    h = unpack_heights(tile['hPlanes'])
    h[47:53, 105:107] = 840
    h[55:60, 105:108] = 840
    h[65:69, 105:107] = 1100
    h[75:79, 105:107] = 840
    tile['hPlanes'] = fold(h)
    tile['retaining'] = [[0, [100.5, 90, 5.6, 10.1, 100.5, 10, 5.6, 10.1]]]
    expected = rw.layers(tile)
    expected[47:53, 105:107, 0] = 600
    np.testing.assert_array_equal(rw.layers(fitted(scene, tile)), expected)


def test_a_deck_over_the_lower_path_leaves_the_wall_underneath_it(stage):
    from qa.wall_feet import spikes

    path = sh.LineString([(103, 10), (103, 90)])
    scene = rw.Stage(stage/'city', ways=rw.Ways([path], [1.3]))
    scene.decks = sh.STRtree([sh.box(98, 26, 107, 54)])
    scene.axes = [np.array([102, 26, 0, 1, 28, 11., 11., 0])]
    before = tiles(stage)[0]
    real = [0, [100.5, 37, 5.6, 10.1, 100.5, 31, 5.6, 10.1]]
    before['retaining'] = [real]
    tile = fitted(scene, before)
    assert tile['retaining'][0] == real
    faces = [np.reshape(r[1], (-1, 4)) for r in tile['retaining'][1:]]
    assert any(q[:, 1].min() < 42 and q[:, 1].max() > 49 for q in faces)
    assert all(q[:, 3].max() < 11 and np.abs(q[:, 0]-100.5).max() < .3 for q in faces)
    assert tile['walls'] == before['walls']
    assert tile['hPlanes'] == before['hPlanes']
    assert not list(spikes(before, tile))
    np.testing.assert_array_equal(rw.layers(tile)[:, 102:], rw.layers(before)[:, 102:])


def test_a_step_in_a_gentle_bank_does_not_make_a_wall_under_a_bridge(stage):
    scene = rw.Stage(stage/'city', ways=rw.Ways([sh.LineString([(103, 10), (103, 90)])], [1.3]))
    scene.decks = sh.STRtree([sh.box(98, 26, 107, 54)])
    scene.axes = [np.array([102, 26, 0, 1, 28, 11., 11., 0])]
    tile = tiles(stage)[0]
    h = unpack_heights(tile['hPlanes'])
    h[:, 97:105] = np.arange(975, 575, -50)
    tile['hPlanes'] = fold(h)
    assert fitted(scene, tile) == tile


def test_a_tip_above_the_coping_comes_down_only_outside_the_deck(stage):
    scene = rw.Stage(stage/'city')
    scene.decks = sh.STRtree([sh.box(99, 50, 106, 60)])
    scene.axes = [np.array([102, 50, 0, 1, 10, 10.6, 10.6, 0])]
    tile = tiles(stage)[0]
    h = unpack_heights(tile['hPlanes'])
    h[[48, 52], 100] = 1060
    tile['hPlanes'] = fold(h)
    tile['retaining'] = [[0, [100.5, 65, 5.6, 10.12, 100.5, 40, 5.6, 10.12]]]
    dx = np.zeros_like(h, float)
    dx[[48, 52], 100] = .38
    tile['shift'] = rw.encode(dx, np.zeros_like(dx))
    expected = rw.layers(tile)
    expected[48, 100, 0] = 1000
    np.testing.assert_array_equal(rw.layers(fitted(scene, tile)), expected)


def test_a_wall_beside_a_tile_edge_only_moves_the_low_interior_row(stage):
    scene = rw.Stage(stage/'city')
    scene.decks = sh.STRtree([sh.box(98, -10, 106, 20)])
    scene.axes = [np.array([102, -10, 0, 1, 30, 13., 13., 0])]
    tile = tiles(stage)[0]
    h = unpack_heights(tile['hPlanes'])
    h[:, :101] = 1300
    tile['hPlanes'] = fold(h)
    tile['retaining'] = [[0, [v for z in range(50, -1, -1) for v in (100.5, z, 5.6, 13.1)]]]
    before = rw.layers(tile)
    after = rw.layers(fitted(scene, tile))
    assert -50 < after[1, 101, 1] < -20
    np.testing.assert_array_equal(after[0], before[0])
    np.testing.assert_array_equal(after[:, :101], before[:, :101])
    np.testing.assert_array_equal(after[..., 0], before[..., 0])
    np.testing.assert_array_equal(after[30:], before[30:])


def test_cycle_paving_meets_the_wall_through_a_short_gap_at_a_ramp(stage):
    from qa.wall_feet import spikes

    scene = rw.Stage(stage/'city')
    scene.decks = sh.STRtree([sh.box(101, 45, 105, 65)])
    scene.axes = [np.array([103, 45, 0, 1, 20, 6., 6., 0])]
    tile = tiles(stage)[0]
    paint = np.full((194, 194), PAVE, 'u1')
    paint[45:65, 102:105] = rw.CYCLE
    tile['ground'] = b64encode(paint.tobytes()).decode()
    tile['retaining'] = [[0, [100.5, 65, 5.6, 10.1, 100.5, 45, 5.6, 10.1]]]
    dx = np.zeros((193, 193))
    dx[45:66, 100] = .38
    dx[45:66, 101] = -.38
    tile['shift'] = rw.encode(dx, np.zeros_like(dx))
    expected = rw.layers(tile)
    dx[54:56, 101] = 0
    gap = dict(tile, shift=rw.encode(dx, np.zeros_like(dx)))
    assert list(spikes(tile, gap))
    np.testing.assert_array_equal(rw.layers(fitted(scene, gap)), expected)


def test_a_corner_in_front_of_two_wall_ends_belongs_to_the_lower_path(stage):
    scene = rw.Stage(stage/'city')
    scene.decks = sh.STRtree([sh.box(90, 40, 110, 60)])
    scene.axes = [np.array([90, 50, 1, 0, 20, 12., 12., 0])]
    tile = tiles(stage)[0]
    h = unpack_heights(tile['hPlanes'])
    h[:] = 600
    h[:51, 100:] = 1000
    h[50, 100] = 860
    tile['hPlanes'] = fold(h)
    arms = [[0, [100., 40., 5.6, 10.1, 100., 49.3, 5.6, 10.1]], [0, [100.5, 50., 5.6, 10.1, 108., 50., 5.6, 10.1]]]
    tile['retaining'] = arms
    tile = fitted(scene, tile)
    assert tile['retaining'] == [*arms, [0, [*arms[0][1][-4:], *arms[1][1][:4]]]]
    h[50, 100] = 600
    np.testing.assert_array_equal(rw.layers(tile)[..., 0], h)
