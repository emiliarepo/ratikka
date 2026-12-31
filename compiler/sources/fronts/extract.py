"""Fit reviewed line 12 fronts first, then match other shops to the packed walls."""
import argparse
import base64
import gzip
import hashlib
import json
from pathlib import Path
import sys

import numpy as np
import osmium
from pyproj import Transformer

from east12 import ENTRANCES, decorate

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))
from compiler.sources.fronts.shops import shops as mapped_shops, extend
from qa.packed_lanes import City, height_bytes  # use the same rendered height/occupancy evaluation as QA
PBF = ROOT / '.local/sources/osm/Helsinki.osm.pbf'
OUT = ROOT / '.local/sources/fronts'
GK = Transformer.from_crs(4326, 3879, always_xy=True)

# b.id, approximate ends of a reviewed *oriented* vertical RC triangle,
# optional street way (negative = right end), shops (node, width, centre
# adjustment in metres), entrances. Adjustments keep adjacent tenancies apart.
FACES = [
    (741010, (-34.4,-234.9,-33,-205.5), 14472965, [(1376356008,14,0)], [317565818]),
    (741301, (-31.5,-176.1,-28.4,-118.9), -14472965,
     [(1376356024,8,0),(1376356006,10,0),(1376356021,10,0)], [317564542,317565805,317574076]),
    (740048, (20.3,-116.1,13.2,-111.7), 17000361, [(1376356020,7,0)], []),
    (741738, (71,-181.1,76.7,-211.4), 19781805,
     [(8903756517,7,-1),(12810960563,7,0),(11704290543,7,1)], [176233847]),
    (741574, (76.3,-217.5,75.8,-226.1), 0, [], [4751357953]),
    (743098, (101.8,-207.9,100.3,-203), 0, [(9022417915,4.8,0)], []),
    (743098, (107.2,-222.6,106.2,-220.2), 0, [(9353974190,2.4,0)], []),
    (740978, (116.4,-242.2,114.5,-238.6), 17000361, [], []),
    (743056, (89.2,-264.5,100.3,-263.8), 0, [], [8852636017,9551479121]),
    (743056, (100.3,-263.8,124.6,-306.3), 17000361,
     [(8768084124,11,0),(8852865457,7,0)], [4525230193,8852865455,8852865458,8852865461]),
    (742929, (124.6,-306.3,131.6,-319.7), 0, [], [8852865464]),
    (741977, (131.6,-319.7,145.4,-344.5), -17000361, [], [8852865467,4525230192]),
    (740812, (260.4,-506.6,262.2,-471), -24336604,
     [(1375995154,7,2),(410088113,7,-1),(8856742227,6,0)], [390881472]),
    (740320, (259.7,-523.8,260.5,-506.7), 0, [(10072559907,9,0)], []),
    (740122, (253,-650.7,256.3,-588.7), 24336604,
     [(1371624124,8,0),(410088129,9,0),(1375995141,5,0),(316422245,5.8,-.4),
      (344366710,4.6,.6),(12623820670,4.4,0)], [409717343,410088127]),
    (740961, (216.8,-786.8,214.7,-819), 4252332, [], [1548538250,1548542334]),
    (741019, (214.7,-819,212.7,-857.4), 0, [], [1548542335,1548542337]),
    (877492, (211,-891.2,208.7,-936.3), -4252332,
     [(9964750452,10,-1.7),(349041878,7,1.4),(11188387874,8,0)], []),
    (741113, (203.1,-1044.2,201.2,-1081.3), 4252332, [(12119641130,10,0)], []),
    (878604, (1426,-966,1432.9,-966.3), 762789443, [(13388340525,6,0)], []),
    (878604, (1441.6,-969.3,1446.1,-969.4), 0, [], [12171441612]),
    (878604, (1466.2,-970.1,1470.5,-970.2), 0, [], [12171441613]),
    (878834, (1653.6,-973.3,1681,-974.2), -762789443, [(14132806965,11,0)], []),
]
# Compact display names, only when the corresponding source name is present.
SHORT = {8768084124:'Fazer Café', 9022417915:'Kierrätyskeskus', 316422245:'Ducky Bubble Tea',
         349041878:'Sokos Emotion', 12119641130:'Apteekki'}


