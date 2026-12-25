import gzip
import json

import numpy as np
import pytest
import shapely as sh

from scripts import bridge_rails
from scripts.bridge_rails import Openings, Trams, bridges, mouths, outlines, rows
from scripts.retaining_walls import Ways

# A bridge from x 20 to 80, 10 m wide, that climbs from 5 to 8 m. Its south edge has a railing for the first half.
RIM = [[20, 5., 15, 1], [50, 6.5, 15, 0], [80, 8., 15, 0], [80, 8., 5, 0], [20, 5., 5, 0], [20, 5., 15, 0]]
DECK = dict(way='w1', outline=[[20, 5], [80, 5], [80, 15], [20, 15]], rim=RIM, axis=[20, 10, 1, 0, 60, 5., 8., 0.])


def rail(points, kind=0):
    c = np.rint(np.asarray(points, float)*100).astype(int)
    c[1:] -= c[:-1].copy()
    return [kind, 75, c.ravel().tolist()]

# A tram line that crosses the bridge at x 60 at the height of the deck, with a stop past it.
TRACK = dict(points=[[60, 7., z] for z in range(-100, 101, 5)])
STOP = dict(track='1-0', start=150, end=180)


def run(barriers, paths=dict(crossings=[DECK]), land=0.):
    return rows(barriers, 0, 0, *bridges(paths), Trams(paths, lambda x, z: land))


def settled(*barriers, **more):
    return [(np.cumsum(np.reshape(r[2], (-1, 2)), 0)/100, None if len(r) < 4 else np.array(r[3])/100)
            for r in run(barriers, **more)]


def test_a_guard_rail_beside_a_deck_moves_onto_it():
    first, last, middle = settled(rail([(0, 3), (100, 3)]))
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
    assert run(barriers) == barriers


def test_the_railing_of_a_deck_does_not_replace_a_noise_wall():
    (points, heights), = settled(rail([(22, 14.6), (78, 14.6)], kind=1))
    assert np.ptp(points[:, 0]) == 56 and (heights > 5).all()


def test_a_second_run_changes_nothing():
    barriers = [rail(line) for line in ([(0, 3), (100, 3)], [(0, 14.6), (48, 14.6)], [(22, 9), (78, 11)],
                                        [(0, 17), (55, 17), (100, 30)], [(50, -20), (50, 40)])]
    paths = dict(crossings=[DECK], routes={'1-0': TRACK}, platforms=[STOP])
    once = run(barriers, paths)
    assert once != barriers and run(once, paths) == once


def test_no_rail_stands_in_the_way_of_a_tram_or_its_doors():
    paths = dict(crossings=[], routes={'1-0': TRACK}, platforms=[STOP])
    across, beside = rail([(40, -40), (80, -40)]), rail([(62.2, -80), (62.2, 90)])
    left, right, before, after = settled(across, beside, paths=paths, land=7.)
    assert np.allclose([left[0][-1, 0], right[0][0, 0]], [58.4, 61.6], atol=.02)
    # Beside the stop at z 50 to 80 the rail goes. Elsewhere it is far enough away.
    assert before[0][-1, 1] <= 50 and after[0][0, 1] >= 80


def test_a_rail_that_crosses_a_railway_opens_and_one_beside_it_stays():
    train = dict(crossings=[], routes={'E-0': dict(TRACK, vehicle='sm5')})
    left, right = settled(rail([(0, 40), (100, 40)]), paths=train, land=7.)
    assert left[0][-1][0] == pytest.approx(54, abs=.1) and right[0][0][0] == pytest.approx(66, abs=.1)
    siding = dict(crossings=[], rata=dict(lines=[TRACK]))
    assert run([rail([(0, 40), (100, 40)])], paths=siding, land=7.) == run([rail([(0, 40), (100, 40)])], paths=train, land=7.)
    # The track lies just past the edge of the tile, where the rail is cut.
    (cut, _), = settled(rail([(0, 40), (59, 40)]), paths=train, land=7.)
    assert cut[-1][0] == pytest.approx(54, abs=.1)
    # Nothing stays between the tracks of a station.
    pair = dict(train, routes={k: dict(points=[[x, 7., z] for z in range(-100, 101, 5)], vehicle='sm5') for k, x in (('E-0', 45), ('E-1', 60))})
    left, right = settled(rail([(0, 40), (100, 40)]), paths=pair, land=7.)
    assert left[0][-1][0] == pytest.approx(39, abs=.1) and right[0][0][0] == pytest.approx(66, abs=.1)
    beside = rail([(63, 0), (63, 100)])
    assert run([beside], paths=train, land=7.) == [beside]
    # A road over a tunnel or below a railway bridge.
    across = rail([(0, 40), (100, 40)])
    for land in (15., 1.):
        assert run([across], paths=train, land=land) == [across]


def test_a_rail_below_a_tram_bridge_stays():
    barriers = [rail([(40, -40), (80, -40)])]
    assert run(barriers, dict(crossings=[], routes={'1-0': TRACK}), land=1.) == barriers


def test_a_road_rail_that_passes_below_at_a_slant_stays_on_the_ground():
    barriers = [rail([(25, 0), (55, 13)])]
    assert run(barriers) == barriers


