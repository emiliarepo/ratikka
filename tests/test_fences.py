from collections import Counter

import numpy as np
import pytest
import shapely as sh

from scripts import fences
from scripts.fences import CAGE, CONCRETE, Finder, IRON, KNEE, MESH, PANEL, PORTAL, RAILS, RENDER, STONE, TALL, UNSEEN, WOOD, portals, rows_of, shape_of, tall, wanted, yards
from scripts.retaining_walls import Ways


def shaped(tags=None, wall=False, **share):
    return shape_of({'barrier': 'wall' if wall else 'fence', **(tags or {})}, Counter({k.replace('_', ' '): v for k, v in share.items()}))[:2]


def test_tags_decide_the_shape_before_the_setting():
    assert shaped({'fence_type': 'wood', 'height': '1.5 m'}, old=1.) == (WOOD, 1.5)
    assert shaped({'material': 'stone'}, wall=True, old=1.)[0] == STONE
    assert shaped({'fence_type': 'knee_rail'}) == (RAILS, KNEE)
    # A wall is never made of wire, whatever its other tags say.
    assert shaped({'material': 'metal'}, wall=True, old=1.)[0] == RENDER


def test_the_setting_decides_the_rest():
    assert shaped(old=1.)[0] == IRON
    assert shaped(old=1., museum=1.)[0] == PANEL
    assert shaped(small=1.)[0] == WOOD
    assert shaped(industrial=1., old=1.) == (MESH, TALL)
    assert shaped(rim_of_a_pitch=.8, small=1.) == (MESH, CAGE)
    assert shaped(farmland=1.)[0] == RAILS
    assert shaped(wall=True, industrial=1.)[0] == CONCRETE


@pytest.mark.parametrize('text, height', [('1.5 m', 1.5), ('120 cm', 1.2), ('2,1', 2.1), ('high', None), (None, None)])
def test_heights(text, height):
    assert tall(text) == height


def test_what_stays_out():
    assert wanted({'barrier': 'fence'}) is None
    for tags in ({'fence_type': 'chain'}, {'layer': '1'}, {'bridge': 'yes'}, {'height': '0.2'}, {'wall': 'noise_barrier'}, {'location': 'roof'}):
        assert wanted({'barrier': 'fence', **tags})


class Around:
    """A street along z = -5, without doors or railways."""
    ways = Ways([sh.LineString([(-50, -5), (50, -5)])], [2.])
    doors = railway = Finder([])


def ring(x, z, size=20.):
    return sh.LineString([(x, z), (x+size, z), (x+size, z+size), (x, z+size), (x, z)])


def reached(pieces, gates, spot):
    """Whether somebody at a spot gets away from all the fences."""
    left = [line.difference(sh.union_all([line.interpolate(s).buffer(fences.GATE/2) for m, s in gates if m == n])).buffer(fences.BODY) for n, (line, _) in enumerate(pieces)]
    free = sh.box(-100, -100, 100, 100).difference(sh.union_all(left))
    return any(g.contains(sh.Point(spot)) and g.contains(sh.Point(-99, -99)) for g in sh.get_parts(free))


def test_a_closed_yard_gets_one_gate_towards_the_street():
    pieces, report = [(ring(0, 0), MESH)], Counter()
    gates, _ = yards(pieces, [], Around, report)
    assert len(gates) == 1 and pieces[0][0].interpolate(gates[0][1]).y == 0
    assert reached(pieces, gates, (10, 10)) and not reached(pieces, [], (10, 10))


def test_a_yard_behind_a_yard_opens_too():
    pieces = [(ring(0, 0), MESH), (sh.LineString([(0, 20), (0, 40), (20, 40), (20, 20)]), MESH)]
    gates, _ = yards(pieces, [], Around, Counter())
    assert len(gates) == 2
    assert reached(pieces, gates, (10, 10)) and reached(pieces, gates, (10, 30))


def test_an_open_yard_and_a_small_cage_stay_as_they_are():
    assert not yards([(sh.LineString([(0, 0), (20, 0), (20, 20)]), MESH)], [], Around, Counter())[0]
    assert not yards([(ring(0, 0, 3), MESH)], [], Around, Counter())[0]


def test_a_yard_closed_by_a_house_and_a_fence_opens_in_the_fence():
    house = sh.box(0, 10, 20, 20)
    fence = sh.LineString([(0, 10), (0, 0), (20, 0), (20, 10)])
    assert len(yards([(fence, WOOD)], [house], Around, Counter())[0]) == 1


