"""The map and the height survey that the map checks read, packed for GitHub. See docs/map-checks.md.

    python scripts/check_sources.py pack .local/check-data       # from the source cache, a minute
    python scripts/check_sources.py upload .local/check-data     # needs the R2 variables of sync_city_r2.py
    python scripts/check_sources.py fetch .local/extent          # download, check and unpack
    python scripts/check_sources.py unpack .local/extent --packed .local/check-data

Pack again when the source cache changes, upload it and name the new set in SET. A stored file is never replaced.
"""
import argparse
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
import gzip
import json
import os
from pathlib import Path
import shutil
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ.setdefault('RATIKKA_LINES', '12,13,11,2,3,5,7,9,1,1T,5T,4,10,6,8,15')

from scripts.fetch_city import get, sha  # noqa: E402

SET = '5d83237803dc3a54ce57c6633d27506b4e2461faafeea0bacdfb4695ef1b647e'  # The digest of release.json, which lists the digest of every file
HOST = 'beta.ratikka.pages.dev'
SHEET = 4096  # metres on each side of a sheet
READ = (b'"highway"', b'"railway"', b'"barrier"')
ABOUT = """Data for the automatic map checks of RATIKKA. It is not part of the game, and players do not need it.

survey-*.tif    Heights of the ground in metres (N2000) at every whole metre of ETRS-GK25 (EPSG:3879), rounded to a
                centimetre. Two surveys are blended and resampled:
                - City of Helsinki, elevation model 1 m. CC BY 4.0, https://creativecommons.org/licenses/by/4.0/
                - National Land Survey of Finland, elevation model 2 m. CC BY 4.0
ways.jsonl.gz   Streets, paths, railways and barriers with their tags, in EPSG:3879.
                (c) OpenStreetMap contributors. Open Database License 1.0, https://www.openstreetmap.org/copyright
                This file is offered under the same licence.
manifest.json   The area in tiles of 192 m, and the names of the sheets.

Made with scripts/check_sources.py in https://github.com/emiliarepo/ratikka
"""


def survey():
    from compiler import geo, regional_ground
    regional_ground.CACHE = geo.GEODATA.parent
    return regional_ground.Survey()


def sheet(job):
    """One sheet of heights at the points of the lattice, or nothing where neither survey has data."""
    import numpy as np
    import rasterio
    from rasterio.transform import Affine
    from compiler.geo import ORIGIN
    out, n, x, z, shape = job
    heights = survey().window(x, z, shape)
    known = np.isfinite(heights) & (heights > -100)
    if not known.any():
        return None
    name = f'survey-{n:03}.tif'
    with rasterio.open(out/name, 'w', driver='GTiff', height=shape[0], width=shape[1], count=1, dtype='float32', crs=3879, nodata=-9999,
                       transform=Affine(1, 0, ORIGIN[0]+x-.5, 0, -1, ORIGIN[1]-z+.5), compress='zstd', predictor=2, tiled=True,
                       blockxsize=512, blockysize=512) as target:
        target.write(np.where(known, np.round(heights, 2), -9999).astype('float32'), 1)
    return name


def pack(out, jobs=3):
    from compiler.geo import GEODATA, X0, X1, Z0, Z1
    out.mkdir(parents=True)
    # One metre over the edge, so that no reader needs a neighbouring sheet.
    corners = [(x, z) for z in range(Z0, Z1+1, SHEET) for x in range(X0, X1+1, SHEET)]
    rows = [(out, n, x-1, z-1, (min(SHEET, Z1+1-z)+2, min(SHEET, X1+1-x)+2)) for n, (x, z) in enumerate(corners)]
    with ProcessPoolExecutor(jobs) as pool:
        names = [name for name in pool.map(sheet, rows) if name]
    area = json.loads((GEODATA/'manifest.json').read_text())
    with (GEODATA/'osm/features.jsonl').open('rb') as source:
        ways = b''.join(line for line in source if line[2:3] == b'w' and any(word in line for word in READ))
    (out/'ways.jsonl.gz').write_bytes(gzip.compress(ways, 9, mtime=0))
    (out/'README.txt').write_text(ABOUT)
    (out/'manifest.json').write_text(json.dumps({k: area[k] for k in ('tiles', 'inner', 'strip')} | dict(sheets=names))+'\n')
    files = {name: sha((out/name).read_bytes()) for name in sorted((*names, 'README.txt', 'manifest.json', 'ways.jsonl.gz'))}
    release = json.dumps(files, sort_keys=True, separators=(',', ':')).encode()
    (out/'release.json').write_bytes(release)
    print(sha(release), f'{sum((out/name).stat().st_size for name in files)/1e6:.0f} MB in {len(files)} files')