def sources(pbf):
    ways = {abs(w) for _,_,w,_,_ in FACES if w}
    nodes = {945672272} | {n for _,_,_,shops,doors in FACES for n in doors+[s[0] for s in shops]}
    candidates = nodes | {n for n,*_ in ENTRANCES}
    data = {}
    for o in osmium.FileProcessor(pbf, osmium.osm.NODE | osmium.osm.WAY).with_filter(
            osmium.filter.IdFilter(list(candidates | ways))):
        if o.is_node() and o.id in candidates:
            e,n = GK.transform(o.location.lon, o.location.lat)
            data[o.id] = (dict(o.tags), np.array([e-25497000,6673000-n]))
        elif o.is_way() and o.id in ways:
            data[o.id] = dict(o.tags)
    missing = (nodes | ways) - data.keys()
    if missing:
        raise ValueError(f'Review missing OSM objects {missing}')
    return data


# The upright survey gives these four fronts new corners. Keep the
# original checks for cities built without the detailed shells.
UPRIGHT = {
    ('b743056', (89.2,-264.5,100.3,-263.8)): (89.77,-263.35,100.26,-263.85),
    ('b743056', (100.3,-263.8,124.6,-306.3)): (100.26,-263.85,122.55,-303.63),
    ('b742929', (124.6,-306.3,131.6,-319.7)): (124.58,-306.28,130.22,-316.42),
    ('b740961', (216.8,-786.8,214.7,-819)): (216.85,-786.76,215.22,-819.03),
}


def joined(ends, hint):
    """Follow a reviewed wall split into shorter, still aligned triangles."""
    start, finish = np.reshape(hint, (2, 2))
    for p, q in ends:
        if np.max(abs(p-start)) >= .11:
            continue
        for last in ends[:, 1]:
            if np.max(abs(last-finish)) >= .11:
                continue
            axis = last-p
            length = np.linalg.norm(axis)
            axis = axis/length
            offset = (ends-p) @ [-axis[1], axis[0]]
            along = (ends-p) @ axis
            # A gap, a recess or the opposite face ends the run.
            reach = 0.
            for lo, hi in sorted(map(tuple, along[(abs(offset) < .04).all(axis=1)])):
                if lo <= reach+.001 and lo >= -.001 and hi <= length+.001:
                    reach = max(reach, hi)
            if reach >= length-.001:
                return p, last


def plane(b, center, hint):
    a = np.frombuffer(base64.b64decode(b['tri']), '<i4' if b.get('wide') else '<i2').reshape(-1,3,3)*.01
    n = np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0])
    order = (a[:,:,0]*n[:,2,None]-a[:,:,2]*n[:,0,None]).argsort(axis=1)
    ends = a[np.arange(len(a))[:,None],order[:,[0,2]]][:,:,[0,2]] + center
    vertical = ends[abs(n[:,1]) < .01*np.linalg.norm(n,axis=1)]
    for target in (hint, UPRIGHT.get((b['id'], tuple(hint)))):
        if target is None:
            continue
        error = abs(vertical-np.reshape(target,(2,2))).max(axis=(1,2))
        match = np.where(error < .11)[0]
        if len(match):
            return vertical[match[0]]
    pieces = joined(vertical, hint)
    if pieces is not None:
        return pieces
    raise ValueError(f"Review wall change {b['id']} {hint}")


