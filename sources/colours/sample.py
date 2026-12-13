"""Measure ENH triangle areas and collect interior KTX2 texels."""
from concurrent.futures import ThreadPoolExecutor
import gzip
import json
import shutil
import struct
import subprocess

import numpy as np
from PIL import Image, ImageDraw

from acquire import CITY, OUT, RAW, ROOT, digest, extract

WORK = ROOT / '.local/colours'
BASIS = WORK / 'basis_transcoder.cjs'


def buildings():
    result = {}
    for path in sorted((CITY / 'tiles').glob('*.rc')):
        for b in json.loads(gzip.decompress(path.read_bytes()))['buildings']:
            if b['ratu'] and b['ratu'] > 0:
                result[b['ratu']] = {k: b[k] for k in ('address', 'rings')}
    return result


def decode(raw, image):
    size = image['extras']
    rgba = subprocess.check_output(['node', extract.HERE / 'decode.cjs', BASIS], input=raw)
    return np.frombuffer(rgba, np.uint8).reshape(size['height'], size['width'], 4)


def sample(xyz, uv, image, feature, rng):
    # XYZ here is right-handed east, north, elevation. UV already in pixels.
    cross = np.cross(xyz[:, 1]-xyz[:, 0], xyz[:, 2]-xyz[:, 0])
    area = np.linalg.norm(cross, axis=1) / 2
    normal = cross / np.maximum(2*area[:, None], 1e-8)
    roof = normal[:, 2] > .50
    wall = np.abs(normal[:, 2]) < .16
    a, b = uv[:, 1]-uv[:, 0], uv[:, 2]-uv[:, 0]
    pixels = np.abs(a[:, 0]*b[:, 1]-a[:, 1]*b[:, 0])/2
    good = (roof | wall) & (area >= .6) & (pixels >= 24) & (pixels > 3*area)
    counts = np.where(good, np.minimum(6000, np.minimum(pixels/12, 3*area)), 0).astype(int)
    idx = np.repeat(np.arange(len(area)), counts)
    u, v = rng.random((2, len(idx)))
    u = np.sqrt(u)
    bary = np.column_stack((1-u, u*(1-v), u*v))
    xy = np.einsum('ij,ijk->ik', bary, uv[idx])
    h = np.einsum('ij,ij->i', bary, xyz[idx, :, 2])
    height, width = image.shape[:2]
    x, y = xy.astype(int).T
    keep = (x >= 2) & (x < width-2) & (y >= 2) & (y < height-2) & (bary.min(axis=1) > .035)
    idx, x, y, h = idx[keep], x[keep], y[keep], h[keep]
    rgb = np.stack([image[y+j, x+i, :3] for i, j in [(0,0), (2,0), (-2,0), (0,2), (0,-2)]])
    spread = np.ptp(rgb, axis=0).max(axis=1)
    az = np.arctan2(normal[:, 1], normal[:, 0])
    sector = np.round(az * 4/np.pi).astype(int) % 8
    rows = np.column_stack((feature[idx], roof[idx], h, sector[idx], spread, np.median(rgb, axis=0)))
    return rows, np.where(good, area, 0), roof


def crop(image, uv, i, same):
    # Include adjacent triangles on this atlas, mask everything else.
    lo = np.floor(uv[i].min(axis=0)).astype(int).clip(0)
    hi = np.ceil(uv[i].max(axis=0)).astype(int)
    part = Image.fromarray(image[lo[1]:hi[1], lo[0]:hi[0]]).convert('RGB')
    mask = Image.new('L', part.size)
    draw = ImageDraw.Draw(mask)
    for tri in uv[same]:
        draw.polygon((tri-lo).ravel().tolist(), fill=255)
    part = Image.composite(part, Image.new('RGB', part.size, '#232328'), mask)
    part.thumbnail((240, 150))
    return part


