import gzip
import json
from pathlib import Path

import numpy as np
import pytest
import shapely as sh
import shapely.affinity

from compiler.facades import outside, redivide
from compiler.house_passages import ROOM, cut, left
from compiler.objects import encode, prism
from qa import mesh_audit
from scripts import house_cuts, house_passages
from scripts.compact_tiles import fold

PLAN = sh.box(-10, -5, 10, 5)
WAY = sh.LineString([(0, -20), (0, 20)])


def house(top=12., plan=PLAN):
    return np.rint(prism(plan, 0., top)*100).astype(int)


def level(points):
    return np.zeros(len(points))


def hits(tri, a, b):
    """Triangles between two points."""
    a, b = np.array(a, float)*100, np.array(b, float)*100
    p, u, v = tri[:, 0], tri[:, 1]-tri[:, 0], tri[:, 2]-tri[:, 0]
    d = b-a
    q = np.cross(d, v)
    det = np.einsum('ij,ij->i', u, q)
    with np.errstate(divide='ignore', invalid='ignore'):
        s = a-p
        m = np.einsum('ij,ij->i', s, q)/det
        r = np.cross(s, u)
        n, t = np.einsum('j,ij->i', d, r)/det, np.einsum('ij,ij->i', v, r)/det
        return int(((abs(det) > 1e-6) & (m >= 0) & (n >= 0) & (m+n <= 1) & (t >= 0) & (t <= 1)).sum())


def area(tri):
    return np.linalg.norm(np.cross(tri[:, 1]-tri[:, 0], tri[:, 2]-tri[:, 0]), axis=1).sum()/2e4


def test_a_mapped_passage_opens_the_house_and_nothing_else():
    tri, (gap,) = cut(house(), PLAN, [(WAY, 1.5, False)], level)
    assert hits(house(), (.3, 1.5, -20), (.3, 1.5, 20)) and not hits(tri, (.3, 1.5, -20), (.3, 1.5, 20))
    for x, y in ((0.3, 3.), (2., 1.5), (-9., 1.5)):
        assert hits(tri, (x, y, -20), (x, y, 20)) == hits(house(), (x, y, -20), (x, y, 20))
    # Two side walls and a ceiling for two openings 3 m wide and 2.6 m high.
    assert abs(area(tri)-area(house())-(2*10*2.7+3*10-2*3*2.6)) < .1
    assert hits(tri, (0, 1.5, .1), (9, 1.5, .2)) and hits(tri, (.1, 1, 1), (.2, 5, 1.1))
    assert sh.box(-1.4, -5, 1.4, 5).within(gap)


def test_a_passage_for_cars_is_higher_and_wide_enough():
    tri, *_ = cut(house(), PLAN, [(WAY, .9, True)], level)
    assert not hits(tri, (.3, 3.4, -20), (.3, 3.4, 20))
    assert not hits(tri, (1.4, 1., -20), (1.4, 1., 20)) and hits(tri, (1.6, 1., -20), (1.6, 1., 20))


def test_the_side_walls_look_into_the_passage():
    tri, *_ = cut(house(), PLAN, [(WAY, 1.5, False)], level)
    normal = np.cross(tri[:, 1]-tri[:, 0], tri[:, 2]-tri[:, 0])
    side = (tri[:, :, 0] == 150).all(axis=1)
    assert side.any() and (normal[side, 0] < 0).all()


def test_a_low_house_or_a_touched_corner_stays_whole():
    assert cut(house(2.8), PLAN, [(WAY, 1.5, False)], level) is None
    corner = sh.LineString([(9.5, -20), (9.5, -4.6), (30, -4.6)])
    assert cut(house(), PLAN, [(corner, 1.5, False)], level) is None


def test_two_ways_that_meet_inside_make_one_passage():
    ways = [(sh.LineString([(0, -20), (0, 0)]), 1.5, False), (sh.LineString([(0, 0), (0, 20)]), 1.5, False)]
    tri, gaps = cut(house(), PLAN, ways, level)
    assert len(gaps) == 1 and not hits(tri, (.3, 1.5, -20), (.3, 1.5, 20))


