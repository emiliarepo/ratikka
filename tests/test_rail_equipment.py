import shapely as sh

from compiler.rail_equipment import layout, refoot


def track(x, **tags):
    return dict(points=[[x, 5, -4000], [x, 6, -4144]], **tags)


def test_common_gantries_follow_grade_and_skip_unpowered_track():
    rows = layout([track(0), track(5), track(10, electrified=False)], [], [])
    assert len(rows['gantries']) == 3
    assert all(len(row) == 11 and row[6] > 12.55 for row in rows['gantries'])
    assert len(rows['wires']) == 4
    for wire in rows['wires']:
        assert len(wire) == 21 and wire[1] < wire[-2]
        assert wire[0] in (0, 5)


def test_exclusions_break_spans_and_keep_posts_clear():
    square = sh.box(-1, -4077, 1, -4067)
    rows = layout([track(0)], [square], [('n1', (0, -4050), 'right'),
                                         ('n2', (20, -4060), None)])
    assert len(rows['gantries']) == 2 and not rows['wires']
    assert [s['id'] for s in rows['signals']] == ['n1']
    assert rows['signals'][0]['pose'][0] == 3
    assert not layout([track(0)], [sh.box(-5, -4200, 5, -3900)], [])['gantries']


def test_legacy_corridor_and_unpowered_tracks():
    old = dict(points=[[-600, 5, -2000], [-600, 5, -2300]])
    assert not layout([old, track(10, electrified=False)], [], [])['gantries']


def test_a_mast_leaves_the_stairs_and_its_neighbours_stay():
    rows = [[-5808.011, 14.604, -5631.607, -.628, -.778, -3.4, 3.4, 0, 0], [-5760, 14.6, -5670, -.628, -.778, -3.4, 3.4, 0, 0]]
    assert refoot(rows) == 1
    assert [row[5:7] for row in rows] == [[-3.4, 2.35], [-3.4, 3.4]]