def build(city, pbf=PBF, out=OUT):
    tags = sources(pbf)
    packed = City(lambda path: (city/path).read_bytes())
    ids = {f'b{i}' for i,*_ in FACES} | {b for _,b,*_ in ENTRANCES}
    east_tiles = {tile for _,_,tile,_ in ENTRANCES} & packed.keys
    buildings, heights, hashes = {}, {}, {}
    for file in sorted((city/'tiles').glob('*.rc')):
        i,k = map(int,file.stem.split('_'))
        if not (-1<=i<=9 and -7<=k<=0) and file.stem not in east_tiles:
            continue
        raw = file.read_bytes()
        hashes[file.name] = hashlib.sha256(raw).hexdigest()
        tile = json.loads(gzip.decompress(raw))
        heights[i,k] = np.frombuffer(height_bytes(tile),'<i2').reshape(193,193)
        for b in tile['buildings']:
            if b['id'] in ids and not b.get('landmark'):
                buildings[b['id']] = (b, np.array([i,k])*192+96)

    def surface(point):
        i,k = np.floor(point/192).astype(int)
        x,z = point-[192*i,192*k]
        h = heights[i,k][int(z):int(z)+2,int(x):int(x)+2]
        return round(float([1-z%1,z%1] @ h @ [1-x%1,x%1])*.01, 3)

    records = {}
    for bid,hint,way,shops,doors in FACES:
        key = f'b{bid}'
        b,center = buildings[key]
        p,q = plane(b,center,hint)
        length = np.linalg.norm(q-p)
        u = (q-p)/length
        normal = np.array([-u[1],u[0]])

        def project(node):
            t,pt = tags[node]
            along = (pt-p)@u
            if abs((pt-p)@normal)>10 or not -1<along<length+1:
                raise ValueError(f'Review OSM node {node} at {key}')
            return t,along

        def ground(x):
            return surface(p+u*x+normal*.32)

        row = dict(wall=np.round([*p,*q],2).tolist(), shops=[], doors=[])
        if way:
            t = tags[abs(way)]
            row['street'] = dict(id=f'w{abs(way)}', fi=t['name:fi'], sv=t['name:sv'],
                                 right=way<0, y=ground(length-1.6 if way<0 else 1.6))
        for node,width,shift in shops:
            t,x = project(node)
            if '0' not in t.get('level','0').split(';'):
                raise ValueError(f'Review level {node}')
            name = SHORT.get(node,t['name'])
            if name.casefold() not in t['name'].casefold():
                raise ValueError(f'Review name {node}')
            width = min(width,length-.24)
            x = round(np.clip(x+shift,width/2+.12,length-width/2-.12),3)
            row['shops'].append(dict(id=f'n{node}', name=name, kind=t.get('shop') or t['amenity'],
                                     x=x, width=round(width,3), y=ground(x)))
        for node in doors:
            t,x = project(node)
            assert t['entrance'] not in ('no','emergency')
            x = round(np.clip(x,.95,length-.95),3)
            number = t.get('addr:housenumber') or b['address'].rsplit(' ',1)[-1]
            if bid == 740961:
                number = tags[945672272][0]['addr:housenumber']
                row['addressSource'] = 'n945672272'
            ref = t.get('ref','')
            label = ref if ref.startswith(number) else (number+' '+ref).strip()
            row['doors'].append(dict(id=f'n{node}', x=x, y=ground(x), label=label))
        ordered = sorted(row['shops'], key=lambda shop: shop['x'])
        for a,bay in zip(ordered,ordered[1:]):
            if a['x']+a['width']/2 >= bay['x']-bay['width']/2:
                raise ValueError(f'Overlapping shop fronts on {key}')
        records.setdefault(key,[]).append(row)
    east = decorate(records, buildings, tags, packed, plane)
    added = extend(packed, records, mapped_shops(pbf))
    out.mkdir(exist_ok=True,parents=True)
    with pbf.open('rb') as f:
        osm_hash = hashlib.file_digest(f, 'sha256').hexdigest()
    metadata = dict(osm=osm_hash, addedShops=added, tiles=hashes, east12=east,
                    attribution='© OpenStreetMap contributors (ODbL), City of Helsinki (CC BY 4.0)')
    for stem,value in [('fronts',records),('sources',metadata)]:
        (out/f'{stem}.json').write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n')
    print(len(records),'buildings,',sum(map(len, records.values())),'planes; eastern entries',east)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--city',type=Path,default=ROOT/'web/city')
    parser.add_argument('--pbf',type=Path,default=PBF)
    parser.add_argument('--out',type=Path,default=OUT)
    options = parser.parse_args()
    build(options.city, options.pbf, options.out)
