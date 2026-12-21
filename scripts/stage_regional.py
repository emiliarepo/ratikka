"""Stage the pinned regional bake for offline Metro QA."""
import argparse
import gzip
from base64 import b64decode, b64encode
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np

from . import city_release_v2 as v2
from . import stage_matinkyla as west
from .compact_tiles import planes, unpack_heights

TERRAIN = '4fdd13868edcbc90baa9e0528b56fef17e0e81a1e570c75b10155990160e2cf2'
KIVENLAHTI = '0e815b3299828e669fc951d47a3b9a68880efefd3c028d84b6d54dbd61dfaf2b'


ATLAS = '39d7b8e9adf54527c04bd4c356c41cfb9cc24bfa95e83efa41b4836c61fd4849'
ORIGINAL = '5ffa1b2f6dc6fa9b295f911bdb173d4a52de143f4e4d9029fb585fe1e1e21aa5'
EXPANDED = '300beee0fb160411c4bc75c2ab20b0165816365dd15e0422a74b79bbe041eb9e'

# Pin all compact inputs before adapting the six station tiles. This includes
# ordinary neighbourhoods and the other four archived guard locations.
PACKED = 'f7fa26ce7a7c5ccb1d9965310f1ff86ea03b57fbd014d38b366f2cb5648fef9c'
ROUTES = {
    'matinkyla.json': ('matin-rebuilt22.json', west.SUPPLEMENT),
    'kivenlahti.json': ('kiven-rebuilt22.json', KIVENLAHTI),
    'vuosaari.json': ('vuosaari.json', '2a0a94f5136cb12ce17c8f386345490dd4f8ed1dadc41a9cd09e120a725dbb5b'),
    'mellunmaki.json': ('mellunmaki.json', 'f6c0d88a59aba7987cbfb7e086cacf847e22868c0097f0c31565b7d910005d13'),
}
MALL = 'bw6188896'


def pack(args):
    source, target, key = args
    name = f'tiles/{key}.rc'
    data = (source / name).read_bytes()
    packed = west.pack_tile(data, key)
    original, decoded = v2.body(data), v2.body(packed)
    heights = unpack_heights(decoded.pop('hPlanes'))
    v2.require(heights.tobytes() == b64decode(original.pop('h'), validate=True)
               and original == decoded, 'Lossy compaction ' + key)
    (target / name).write_bytes(packed)
    return name, v2.sha(packed)


def restore_mall(platform, neighbour, archived):
    """Return the sole shell to its reviewed tile frame. Walls span both tiles."""
    old, = (b for b in archived['buildings'] if b['id'] == MALL)
    new, = (b for b in neighbour['buildings'] if b['id'] == MALL)
    v2.require(not any(b['id'] == MALL for b in platform['buildings']) and
               all(sum(w[0] == MALL for w in t['walls']) == 1 for t in (platform, neighbour))
               and old['rings'] == new['rings'] and old['wide'] and not new.get('wide'),
               'Changed mall ownership or footprint')
    a = np.frombuffer(b64decode(old['tri']), dtype='<i4').reshape(-1, 3)
    b = np.frombuffer(b64decode(new['tri']), dtype='<i2').reshape(-1, 3)
    v2.require(a.shape == b.shape == (445 * 3, 3) and np.all(a[:, 0] - 19200 == b[:, 0])
               and np.array_equal(a[:, 2], b[:, 2]) and np.all(np.abs(a[:, 1] - b[:, 1]) <= 1),
               'Changed mall geometry')
    neighbour['buildings'].remove(new)
    platform['buildings'].append({**new, **{k: old[k] for k in ('wide', 'tri', 'base', 'top')}})


def restore_trench(tile, rows):
    """Restore only the source samples required by the runtime trench edit."""
    h = unpack_heights(tile['hPlanes'])
    changed = 0
    for i, old, target in rows:
        y, x = divmod(i, 193)
        if h[y, x] != old:
            v2.require(0 < x < 192 and 0 < y < 192 and abs(int(h[y, x]) - old) <= 2 and target < old,
                       'Unexpected trench drift or seam')
            h[y, x] = old
            changed += 1
    tile['hPlanes'] = planes(b64encode(h.tobytes()).decode())
    v2.require(np.array_equal(h, unpack_heights(tile['hPlanes'])), 'Trench encoding changed')
    return changed


def checked_atlas(raw, bounds, platforms):
    v2.require(v2.sha(raw) == ATLAS, 'Wrong regional atlas digest')
    atlas = v2.body(raw)
    v2.require(atlas['version'] == 1 and atlas['bounds'] == [-19200, -19008, 12700, 5900]
               and atlas['relief']['bounds'] == bounds, 'Wrong regional atlas bounds')
    v2.require(atlas['platforms'] == platforms and len(platforms) == 363
               and all(p['track'] in v2.DIRECTIONS for p in platforms), 'Wrong tram platforms')
    return raw


