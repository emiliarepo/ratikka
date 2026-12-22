import json

import numpy as np
import pytest
import rasterio
import shapely as sh
from shapely.geometry import mapping, shape

from compiler.sources.extent.build import (CACHE, OUT, bounds, buildings, coverage, digest, terrain, water)


def test_negative_tiles_share_exact_edges():
    assert bounds((-42,-39,39,13)) == (25488936,6670504,25504488,6680488)
    west = bounds((-2,-1,-1,0))
    east = bounds((-1,-1,0,0))
    assert west[2] == east[0] == 25496808
    assert east[1:] == (6673000,25497000,6673192)
    with pytest.raises(ValueError):
        bounds((-1,-1,-1,1))


def test_off_route_cells_distinguish_missing_roads_from_missing_city():
    city = sh.box(*bounds((-2,-1,-1,0)))
    road = sh.LineString([(25496812,6673010),(25496900,6673010)])
    left,right,empty = coverage((-2,-1,1,0),city,dict(roads=[road],streets=[]))
    assert left == dict(x=-2,z=-1,municipal_m2=36864,roads=0,streets=0)
    assert right == dict(x=-1,z=-1,municipal_m2=0,roads=1,streets=0)
    assert empty == dict(x=0,z=-1,municipal_m2=0,roads=0,streets=0)


def test_missing_registry_keeps_osm_footprints_without_inventing_heights():
    city = sh.box(0,0,10,10)
    school = sh.box(-30,0,-10,10)
    shed = sh.box(-60,0,-55,5)
    result = buildings(dict(features=[]),city,[
        [('hsy1',school,dict(floors=2))],
        [('w3',school.buffer(.1),{}),('w5',shed,{})]])
    assert [f['id'] for f in result['features']] == ['hsy1','w5']
    assert result['features'][1]['properties'] == dict(source_id='w5',mesh_count=0)


def test_coast_crossing_city_edge_preserves_island_and_water_seam():
    area = sh.box(-10,-10,10,10)
    city = sh.box(0,-10,10,10)
    old = sh.box(0,-10,10,0)
    coast = [sh.LineString([(-12,0),(12,0)]),sh.LineString(
        [(-8,-8),(-6,-8),(-6,-6),(-8,-6),(-8,-8)])]
    result = water(area,city,coast,[],dict(features=[dict(geometry=mapping(old))]))
    extension = shape(result['features'][1]['geometry'])
    assert extension.intersection(old).area == 0
    assert old.union(extension).equals(sh.box(-10,-10,10,0).difference(sh.box(-8,-8,-6,-6)))


def test_terrain_retains_zeroes_and_rejects_uncovered_pixels(tmp_path):
    city = tmp_path/'city.tif'
    with rasterio.open(city,'w',driver='GTiff',width=2,height=2,count=1,dtype='float32',
                       crs=3879,transform=rasterio.transform.from_origin(1,3,1,1),nodata=-9999) as dst:
        dst.write(np.array([[0,1],[2,3]],dtype='float32'),1)
    result = terrain(sh.box(1,1,3,3),[],city,tmp_path/'ok')
    assert result == {'1':4,'2':0,'10':0}
    with rasterio.open(tmp_path/'ok/terrain.tif') as src:
        assert src.read(1).tolist() == [[0,1],[2,3]]
    with pytest.raises(ValueError,match='Missing elevation'):
        terrain(sh.box(0,1,3,3),[],city,tmp_path/'gap')


@pytest.mark.skipif(not (OUT/'manifest.json').exists(),reason='Run compiler/sources/extent/build.py first')
def test_real_assembly():
    manifest = json.loads((OUT/'manifest.json').read_bytes())
    for name,sha in manifest['outputs'].items():
        assert digest(OUT/name) == sha
    rows = json.loads((OUT/'coverage.json').read_bytes())
    x,z,right,bottom = manifest['tiles']
    assert len(rows) == (right-x)*(bottom-z)
    assert any(r['municipal_m2']==0 and r['buildings'] and r['roads'] for r in rows)
    assert any(r['water'] and not r['roads'] for r in rows)
    if manifest['tiles'] != [-42,-39,39,13]:
        return
    assert manifest['pixels']['10'] == 0
    by_cell = {(r['x'],r['z']):r for r in rows}
    assert by_cell[-40,-10]['buildings'] == 8
    assert by_cell[0,-35]['roads'] == 26
    assert by_cell[-30,-20]['water'] and not by_cell[-30,-20]['roads']
    routes = CACHE/'hsl/lines.json'
    if routes.exists():
        shapes = json.loads(routes.read_bytes())['routes']
        with rasterio.open(OUT/'helsinki/raw/coverage.tif') as mask:
            for direction in ('15-0','15-1'):
                assert {int(v[0]) for v in mask.sample(shapes[direction]['points'])} == {1,2}


