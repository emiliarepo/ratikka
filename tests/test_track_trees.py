"""Crowns and bushes stay out of passing trains and trams."""
from base64 import b64encode

import numpy as np
import pytest

from compiler.layout import GRASS, PAVE
from scripts.compact_tiles import fold
from scripts.track_trees import CROWNS, FAR, MOVE, SMALLEST, T, UNDERGROWTH, WIDEST, Tracks, drawn, fit


def line(kind='metro', x=100., y=5.):
    return kind, kind, [[x, y, float(z)] for z in range(-20, 220)]


def tile(*plants, ground=GRASS, houses=(), h=500):
    surface = np.full((T+2, T+2), ground, 'u1')
    return dict(i=0, k=0, factor=1, ground=b64encode(surface.tobytes()).decode(), hPlanes=fold(np.full((T+1, T+1), h)),
                buildings=[dict(rings=[[ring]]) for ring in houses], props=[], plants=[list(p) for p in plants])


def tree(x, height=12., kind='birch', y=5., z=50., seed=7):
    return x, y, z, height, kind, seed


@pytest.mark.parametrize('kind', ['metro', 'train', 'tram'])
def test_a_crown_in_a_passing_vehicle_moves_back_and_one_that_stands_clear_stays(kind):
    tracks, near, clear = Tracks([line(kind)]), tree(103.3, 9.), tree(110., 9., z=80.)
    here = tile(near, clear)
    (what, lines, before, after), = fit(here, tracks)
    assert (what, lines, tuple(before)) == ('moved', [kind], near)
    assert after[0] > near[0] and np.hypot(after[0]-near[0], after[2]-near[2]) <= MOVE+.01
    assert after[3:] == list(near[3:]) and tracks.clear(after)
    assert here['plants'] == [after, list(clear)]
    # A second pass finds nothing more to do.
    assert fit(here, tracks) == []


def surveyed(*args, **more):
    return *tree(*args, **more), 's1'


def test_a_street_tree_in_paving_is_pruned_and_keeps_its_place_and_height():
    tracks, here = Tracks([line('tram')]), tile(surveyed(103.4, 12., 'linden'), ground=PAVE)
    (what, _, before, after), = fit(here, tracks)
    assert (what, after) == ('pruned', [*before[:4], 'street linden', *before[5:]]) and tracks.clear(after)


def test_a_high_crown_does_not_hide_a_trunk_in_the_track():
    here = tile(surveyed(100.5, 20., 'linden'), ground=PAVE)
    assert fit(here, Tracks([line('tram')]))[0][0] == 'left out' and here['plants'] == []


def test_a_surveyed_tree_never_becomes_a_dwarf():
    tracks = Tracks([line('tram')])
    for height in np.arange(4., 20., .5):
        for x in (102.2, 103.1, 103.6):
            here = tile(surveyed(x, height, 'spruce'), surveyed(x, height, 'maple', z=120.), ground=PAVE)
            for what, _, before, after in fit(here, tracks):
                assert after is None or after[3] >= before[3]*SMALLEST-.01


def test_a_tree_between_a_house_and_the_track_does_not_move_into_the_house():
    house = [[104.8, 0], [120, 0], [120, 190], [104.8, 190]]
    (what, _, before, after), = fit(tile(tree(103.4, 9.), houses=[house]), Tracks([line()]))
    assert what != 'left out' and after[0] < 104.8-1.29


def test_a_tree_between_two_tracks_goes():
    here = tile(tree(101.5))
    (what, _, _, after), = fit(here, Tracks([line(), line(x=103.)]))
    assert (what, after, here['plants']) == ('left out', None, [])


@pytest.mark.parametrize('y', [-12., 14.])
def test_a_tree_over_a_tunnel_or_under_a_viaduct_stays(y):
    here = tile(tree(100., 7.))
    assert fit(here, Tracks([line(y=y)])) == [] and here['plants'] == [list(tree(100., 7.))]


def test_a_crown_counts_even_when_its_trunk_stands_far_away():
    tall = tree(107., 28., 'linden')
    (what, _, _, after), = fit(tile(tall), Tracks([line()]))
    assert what == 'moved' and after[0] > 107.
    # Tall for this map, in its widest shapes.
    widest = max(CROWNS[kind].max()*drawn(kind, 30. if kind not in UNDERGROWTH else 2., seed)[0] for kind in CROWNS for seed in range(500))
    assert widest+WIDEST < FAR


def test_generated_plants_clear_the_whole_flight_but_not_the_bank_beside_it():
    tracks = Tracks([line('tram')])
    pine = tree(340.91, 16.11, 'pine', 11.23, -2.87)
    bush = tree(361.75, 1.01, 'bush', 14.76, -13.56)
    bank = tree(308., z=-9.)
    registered = surveyed(342., z=-5.)
    here = tile(pine, bush, bank, registered)
    here.update(i=1, k=-1)
    fit(here, tracks)
    assert here['plants'] == [list(bank), list(registered)]
    assert fit(here, tracks) == []


@pytest.mark.parametrize('i,k,x,z', [(1, -9, 210., -1615.), (1, 0, 340., 1.)])
def test_the_same_rule_clears_the_east_steps_and_the_foot_across_a_tile_boundary(i, k, x, z):
    here = tile(tree(x, 1., 'bush', z=z))
    here.update(i=i, k=k)
    fit(here, Tracks([line('tram')]))
    assert not here['plants']


def test_poles_keep_clear_of_trains_at_their_own_level():
    here = tile()
    here['props'] = [['light', x, y, 50., 0., 1., str(i)]
                     for i, (x, y) in enumerate([(100., 5.), (103., 5.), (100., 11.), (100., -6.)])]
    tracks = Tracks([line('train')])
    assert fit(here, tracks)[0][:2] == ('light removed', ['train'])
    assert [p[-1] for p in here['props']] == ['1', '2', '3']
    assert not fit(here, tracks)


def test_a_car_bumper_cannot_reach_a_late_train_track():
    here = tile()
    here['props'] = [['parked_car', 103., y, 50., yaw, 1., str(i)]
                     for i, (y, yaw) in enumerate([(5., 0.), (5., np.pi/2), (12., 0.)])]
    assert fit(here, Tracks([line('train')]))[0][:2] == ('parked_car removed', ['train'])
    assert [p[-1] for p in here['props']] == ['1', '2']
