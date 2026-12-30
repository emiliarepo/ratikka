"""Bridges that only stairs lead to, and the flights of those stairs."""
from types import SimpleNamespace

import numpy as np
import pytest
import shapely as sh

from compiler import bridge_stairs, road_decks
from compiler.geo import Feature, Layer


class Land:
    """Ground at 11 m with a road at 5 m between x = 2 and 40."""
    x0 = z0 = -60
    routes = []

    def __init__(self):
        x = np.mgrid[-60:61, -60:121][1]
        self.h = np.where((x > 2) & (x < 40), 5., 11.)
        self.water = np.zeros(self.h.shape, bool)

    def at(self, x, z):
        return self.height([[x, z]])[0]

    def height(self, p):
        p = np.rint(np.atleast_2d(p)).astype(int)
        return self.h[p[:, 1]-self.z0, p[:, 0]-self.x0]


def way(name, points, **tags):
    return Feature(name, sh.LineString(points), tags)


BRIDGE = way('bridge', [(0, 0), (45, 0)], highway='footway', bridge='yes', layer='1')
STAIR = way('stair', [(0, 20), (0, 0)], highway='steps', incline='up')
HALL = way('hall', [(45, 0), (60, 0)], highway='corridor', indoor='yes', level='1')


def built(*ways):
    return road_decks.build(Layer(ways), Layer([]), Land(), Layer([]))


def heights(decks):
    return [y for d in decks for y in d.get('axis')[5:7]]


def test_a_bridge_from_a_stair_to_an_upper_floor_is_as_high_as_the_stair_climbs():
    decks = built(BRIDGE, STAIR, HALL)
    assert heights(decks) == pytest.approx([11+bridge_stairs.PITCH*20]*2, abs=.01)
    # No bank stands on the road below.
    assert not any(end for d in decks for end in d.ends)


@pytest.mark.parametrize('change', [
    dict(HALL=way('street', [(45, 0), (60, 0)], highway='footway')),                                    # An end on the ground
    dict(HALL=way('hall', [(45, 0), (60, 0)], highway='corridor', indoor='yes', level='0')),            # A door on the ground floor
    dict(STAIR=way('stair', [(0, 20), (0, 0)], highway='steps', incline='down')),                       # A stair down to a tunnel
    dict(STAIR=way('stair', [(0, 4), (0, 0)], highway='steps', incline='up')),                          # A few steps
])
def test_a_bridge_with_other_evidence_stays_on_the_ground(change):
    ways = dict(BRIDGE=BRIDGE, STAIR=STAIR, HALL=HALL) | change
    assert heights(built(*ways.values())) == pytest.approx([11, 11], abs=.1)


def test_the_lowest_of_two_stairs_counts():
    """A long stair can have landings."""
    assert heights(built(BRIDGE, STAIR, way('other', [(45, -30), (45, 0)], highway='steps', incline='up'))) == pytest.approx([18.2]*2, abs=.01)


def flights(*ways, decks):
    return bridge_stairs.flights(Layer(ways), Land(), Layer(decks))


def test_a_stair_to_a_bridge_in_the_air_gets_steps_that_people_can_climb():
    decks = built(BRIDGE, STAIR, HALL)
    flight, = flights(BRIDGE, STAIR, HALL, decks=decks)
    points = np.reshape(flight.get('faces')[0][2], (-1, 3))
    levels = np.unique(points[:, 1])
    assert levels[[0, -1]] == pytest.approx([11, 18.2], abs=.01)
    assert np.diff(levels).max() <= bridge_stairs.RISE+.002
    assert flight.g.covers(STAIR.g.interpolate(10)) and flight.g.bounds[2]-flight.g.bounds[0] >= 2
    # The last step meets the edge of the slab. Below it, people could not climb onto the bridge.
    assert flight.g.intersection(sh.union_all([d.g for d in decks])).area < .3 and flight.g.distance(decks[0].g) < .05
    # A railing on both sides, and none across the ends.
    rim = np.array(flight.get('rim'))
    across = np.abs(np.diff(rim[:, 0])) > 1
    assert across.sum() == 2 and not rim[:-1][across, 3].any() and rim[:-1][~across, 3].all()


def solid(deck, rise=0.):
    """The same slab with levels of its own, which can lie higher or lower than its axis says."""
    x0, z0, x1, z1 = deck.g.bounds
    y = deck.get('axis')[5]+rise
    return Feature(deck.id, deck.g, {**deck.p, 'meshLevels': True, 'faces': [[1, deck.id, [
        x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z0, x1, y, z1, x0, y, z1]]]})


def test_the_last_step_is_as_high_as_the_slab_is_there():
    decks = [solid(d, -.6) for d in built(BRIDGE, STAIR, HALL)]
    flight, = flights(BRIDGE, STAIR, HALL, decks=decks)
    assert flight.get('axis')[6] == pytest.approx(17.6, abs=.01)


def test_a_flight_reaches_a_slab_that_starts_a_little_further():
    decks = built(BRIDGE, STAIR, HALL)
    short = way('stair', [(0, 20), (0, decks[0].g.bounds[3]+.4)], highway='steps', incline='up')
    bridge = Feature('bridge', decks[0].g, decks[0].p)
    flight, = flights(short, decks=[bridge])
    assert flight.g.intersects(bridge.g)