def test_preserve_surface_buildings_and_exclude_garages_below_the_street():
    from compiler.sources.extent.build import below_street, osm_properties
    for key in ('historic','heritage','start_date','min_height','building:min_level','building:part','bridge','tunnel'):
        assert osm_properties({'building':'apartments',key:'1'})[key]=='1'
    for use in ('garage', 'yes'):
        tags = dict(building=use, parking='underground', layer='-1')
        p = osm_properties(tags)
        assert p['parking'] == tags['parking'] and p['layer'] == '-1'
        assert below_street(p)
        assert not below_street(osm_properties(dict(tags, location='surface')))
        assert not below_street(osm_properties({**tags,'building:levels':'3'}))
    assert below_street(osm_properties(dict(building='yes', location='underground')))
    for tags in [dict(layer='-1'),dict(parking='underground'),
                 {'building:levels:underground':'2','building:levels':'3'}]:
        assert not below_street(osm_properties(dict(tags,building='yes')))
    data = buildings({'features':[]},sh.box(0,0,1,1),
                     [[('w1',sh.box(2,2,4,4),p),('w2',sh.box(5,5,7,7),dict(floors=2))]])
    assert [f['id'] for f in data['features']] == ['w2']


def test_verify_required_bytes_independently_of_ground_inventory(tmp_path):
    from compiler.sources.extent.build import verify_base
    sheet = tmp_path/'sheet.tif'
    sheet.write_bytes(b'checked terrain')
    pins = {sheet.name:digest(sheet)}
    for acquisition in ({}, {'bridges/123.pdf':{'cached':'different time'}}):
        (tmp_path/'ground.json').write_text(json.dumps(acquisition))
        verify_base(tmp_path,pins)
    sheet.write_bytes(b'changed terrain')
    with pytest.raises(ValueError,match='Unexpected SHA-256'):
        verify_base(tmp_path,pins)
    sheet.unlink()
    with pytest.raises(FileNotFoundError):
        verify_base(tmp_path,pins)


def test_western_extension_retains_existing_edges_and_includes_terminal_tracks():
    from qa.kivenlahti_sources import expand
    old = (-63,-39,40,13)
    assert expand(old,[(-17521.23386,1407.4665),(-15000,3178.8632)]) == (-92,-39,40,17)
    assert expand(old,[(-63*192,-39*192)]) == old
    assert expand(old,[(40*192,13*192)]) == (-63,-39,41,14)


def test_kivenlahti_dem_opt_in_and_priority(tmp_path, monkeypatch):
    from compiler.sources.extent import build
    monkeypatch.setattr(build,'PINS',{'nls/L4131.tif':'unused'})
    monkeypatch.setattr(build,'__file__',str(tmp_path/'build.py'))
    (tmp_path/'sheets.sha256').write_text('')
    for name in ('nls/L4131.tif',build.WEST_SHEET):
        path = tmp_path/name
        path.parent.mkdir()
        with rasterio.open(path,'w',driver='GTiff',width=2,height=2,count=1,dtype='float32',
                           crs=3879,transform=rasterio.transform.from_origin(1,3,1,1)) as dst:
            dst.write(np.ones((2,2),dtype='float32'),1)
    area = sh.box(1,1,3,3)
    assert list(build.sheets(area,True,cache=tmp_path)) == ['nls/L4131.tif']
    with pytest.raises(ValueError,match='Unexpected SHA-256'):
        build.sheets(area,True,cache=tmp_path,kivenlahti=True)
    monkeypatch.setattr(build,'WEST_HASH',digest(tmp_path/build.WEST_SHEET))
    assert list(build.sheets(area,True,cache=tmp_path,kivenlahti=True)) == [
        'nls/L4131.tif',build.WEST_SHEET]


