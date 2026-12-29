"""Only previously unclassified ground can inherit relation cover."""
from types import SimpleNamespace

import numpy as np
import pytest
from rasterio.transform import Affine
from shapely import LineString, Point, box

from compiler import landcover
from compiler.geo import Feature, Layer
from compiler.layout import (CYCLE, FLOWERS, GRASS, PAVE, ROAD, SHRUB, STONE, WOOD)
from compiler.space import paint, street_entries


@pytest.mark.parametrize('tags,material',[
    ({'natural':'scrub'},SHRUB), ({'natural':'wood'},WOOD),
    ({'landuse':'flowerbed','leisure':'garden'},FLOWERS),
    ({'landuse':'grass'},GRASS), ({'leisure':'park'},GRASS),
    ({'leisure':'garden','access':'private'},GRASS),
    ({'landuse':'residential'},None), ({'landuse':'forest','level':'1'},None),
    ({'leisure':'park','surface':'asphalt'},None),
    ({'leisure':'garden','building':'yes'},None),
    ({'leisure':'garden','bridge':'yes'},None),
    ({'landuse':'grass','highway':'footway'},None),
    ({'landuse':'grass','amenity':'parking'},None),
])
def test_evidence(tags,material):
    assert landcover.cover(tags)==material


@pytest.mark.parametrize('factor',[1,3])
def test_holes_reserves_and_priorities(monkeypatch,factor):
    ring = box(0,0,40,40).difference(box(1,1,5,5))
    patch = Feature('r17',ring,dict(material=WOOD,priority=0))
    monkeypatch.setattr(landcover,'relations',lambda: [patch])
    monkeypatch.setattr(landcover,'hsy_features',lambda *a,**k: ())
    def layer(g,**tags):
        return Layer([Feature('test',g,tags)])
    empty = Layer([])
    mapped = [Feature(str(i),box(0,20+i*3,40,23+i*3),dict(material=m,priority=i+1))
              for i,m in enumerate((GRASS,ROAD,CYCLE,PAVE,STONE))]
    city = SimpleNamespace(surfaces=Layer(mapped),counts={},grass_beds=empty,
        tracks=layer(LineString([(10,0),(10,20)])),platforms=layer(box(15,1,18,4)),
        bridges=layer(box(20,1,23,4)),crossings=layer(box(25,1,28,4)),
        land=SimpleNamespace(sea=layer(box(30,1,33,4))),
        ways=layer(LineString(box(1,10,5,14).exterior.coords),place='square'),
        buildings=layer(box(15,10,18,14)),trees=layer(Point(25,12)),nodes=empty)
    shape = (40*factor,)*2
    transform = Affine.scale(1/factor)
    before = paint(street_entries(city),shape,transform)
    landcover.complete(city)
    after = paint(street_entries(city),shape,transform)
    assert np.array_equal(before[before!=0],after[before!=0])
    assert city.surfaces.by_id['r17'].g.is_valid
    for x,z in [(2,2),(10,2),(16,2),(21,2),(26,2),(31,2),(2,12),(16,12),(25,12)]:
        assert after[z*factor,x*factor]==0
    assert after[18*factor,35*factor]==WOOD


def test_pbf_recovers_relation_with_hole_and_checks_source(tmp_path,monkeypatch):
    import hashlib
    import json
    import osmium
    from pyproj import Transformer
    from compiler.geo import ORIGIN

    folder = tmp_path/'osm'
    folder.mkdir()
    source = folder/'Helsinki.osm.pbf'
    to_wgs = Transformer.from_crs(3879,4326,always_xy=True)
    with osmium.SimpleWriter(str(source)) as writer:
        for i,(x,z) in enumerate([(0,0),(40,0),(40,40),(0,40),
                                  (5,5),(10,5),(10,10),(5,10)],1):
            location = to_wgs.transform(ORIGIN[0]+x,ORIGIN[1]-z)
            writer.add_node(osmium.osm.mutable.Node(id=i,location=location))
        for i,nodes in enumerate(([1,2,3],[3,4,1],[5,6,7,8,5]),1):
            writer.add_way(osmium.osm.mutable.Way(id=i,nodes=nodes))
        writer.add_relation(osmium.osm.mutable.Relation(id=123,
            members=[('w',1,'outer'),('w',2,'outer'),('w',3,'inner')],
            tags={'type':'multipolygon','leisure':'garden'}))
    digest = hashlib.sha256(source.read_bytes()).hexdigest()
    (folder/'manifest.json').write_text(json.dumps({'source':{'sha256':digest}}))
    monkeypatch.setattr(landcover,'GEODATA',tmp_path)
    patch, = landcover.relations()
    assert patch.id=='r123' and patch.get('material')==GRASS
    assert patch.g.contains(Point(20,20)) and not patch.g.contains(Point(8,8))
    source.write_bytes(b'wrong edition')
    with pytest.raises(ValueError,match='OSM source changed'):
        list(landcover.relations())


