"""Roofs without walls and lifted houses stand on posts, and people walk through below."""
from collections import Counter, defaultdict
from types import SimpleNamespace

import numpy as np
import pytest
from shapely import LineString, Polygon, box

from compiler.canopies import DRIVE, LOW, is_open
from compiler.geo import Feature, Layer
from compiler.leikkaus import stations
from compiler.objects import Buildings
from compiler.walls import footprint


def bake(footprint_, tags, ways=(), others=(), ground=lambda p: np.full(len(p), 5.)):
    f = Feature('bw1', footprint_, dict(high=3.8, mesh_count=0) | tags)
    model = Buildings.__new__(Buildings)
    model.city = SimpleNamespace(counts=Counter(), land=SimpleNamespace(height=ground),
                                 ways=Layer(ways), buildings=Layer([f, *others]), nodes=Layer([]))
    model.colour, model.distant = {}, {}
    model.by_tile, model.skyline = defaultdict(list), defaultdict(list)
    model.add(f, None)
    (key, (item,)), = model.by_tile.items()
    walls = [Polygon(p[0]) for p in footprint(item, *key, ground)]
    return item, walls, model


def way(line, **tags):
    return Feature('w1', LineString(line), dict(highway='footway') | tags)


@pytest.mark.parametrize('kind', ['roof', 'canopy', 'carport'])
def test_a_path_runs_below_a_roof(kind):
    path = way([(-5, 10), (45, 10)])
    item, walls, _ = bake(box(0, 0, 40, 20), dict(building=kind), [path])
    assert item['mesh'] and item['kind'] == 'station'
    assert walls and all(w.area < .2 for w in walls)
    assert not any(w.dwithin(path.g, 1) for w in walls)


def test_a_shed_beside_it_stays_closed():
    item, walls, model = bake(box(0, 0, 40, 20), dict(building='shed'))
    assert not item['mesh'] and walls == [box(0, 0, 40, 20)]
    assert item['top'] == pytest.approx(8.8) and not model.city.counts['openBuildings']


@pytest.mark.parametrize('tags', [dict(layer='-1'), dict(location='underground'), dict(trimmed=True)])
def test_a_roof_below_the_street_or_cut_for_a_track_stays_as_it_was(tags):
    assert not bake(box(0, 0, 40, 20), dict(building='roof') | tags)[0]['mesh']


def test_a_hall_over_a_railway_waits_for_the_heights_of_its_tracks():
    track = Feature('w1', LineString([(-5, 10), (45, 10)]), dict(railway='rail'))
    assert not bake(box(0, 0, 40, 20), dict(building='roof'), [track])[0]['mesh']


def test_a_roof_on_a_slope_clears_the_uphill_end():
    def slope(p):
        return 5+np.asarray(p)[:, 0]*.1
    item, _, _ = bake(box(0, 0, 10, 10), dict(building='carport'), ground=slope)
    assert item['top'] >= 6+LOW


def test_a_street_below_gets_more_room():
    street = way([(-5, 10), (45, 10)], highway='service')
    item, walls, _ = bake(box(0, 0, 40, 20), dict(building='roof'), [street])
    assert item['top'] >= 5+DRIVE and not any(w.intersects(street.g.buffer(1.5)) for w in walls)


def test_no_post_stands_in_the_house_beside():
    house = Feature('bw2', box(-10, 0, .5, 20), dict(building='house', mesh_count=0))
    _, walls, _ = bake(box(0, 0, 40, 20), dict(building='roof'), others=[house])
    assert walls and not any(w.intersects(house.g) for w in walls)


@pytest.mark.parametrize('tags', [{'min_height': '3.1'}, {'building:min_level': '1'}])
def test_a_lifted_house_opens_below_and_keeps_its_windows(tags):
    item, walls, _ = bake(box(0, 0, 40, 20), dict(building='apartments', floors=4, high=14) | tags)
    assert item['mesh'] and item['kind'] != 'station'
    assert (item['base'], item['top']) == (5, 19)
    assert all(w.area < .2 for w in walls)


def test_a_low_plinth_does_not_lift_a_house():
    assert not bake(box(0, 0, 40, 20), dict(building='house', min_height='0.5'))[0]['mesh']


def test_the_skyline_keeps_the_open_shape():
    item, _, model = bake(box(0, 0, 40, 20), dict(building='roof'))
    (row,), = model.skyline.values()
    assert row[8] == item['tri']


@pytest.mark.parametrize('tags', [dict(building='roof'), dict(building='apartments', min_height='3.1', high=14)])
def test_the_last_pass_over_house_feet_does_not_wall_it_in(tags):
    from base64 import b64decode

    from shapely.affinity import translate

    from compiler.feet import build
    item, _, _ = bake(box(0, 0, 40, 20), tags)
    tri = np.frombuffer(b64decode(item['tri']), '<i2').reshape(-1, 3, 3).astype(np.int64)
    ground = np.full((193, 193), 500, '<i2')
    without_posts = tri[tri[:, :, 1].min(axis=1) > 600]
    for faces in (tri, without_posts):
        assert build(faces, ground, np.full(2, -96.), translate(box(0, 0, 40, 20), -96, -96), (), 500) is None


@pytest.mark.parametrize('ident', ['bw1418293043', 'bw395613727', 'bw322534936'])
def test_a_roof_that_a_station_draws_itself_stays_as_it_was(ident):
    """The client names the first by the number of its outline, the second in full. The rail steps list the third."""
    assert ident in stations()
    assert not is_open(Feature(ident, box(0, 0, 40, 20), dict(building='roof')))


def test_a_plain_house_on_a_slope_gains_height_and_a_hall_over_tracks_does_not():
    slope = lambda p: np.where(np.asarray(p)[:, 0] < 5, 5., 9.)  # noqa: E731
    shape = Polygon([(0, 0), (20, 0), (40, 0), (40, 20), (20, 20), (0, 20)])
    house, _, model = bake(shape, dict(building='shed', floors=1), ground=slope)
    assert house['base'] == 5 and house['top'] == pytest.approx(9+3.8*2/3, abs=.01) and house['floors'] == 2
    assert model.city.counts['hillsideHouses'] == 1
    hall, _, _ = bake(shape, dict(building='roof'), [Feature('w2', LineString([(20, -5), (20, 25)]), dict(railway='rail'))],
                      ground=slope)
    assert hall['top'] == pytest.approx(hall['base']+3.8)