def test_the_gate_of_a_museum_gets_a_portal_and_a_wide_drive_does_not():
    line = sh.LineString([(0, 0), (30, 0)])
    parts = [sh.LineString([(0, 0), (10, 0)]), sh.LineString([(11.5, 0), (20, 0)]), sh.LineString([(24, 0), (30, 0)])]
    (gate,) = portals(line, parts)
    assert list(gate.coords) == [(10, 0), (11.5, 0)]


def test_each_tile_draws_its_own_part_and_knows_the_start_of_the_next():
    tiles = rows_of([(sh.LineString([(180, 5), (200, 5)]), WOOD, 1.1, 3)])
    assert tiles[0, 0] == [[UNSEEN, 110, 0, [19200, 500, 60, 0]], [WOOD, 110, 3, [18000, 500, 1200, 0]]]
    assert tiles[1, 0] == [[UNSEEN, 110, 0, [-60, 500, 60, 0]], [WOOD, 110, 3, [0, 500, 800, 0]]]
    assert PORTAL not in {row[0] for rows in rows_of([(sh.LineString([(191, 5), (193, 5)]), PORTAL, 2.3, 0)]).values() for row in rows if row[0] == UNSEEN}


def test_two_lines_that_only_meet_are_not_doubles():
    line, other = sh.LineString([(0, 0), (20, 0)]), sh.LineString([(10, 0), (10, 9)])
    assert fences.doubled(line, [other]).is_empty
    assert fences.doubled(line, [sh.LineString([(5, .4), (15, .4)])]).area > 0


def test_the_kinds_are_those_of_the_game():
    from pathlib import Path
    import re
    source = (Path(__file__).parents[1]/'src/town/streets/fences/record.ts').read_text()
    kinds = {name: int(n) for name, n in re.findall(r'([A-Z]+)=(\d+)', source.split('export const masonry')[0])}
    assert kinds == {name.upper(): n for n, name in enumerate(fences.NAMES)}
    assert np.all([getattr(fences, name) == n for name, n in kinds.items()])


def test_a_fence_that_shuts_a_yard_without_room_for_a_gate_goes():
    # A yard between houses. The gap in the front row is too narrow for a gate.
    houses = [sh.box(0, 0, 9, 3), sh.box(10.4, 0, 20, 3), sh.box(0, 3, 3, 20), sh.box(17, 3, 20, 20), sh.box(0, 17, 20, 20)]
    gates, shut = yards([(sh.LineString([(9, 1.5), (10.4, 1.5)]), RENDER)], houses, Around, Counter())
    assert not gates and shut == {0}


def beside_a_road(line, ends=(True, True)):
    """What goes of a fence where the carriageway starts at z = 0 and the pavement is three metres wide."""
    p = np.array(line, float)
    return fences.sticks_out(p, (p[:, 1] > 0) & (p[:, 1] < 3), np.abs(p[:, 1]), np.tile((0., -1.), (len(p), 1)), ends)


def test_no_fence_ends_across_a_pavement():
    z = np.arange(8, 0, -.5)
    across = beside_a_road([(0, q) for q in z])
    assert (across == (z < fences.KERB)).all()
    # It goes on in another fence there, or runs along the street.
    assert not beside_a_road([(0, q) for q in z], (True, False)).any()
    assert not beside_a_road([(x, 1.) for x in range(8)]).any()


def test_the_roads_of_the_cars():
    # Rank, flags, lanes, speed and cars a day, then decimetres from point to point. The second one is a bridge.
    roads = list(fences.driven_roads({'ways': [[1, 0, 1, 1, 30, 100, 100, 50, 200, 0], [1, 2, 1, 1, 30, 100, 0, 0, 200, 0]], 'access': [[1, 1, 1, 0, 30, 9, 0, 0, 0, -40]]}))
    assert [list(q.coords) for q in roads] == [[(10, 5), (30, 5)], [(0, 0), (0, -4)]]


def test_no_scraps_of_a_fence():
    def line(x0, x1, z=0.):
        return sh.LineString([(x0, z), (x1, z)])
    whole = [line(0, 40), line(100, 103), line(200, 203), line(300, 303), line(303, 330)]
    pieces = [line(0, 9), line(100, 103), line(200, 203), line(300, 303), line(303, 330)]
    # Most of the first one is gone, the second stands alone, the third at a house and the fourth in a longer fence.
    assert fences.left_over(pieces, [0, 1, 2, 3, 4], whole, [sh.box(203.3, -5, 210, 5)]) == {0, 1}
