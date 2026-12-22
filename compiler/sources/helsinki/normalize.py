"""Rebuild local scene inputs from Helsinki public sources."""
import json
from collections import defaultdict

import numpy as np
import rasterio
from shapely import box, force_2d, make_valid, union_all
from shapely.geometry import shape, mapping

from fetch import BBOX, ROOT, RAW, OUT, LAYERS, wfs, dem, sha
from tiles import TILES, walk, models

EXTENT = box(*BBOX)
FACADE = dict(zip('1234567', ['concrete','brick','sheet metal','stone','wood','glass','other']))
FRAME = dict(zip('12345', ['concrete or lightweight concrete','brick','steel','wood','other']))
FIELDS = {
    'trees': 'tunnus kadunnimi puistonnimi paatyyppi suomenknimi suku laji kokoluokka istutusvuosi',
    'buildings': 'ratu vtj_prt tyyppi katunimi_suomi osoitenumero c_kayttark c_rakennusluokka '
                 'c_julkisivu c_rakeaine i_raktilav ratu_vastaavuus_koodi ratu_laatu_koodi',
    'streets': 'paatyyppi alatyyppi materiaali aluetieto alueen_nimi alueen_kayttotarkoitus '
               'osan_leveys muutos_vuosi',
    'water': 'tyyppi'
}


def model_index():
    by_ratu = defaultdict(list)
    for path, matrix in walk(TILES+'tileset.json'):
        for data, triangles in models(path, matrix):
            if data['ratu'] > 0:
                by_ratu[data['ratu']].append((data, triangles))
    return by_ratu


def building(p, geom, index, meshes):
    year = int(p['c_valmpvm'][:4]) if p['c_valmpvm'] else None
    attrs = dict(year=year, floors=p['i_kerrlkm'], facade=FACADE.get(p['c_julkisivu']),
                 material=FRAME.get(p['c_rakeaine']), height_m=None, gml_id=None,
                 base_z=None, roof_z=None, mesh_start=None, mesh_count=0)
    candidates = index.get(p['ratu'], [])
    if len(candidates) != 1 or p['ratu_vastaavuus_koodi'] != 1:
        return attrs
    model, tri = candidates[0]
    if p['vtj_prt'] and model['vtj_prt'] not in (p['vtj_prt'], 'NODATA', '', 'null'):
        return attrs
    lo = tri.min(axis=(0,1))
    hi = tri.max(axis=(0,1))
    envelope = box(*lo[:2], *hi[:2])
    if envelope.intersection(geom.envelope).area < 0.75 * envelope.union(geom.envelope).area:
        return attrs
    attrs.update(gml_id=model['gml_id'], height_m=model['measured_m'],
                 base_z=model['base_z'], roof_z=model['roof_z'],
                 mesh_start=meshes['count'], mesh_count=len(tri))
    meshes['count'] += len(tri)
    meshes['parts'].append(tri)
    return attrs


def polygonal(g):
    if not g.is_valid:
        g = make_valid(g)
    if g.geom_type == 'GeometryCollection':
        g = union_all([p for p in g.geoms if p.geom_type in ('Polygon','MultiPolygon')])
    return g


def normalize(key, index, meshes):
    data = json.loads(wfs(key).read_bytes())
    assert len(data['features']) == data['numberMatched']
    features = []
    ids = set()
    for f in data['features']:
        p = f['properties']
        g = polygonal(force_2d(shape(f['geometry'])))
        if g.is_empty or not g.intersects(EXTENT):
            continue
        if key == 'water':
            g = polygonal(g.intersection(EXTENT))
        if key != 'trees' and g.area == 0:
            continue
        assert g.is_valid and g.geom_type in ('Point','Polygon','MultiPolygon')
        source_id = p[{'streets':'osan_id','water':'tietopalvelu_id'}.get(key,'id')]
        uid = f'{LAYERS[key]}.{source_id}'
        assert source_id is not None and uid not in ids
        ids.add(uid)
        attrs = {k:p[k] for k in FIELDS[key].split()}
        attrs.update(source_id=source_id, wfs_id=f['id'])
        if key == 'buildings':
            attrs.update(building(p, g, index, meshes))
        features.append(dict(type='Feature', id=uid, properties=attrs, geometry=mapping(g)))
    collection = dict(type='FeatureCollection', name=key, features=features,
                      crs=dict(type='name', properties=dict(name='EPSG:3879')))
    with (OUT / (key+'.geojson')).open('w') as stream:
        json.dump(collection, stream, ensure_ascii=False, allow_nan=False, separators=(',',':'))
    print(key, len(features), flush=True)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    with rasterio.open(dem()) as terrain:
        assert terrain.crs.to_epsg() == 3879 and tuple(terrain.bounds) == BBOX
        assert terrain.res == (1,1) and terrain.nodata == -32767
    index = model_index()
    meshes = dict(parts=[], count=0)
    for key in LAYERS:
        normalize(key, index, meshes)
    # Retain centimetre precision at large Finnish grid eastings.
    origin = np.array([25500000,6674000,0], dtype='float64')
    triangles = (np.concatenate(meshes['parts'])-origin).astype('float32')
    np.savez_compressed(OUT/'buildings_lod2.npz', origin=origin, triangles=triangles)
    print(len(meshes['parts']), 'meshes', len(triangles), 'triangles')
    inputs = {p.name[:-5]: json.loads(p.read_bytes()) for p in sorted(RAW.glob('*.json'))
              if p.name.endswith(('.json.json','.glb.json','.geojson.json','.tif.json'))}
    outputs = {p.name: sha(p) for p in sorted(OUT.iterdir()) if p.is_file()}
    (ROOT/'manifest.json').write_text(json.dumps(dict(bbox=BBOX, inputs=inputs, outputs=outputs),
                                                indent=2, sort_keys=True))


if __name__ == '__main__':
    main()