def process(key, desc, wanted, sha):
    stem = key.replace('/', '_')
    path = WORK / (stem + '.npz')
    if path.exists():
        with np.load(path) as old:
            if str(old['sha']) == sha:
                return
    data = (RAW / stem).read_bytes()
    if digest(data) != sha:
        raise ValueError(key)
    length = struct.unpack_from('<I', data, 12)[0]
    tile = json.loads(data[20:20+length])
    binary = memoryview(data)[28+length:]

    def view(i):
        d = tile['bufferViews'][i]
        offset = d.get('byteOffset', 0)
        return binary[offset:offset+d['byteLength']]

    props = tile['extensions']['EXT_structural_metadata']['propertyTables'][0]['properties']
    if 'RATU' not in props:
        np.savez_compressed(path, ids=[], rows=np.empty((0, 8)), sha=sha)
        return
    ids = np.frombuffer(view(props['RATU']['values']), '<i4')
    matrix = np.array(desc['matrix'])
    if len(tile['meshes']) != 1 or not np.allclose(tile['nodes'][0]['matrix'], np.eye(4).ravel()):
        raise ValueError('unexpected transform')
    rows, crops = [], {}
    rng = np.random.default_rng(12)
    for prim in tile['meshes'][0]['primitives']:
        pbr = tile['materials'][prim['material']]['pbrMetallicRoughness']
        if 'baseColorTexture' not in pbr or not wanted.intersection(ids):
            continue
        draco = prim['extensions']['KHR_draco_mesh_compression']
        mesh = extract.DracoPy.decode(bytes(view(draco['bufferView'])))
        attrs = {a['unique_id']: a['data'] for a in mesh.attributes}
        features = attrs[draco['attributes']['_FEATURE_ID_0']].ravel()[mesh.faces].astype(int)
        if not np.all(features == features[:, :1]):
            raise ValueError('mixed features')
        feature = features[:, 0]
        x, y, z = mesh.points.astype(float).T
        ecef = matrix[:3, :3] @ np.stack((x, -z, y)) + matrix[:3, 3:4]
        xyz = np.column_stack(extract.PROJECT.transform(*ecef))[mesh.faces]
        texture = tile['textures'][pbr['baseColorTexture']['index']]
        img = tile['images'][texture['extensions']['KHR_texture_basisu']['source']]
        image = decode(view(img['bufferView']), img)
        uv = attrs[draco['attributes']['TEXCOORD_0']][mesh.faces] * np.array(image.shape[1::-1])
        samples, area, roof = sample(xyz, uv, image, feature, rng)
        rows.append(samples)
        for f in np.unique(feature):
            if ids[f] not in wanted:
                continue
            for kind in (0, 1):
                same = (feature == f) & (roof == kind)
                i = np.argmax(area*same)
                name = f'{ids[f]}-{kind}'
                if same[i] and area[i] > crops.get(name, (6,))[0]:
                    crops[name] = area[i], crop(image, uv, i, same)
    for name, (_, im) in crops.items():
        im.save(WORK / (name+'.jpg'), quality=92)
    values = np.concatenate(rows) if rows else np.empty((0, 8))
    # Local heights in decimetres and small feature indices, never float32 GK coordinates.
    values[:, 2] = np.round(values[:, 2]*10)
    np.savez_compressed(path, ids=ids, rows=values.astype(np.int16), sha=sha)


def main():
    WORK.mkdir(exist_ok=True, parents=True)
    lib = extract.CACHE / 'node_modules/three/examples/jsm/libs/basis'
    shutil.copyfile(lib / 'basis_transcoder.js', BASIS)
    shutil.copyfile(lib / 'basis_transcoder.wasm', BASIS.with_suffix('.wasm'))
    wanted = set(buildings())
    def run(key):
        try:
            process(key, manifest['leaves'][key], wanted, manifest['sources'][key]['sha256'])
        except Exception as err:
            print(key, repr(err))
    with ThreadPoolExecutor(3) as pool:
        while True:
            manifest = json.loads((OUT / 'manifest.json').read_bytes())
            keys = [k for k in manifest['sources'] if k.endswith('.glb')]
            print('processing', len(keys))
            for _ in pool.map(run, keys):
                pass
            if len(json.loads((OUT / 'manifest.json').read_bytes())['sources']) == len(manifest['sources']):
                break


if __name__ == '__main__':
    main()
