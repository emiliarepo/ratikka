"""Extract georeferenced, textured Helsinki LoD2 buildings from Kartta."""
import argparse
from datetime import datetime, timezone
import hashlib
import io
import json
from pathlib import Path
import shutil
import struct
import subprocess
import sys
from urllib.parse import urljoin

import numpy as np
from PIL import Image
from pyproj import Transformer
import requests

HERE = Path(__file__).resolve().parent
CACHE = HERE.parents[2] / '.local/sources/textured'
sys.path.insert(0, str(CACHE / 'deps'))
import DracoPy

BASE = 'https://kartta.hel.fi/3d/datasource-data/e5e7158a-52df-45a1-9be0-1be8f2828abd/'
CREDIT = ('Helsingin kaupunki, textured LoD2 buildings, https://kartta.hel.fi/3d/ '
          'CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ '
          'Selected, reprojected and transcoded')
PROJECT = Transformer.from_crs(4978, 3879, always_xy=True)
SESSION = requests.Session()


def fetch(url, sources):
    key = url.removeprefix(BASE)
    if not url.startswith(BASE) or '..' in key or not key.endswith(('.glb', '.json')):
        raise ValueError(url)
    path = CACHE / key.replace('/', '_')
    if not path.exists():
        response = SESSION.get(url, timeout=60)
        response.raise_for_status()
        data = response.content
        if key.endswith('.json'):
            json.loads(data)
        elif data[:4] != b'glTF':
            raise ValueError(url)
        path.write_bytes(data)
    data = path.read_bytes()
    sources[url] = dict(sha256=hashlib.sha256(data).hexdigest(),
                        cached_at=datetime.fromtimestamp(path.stat().st_mtime, timezone.utc).isoformat())
    return data


def leaves(bounds, sources, url=BASE+'tileset.json', node=None, matrix=np.eye(4)):
    if node is None:
        node = json.loads(fetch(url, sources))['root']
    w, s, e, n = bounds
    a, b, c, d, *_ = node['boundingVolume']['region']
    if a > e or b > n or c < w or d < s:
        return
    if 'transform' in node:
        matrix = matrix @ np.reshape(node['transform'], (4, 4)).T
    if node.get('children'):
        for child in node['children']:
            yield from leaves(bounds, sources, url, child, matrix)
    elif 'content' in node:
        uri = urljoin(url, node['content']['uri'])
        if uri.endswith('.json'):
            yield from leaves(bounds, sources, uri, None, matrix)
        else:
            yield uri, matrix


def jpeg(data, size):
    basis = CACHE / 'node_modules/three/examples/jsm/libs/basis'
    module = CACHE / 'basis_transcoder.cjs'
    shutil.copyfile(basis / 'basis_transcoder.js', module)
    shutil.copyfile(basis / 'basis_transcoder.wasm', CACHE / 'basis_transcoder.wasm')
    rgba = subprocess.check_output(['node', HERE / 'decode.cjs', module], input=data)
    im = Image.frombytes('RGBA', size, rgba)
    out = io.BytesIO()
    im.convert('RGB').save(out, 'JPEG', quality=92, subsampling=0)
    return out.getvalue()


class Building:
    def __init__(self, info):
        self.binary = bytearray()
        self.doc = dict(asset=dict(version='2.0', copyright=CREDIT),
                        nodes=[dict(name=str(info['ratu']), mesh=0, extras=info)],
                        meshes=[dict(primitives=[])], scenes=[dict(nodes=[0])], scene=0,
                        accessors=[], bufferViews=[], materials=[])

    def view(self, data):
        views = self.doc['bufferViews']
        views.append(dict(buffer=0, byteLength=len(data), byteOffset=len(self.binary)))
        self.binary.extend(data)
        self.binary.extend(bytes(-len(data) % 4))
        return len(views)-1

    def attribute(self, values):
        values = values.astype('<f4')
        acc = dict(bufferView=self.view(values.tobytes()), count=len(values),
                   componentType=5126, type=f'VEC{values.shape[1]}',
                   min=values.min(axis=0).tolist(), max=values.max(axis=0).tolist())
        self.doc['bufferViews'][acc['bufferView']]['target'] = 34962
        self.doc['accessors'].append(acc)
        return len(self.doc['accessors'])-1

    def add(self, xyz, uv, mat, tile, view):
        attrs = dict(POSITION=self.attribute(xyz))
        pbr = mat['pbrMetallicRoughness'].copy()
        if 'baseColorTexture' in pbr:
            attrs['TEXCOORD_0'] = self.attribute(uv)
            tex = tile['textures'][pbr['baseColorTexture']['index']]
            img = tile['images'][tex['extensions']['KHR_texture_basisu']['source']]
            dims = img['extras']
            data = jpeg(view(img['bufferView']), (dims['width'], dims['height']))
            i = len(self.doc.setdefault('images', []))
            self.doc['images'].append(dict(bufferView=self.view(data), mimeType='image/jpeg'))
            self.doc.setdefault('samplers', []).append(tile['samplers'][tex['sampler']])
            self.doc.setdefault('textures', []).append(dict(source=i, sampler=i))
            pbr['baseColorTexture'] = dict(index=i)
        self.doc['meshes'][0]['primitives'].append(dict(
            attributes=attrs, material=len(self.doc['materials'])))
        self.doc['materials'].append(dict(pbrMetallicRoughness=pbr, doubleSided=True))

    def save(self, path):
        self.doc['buffers'] = [dict(byteLength=len(self.binary))]
        data = json.dumps(self.doc, separators=(',', ':')).encode()
        data += b' ' * (-len(data) % 4)
        with path.open('wb') as f:
            f.write(struct.pack('<4sIII4s', b'glTF', 2, 28+len(data)+len(self.binary),
                                len(data), b'JSON'))
            f.write(data)
            f.write(struct.pack('<I4s', len(self.binary), b'BIN\0'))
            f.write(self.binary)