def assemble(root, source, archive, routes, hashes, atlas=None):
    v2.require(v2.sha(v2.canonical(hashes)) == PACKED, 'Unexpected compact regional tiles')
    files = {'city/' + name: digest for name, digest in hashes.items()}

    def put(name, data):
        path = root / name
        path.parent.mkdir(exist_ok=True, parents=True)
        path.write_bytes(data)
        files[name] = v2.sha(data)

    def read(name):
        return (archive / name).read_bytes()

    v2.verify_v2(read, west.ARCHIVE, deep=True, expected_app=west.PRODUCER)
    for name in sorted(west.TRUNK):
        put('trunk/' + name, read(name))
    for name, (filename, digest) in ROUTES.items():
        data = (routes / filename).read_bytes()
        v2.require(v2.sha(data) == digest, 'Wrong supplement ' + name)
        put(name, data)

    meta = manifest(source)
    meta['attribution'] = v2.strict(read('city.json'))['attribution']
    meta['tileHeights'] = 'hPlanes'
    put('city/city.json', v2.canonical(meta))
    for name in sorted((set(v2.BASE) | west.EXTRAS) - {'city.json'}):
        if name == 'kartta.rc' and atlas is not None:
            platforms = v2.body((source / 'paths.rc').read_bytes())['platforms']
            data = checked_atlas(atlas.read_bytes(), meta['bounds'], platforms)
        else:
            data = (source / name).read_bytes()
        put('city/' + name, data)

    def tile(key):
        name = f'tiles/{key}.rc'
        data = (root / 'city' / name).read_bytes()
        v2.require(v2.sha(data) == hashes[name], 'Changed compact source ' + key)
        return v2.body(data)

    def write(key, value):
        put(f'city/tiles/{key}.rc', gzip.compress(v2.canonical(value), compresslevel=7, mtime=0))

    name = 'tiles/24_-15.rc'
    put('city/' + name, west.hertsi.restore_openings(tile('24_-15'), read(name)))
    platform, neighbour = tile('38_-25'), tile('39_-25')
    restore_mall(platform, neighbour, v2.body(read('tiles/38_-25.rc')))
    write('38_-25', platform)
    write('39_-25', neighbour)
    trench = v2.body(read('metro-world.rc'))['core']['sections']['trench']
    changes = {}
    for entry in trench['tiles']:
        key = entry['cell']
        value = tile(key)
        changes[key] = restore_trench(value, entry['rows'])
        write(key, value)
    v2.require(changes == {'36_-23': 26, '37_-23': 21, '37_-24': 7}, 'Unexpected trench sources')
    report = {'schema': 'ratikka:regional-offline:v1', 'notDeployable': True,
              'sourceManifestSha256': TERRAIN, 'compactTilesSha256': PACKED,
              'trenchSourceRestorations': changes, 'hertsiOpenings': True,
              'files': files, **west.inspect(root)}
    raw = v2.canonical(report)
    (root / 'candidate.json').write_bytes(raw)
    digest = EXPANDED if atlas is not None else ORIGINAL
    west.verify(root, digest)
    return digest


def manifest(source):
    raw = (source / 'city.json').read_bytes()
    v2.require(v2.sha(raw) == TERRAIN, 'Wrong regional manifest')
    meta = v2.strict(raw)
    v2.require(len(set(meta['cells'])) == len(meta['cells']) == 18298 and not meta['partial']
               and set(meta['extras']) == west.EXTRAS, 'Incomplete regional bake')
    return meta


def stage(source, archive, routes, output, atlas=None):
    for path in (source, archive, routes):
        v2.require(not output.resolve().is_relative_to(path.resolve()), 'Output inside input')
    if output.exists() or output.is_symlink():
        raise FileExistsError(output)
    cells = manifest(source)['cells']
    with TemporaryDirectory(dir=output.parent) as tmp:
        root = Path(tmp) / 'candidate'
        city = root / 'city'
        (city / 'tiles').mkdir(parents=True)
        with ProcessPoolExecutor(4) as pool:
            hashes = dict(pool.map(pack, ((source, city, k) for k in cells), chunksize=12))
        digest = assemble(root, source, archive, routes, hashes, atlas)
        root.rename(output)
        print('Offline regional candidate SHA-256', digest)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ('source', 'archive', 'routes', 'output'):
        parser.add_argument(arg, type=Path)
    parser.add_argument('--atlas', type=Path, help='Pinned expanded regional tram atlas')
    args = parser.parse_args()
    stage(args.source, args.archive, args.routes, args.output, args.atlas)
