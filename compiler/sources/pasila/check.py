"""Check the evidence on unextended route paths without rebuilding the city."""
import json
from pathlib import Path
from math import hypot
from audit import ROOT, tracks, sha

for name in ['13', '11-south']:
    data = json.loads(Path(f'compiler/overrides/{name}.json').read_text())
    for path, digest in data['hashes'].items():
        assert sha(ROOT / path) == digest, path
    for feature in data['features']:
        expected = set(tracks) if name == '13' else {'11-0','11-1'}
        if feature['name'] == 'Maistraatintori':
            expected = {'13-0','11-0'}
        assert set(feature['routes']) == expected, feature['name']
        for k, rows in feature['routes'].items():
            for s,x,z in rows:
                p = tracks[k].interpolate(s)
                assert hypot(p.x-25497000-x, 6673000-p.y-z) < .02, (k,s)
    for k, rows in data['projected'].items():
        for s,x,z,h,source,index in rows:
            p = tracks[k].interpolate(s)
            assert hypot(p.x-25497000-x, 6673000-p.y-z) < .02, (k,s)
            assert 0 <= s <= tracks[k].length + .005
        for a,b in zip(rows, rows[1:]):
            assert b[0] > a[0], (a,b)
            assert abs(a[3]-b[3]) < .07*(b[0]-a[0]), (a,b)
        print(name,k,len(rows),'grade controls')