def test_a_passage_that_the_map_ends_just_inside_the_wall_comes_out():
    short = sh.LineString([(0, -20), (0, 3.4)])
    tri, (gap,) = cut(house(), PLAN, [(short, 1.5, False)], level)
    assert not hits(tri, (.3, 1.5, -20), (.3, 1.5, 20)) and sh.box(-1.4, -5, 1.4, 5).within(gap)
    # A garage or a hall is deeper in the house, and its back wall stays.
    deep = sh.LineString([(0, -20), (0, 2)])
    tri, (gap,) = cut(house(), PLAN, [(deep, 1.5, False)], level)
    assert hits(tri, (.3, 1.5, -20), (.3, 1.5, 20)) and gap.bounds[3] < 3


def test_a_passage_that_is_out_already_goes_no_further():
    assert left(sh.LineString([(0, -20), (0, 5.01)]), PLAN) == 0 and left(sh.LineString([(0, -20), (0, 5)]), PLAN) == 0


def test_a_passage_that_joins_another_near_a_wall_does_not_break_through():
    along = sh.LineString([(-20, 3.8), (20, 3.8)])
    tri, *_ = cut(house(), PLAN, [(sh.LineString([(0, -20), (0, 3.8)]), 1., False), (along, 1., False)], level)
    assert not hits(tri, (.3, 1.5, -20), (.3, 1.5, 3.9)) and hits(tri, (.3, 1.5, 3.9), (.3, 1.5, 20))


def test_the_ceiling_follows_the_highest_ground_in_the_passage():
    tri, *_ = cut(house(), PLAN, [(WAY, 1.5, False)], lambda p: 10*(p[:, 1]+5))
    assert not hits(tri, (.3, 3.4, -20), (.3, 3.4, 20)) and hits(tri, (.3, 3.8, -20), (.3, 3.8, 20))


def test_passages_that_cross_leave_each_other_open():
    across = sh.LineString([(-20, 0), (20, 0)])
    tri, *_ = cut(house(), PLAN, [(WAY, 1.5, False), (across, 2., True)], level)
    assert not hits(tri, (.3, 1.5, -20), (.3, 1.5, 20)) and not hits(tri, (-20, 1.5, .3), (20, 1.5, .3))
    # From the higher ceiling down to the lower one there is a wall, and beside both the house is closed.
    assert hits(tri, (.3, 3., .1), (.3, 3., 4)) == 1 and hits(tri, (0, 1.5, 3), (9, 1.5, 3.1)) == 1


def test_a_stage_gets_the_opening_in_every_tile_that_knows_the_house(tmp_path):
    tiles = tmp_path/'city/tiles'
    tiles.mkdir(parents=True)
    plan, flat = sh.box(180, 50, 191.5, 60), fold(np.zeros((193, 193), '<i2'))
    ring = [[list(p) for p in plan.exterior.coords[:-1]]]
    packed = [dict(id=i, tri=encode(house(plan=sh.affinity.translate(plan, -96, -96)).astype('<i2')), base=0., top=12., mesh=False)
              for i in ('bw1', 'bw2')]
    for name, houses in (('0_0', packed[:1]), ('1_0', []), ('5_5', packed[1:])):
        i = int(name[0])
        body = dict(i=i, k=int(name[2]), hPlanes=flat, buildings=houses, walls=[['bw1', ring]] if i < 5 else [['bw2', ring]])
        (tiles/f'{name}.rc').write_bytes(gzip.compress(json.dumps(body).encode()))
    (tmp_path/'release.json').write_text(json.dumps(dict(files={f'tiles/{n}.rc': 'a' for n in ('0_0', '1_0', '5_5')})))
    points = [[25497000+x, 6673000-z] for x, z in ((190.8, 40), (190.8, 70))]
    source = tmp_path/'map'
    names = ['0_0', '1_0', '5_5']
    source.write_text(json.dumps(['w1', dict(highway='footway'), points], separators=(',', ':')))
    assert house_passages.apply(tmp_path, names, (), source) == (0, 0)
    source.write_text(json.dumps(['w1', dict(highway='footway', tunnel='building_passage'), points], separators=(',', ':')))
    assert house_passages.apply(tmp_path, names, {(0, 0)}, source) == (0, 0)
    assert house_passages.apply(tmp_path, names, (), source) == (1, 2)
    for name in ('0_0', '1_0'):
        walls = json.loads(gzip.decompress((tiles/f'{name}.rc').read_bytes()))['walls']
        assert walls and not any(sh.Polygon(r[1][0]).intersects(sh.Point(190.8, 55)) for r in walls)
    assert json.loads((tmp_path/'release.json').read_bytes())['files']['tiles/5_5.rc'] == 'a'
    assert house_passages.apply(tmp_path, names, (), source) == (0, 0)


