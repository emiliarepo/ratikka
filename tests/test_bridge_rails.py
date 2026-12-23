import gzip
import json

import numpy as np

from scripts import bridge_rails
from scripts.bridge_rails import bridges, rows

# A bridge from x 20 to 80, 10 m wide, that climbs from 5 to 8 m. Its south edge has a railing for the first half.
RIM = [[20, 5., 15, 1], [50, 6.5, 15, 0], [80, 8., 15, 0], [80, 8., 5, 0], [20, 5., 5, 0], [20, 5., 15, 0]]
DECK = dict(way='w1', outline=[[20, 5], [80, 5], [80, 15], [20, 15]], rim=RIM, axis=[20, 10, 1, 0, 60, 5., 8., 0.])


def rail(points, kind=0):
    c = np.rint(np.asarray(points, float)*100).astype(int)
    c[1:] -= c[:-1].copy()
    return [kind, 75, c.ravel().tolist()]


def settled(*barriers):
    return [(np.cumsum(np.reshape(r[2], (-1, 2)), 0)/100, None if len(r) < 4 else np.array(r[3])/100)
            for r in rows(barriers, 0, 0, *bridges(dict(crossings=[DECK])))]


def test_a_guard_rail_beside_a_deck_moves_onto_it():
    first, middle, last = settled(rail([(0, 3), (100, 3)]))
    assert first[1] is None and last[1] is None
    assert abs(first[0][-1][0]-20) < 1.1 and abs(last[0][0][0]-80) < 1.1
    assert np.allclose(middle[0][1:-1, 1], 5.15)
    assert np.allclose(middle[1], 5+(middle[0][:, 0]-20)/20, atol=.06)


def test_the_railing_of_the_deck_replaces_the_mapped_one():
    (points, heights), = settled(rail([(22, 14.6), (78, 14.6)]))
    assert 50 <= points[:, 0].min() < 54 and heights.min() > 6.4


def test_only_the_part_past_the_deck_stays_on_the_ground():
    (points, heights), = settled(rail([(0, 14.6), (48, 14.6)]))
    assert heights is None and abs(points[-1][0]-20) < 1.1


def test_a_rail_in_the_middle_of_a_deck_stays_there():
    (points, heights), = settled(rail([(22, 10), (78, 10)]))
    assert np.ptp(points[:, 0]) == 56 and (points[:, 1] == 10).all() and heights.max() > 7.8


def test_what_passes_below_or_beside_stays_the_same():
    barriers = [rail([(50, -20), (50, 40)]), rail([(0, 1.5), (100, 1.5)]), rail([(22, 3), (78, 3)], kind=1)]
    assert rows(barriers, 0, 0, *bridges(dict(crossings=[DECK]))) == barriers


def test_the_railing_of_a_deck_does_not_replace_a_noise_wall():
    (points, heights), = settled(rail([(22, 14.6), (78, 14.6)], kind=1))
    assert np.ptp(points[:, 0]) == 56 and (heights > 5).all()


def test_a_height_from_an_older_deck_goes():
    old = [*rail([(50, -20), (50, 40)]), [900, 900]]
    assert rows([old], 0, 0, *bridges(dict(crossings=[DECK]))) == [old[:3]]


def test_only_changed_tiles_are_written(tmp_path):
    tiles = tmp_path/'city/tiles'
    tiles.mkdir(parents=True)
    (tmp_path/'city/paths.rc').write_bytes(gzip.compress(json.dumps(dict(crossings=[DECK])).encode()))
    for name, line in (('0_0', [(22, 10), (78, 10)]), ('0_1', [(22, 100), (78, 100)])):
        (tiles/f'{name}.rc').write_bytes(gzip.compress(json.dumps(dict(barriers=[rail(line)])).encode()))
    (tmp_path/'release.json').write_text(json.dumps(dict(files={'tiles/0_0.rc': 'a', 'tiles/0_1.rc': 'b'})))
    assert bridge_rails.apply(tmp_path, ['0_0', '0_1'], keep={(0, 0)}) == 0
    assert bridge_rails.apply(tmp_path, ['0_0', '0_1']) == 1
    files = json.loads((tmp_path/'release.json').read_bytes())['files']
    assert files['tiles/0_0.rc'] != 'a' and files['tiles/0_1.rc'] == 'b'
    assert bridge_rails.apply(tmp_path, ['0_0', '0_1']) == 0