def extract(data, matrix, wanted, origin):
    length = struct.unpack_from('<I', data, 12)[0]
    tile = json.loads(data[20:20+length])
    binary = memoryview(data)[28+length:]

    def view(i):
        desc = tile['bufferViews'][i]
        offset = desc.get('byteOffset', 0)
        return binary[offset:offset+desc['byteLength']]

    props = tile['extensions']['EXT_structural_metadata']['propertyTables'][0]['properties']

    def string(key, i):
        prop = props[key]
        a, b = np.frombuffer(view(prop['stringOffsets']), '<u4')[i:i+2]
        return bytes(view(prop['values'])[a:b]).decode()

    ratus = np.frombuffer(view(props['RATU']['values']), '<i4')
    if not wanted.intersection(ratus):
        return
    if len(tile['meshes']) != 1 or not np.allclose(tile['nodes'][0]['matrix'], np.eye(4).ravel()):
        raise ValueError('Unexpected glTF node transform')
    parts = {}
    for prim in tile['meshes'][0]['primitives']:
        draco = prim['extensions']['KHR_draco_mesh_compression']
        mesh = DracoPy.decode(bytes(view(draco['bufferView'])))
        attrs = {a['unique_id']: a['data'] for a in mesh.attributes}
        ids = attrs[draco['attributes']['_FEATURE_ID_0']].ravel()[mesh.faces]
        if not np.all(ids == ids[:, :1]):
            raise ValueError('Mixed features in triangle')
        for feature in np.unique(ids).astype(int):
            ratu = int(ratus[feature])
            if ratu not in wanted:
                continue
            idx = mesh.faces[ids[:, 0] == feature].ravel()
            x, y, z = mesh.points[idx].astype(float).T
            ecef = matrix[:3, :3] @ np.stack((x, -z, y)) + matrix[:3, 3:4]
            east, north, h = PROJECT.transform(*ecef)
            xyz = np.column_stack((east-origin[0], h, origin[1]-north))
            uv = None
            if 'TEXCOORD_0' in draco['attributes']:
                uv = attrs[draco['attributes']['TEXCOORD_0']][idx]
            parts.setdefault(feature, []).append((xyz, uv, tile['materials'][prim['material']]))

    for feature, groups in parts.items():
        xyz = np.concatenate([g[0] for g in groups])
        enh = xyz[:, [0, 2, 1]] * [1, -1, 1] + [*origin, 0]
        info = dict(ratu=int(ratus[feature]), gml_id=string('id', feature),
                    vtj_prt=string('VTJ_PRT', feature), address=string('address', feature),
                    origin_EN=origin, min_ENH=enh.min(axis=0).round(3).tolist(),
                    max_ENH=enh.max(axis=0).round(3).tolist(), triangles=len(xyz)//3,
                    textured_triangles=sum(len(g[0])//3 for g in groups
                                           if 'baseColorTexture' in g[2]['pbrMetallicRoughness']))
        building = Building(info)
        for group in groups:
            building.add(*group, tile, view)
        yield info, building


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--bbox', type=float, nargs=4, default=[25496680,6672985,25496945,6673340],
                        metavar=('WEST', 'SOUTH', 'EAST', 'NORTH'))
    parser.add_argument('--origin', type=float, nargs=2, default=[25496800,6673100])
    parser.add_argument('--ratu', type=int, nargs='+', default=[324,401,310])
    args = parser.parse_args()
    w, s, e, n = args.bbox
    if not (0 < e-w <= 1000 and 0 < n-s <= 1000 and min(args.ratu) > 0):
        parser.error('Use a positive RATU and a search window up to 1 km per side')
    bounds = np.radians(Transformer.from_crs(3879,4326,always_xy=True).transform_bounds(*args.bbox))
    CACHE.mkdir(parents=True, exist_ok=True)
    sources, found = {}, set()
    used = sum(p.stat().st_size for p in CACHE.rglob('*') if p.is_file())
    for uri, matrix in leaves(bounds, sources):
        if used > 1_750_000_000:
            raise RuntimeError('Cache near 2 GB, clear old tiles before continuing')
        tile_sources = sources.copy()
        data = fetch(uri, tile_sources)
        used += len(data)
        for info, building in extract(data, matrix, set(args.ratu), args.origin):
            ratu = info['ratu']
            if ratu in found:
                raise ValueError(f'Multiple features for RATU {ratu}, check source IDs')
            found.add(ratu)
            path = CACHE / f'{ratu}.glb'
            building.save(path)
            info.update(tile=uri, credit=CREDIT, sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
                        sources=tile_sources)
            path.with_suffix('.json').write_text(json.dumps(info, indent=2)+'\n')
            print(path, info['min_ENH'], info['max_ENH'], info['textured_triangles'], '/', info['triangles'])
    if missing := set(args.ratu)-found:
        raise SystemExit(f'RATU not found in search window: {sorted(missing)}')


if __name__ == '__main__':
    main()