def stage(folder, plan, heights):
    """One tile with a house in it."""
    tiles = folder/'city/tiles'
    tiles.mkdir(parents=True)
    body = dict(i=0, k=0, hPlanes=fold(np.rint(heights*100).astype('<i2')), walls=[['bw1', [sh.get_coordinates(plan)[:-1].tolist()]]],
                buildings=[dict(id='bw1', tri=encode(house(plan=sh.affinity.translate(plan, -96, -96)).astype('<i2')), base=0., top=12., mesh=False)])
    (tiles/'0_0.rc').write_bytes(gzip.compress(json.dumps(body).encode()))
    (folder/'release.json').write_text(json.dumps(dict(files={'tiles/0_0.rc': 'a'})))


@pytest.mark.parametrize('opened, tags, line, beyond, hill', [
    (1, {}, (50, 60), 'footway', 0),
    (1, dict(layer='-1'), (50, 60), 'footway', 0),
    (0, dict(layer='-2'), (50, 60), 'footway', 0),
    (0, dict(indoor='yes'), (50, 60), 'footway', 0),
    (0, {}, (50, 60), 'steps', 0),       # The way goes on in a cellar
    (0, {}, (50, 60), 'footway', 1.),    # The house stands on a hill above the path
    (0, {}, (44, 66), 'footway', 0),     # The path starts in front of the house, so it dives below it
])
def test_a_tunnel_at_street_level_opens_the_house(tmp_path, opened, tags, line, beyond, hill):
    heights = np.full((193, 193), 5.)
    heights[53:58] += hill
    stage(tmp_path, sh.box(90, 50, 102, 60), heights)
    rows = [('w1', dict(highway='footway', tunnel='yes', **tags), line), ('w2', dict(highway='cycleway'), (30, line[0])),
            ('w3', dict(highway=beyond), (line[1], 80))]
    source = tmp_path/'map'
    source.write_text('\n'.join(json.dumps([name, tag, [[25497096, 6673000-z] for z in ends]], separators=(',', ':')) for name, tag, ends in rows))
    assert house_passages.apply(tmp_path, ['0_0'], (), source) == (opened, opened)
    # A second run finds the way open.
    assert house_passages.apply(tmp_path, ['0_0'], (), source) == (0, 0)


def test_a_passage_from_a_high_bridge_is_a_floor_of_the_house(tmp_path):
    line, slab = sh.LineString([(10, 5), (30, 5)]), sh.box(0, 0, 10, 10)
    source = tmp_path/'map'
    source.write_text('\n'.join(json.dumps([name, tags, [[25497000+x, 6673000-z] for x, z in points]], separators=(',', ':')) for name, tags, points in (
        ('w1', dict(highway='footway', bridge='yes'), [(0, 5), (10, 5)]), ('w2', dict(highway='footway'), [(30, 5), (40, 5)]))))
    ends = house_passages.ends_of_bridges(source)
    assert ends == {(0., 5.), (10., 5.)}

    def aloft(high, line=line):
        return house_passages.aloft(line, ends, [(slab, np.array([0., 5, 1, 0, 10, high, high, 0]))], lambda p: np.full(len(p), 100.))
    assert aloft(7.) and not aloft(1.5)
    # A passage below the bridge is no part of it.
    assert not aloft(7., sh.LineString([(9, 5), (30, 5)]))