def test_the_railing_of_the_deck_beside_replaces_a_rail_too():
    # This one has no railing of its own. It lies .4 m from the deck with one.
    beside = dict(DECK, way='w2', outline=[[20, 15.4], [80, 15.4], [80, 25], [20, 25]],
                  rim=[[20, 5., 25, 0], [80, 8., 25, 0], [80, 8., 15.4, 0], [20, 5., 15.4, 0], [20, 5., 25, 0]], axis=[20, 20, 1, 0, 60, 5., 8., 0.])
    (points, heights), = [(np.cumsum(np.reshape(r[2], (-1, 2)), 0)/100, r[3])
                          for r in run([rail([(22, 15.6), (78, 15.6)])], dict(crossings=[DECK, beside]))]
    assert points[:, 0].min() > 50


def test_a_height_from_an_older_deck_goes():
    old = [*rail([(50, -20), (50, 40)]), [900, 900]]
    assert run([old]) == [old[:3]]


def left(barrier, openings):
    out = rows([barrier], 0, 0, *bridges(dict(crossings=[])), Trams({}, None), openings)
    return [np.cumsum(np.reshape(r[2], (-1, 2)), 0)/100 for r in out]


@pytest.mark.parametrize('kind', (0, 1))
def test_a_way_goes_through_a_rail_and_a_noise_wall(kind):
    path = Openings(Ways([sh.LineString([(50, 0), (50, 60)])], [1.5]))
    before, after = left(rail([(20, 30), (80, 30)], kind), path)
    assert np.allclose([before[-1, 0], after[0, 0]], [47.9, 52.1])


def test_a_way_that_runs_along_or_ends_before_a_wall_leaves_it_whole():
    wall = rail([(20, 30), (80, 30)], 1)
    ways = Ways([sh.LineString([(20, 29), (80, 29)]), sh.LineString([(50, 0), (50, 28)])], [1.5, 1.5])
    (whole,) = left(wall, Openings(ways))
    assert whole.tolist() == [[20, 30], [80, 30]]


@pytest.mark.parametrize('kind', (0, 1))
def test_a_rail_or_a_noise_wall_never_stands_in_the_middle_of_a_way(kind):
    path = Openings(Ways([sh.LineString([(40, 29.7), (60, 29.7)])], [1.5]))
    before, after = left(rail([(20, 30), (80, 30)], kind), path)
    assert before[-1, 0] < 41 and after[0, 0] > 59


def test_the_mouth_of_a_tunnel_opens_only_at_its_own_level():
    wall, tunnel = rail([(20, 30), (80, 30)], 1), [(sh.LineString([(50, 28), (50, 34)]), 1.5)]
    level = Openings(tunnels=tunnel, height=lambda x, z: 5.)
    street = Openings(tunnels=tunnel, height=lambda x, z: 9. if z > 28 else 5.)
    assert len(left(wall, level)) == 2 and len(left(wall, street)) == 1


def test_only_an_end_with_an_open_way_is_a_mouth(tmp_path):
    def way(points, **tags):
        return json.dumps(['w1', dict(highway='footway', **tags), [[25497000+x, 6673000-z] for x, z in points]], separators=(',', ':'))
    source = tmp_path/'features.jsonl'
    source.write_text('\n'.join((way([(0, 0), (0, 10)]), way([(0, 10), (0, 40)], tunnel='yes'), way([(0, 40), (0, 90)], tunnel='yes'))))
    (line, _), = mouths(source)
    assert [tuple(p) for p in line.coords] == [(0, 10), (0, 16)]


def test_a_noise_wall_stops_people_and_a_guard_rail_does_not():
    noise, low = rail([(20, 30), (80, 30)], 1), rail([(20, 40), (80, 40)])
    (name, (ring,)), = outlines([noise, low, [*noise, [500, 500]]], 0, 0)
    assert name.startswith('nw') and sh.Polygon(ring).covers(sh.LineString([(20, 30), (80, 30)]))
    assert abs(sh.Polygon(ring).area-60*.2) < .1


def test_only_changed_tiles_are_written(tmp_path):
    tiles = tmp_path/'city/tiles'
    tiles.mkdir(parents=True)
    (tmp_path/'city/city.json').write_text(json.dumps(dict(cells=[])))
    (tmp_path/'city/paths.rc').write_bytes(gzip.compress(json.dumps(dict(crossings=[DECK])).encode()))
    for name, line in (('0_0', [(22, 10), (78, 10)]), ('0_1', [(22, 100), (78, 100)])):
        (tiles/f'{name}.rc').write_bytes(gzip.compress(json.dumps(dict(barriers=[rail(line)])).encode()))
    (tmp_path/'release.json').write_text(json.dumps(dict(files={'tiles/0_0.rc': 'a', 'tiles/0_1.rc': 'b'})))
    (tmp_path/'map').write_text('')
    assert bridge_rails.apply(tmp_path, ['0_0', '0_1'], {(0, 0)}, tmp_path/'map') == 0
    assert bridge_rails.apply(tmp_path, ['0_0', '0_1'], source=tmp_path/'map') == 1
    files = json.loads((tmp_path/'release.json').read_bytes())['files']
    assert files['tiles/0_0.rc'] != 'a' and files['tiles/0_1.rc'] == 'b'
    assert bridge_rails.apply(tmp_path, ['0_0', '0_1'], source=tmp_path/'map') == 0
