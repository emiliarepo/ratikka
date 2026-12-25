"""Check packed municipal shell repairs and the Koirasaarentie crossing."""
import argparse
import base64
import gzip
import json
from pathlib import Path
import sys

import numpy as np
from shapely import Point

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from compiler import far_view
from compiler.geo import OUT, T, registry
from compiler.layout import ASPHALT_WALK
from compiler.leikkaus import collapsed, coverage


def unpack(city, name):
    with gzip.open(city/name) as stream:
        return json.load(stream)


def check(city):
    audit = json.loads((city/'audit.json').read_text())
    ids = {e['id'] for e in audit['edits'] if e['action'] == 'refinedShell'}
    assert 'b794758' in ids and not audit['counts'].get('collapsedFallback'), ids
    buildings = registry('buildings')
    horizon = far_view.whole(city)['skyline']
    for key in sorted(ids):
        f = buildings.by_id[key]
        i, k = np.floor(np.asarray(f.g.centroid.coords[0])/T).astype(int)
        tile = unpack(city, f'tiles/{i}_{k}.rc')
        model = next(o for o in tile['buildings'] if o['id'] == key)
        far = next(row for row in horizon[f'{i}_{k}'] if row[4] == key)
        assert model['mesh'] and far[8] and len(far[8]) <= len(model['tri'])
        tri = np.frombuffer(base64.b64decode(model['tri']), '<i2').reshape(-1, 3, 3)
        mesh = tri*.01 + [(i+.5)*T, 0, (k+.5)*T]
        ratio = coverage(f.g, mesh)
        print(key, len(mesh), f'{ratio:.5%}')
        assert ratio > .95 and not collapsed(f.g, mesh)
        if key == 'b794758':
            assert ratio > .99 and coverage(Point(4010.24, 111.82).buffer(3), mesh) == 0
    tile = unpack(city, 'tiles/20_0.rc')
    factor = tile['factor']
    ground = np.frombuffer(base64.b64decode(tile['ground']), np.uint8).reshape(-1, T*factor+2)
    # OSM w546543474, from just before one track centre to beyond the other.
    samples = [ground[int((69.111+3.799*t)*factor)+1,
                      int((4005.138+.407*t+u-20*T)*factor)+1]
               for t in np.linspace(-.15, 1.3, 25) for u in (-1, 0, 1)]
    assert all(v == ASPHALT_WALK for v in samples)
    ways = {row[0] for row in tile['crosswalks'].values()}
    assert {'w1535151958', 'w1535151959'} <= ways and 'w546543474' not in ways
    print(len(samples), 'asphalt pavement probes, both carriageways marked')


def capture():
    import stage
    stage.INIT = stage.INIT.replace('window.hook=()=>{}', """const {createTrack}=await import('./town/track/index.js')
    const track=createTrack(routes,paths,{next:()=>[]})
    scene.add(track.railLayer,track.stops,track.wireLayer)
    window.hook=ctx=>track.update(eye,ctx)""")
    stage.CAMERAS = {
        'leikkaus': ([4005.28,7.05,63.3],[4006.3,8.35,91.3],60,17.53,'summer','clear'),
        'leikkaus-above': ([3977,52,70],[4011,9,112],55,16,'summer','clear'),
    }
    sys.argv = sys.argv[:1]
    stage.main()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--capture', action='store_true')
    if parser.parse_args().capture:
        capture()
    else:
        check(OUT)