def test_coastal_cover_releases_query_indexes(monkeypatch):
    import shapely as sh

    sea = Layer([Feature('sea', box(-100,-100,100,0).difference(box(0,-10,10,0)), {})])
    patches = [
        Feature('inland', box(1,-8,9,-2), dict(material=WOOD, priority=-2)),
        Feature('coast', box(20,-5,30,5), dict(material=WOOD, priority=-2)),
        Feature('submerged', box(40,-5,50,-1), dict(material=WOOD, priority=-2)),
    ]
    monkeypatch.setattr(landcover, 'relations', lambda: ())
    monkeypatch.setattr(landcover, 'hsy_features', lambda root, pattern='*', **_: iter(patches))
    empty = Layer([])
    city = SimpleNamespace(surfaces=empty, counts={}, grass_beds=empty, tracks=empty,
        platforms=empty, bridges=empty, crossings=empty, nodes=empty, ways=empty,
        buildings=empty, trees=Layer([Feature('tree', Point(30.5,3), {})]),
        land=SimpleNamespace(sea=sea))
    landcover.complete(city)
    assert [f.id for f in city.surfaces] == ['coast', 'inland']
    assert city.surfaces.by_id['inland'].g.equals(patches[0].g)
    expected = box(20,0,30,5).difference(Point(30.5,3).buffer(1, quad_segs=4))
    assert city.surfaces.by_id['coast'].g.equals(expected)
    assert not any(sh.is_prepared(f.g) for f in patches)


def painted(monkeypatch, cover, buildings, surfaces=()):
    """Materials of 40 by 40 m after the land cover, one cell per metre, addressed as [z, x]."""
    monkeypatch.setattr(landcover, 'relations', lambda: ())
    monkeypatch.setattr(landcover, 'hsy_features', lambda root=None, pattern='*', **_: iter(
        cover if pattern == '*' else ()))
    empty = Layer([])
    city = SimpleNamespace(surfaces=Layer(surfaces), counts={}, grass_beds=empty, tracks=empty, platforms=empty,
        bridges=empty, crossings=empty, nodes=empty, ways=empty, trees=empty, buildings=Layer(buildings),
        land=SimpleNamespace(sea=empty))
    landcover.complete(city)
    return paint(street_entries(city), (40, 40), Affine.identity())


def aerial(name, g, material):
    return Feature('hsy:'+name, g, dict(material=material, priority={PAVE: -2.9}.get(material, -2.6), source='hsy'))


# Walls stand at x=20. The aerial land cover sees them a metre farther east than the register.
TOWN = Feature('town', box(20, 0, 38, 40), dict(floors=5))
VILLA = Feature('villa', box(20, 10, 30, 20), dict(floors=2))


def test_pavement_reaches_the_wall_of_a_town_house(monkeypatch):
    # The street survey stops two metres from the wall, as it does along Töölö's curved houses.
    survey = Feature('walk', box(0, 0, 18, 40), dict(material=ROAD, priority=5))
    out = painted(monkeypatch, [aerial('yard', box(0, 0, 19, 40), PAVE)], [TOWN], [survey])
    assert (out[:, 18:20] == PAVE).all()
    assert (out[:, :18] == ROAD).all()
    assert (out[:, 20:] == 0).all()


def test_a_mapped_lawn_beside_a_town_house_stays(monkeypatch):
    lawn = aerial('lawn', box(17, 10, 20, 30), GRASS)
    paving = aerial('yard', box(0, 0, 20, 40).difference(lawn.g), PAVE)
    out = painted(monkeypatch, [paving, lawn], [TOWN])
    assert (out[10:30, 17] == GRASS).all()
    assert not (out[10:30, 17:20] == PAVE).any()
    assert (out[:9, 17:20] == PAVE).all()


def test_paving_that_ends_short_of_a_wall_stays_there(monkeypatch):
    # The cover leaves a wide strip open. Nothing says that it is paved.
    out = painted(monkeypatch, [aerial('yard', box(0, 0, 16, 40), PAVE)], [TOWN])
    assert (out[:, 16:20] == 0).all()


@pytest.mark.parametrize('floors,wall', [(2, 0), (None, 0), (3, PAVE)])
def test_a_villa_keeps_the_ground_along_its_walls(monkeypatch, floors, wall):
    house = Feature('villa', VILLA.g, dict(floors=floors))
    out = painted(monkeypatch, [aerial('yard', box(0, 0, 40, 40), PAVE)], [house])
    assert out[15, 19] == wall
    assert out[15, 17] == PAVE


def test_planting_keeps_its_distance_from_every_wall(monkeypatch):
    out = painted(monkeypatch, [aerial('lawn', box(0, 0, 40, 40), GRASS)], [TOWN])
    assert (out[:, 19] == 0).all() and (out[:, 17] == GRASS).all()


def test_a_yard_with_one_steep_corner_stays_paved_and_a_rock_face_does_not():
    class Slope:
        """Level ground that falls steeply between x = 0 and `foot`."""
        def __init__(self, foot):
            self.foot = foot

        def height(self, p):
            return -np.clip(np.atleast_2d(p)[:, 0], 0, self.foot)*1.

    yard = box(-6, 0, 14, 10)
    assert not landcover.rocky(Slope(5), yard)  # Its middle lies on the slope
    assert landcover.rocky(Slope(14), yard)
    assert landcover.rocky(Slope(14), box(5, 5, 5.2, 5.2))  # Smaller than the spacing of the samples


def test_a_level_middle_rules_out_rock_without_sampling_the_whole_yard():
    samples = []

    def height(points):
        samples.extend(map(tuple, points))
        return np.full(len(points), 5., dtype='f4')

    assert not landcover.rocky(SimpleNamespace(height=height), box(0, 0, 100, 100))
    assert sorted(samples) == [(50, 50), (50, 52), (52, 50)]


def test_a_strip_along_the_top_of_a_wall_stays_paved():
    class Step:
        """A step of 3 m along x = y, with a level landing in the middle."""
        def height(self, p):
            x, y = np.atleast_2d(p).T
            return np.where((x > y) & (abs(y-17) > 4), -3., 0.)

    assert not landcover.rocky(Step(), LineString([(0, 0), (34, 34)]).buffer(.3))