def test_regional_margin_around_metro_and_ring_rail():
    from compiler.sources.extent.build import REGIONAL_INNER, T
    left, top, right, bottom = (i*T for i in REGIONAL_INNER)
    # Extremes of both rail walks and the eastern and western Metro supplements.
    # Kauklahti station on the coast line is the furthest west.
    assert min(-17521.234-left, -19173-left, -17334.062-top,
               right-11071.087, bottom-3178.864) >= 1500


def test_trains_run_out_of_sight_past_the_edge():
    from compiler.sources.extent.build import REGIONAL_INNER, REGIONAL_STRIP, REGIONAL_TILES, T
    # The client draws a train up to 520 m away, and it is gone 38 m before its track ends.
    assert (REGIONAL_INNER[0]-REGIONAL_TILES[0])*T >= 520+38
    assert (REGIONAL_INNER[1]-REGIONAL_TILES[1])*T >= 520+38
    inner, outer = sh.box(*REGIONAL_INNER), sh.box(*REGIONAL_TILES)
    strip = [sh.box(i, k, i+1, k+1) for i, k in REGIONAL_STRIP]
    assert all(outer.covers(t) and not t.intersection(inner).area for t in strip)
    # One strip in the west and one in the north, each from the edge to the end of the tiles.
    west, north = sorted(sh.get_parts(sh.union_all(strip)), key=lambda g: g.bounds[0])
    assert west.bounds[0] == outer.bounds[0] and west.intersection(inner).length == 1
    assert north.bounds[1] == outer.bounds[1] and north.intersection(inner).length == 1


def test_regional_survey_priority_and_integrity(tmp_path, monkeypatch):
    from compiler.sources.extent import build
    monkeypatch.setattr(build, 'PINS', {})
    monkeypatch.setattr(build, '__file__', str(tmp_path/'build.py'))
    (tmp_path/'sheets.sha256').write_text('')
    for name in [*build.REGIONAL_SHEETS, build.WEST_SHEET]:
        path = tmp_path/name
        path.parent.mkdir(parents=True, exist_ok=True)
        with rasterio.open(path, 'w', driver='GTiff', width=2, height=2, count=1,
                           dtype='float32', crs=3879,
                           transform=rasterio.transform.from_origin(1,3,1,1)) as dst:
            dst.write(np.ones((2,2), dtype='float32'), 1)
        if name == build.WEST_SHEET:
            monkeypatch.setattr(build, 'WEST_HASH', digest(path))
        else:
            monkeypatch.setitem(build.REGIONAL_SHEETS, name, digest(path))
    area = sh.box(1,1,3,3)
    records = build.sheets(area, True, cache=tmp_path, regional=True)
    assert list(records) == ['nls/L4141.tif', 'nls/L4143.tif',
                             'extent/raw/L4131D.tif', 'extent/raw/L4131F.tif',
                             'extent/raw/L4134B.tif', 'extent/raw/L4134D.tif',
                             'extent/raw/L4134F.tif', build.WEST_SHEET]
    (tmp_path/'nls/L4143.tif').write_bytes(b'changed')
    with pytest.raises(ValueError, match='Unexpected SHA-256'):
        build.sheets(area, True, cache=tmp_path, regional=True)


def test_second_extract_completes_ways_cut_at_the_edge(tmp_path):
    import osmium
    from compiler.sources.extent.build import merge
    header = '<osm version="0.6">'
    node = '<node id="{0}" version="1" lat="60.1" lon="24.{0}"/>'
    way = '<way id="7" version="1"><nd ref="1"/><nd ref="2"/><tag k="highway" v="path"/></way>'
    (tmp_path/'a.osm').write_text(header+node.format(1)+way+'</osm>')
    (tmp_path/'b.osm').write_text(header+node.format(1)+node.format(2)+way+'</osm>')
    out = tmp_path/'out.osm.pbf'
    for _ in range(2):
        merge(out, tmp_path/'a.osm', tmp_path/'b.osm')
    found = [obj.is_way() and [n.location.valid() for n in obj.nodes]
             for obj in osmium.FileProcessor(out).with_locations()]
    assert found == [False, False, [True, True]]
