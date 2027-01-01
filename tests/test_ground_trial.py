"""The early check uses the real wall faces and counts replacements across the tile edge."""
import numpy as np
import pytest

from qa import ground_trial as trial
from scripts.compact_tiles import fold
from scripts.retaining_walls import packed


def city(root, wall, rise=0):
    (root/'tiles').mkdir(parents=True)
    (root/'paths.rc').write_bytes(packed(dict(crossings=[], routes={'train': dict(points=[[190, 0, 0], [190, 0, 80]])})))
    for i in (0, 1):
        grid = np.zeros((193, 193), '<i2')
        if not i:
            grid[30, 190] = rise
        rows = [[0, [wall, 20, 0, 3, wall, 60, 0, 3]]] if wall is not None and wall//192 == i else []
        (root/f'tiles/{i}_0.rc').write_bytes(packed(dict(i=i, k=0, hPlanes=fold(grid), retaining=rows)))
    return root


def test_wall_may_move_to_next_tile_but_may_not_disappear(tmp_path):
    old = city(tmp_path/'old', 191)
    assert not list(trial.wall_changes(old, city(tmp_path/'next', 193), {(0, 0)}))
    lost, = trial.wall_changes(old, city(tmp_path/'missing', None), {(0, 0)})
    assert '40 m of railway wall missing' in lost


def test_new_teeth_above_one_metre_stop_the_trial(tmp_path):
    old = city(tmp_path/'old', 191)
    assert not list(trial.wall_changes(old, city(tmp_path/'low', 191, 100), {(0, 0)}))
    high = city(tmp_path/'high', 191, 200)
    spike, = trial.wall_changes(old, high, {(0, 0)})
    assert 'spike' in spike
    assert not list(trial.wall_changes(high, high, {(0, 0)}))


def test_no_ways_is_not_a_pass(monkeypatch):
    monkeypatch.setattr(trial, 'load', lambda source: [])
    with pytest.raises(ValueError, match='No mapped ways'):
        trial.steps(None, None, {(0, 0)}, None)


def test_new_step_stops_the_trial_even_without_a_lost_wall(monkeypatch, tmp_path):
    import sys

    old, new = city(tmp_path/'old', 191), city(tmp_path/'new', 191)
    monkeypatch.setattr(trial, 'load', lambda source: [['w1', 'footway', None, 0, 1, '', [0, 1, 10, 1]]])
    monkeypatch.setattr(trial, 'rails', lambda city: dict(line=[[0, 1]], stops=[[0, 1]], names=['stop']))

    def look(city, job, library, pause):
        return [], dict(broken=[], missing=[]), np.array([[0, 1, 0, 0, 1.2 if city == new else .1, 5, 1],
                                                         [10, 1, 0, 0, 0, 10, 1]])

    monkeypatch.setattr(trial, 'look', look)
    monkeypatch.setattr(sys, 'argv', ['trial', str(new), str(old), '--cells', '0_0'])
    with pytest.raises(SystemExit, match='before baking'):
        trial.main()


def test_low_deck_in_trial_only():
    old = dict(routes={'tram': dict(points=[[190, 0, 0], [190, 0, 80]])}, crossings=[])
    new = dict(old, crossings=[dict(way='bridge', axis=[180, 30, 1, 0, 20, 4, 4, 0],
                                    outline=[[180, 25], [200, 25], [200, 35], [180, 35]])])
    assert 'bridge' in trial.tight(new, old, {(0, 0)})
    assert not trial.tight(new, old, {(1, 0)})
    assert not trial.tight(new, new, {(0, 0)})
