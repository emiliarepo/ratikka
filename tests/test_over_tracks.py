import copy

import numpy as np
import shapely as sh

from compiler.crossings import grade
from compiler.layout import PAVE, ROAD
from compiler.over_tracks import ROOM, fit


def slab(way, x0, x1, y0, y1, kind=PAVE, depth=1.1):
    outline = [[x0, -2.], [x1, -2.], [x1, 2.], [x0, 2.]]
    length = x1-x0
    y = lambda x: y0+(y1-y0)*(x-x0)/length
    ring = [*outline, outline[0]]
    return dict(way=way, name='', source='road', axis=[x0, 0., 1., 0., length, y0, y1, 0.], depth=depth, ties=False,
                outline=outline, rim=[[x, y(x), z, 1] for x, z in ring], members=[way.split('/')[0]], kinds=[kind],
                faces=[[kind, way, [v for x, z in (outline[0], outline[2], outline[1]) for v in (x, y(x), z)]]],
                supports=[[x0, y0, 0., 1., 0., True]])


def bridge(level, kind=PAVE):
    return [slab(f'w1/{n}', x, x+20., level, level, kind) for n, x in enumerate((-50., -30., -10., 10., 30.))]


def railway(decks, rail=0., scenic=False):
    line = dict(points=[[0., rail, -200.], [0., rail, 200.]], **({'scenic': True} if scenic else {}))
    return dict(crossings=decks, rata=dict(lines=[line]))


def bank(level):
    return lambda p: np.where(np.abs(np.atleast_2d(p)[:, 0]) > 49, level, 0.)


def test_low_bridge_clears_the_train_and_keeps_its_banks():
    paths = railway(bridge(4.8))
    changed, lost, high, left = fit(paths, bank(4.77), {})
    decks = paths['crossings']
    assert changed and not (lost or high or left)
    middle = decks[2]
    assert min(middle['axis'][5:7])-middle['depth'] >= ROOM-1e-6
    assert (decks[0]['axis'][5], decks[-1]['axis'][6]) == (4.8, 4.8)
    for a, b in zip(decks, decks[1:]):
        assert abs(a['axis'][6]-b['axis'][5]) < .002
        assert abs(a['axis'][6]-a['axis'][5])/20 <= .1
    for d in decks:
        points = np.reshape(d['faces'][0][2], (-1, 3))
        for y, p in ((points[:, 1], points[:, ::2]), (np.array(d['rim'])[:, 1], np.array(d['rim'])[:, :3:2])):
            assert np.allclose(y, grade(np.array(d['axis']), p), atol=.002)
        assert d['supports'][0][1] == d['axis'][5]


def test_clear_bridges_and_scenery_tracks_change_nothing():
    for paths in (railway(bridge(6.2)), railway(bridge(4.8), scenic=True), railway(bridge(4.8), rail=6.)):
        before = copy.deepcopy(paths)
        assert not any(fit(paths, bank(4.77), {}))
        assert paths == before


def test_short_bridge_gets_a_ramp_along_its_path():
    paths = railway([slab('w1', -8., 8., 3.5, 3.5)])
    path = np.array([[8., 0.], [120., 0.]])
    changed, lost, high, left = fit(paths, lambda p: np.zeros(len(np.atleast_2d(p))), {
        (8., 0.): [('w2', path)], (-8., 0.): [('w3', -path)]})
    assert changed == {'w1'} and len(high) == 2 and not left and not lost
    for side in (1, -1):
        ramp = [d for d in paths['crossings'] if 'ramp' in d['way'] and d['axis'][2] == side]
        assert abs(ramp[0]['axis'][5]-paths['crossings'][0]['axis'][5]) < .001
        assert ramp[-1]['axis'][6] < 0 and ramp[-1]['axis'][6] > -.3
        assert all((a-b)/d['axis'][4] < .101 for d in ramp for a, b in [d['axis'][5:7]])
        assert all(flag == (abs(b[0]-a[0]) > 1) for d in ramp for a, b in zip(d['rim'], d['rim'][1:]) for flag in [a[3]])


def test_the_end_of_a_ramp_meets_a_rising_bank_instead_of_running_into_it():
    from compiler.over_tracks import ramp

    deck = slab('w1', -8., 8., 6., 6.)
    path = np.array([[8., 0.], [120., 0.]])

    def rising(p):
        return 1.+.25*(p[:, 0]-8.)

    last = ramp(deck, 1, .1, {(8., 0.): [('w2', path)]}, rising)[-1]
    lip = np.array(last['outline'])
    floor = rising(lip[lip[:, 0] == lip[:, 0].max()])
    assert np.max(np.abs(floor-last['axis'][6])) < .03


def test_both_halves_of_a_lost_slab_go():
    other = slab('w8', 40., 44., 1.2, 1.2)
    paths = railway([slab('w9', -2., 2., 1.2, 1.2), slab('w9/0+1', -2., 2., 1.2, 1.2), other])
    assert fit(paths, bank(1.17), {})[1] == ['w9', 'w9/0+1'] and paths['crossings'] == [other]


def test_leftover_landing_goes_and_the_railing_closes():
    decks = bridge(6.2, ROAD)
    landing = slab('w9', -2., 2., 1.2, 1.2)
    landing['outline'] = [[x, z+4.2] for x, z in landing['outline']]
    landing['axis'][1] = 4.2
    for a, b in zip(decks[2]['rim'], decks[2]['rim'][1:]):
        a[3] = 0
    paths = railway([*decks, landing])
    _, lost, _, _ = fit(paths, bank(6.17), {})
    assert lost == ['w9'] and landing not in paths['crossings']
    rim = decks[2]['rim']
    assert [a[3] for a, b in zip(rim, rim[1:]) if sh.LineString([a[:3:2], b[:3:2]]).distance(sh.Point(0, 4)) < 2.1] == [1]


def test_stair_landing_stays_over_the_train_and_the_last_tread_follows():
    from compiler.bridge_stairs import flight
    from compiler.over_tracks import lift
    landing = slab('landing', -8., 2., 5., 5., depth=.55)
    steps = flight('stair', sh.LineString([(14, 0), (1.9, 0)]), 0., 5., 2., ['steps']).p
    moved, ramps = lift([landing, steps], np.array([[0., 0., 0.]]), bank(0.))
    assert moved == {'landing', 'stair'} and [end for _, end, _ in ramps] == [0]
    assert min(landing['axis'][5:7]) >= ROOM+landing['depth']
    assert steps['axis'][5:7] == [0., landing['axis'][6]]
    tread = np.reshape(steps['faces'][0][2], (-1, 4, 3, 3))[:, :2, :, 1]
    assert (np.ptp(tread, axis=(1, 2)) == 0).all()
    assert tread[-1, 0, 0] == landing['axis'][6]
