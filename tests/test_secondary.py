"""Regression walks on the actual compiled city, including the two roof spans."""
import gzip
import json
import subprocess

import numpy as np
import pytest
import shapely as sh

from compiler.geo import GEODATA, OUT, ROOT, Feature, osm
from compiler.secondary import SAUNA, sauna_base, sauna_mesh


def test_portus_clearance_preserves_upper_envelope():
    from compiler.objects import prism
    footprint = sh.box(2146,-2034,2159,-2021)
    sauna = Feature(SAUNA,footprint,dict(ratu=66382,tyyppi='Sauna'))
    assert sauna_base(sauna).contains(sh.Point(2149,-2029))
    assert not sauna_base(sauna).contains(sh.Point(2156,-2029))
    mesh = prism(footprint,.02,11.43)
    new = sauna_mesh(sauna,mesh)
    assert np.array_equal(new[:len(mesh),:,[0,2]],mesh[:,:,[0,2]])
    assert new[:len(mesh),:,1].min() > 6.5
    assert np.isclose(new[:,:,1].min(),.02)
    assert np.isclose(new[:,:,1].max(),11.43)


@pytest.mark.skipif(not (OUT/'paths.rc').exists() or not (GEODATA/'osm/features.jsonl').exists(),
                    reason='requires a local city and matching OSM cache')
def test_layered_approaches():
    ways,_ = osm()
    paths = json.load(gzip.open(OUT/'paths.rc'))
    models = {c['way']:c for c in paths['crossings']}
    if paths.get('pasila'):
        assert 'w731943690' not in models
        west,metro = paths['metrosilta']
        assert west['way']=='w1069674561' and metro['way']=='w731943690'
        assert set(metro['members'])=={'w18382894','w35467086','w17549805','w35467087'}
        assert not any(set(metro['members']).intersection(c.get('members', [c['way']])) for c in models.values())
        rows = np.array(metro['rows'])
        landing = metro['landing']
        # One continuous raised double track from the station to Kulosaari.
        assert 0<landing<len(rows)-1 and np.all(np.diff(rows[:,0])>0)
        np.testing.assert_allclose(rows[0,4:9],[1.925,12.2,12.2,-8.575,10.925])
        np.testing.assert_allclose(rows[landing,:2],[2323.794,-1824.11],atol=.05)
        for side,key in ((-1,'w18382894'),(1,'w35467086')):
            points = rows[:landing+1]
            axis = points[:,:2] + side*points[:,[3,2]]*[-1,1]*points[:,4,None]
            assert sh.hausdorff_distance(sh.LineString(axis),ways.by_id[key].g)<1
        crest = rows[:,5:7].max()
        assert 12.9<crest<13.3
    else:
        metro = models['w731943690']
        crest = max(metro['axis'][5:7])+metro['axis'][7]
    for key,member in [('w1095467437','w631518600'),('w1095467436','w1095467434')]:
        assert member in models[key]['members'] and member not in metro['members']
        assert min(models[key]['axis'][5:7]) > crest+2
    probes = {}
    for ids in ((1095467432,631518600),(1095467434,1075172467),
                (1075172468,1450016886,1095467434),(265932306,792635991),
                (1075187952,1075187953),(1075187951,),(38916813,38355189),
                (4263832,28213037)):
        lines = [ways.by_id[f'w{i}'].g for i in ids]
        line = sh.line_merge(sh.MultiLineString(lines))
        assert line.geom_type == 'LineString'
        for fps in (15,60):
            distance = np.linspace(0,line.length,1+int(np.ceil(line.length*fps/3)))
            probes[f'{ids}@{fps}'] = sh.get_coordinates(sh.line_interpolate_point(line,distance)).tolist()
    result = subprocess.run(['node',ROOT/'compiler/sources/coastcheck/joins.mjs',OUT.parent,'--walk'],
                            input=json.dumps(probes),text=True,capture_output=True,check=True)
    records = json.loads(result.stdout)
    assert len(records) == 2*len(probes)
    assert not [r for r in records if not r['ok']]


def _top(triangles, points):
    """Highest triangle over each centreline sample, ignoring vertical walls."""
    heights = np.full(len(points),-np.inf)
    for tri in triangles:
        plane = tri[:,[0,2]]
        polygon = sh.Polygon(plane)
        if polygon.area < 1e-6:
            continue
        mask = sh.intersects_xy(polygon,*points.T)
        if mask.any():
            u,v,c = np.linalg.solve(np.c_[plane,np.ones(3)],tri[:,1])
            heights[mask] = np.maximum(heights[mask],points[mask]@[u,v]+c)
    return heights


@pytest.mark.skipif(not (OUT/'paths.rc').exists() or not (GEODATA/'osm/features.jsonl').exists(),
                    reason='requires a local city and matching OSM cache')
def test_bryga_walks_clear_rendered_roof():
    import base64
    from compiler.geo import T
    tile = json.load(gzip.open(OUT/'tiles/9_-10.rc'))
    redi = next(b for b in tile['buildings'] if b['id']=='b872803')
    mesh = np.frombuffer(base64.b64decode(redi['tri']),'<i2').reshape(-1,3,3)*.01
    mesh += [(tile['i']+.5)*T,0,(tile['k']+.5)*T]
    ways,_ = osm()
    models = {c['way']:c for c in json.load(gzip.open(OUT/'paths.rc'))['crossings']}
    for key in ('w1095467437','w1095467436'):
        deck = models[key]
        triangles = np.concatenate([np.asarray(v).reshape(-1,3,3) for _,_,v in deck['faces']])
        for member in deck['members']+[src for _,src,_ in deck['faces'][1:]]:
            line = ways.by_id[member].g
            if line.is_ring:
                continue
            pts = sh.get_coordinates(sh.line_interpolate_point(line,np.arange(.05,line.length,.1)))
            y = _top(triangles,pts)
            assert np.isfinite(y).all(),member
            assert np.all(y > _top(mesh,pts)),member