def upload(packed):
    from scripts.sync_city_r2 import storage, store
    release, config = (packed/'release.json').read_bytes(), storage()
    files, prefix = json.loads(release), f'checks/{sha(release)}/'

    def put(name):
        data = (packed/name).read_bytes()
        if sha(data) != files[name]:
            raise SystemExit(name+' changed after it was packed')
        store(prefix+name, data, config)
        return len(data)
    with ThreadPoolExecutor(4) as pool:
        print(f'{sum(pool.map(put, files))/1e6:.0f} MB stored')
    # Written last, so its presence marks a complete set.
    store(prefix+'release.json', release, config)
    print('https://'+HOST+'/'+prefix+'release.json')


def fetch(packed, subset=None):
    """Keep files that already match, so an interrupted download resumes."""
    base = f'/checks/{SET}/'
    files = json.loads(get(base+'release.json', SET, host=HOST))
    if subset:
        names = ('manifest.json', 'ways.jsonl.gz') if subset == 'ways' else ('manifest.json',)
        files = {name: files[name] for name in names}
    packed.mkdir(parents=True, exist_ok=True)

    def one(item):
        name, digest = item
        file = packed/name
        if not (file.is_file() and sha(file.read_bytes()) == digest):
            file.write_bytes(get(base+name, digest, host=HOST))
    with ThreadPoolExecutor(8) as pool:
        list(pool.map(one, files.items()))


def unpack(packed, extent, subset=None):
    """The folders of the source cache. The checks name its sheets from the folder above."""
    (extent/'osm').mkdir(parents=True)
    about = json.loads((packed/'manifest.json').read_text())
    (extent/'manifest.json').write_text(json.dumps(about | dict(dem=[os.path.relpath(packed/name, extent.parent) for name in about['sheets']])))
    if subset == 'light':
        return
    with gzip.open(packed/'ways.jsonl.gz') as source, (extent/'osm/features.jsonl').open('wb') as target:
        shutil.copyfileobj(source, target)
    if subset == 'ways':
        return
    import numpy as np
    import rasterio
    from rasterio.transform import Affine
    # The sheets hold both surveys already. The one of the city says for all of the area that it has no height.
    (extent/'helsinki/raw').mkdir(parents=True)
    with rasterio.open(extent/'helsinki/raw/terrain.tif', 'w', driver='GTiff', height=10, width=10, count=1, dtype='float32', crs=3879,
                       transform=Affine(10000, 0, 25447000, 0, -10000, 6723000)) as target:
        target.write(np.full((10, 10), -9999, 'float32'), 1)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('what', choices=('pack', 'upload', 'fetch', 'unpack'))
    parser.add_argument('path', type=Path)
    parser.add_argument('--packed', type=Path, help='where the packed files are kept')
    subset = parser.add_mutually_exclusive_group()
    subset.add_argument('--ways', dest='subset', action='store_const', const='ways', help='the area and mapped ways without survey sheets')
    subset.add_argument('--light', dest='subset', action='store_const', const='light', help='only the area of the map, which every part of the compiler wants')
    args = parser.parse_args()
    path = args.path.resolve()
    if args.what in ('pack', 'upload'):
        return dict(pack=pack, upload=upload)[args.what](path)
    packed = (args.packed or path.with_name(path.name+'-packed')).resolve()
    if args.what == 'fetch':
        fetch(packed, args.subset)
    unpack(packed, path, args.subset)


if __name__ == '__main__':
    main()