def test_a_stair_opens_the_railing_where_it_arrives():
    """Railings of a bridge can lie in its rim or in its flanks."""
    deck, *rest = built(BRIDGE, STAIR, HALL)
    x0, _, x1, z1 = deck.g.bounds
    y = deck.get('axis')[5]
    deck.p['flanks'] = [[[x0-1, y, z1, 1.], [x1, y, z1, 1.]]]
    flights(BRIDGE, STAIR, HALL, decks=[deck, *rest])
    closed = [(a[0], b[0]) for a, b in zip(deck.get('flanks')[0], deck.get('flanks')[0][1:]) if a[3]]
    assert not any(a < 0 < b for a, b in closed) and sum(b-a for a, b in closed) > x1-x0-4


def test_a_stair_on_the_ground_gets_none():
    low = [Feature(d.id, d.g, {**d.p, 'axis': [*d.get('axis')[:5], 11., 11., 0.]}) for d in built(BRIDGE, STAIR, HALL)]
    assert not flights(BRIDGE, STAIR, HALL, decks=low)


def test_the_model_of_a_station_keeps_its_own_stairs():
    decks = built(BRIDGE, STAIR, HALL)
    platform, bus = (way('platform', [(-30, -20), (-30, 40)], railway='platform') for _ in range(2))
    track = way('track', [(-33, -20), (-33, 40)], railway='rail')
    assert not flights(BRIDGE, STAIR, HALL, platform, track, decks=decks)
    assert len(flights(BRIDGE, STAIR, HALL, bus, decks=decks)) == 1


def test_a_stair_that_turns_back_keeps_both_runs():
    decks = built(BRIDGE, STAIR, HALL)
    turned = way('stair', [(-3, 0), (-3, 10), (0, 10), (0, 0)], highway='steps', incline='up')
    flight, = flights(BRIDGE, turned, HALL, decks=decks)
    assert flight.g.geom_type == 'Polygon' and flight.g.covers(sh.Point(-3, 5)) and flight.g.covers(sh.Point(0, 5))
    assert SimpleNamespace(**flight.p).meshLevels


def test_a_stair_through_the_air_leaves_the_ground_alone():
    """Laid on the ground, it once filled a lane below and dug into the terrace beside it."""
    ways, land = Layer([BRIDGE, STAIR]), Land()
    assert bridge_stairs.aloft(ways, land, STAIR)
    # The bank rises with this one.
    land.h[:] = 11+np.clip(20-np.mgrid[-60:61, -60:121][0], 0, 20)*.3
    assert not bridge_stairs.aloft(ways, land, STAIR)
    # And this one leads to a street.
    assert not bridge_stairs.aloft(Layer([STAIR, way('street', [(0, 0), (45, 0)], highway='footway')]), Land(), STAIR)


def test_a_stair_from_under_the_bridge_climbs_to_its_side_landing():
    bridge = way('main', [(0, 0), (15, 0), (45, 0)], highway='cycleway', bridge='yes')
    landing = way('side', [(15, 0), (15, 12)], highway='footway', bridge='yes')
    stair = way('steps', [(27, 0), (15, 12)], highway='steps', incline='up')
    path = way('path', [(27, -10), (27, 0)], highway='footway')
    ways = [bridge, landing, stair, path]
    decks = built(*ways)
    assert len([d for d in decks if 'main' in d.get('members')]) == 1
    flight, = flights(*ways, decks=decks)
    assert flight.get('axis')[:2] == [27, 0]
    assert flight.get('axis')[5:7] == pytest.approx([5, 11], abs=.1)
    side = next(d for d in decks if 'side' in d.get('members'))
    assert flight.g.intersects(side.g)
    rim = side.get('rim')
    rails = sh.MultiLineString([(a[:3:2], b[:3:2]) for a, b in zip(rim, rim[1:]) if a[3]])
    assert rails.distance(sh.Point(13.75, 7)) < .05
    assert rails.distance(sh.Point(15, 12.8)) < .05
    assert rails.distance(sh.Point(15, 1.6)) > 1
    assert rails.distance(sh.Point(16.25, 10.75)) > .5


def walk_slab(walk, y):
    (x, z), (end, _) = walk.g.coords
    shape = walk.g.buffer(1, cap_style='flat')
    return Feature(walk.id, shape, dict(axis=[x, z, 1, 0, end-x, y, y, 0], source='road', members=[walk.id],
                                        rim=[[a, y, b, 1] for a, b in shape.exterior.coords]))


def test_a_stair_between_two_walks_uses_their_decks_even_when_the_incline_is_reversed():
    low = way('low', [(-10, 4), (0, 4)], highway='footway', bridge='yes')
    high = way('high', [(0, 0), (10, 0)], highway='footway', bridge='yes')
    stair = way('step', [(0, 0), (0, 4)], highway='steps', bridge='yes', incline='up')
    decks = Layer([walk_slab(low, 11), walk_slab(high, 14)])
    flight, bottom, top = bridge_stairs.stair_links(Layer([low, high, stair]), Land(), decks, set())
    assert flight.get('axis')[5:7] == [11, 14]
    assert flight.get('axis')[0] < 0
    assert bottom.id == 'low' and top.id == 'high'
    assert any(not p[3] for p in top.get('rim'))


