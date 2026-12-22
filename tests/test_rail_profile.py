import numpy as np
from shapely import LineString, Polygon, box

from compiler.rail_profile import MAIN, fit
from compiler.regional_rail import EDGE, decks, extend


def line(x, heights, step=20, z=-6000, **tags):
    zs = z-step*np.arange(len(heights))
    return dict(points=np.column_stack((np.broadcast_to(x, len(zs)), heights, zs)).astype(float), depot=False, **tags)


def grades(p):
    return np.diff(p[:, 1])/np.linalg.norm(np.diff(p[:, ::2], axis=0), axis=1)


def test_profile_crosses_a_bridge_level_and_stays_inside_the_main_line_grade():
    bank = 10+.005*20*np.arange(60)
    ground = bank.copy()
    ground[28:31] -= 5
    parts = [line(0, ground[:29]), line(0, ground[28:31], z=-6560, bridge=True), line(0, ground[30:], z=-6600)]
    out = np.vstack(fit(parts))
    assert abs(out[:, 1]-(10+.005*(-6000-out[:, 2]))).max() < .05
    step = np.where(np.arange(60) < 30, 10., 16.)
    out, = fit([line(0, step)])
    assert abs(grades(out)).max() <= MAIN[0]*1.03


def test_profile_bends_gently_where_ways_meet():
    ground = 10+np.maximum(0, np.arange(41)-20)*20*.01
    first, second = line(0, ground[:21]), line(0, ground[20:], z=-6400)
    a, b = fit([first, second])
    assert a[-1].tolist() == b[0].tolist()
    # The joint itself has no kink.
    assert abs(grades(b)[0]-grades(a)[-1]) < .004


def test_held_heights_stay():
    fixed = lambda xz, ground: np.where(xz[:, 1] == -6000, 12, np.nan)  # noqa: E731
    out, = fit([line(0, np.full(40, 10.))], fixed)
    assert abs(out[0, 1]-12) < .001
    assert abs(out[-1, 1]-10) < .05


def test_gap_under_the_rails_gets_a_deck_and_a_long_bank_does_not():
    rails = [dict(points=[[0, 10, -6000], [0, 10, -6400]], bridge=False)]
    deck, = decks(rails, lambda x, z: 5 if -6110 < z < -6100 else 9.615)
    p = np.array(deck['points'])
    assert deck['viaduct'] and np.allclose(p[:, 1], 9.6)
    assert Polygon(p[:, ::2]).covers(LineString([(0, -6100), (0, -6110)]))
    assert np.ptp(p[:, 2]) < 18
    assert not list(decks(rails, lambda x, z: 5 if -6300 < z < -6100 else 9.615))


def test_line_crossing_far_above_the_passenger_track_keeps_its_height():
    data = dict(lines=[dict(points=[[0, 10, -6000], [0, 10, -6400]])], islands=[], spans=[], points=[])
    over = np.array([[-400., -6200], [400., -6200]])
    extend(data, [('w1', {}, [1, 2], over)], set(), [], lambda x, z: 10 if abs(x) < 8 else 18, lambda x, z: 18)
    levels = [p[1] for p in data['lines'][-1]['points']]
    assert min(levels) > 17.8
    assert data['spans']


def test_bridge_tracks_under_the_passenger_lines_go_and_their_deck_takes_the_rail_height():
    main = dict(points=[[0, 10, -6000], [0, 10, -6400]])
    stub = dict(id='w1', points=[[0, 10.4, -6100], [0, 10.4, -6140]])
    other = dict(id='w2', points=[[40, 9, -6100], [40, 9, -6140]])
    rim = [[-2, 10.04, -6100], [2, 10.04, -6100], [2, 10.04, -6140], [-2, 10.04, -6140]]
    data = dict(lines=[stub, other, main], islands=[], spans=[dict(id='w1', points=rim)], points=[])
    extend(data, [('w1', {}, [1, 2], np.array([[0., -6100], [0., -6140]]))], set(), [], lambda x, z: 9.68)
    assert data['lines'] == [other, main]
    assert {p[1] for p in data['spans'][0]['points']} == {9.64}


def test_platform_pieces_join_and_keep_one_gap_to_the_track():
    data = dict(lines=[dict(points=[[0, 10, -6000], [0, 10, -6400]])], islands=[], spans=[], points=[])
    way = 'w1', {}, [1, 2], np.array([[12., -6000], [12., -6400]])
    pieces = [('w2', box(13.4, -6200, 17, -6100)), ('r3', box(13.5, -6300, 17, -6200))]
    extend(data, [way], set(), pieces, lambda x, z: 9.68)
    island, = data['islands']
    assert island['ids'] == ['r3', 'w2']
    shape = Polygon(np.array(island['points'])[:, ::2])
    for z in (-6120, -6200, -6280):
        assert abs(LineString([(12, z), (12, z-1)]).distance(shape)-EDGE) < .03


def test_two_tracks_share_one_level_bore_through_a_hill():
    data = dict(lines=[dict(points=[[900, 10, -6000], [900, 10, -6400]])], islands=[], spans=[], points=[])
    train = dict(tunnel='yes', train=True)
    ways = [(f'w{n}{x}', tags, [f'{x}{a}', f'{x}{b}'], np.array([[x, a], [x, b]], float))
            for x in (0, 4) for n, a, b, tags in ((1, -6000, -6100, {}), (2, -6100, -6200, train), (3, -6200, -6300, {}))]
    extend(data, ways, set(), [], lambda x, z: 35 if -6195 < z < -6105 else 10)
    assert max(p[1] for line in data['lines'] for p in line['points']) < 10.5
    bore, = data['tunnels']
    assert bore['width'] == 6
    assert {p[0] for p in bore['points']} == {2}
    assert bore['points'][0][2] == -6100 and bore['points'][-1][2] == -6200
    assert not data['spans']
