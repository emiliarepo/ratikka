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