def test_a_ground_stair_opens_the_guard_only_at_a_shared_node():
    stair = way('step', [(0, 8), (0, 0)], highway='steps', bridge='yes')
    for shared in (False, True):
        walk = way('walk', [(0 if shared else -1, 0), (10, 0)], highway='footway', bridge='yes')
        d = walk_slab(walk, 11)
        assert bridge_stairs.stair_links(Layer([walk, stair]), Land(), Layer([d]), set()) == [d]
        assert any(not p[3] for p in d.get('rim')) == shared


def test_the_opening_spans_both_slabs_of_the_same_walk():
    walk = way('walk', [(-10, 0), (0, 0), (10, 0)], highway='footway', bridge='yes')
    left, right = [walk_slab(way(n, points), 11) for n, points in (
        ('left', [(-10, 0), (0, 0)]), ('right', [(0, 0), (10, 0)]))]
    left.p['members'] = [walk.id, 'deck']
    right.p['members'] = ['deck']
    gap = sh.box(-1, .9, 1, 1.1)
    bridge_stairs.open_joint(Layer([left, right]), [(left, walk)], gap)
    for slab in (left, right):
        rim = slab.get('rim')
        rails = sh.MultiLineString([(a[:3:2], b[:3:2]) for a, b in zip(rim, rim[1:]) if a[3]])
        assert not rails.intersects(gap.buffer(-.01))
        assert rails.length > 10


@pytest.mark.parametrize('crest', [9, 17])
def test_boardwalk_treads_end_where_the_bank_flattens(crest):
    class Bank:
        def height(self, p):
            return 8+np.minimum(np.asarray(p)[:, 1], crest)*.5

    walk = way('walk', [(0, 0), (10, 0)], highway='footway', bridge='yes')
    stair = way('step', [(0, 0), (0, 25)], highway='steps', bridge='boardwalk')
    decks = Layer([walk_slab(walk, 10)])
    _, flight = bridge_stairs.stair_links(Layer([walk, stair]), Bank(), decks, set())
    axis = flight.get('axis')
    assert axis[5] == 10
    assert axis[6] == pytest.approx(8+.5*crest, abs=.2)
    assert axis[1]+axis[3]*axis[4] == pytest.approx(crest, abs=.5)


def test_closed_stair_to_a_sheltered_island_is_structure_only():
    def service(access='no', stairs='no', track=4, shelter='yes', reverse=False):
        bridge = way('span', [(0, 0), (12, 0)], highway='footway', bridge='yes', access=access)
        ends = [(0, 5), (0, 0)]
        stair = way('steps', ends[::-1] if reverse else ends, highway='steps', access=stairs)
        platform = way('edge', [(0, 5), (0, 30)], railway='platform', shelter=shelter)
        metro = way('track', [(track, -10), (track, 30)], railway='subway')
        deck = Feature('span', sh.box(-1, -1, 13, 1),
                       dict(source='road', members=['span'], axis=[0, 0, 1, 0, 12, 18, 18, 0]))
        bridge_stairs.service_stairs(Layer([bridge, stair, platform, metro]), Land().height, [deck], Layer([]))
        return deck.get('serviceStair')

    assert service() == service(reverse=True) == [0, 11.8, 5]
    assert service(access='yes') is None
    assert service(stairs='yes') is None
    assert service(track=2) is None
    assert service(track=11) is None
    assert service(shelter='no') is None


def test_only_the_unmeasured_station_shell_around_the_whole_stair_is_replaced():
    foot, top = sh.Point(0, 0), sh.Point(0, 6)
    stair = sh.LineString([foot, top])

    def shell(kind='Asemarakennus', mesh=0, end=6.5):
        house = Feature('hut', sh.box(-1.5, -.5, 1.5, end), dict(tyyppi=kind, mesh_count=mesh))
        return bridge_stairs.stair_house(Layer([house]), stair, foot, top, [])

    assert shell() == dict(id='hut', bounds=[-1.5, 1.5, -.5, 6.5])
    assert shell(kind='Asuinrakennus') is None
    assert shell(mesh=32) is None
    assert shell(end=5) is None


def test_station_landing_only_opens_its_own_guard_at_the_same_level():
    links = {'walk': ((0, -2), (0, 1), 2, 10)}

    def crossing(member, y, z):
        return dict(source='road', members=[member], rim=[[-3, y, z, 1], [3, y, z, 0]])

    way = crossing('walk', 10, 0)
    others = [crossing('walk', 15, 0), crossing('road', 10, 0), crossing('walk', 10, 2)]
    before = [q['rim'][:] for q in others]
    for changed in (True, False):
        assert bridge_stairs.open_station_links([way, *others], links) is changed
        assert way['rim'] == [[-3, 10, 0, 1], [-1, 10, 0, 0], [1, 10, 0, 1], [3, 10, 0, 0]]
        assert [q['rim'] for q in others] == before