def test_a_roof_that_loses_all_its_walls_stands_on_posts():
    plan = sh.box(-1.2, -10, 1.2, 10)
    tri, (area,) = cut(house(3.2, plan), plan, [(WAY, 1.3, False)], level)
    # Posts stand at the corners and between them, and their squares stop people as well.
    post = plan.difference(area)
    assert len(sh.get_parts(post)) >= 8
    assert all(p.centroid.distance(WAY) > ROOM for p in sh.get_parts(post))
    x, z = sh.get_coordinates(sh.centroid(sh.get_parts(post)))[0]
    assert hits(tri, (x-.5, 1.5, z), (x+.5, 1.5, z)) == 2
    assert not hits(tri, (0, 1.5, -12), (0, 1.5, 12))
    assert tri[:, :, 1].min() == -10


def test_a_house_that_keeps_its_walls_gets_no_posts():
    _, (area,) = cut(house(), PLAN, [(WAY, 1.3, False)], level)
    assert area.equals(sh.box(-1.3, -5.6, 1.3, 5.6))


def test_posts_stay_in_the_outline_that_stops_people_and_slivers_do_not():
    plan = sh.box(-1.2, -10, 1.2, 10)
    _, areas = cut(house(3.2, plan), plan, [(WAY, 1.3, False)], level)
    tile = dict(walls=[['bw1', [sh.get_coordinates(plan)[:-1].tolist()]]])
    assert house_passages.outline(tile, {'bw1': areas})
    shapes = [sh.Polygon(rings[0]) for _, rings in tile['walls']]
    assert len(shapes) >= 8 and all(.005 < p.area < .02 for p in shapes)
    assert not house_passages.standing(sh.box(0, 0, 2, .03))


def shell(name, tri, **more):
    return dict(id=name, mesh=True, tri=encode(tri.astype('<i2')), **more)


def valid(tiles):
    """What the check of a whole city says about these houses."""
    return mesh_audit.measure(tiles, {})


def test_opened_houses_divide_their_shared_walls_again():
    west, east = house(plan=sh.box(-10, -5, 0, 5)), house(plan=sh.box(0, -5, 10, 5))
    for flip in (False, True):
        tiles = {(0, 0): [shell('b', west), shell('a', east)]}
        assert redivide(tiles, {b['id']: b['tri'] for b in tiles[0, 0]}, set()) and valid(tiles)['valid']
        old = json.loads(json.dumps(tiles[0, 0]))
        # The passage goes right through the wall between the two houses, or beside it.
        way = (sh.LineString([(-12, 0), (12, 0)]) if flip else sh.LineString([(-5, -8), (-5, 8)]), 1.5, False)
        new, _ = cut(west, sh.box(-10, -5, 0, 5), [way], level)
        tiles[0, 0][0]['tri'] = encode(new.astype('<i2'))
        changed = redivide(tiles, {'b': old[0]['tri']}, set())
        assert 'b' in {b['id'] for b in changed} and valid(tiles)['valid']
        # The one without a passage only changes where their shared wall did.
        if not flip:
            assert tiles[0, 0][1] == old[1]


def test_a_wall_that_leaves_its_plane_by_the_rounding_takes_no_old_rows():
    plan, beside = (sh.affinity.rotate(b, 33.7, origin=(0, 0)) for b in (sh.box(-10, -5, 0, 5), sh.box(0, -5, 10, 5)))
    a, b = house(plan=plan), house(plan=beside)
    tiles = {(0, 0): [shell('b', a), shell('a', b)]}
    redivide(tiles, {h['id']: h['tri'] for h in tiles[0, 0]}, set())
    old = tiles[0, 0][0]['tri']
    way = sh.affinity.rotate(sh.LineString([(-12, 1), (3, 1)]), 33.7, origin=(0, 0))
    tiles[0, 0][0]['tri'] = encode(cut(a, plan, [(way, 1.5, False)], level)[0].astype('<i2'))
    redivide(tiles, {'b': old}, set())
    assert valid(tiles)['valid']


