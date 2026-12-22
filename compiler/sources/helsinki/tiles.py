"""Decode the city's public untextured LoD2 representation of the urban model."""
from concurrent.futures import ThreadPoolExecutor
import json
import struct
from urllib.parse import urljoin

import DracoPy
import numpy as np
from pyproj import Transformer

from fetch import acquire, BBOX

TILES = 'https://kartta.hel.fi/3d/datasource-data/16fc3fd5-df6d-4f48-bfd5-9aeee430a02f/'
bounds = np.radians(Transformer.from_crs(3879,4326,always_xy=True).transform_bounds(*BBOX))
project = Transformer.from_crs(4978, 3879, always_xy=True)


def tile(url, magic):
    if not url.startswith(TILES):
        raise ValueError(url)
    return acquire('lod2_'+url.removeprefix(TILES).replace('/', '_'), url, magic)


def walk(url, node=None, matrix=np.eye(4), detail=None):
    if node is None:
        node = json.loads(tile(url, b'asset').read_bytes())['root']
    a, b, c, d, *_ = node['boundingVolume']['region']
    clip = bounds if detail is None else detail
    if a > clip[2] or b > clip[3] or c < clip[0] or d < clip[1]:
        return
    if 'transform' in node:
        matrix = matrix @ np.reshape(node['transform'], (4,4)).T
    # REPLACE hierarchy. Level 15 already has individual buildings and roofs.
    if node.get('children') and not (detail is None and url.split('/')[-3] == '15' and 'content' in node):
        for child in node['children']:
            yield from walk(url, child, matrix, detail)
    elif 'content' in node:
        link = urljoin(url, node['content']['uri'])
        if link.endswith('.json'):
            yield from walk(link, None, matrix, detail)
        else:
            yield tile(link, b'glTF'), matrix


def leaves(clip):
    """Every finest tile inside the bounds, with its placement. Reads each level at once."""
    found, level = [], [(TILES+'tileset.json', None, np.eye(4))]

    def below(job):
        url, node, matrix = job
        if node is None:
            node = json.loads(tile(url, b'asset').read_bytes())['root']
        a, b, c, d, *_ = node['boundingVolume']['region']
        if a > clip[2] or b > clip[3] or c < clip[0] or d < clip[1]:
            return []
        if 'transform' in node:
            matrix = matrix @ np.reshape(node['transform'], (4,4)).T
        if node.get('children'):
            return [(url, child, matrix) for child in node['children']]
        if 'content' not in node:
            return []
        link = urljoin(url, node['content']['uri'])
        if link.endswith('.json'):
            return [(link, None, matrix)]
        found.append((link, matrix))
        return []
    with ThreadPoolExecutor(6) as pool:
        while level:
            level = [job for jobs in pool.map(below, level) for job in jobs]
        found.sort(key=lambda row: row[0])
        yield from zip(pool.map(lambda row: tile(row[0], b'glTF'), found), (m for _, m in found))


def models(path, matrix):
    glb = path.read_bytes()
    size = struct.unpack_from('<I', glb, 12)[0]
    doc = json.loads(glb[20:20+size])
    binary = memoryview(glb)[28+size:]
    table = doc['extensions']['EXT_structural_metadata']['propertyTables'][0]
    props = table['properties']

    def view(index):
        v = doc['bufferViews'][index]
        start = v.get('byteOffset', 0)
        return binary[start:start+v['byteLength']]

    def strings(key):
        offsets = np.frombuffer(view(props[key]['stringOffsets']), '<u4')
        data = view(props[key]['values'])
        return [bytes(data[a:b]).decode() for a,b in zip(offsets, offsets[1:])]

    ids = strings('id')
    ratus = np.frombuffer(view(props['RATU']['values']), '<i4')
    heights = np.frombuffer(view(props['height']['values']), '<f8')
    statuses = strings('height.status')
    prts = strings('VTJ_PRT')
    assert len(doc['meshes']) == 1 and np.allclose(doc['nodes'][0]['matrix'], np.eye(4).ravel())
    assert np.allclose(matrix[:3,:3], np.eye(3))
    for primitive in doc['meshes'][0]['primitives']:
        draco = primitive['extensions']['KHR_draco_mesh_compression']
        mesh = DracoPy.decode(bytes(view(draco['bufferView'])))
        # glTF Y-up -> tiles Z-up -> geocentric -> projected, all in float64.
        x, y, z = mesh.points.astype(float).T
        a, b, c = matrix[:3,3]
        xyz = np.column_stack(project.transform(x+a, -z+b, y+c))
        fid = draco['attributes']['_FEATURE_ID_0']
        indices = next(attr['data'] for attr in mesh.attributes if attr['unique_id']==fid)
        index = np.rint(indices.ravel()).astype(int).reshape(-1, 3)
        assert np.all(index == index[:, :1])
        for i in np.unique(index):
            tri = xyz.reshape(-1,3,3)[index[:,0]==i]
            low, high = tri[:,:,2].min(), tri[:,:,2].max()
            yield dict(gml_id=ids[i], ratu=int(ratus[i]), vtj_prt=prts[i],
                       measured_m=round(float(heights[i]),3) if statuses[i]=='measured' and
                       0.1 < heights[i] < 300 else None, base_z=round(float(low),3),
                       roof_z=round(float(high),3)), tri