def test_old_rows_of_a_real_house_are_found_after_a_passage(tmp_path):
    """Kasarmikatu 25: 29 rows where it touches its neighbours, and a passage for cars."""
    data = json.loads(gzip.decompress((Path(__file__).parent/'fixtures/kasarmikatu-25.json.gz').read_bytes()))
    tri, cuts = np.array(data['tri']).reshape(-1, 3, 3), data['cuts']
    ways = [(sh.LineString(line), half, car) for line, half, car in data['ways']]
    new, _ = cut(tri, sh.from_wkt(data['plan']), ways, lambda p: np.full(len(p), data['ground']))
    assert len(cuts) == 29 and not outside(tri, cuts) and len(outside(new, cuts)) > 20
    for faces, wrong in ((tri, 0), (new, len(outside(new, cuts)))):
        row = dict(id='b741660', wide=True, tri=encode(faces.astype('<i4')), cuts=cuts)
        (tmp_path/'0_1.rc').write_bytes(gzip.compress(json.dumps({'buildings': [row]}).encode()))
        count, houses = house_cuts.tile(tmp_path/'0_1.rc')
        assert count == len(cuts) and [house[3] for house in houses] == [wrong]*bool(wrong)


def test_the_skyline_shows_the_passage_too():
    def row(name, *rest):
        return [0, 6, 'office', [], name, 0, None, None, 'old', *rest]
    facts, cuts = [1921, 5], [[3]]
    sky = {'0_0': [row('a'), row('b', None, False, [[1]], facts), row('c', None, False, [[1]]), row('d', None, False, None, facts)],
           '1_0': [row('e', None, False), row('f'), [0, 6, 'office', [], 'flat', 0, None, None, None]]}
    houses = [dict(id='a', tri='new'), dict(id='b', tri='new'), dict(id='c', tri='new'), dict(id='d', tri='new', cuts=cuts),
              dict(id='e', tri='new', refined=True), dict(id='flat', tri='new'), dict(id='gone', tri='new')]
    assert house_passages.mirror(sky, houses) == 4
    a, b, c, d = sky['0_0']
    assert [r[8] for r in (a, b, c, d)] == ['new']*4
    assert len(a) == 9 and b[11:] == [None, facts] and len(c) == 11 and d[11:] == [cuts, facts]
    assert [r[8] for r in sky['1_0']] == ['old', 'old', None]
    far = {'0_0': [row('d')]}
    assert house_passages.mirror(far, houses) == 1 and far['0_0'][0][9:] == [None, False, cuts]


def test_a_passage_along_the_wall_between_two_houses_gets_that_wall():
    # The way runs on the outline, so half of its room lies in the house, and the neighbour has no wall of its own.
    way, neighbour = [(sh.LineString([(-10, -20), (-10, 20)]), 1.5, False)], sh.box(-30, -5, -10, 5)
    alone, *_ = cut(house(), PLAN, way, level)
    tri, *_ = cut(house(), PLAN, way, level, beside=neighbour)
    assert hits(alone, (-12, 1.5, .3), (-9, 1.5, .3)) == 0 and hits(tri, (-12, 1.5, .3), (-9, 1.5, .3)) == 1
    # It stays open where it leaves the houses, also into a neighbour.
    assert not hits(tri, (-9.7, 1.5, -20), (-9.7, 1.5, 20))
    through, *_ = cut(house(), PLAN, [(WAY, 1.5, False)], level, beside=sh.box(-10, 5, 10, 20))
    assert not hits(through, (.3, 1.5, -20), (.3, 1.5, 20))
