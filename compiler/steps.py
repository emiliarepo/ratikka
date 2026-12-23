"""Find ground stairs by agreement of YLRE footprints, OSM ways and packed heights."""
from base64 import b64decode
from collections import Counter
from functools import cache
import gzip
import json

import numpy as np
import shapely as sh

from .geo import GEODATA, HEL, OUT, T, compact, pack, read, write, xz

# Preserve the two manually graded sections, including their original ties.
REVIEWED = {('s42886', 'w24284593'), ('s43303', 'w909296456')}


def ground_way(tags):
    return (tags.get('highway') == 'steps' and tags.get('incline') in ('up','down')
            and tags.get('layer','0') == '0' and tags.get('level','0') == '0'
            and all(tags.get(k,'yes') in ('yes','public','designated','permissive')
                    for k in ('access','foot'))
            and all(tags.get(k,'no') == 'no' for k in
                    ('bridge','tunnel','indoor','covered','conveying','ramp','cutting')))


def footprint(poly, line):
    """Orient the long axis uphill. Reject bends, partial overlaps and plazas."""
    if poly.geom_type != 'Polygon' or not poly.is_valid or poly.interiors or not line.is_simple:
        return
    rect = poly.minimum_rotated_rectangle
    if rect.area == 0 or poly.area < .88*rect.area:
        return
    p = np.array(rect.exterior.coords[:4])
    if np.linalg.norm(p[1]-p[0]) > np.linalg.norm(p[2]-p[1]):
        p = np.roll(p,1,axis=0)
    width = np.linalg.norm(p[1]-p[0])
    a,b = (p[0]+p[1])/2,(p[2]+p[3])/2
    if not 1.5 <= width <= 7 or not 5 <= np.linalg.norm(b-a) <= 35:
        return
    along = np.dot(b-a,np.subtract(line.coords[-1],line.coords[0]))
    if abs(along) < .75*np.dot(b-a,b-a):
        return
    if along < 0:
        a,b = b,a
    axis = sh.LineString([a,b])
    if (line.length <= axis.length*1.35 and line.intersection(poly).length >= .8*axis.length
            and line.within(axis.buffer(2.8))):
        return a,b,width


@cache
def inventory():
    ways = {}
    with (GEODATA/'osm/features.jsonl').open() as source:
        for row in source:
            if '"steps"' not in row:
                continue
            key,tags,points = json.loads(row)
            if key.startswith('w') and ground_way(tags) and len(points)>=2:
                ways[key] = sh.LineString(xz(points if tags['incline']=='up' else points[::-1]))
    ids = list(ways)
    tree = sh.STRtree(list(ways.values()))
    tiles = {}
    for feature in read(HEL/'streets.geojson')['features']:
        tags = feature['properties']
        if not (tags.get('alatyyppi') or '').lower().endswith('portaat'):
            continue
        if not feature.get('geometry') or tags.get('paatyyppi')=='Silta':
            continue
        poly = sh.transform(sh.geometry.shape(feature['geometry']),xz)
        if poly.is_empty or not poly.is_valid:
            continue
        matches = tree.query(poly,predicate='intersects')
        if len(matches) != 1:
            continue
        way = ids[matches[0]]
        fit = footprint(poly,ways[way])
        if fit is None:
            continue
        lo,hi = np.array(poly.bounds).reshape(2,2)
        cell = tuple(np.floor((lo-3)/T).astype(int))
        if np.any(np.floor((hi+3)/T)!=cell):
            continue
        pair = ('s'+str(tags['source_id']),way)
        tiles.setdefault(cell,{})[pair] = fit
    return tiles


def affected_pixels(raw,indices):
    # The six incident terrain triangles lie in these four grid squares.
    # Include the two unused half squares to err on the side of protection.
    z,x = np.divmod(indices,T+1)
    f = raw['factor']
    g = np.frombuffer(b64decode(raw['ground']),'u1').reshape((T*f+2,)*2)
    offsets = np.arange(-f,f)
    return g[1+z[:,None,None]*f+offsets[:,None],1+x[:,None,None]*f+offsets]


def proposal(raw, fit, landing=0):
    a,b,width = fit
    origin = np.array([raw['i'],raw['k']])*T
    h = np.frombuffer(b64decode(raw['h']),'<i2').reshape(T+1,T+1)
    def height(p):
        x,z = np.rint(p-origin).astype(int)
        return int(h[z,x])*.01
    length = np.linalg.norm(b-a)
    u = (b-a)/length
    low,high = height(a),height(b)
    rise = high-low
    if rise < 1 or not .16 <= rise/length <= .55:
        return 'grade or orientation'
    count = round(rise/.165)
    if not .27 <= length/count <= 1.1:
        return 'tread spacing'
    # Keep a generous skirt around the flight for the 1 m terrain triangles.
    # Never modify source heights, so attaching again uses identical ties.
    z,x = np.indices(h.shape)
    dx,dz = x+origin[0]-a[0],z+origin[1]-a[1]
    s,t = dx*u[0]+dz*u[1],abs(dz*u[0]-dx*u[1])
    weight = np.clip(width/2+2.25-t,0,1)*np.clip(np.minimum(s,length-s)+1.55+landing,0,1)
    bed = low+np.clip(s/length,0,1)*rise-.045
    if landing:
        # Keep the diagonal terrain triangles below the level toe even
        # where their uphill vertex already lies under the first riser.
        bed -= np.maximum(0,1-abs(s)/1.5)*rise/length*.55
    samples = np.rint(h+weight*(bed*100-h)).astype(int)
    changed = np.flatnonzero(samples!=h)
    if np.max(abs(samples-h)) > 275:
        return 'bed correction over 275 cm'
    rows,cols = np.divmod(changed,T+1)
    if np.any((cols==0)|(cols==T)|(rows==0)|(rows==T)):
        return 'tile seam'
    pixels = affected_pixels(raw,changed)
    if np.isin(pixels,[7,8,12,13,16,17,18,20,21,22,24,25,255]).any():
        return 'transport, quay or water'
    return dict(axis=np.round([*a,*b,width,low,high,count],4).tolist(),
                bed=np.column_stack([changed,samples.flat[changed]]).tolist())


def flight(raw,fit):
    section = proposal(raw,fit)
    return None if isinstance(section,str) else section


def obstacle(tags):
    if tags.get('entrance') or tags.get('door') or tags.get('barrier'):
        return 'door or barrier'
    if (tags.get('layer','0')!='0' or tags.get('level','0')!='0'
            or any(tags.get(k,'no')!='no' for k in ('bridge','tunnel','indoor','covered','cutting'))
            or tags.get('man_made')=='bridge'):
        return 'separate level'
    if tags.get('railway') or tags.get('public_transport')=='platform':
        return 'rail or platform'
    if tags.get('highway')=='street_lamp':
        return 'street lamp'
    if tags.get('highway') in ('path','footway','pedestrian'):
        return 'paving'
    if tags.get('highway') and tags['highway']!='steps':
        return 'street or cycleway'
    if tags.get('highway')=='steps' and not ground_way(tags):
        return 'other stairs'


@cache
def obstacles():
    shapes, reasons = [], []
    with (GEODATA/'osm/features.jsonl').open() as source:
        for row in source:
            key,tags,points = json.loads(row)
            reason = obstacle(tags)
            if not reason:
                continue
            if key.startswith('n'):
                g = sh.Point(xz(points))
            elif len(points)>=2:
                g = sh.LineString(xz(points))
                if g.is_ring and (tags.get('area')=='yes' or tags.get('man_made')=='bridge'
                                  or tags.get('public_transport')=='platform'):
                    g = sh.Polygon(g)
            else:
                continue
            shapes.append(g)
            reasons.append((reason,key))
    return sh.STRtree(shapes),reasons


def fit_landings(raw,fit,section):
    """Narrow the proposed section in place or return the first unsafe condition."""
    a,b,width = fit
    u = (b-a)/np.linalg.norm(b-a)
    area = sh.LineString([a-u,b+u]).buffer(width/2,cap_style='flat')
    if 'walls' not in raw or 'blocked' not in raw:
        return 'missing collision data'
    for key,rings in raw['walls']:
        shape = sh.Polygon(rings[0],rings[1:])
        if not shape.is_valid or shape.distance(area)<.65:
            return f'wall {key}'
    tree,reasons = obstacles()
    hits = tree.query(area.buffer(.65),predicate='intersects')
    # Connecting paths can overlap either tie. Keep through paths across
    # the interior of a flight at their original grade.
    middle = sh.LineString([a+1.25*u,b-1.25*u]).buffer(width/2,cap_style='flat')
    for i in sorted(hits,key=reasons.__getitem__):
        reason,key = reasons[i]
        if reason=='paving' and not middle.intersects(tree.geometries[i]):
            continue
        return f'{reason} {key}'
    for x,_,z,*_ in raw.get('plants',[]):
        if area.distance(sh.Point(x,z))<.4:
            return 'plant'
    for kind,x,_,z,_,_,key in raw.get('props',[]):
        if area.distance(sh.Point(x,z))<.4:
            return f'{kind} {key}'
    if not section['bed']:
        return 'landing fit'
    indices,cm = np.transpose(section['bed'])
    z,x = np.divmod(indices,T+1)
    blocked = np.unpackbits(np.frombuffer(b64decode(raw['blocked']),'u1'),bitorder='little')
    if blocked[indices].any():
        return 'blocked ground'
    h = np.frombuffer(b64decode(raw['h']),'<i2')
    delta = abs(cm-h[indices])
    if delta.max()>75:
        return 'bed correction over 75 cm'
    pixels = affected_pixels(raw,indices)
    points = np.column_stack((x+raw['i']*T,z+raw['k']*T))
    outside = ~sh.contains_xy(area.buffer(.5),*points.T)
    keep = outside & np.isin(pixels,[6,9,10,11,19,23]).any(axis=(1,2))
    section['bed'] = np.column_stack([indices[~keep],cm[~keep]]).tolist()
    # Allow a side margin for the stair cheeks inside the mapped width.
    for margin in (0,.15,.30):
        if width-2*margin<1.5:
            break
        section['axis'][4] = round(float(width-2*margin),4)
        if supported(raw,section):
            return
    return 'unsupported tread or landing'


def supported(raw,section):
    x,z,b,c,width,low,high,count = section['axis']
    length = np.hypot(b-x,c-z)
    tx,tz = (b-x)/length,(c-z)/length
    h = np.frombuffer(b64decode(raw['h']),'<i2').copy()
    for i,cm in section['bed']:
        h[i] = cm
    # Sample both lips of every tread and the full width of both landings.
    edges = np.r_[-.6,np.linspace(0,length,int(count)+1),length+.6]
    along = np.linspace(edges[:-1],edges[1:],13).reshape(-1,1)
    lateral = np.linspace(-width/2,width/2,int(np.ceil(width/.05))+1)
    a = x-raw['i']*T+along*tx-lateral*tz
    d = z-raw['k']*T+along*tz+lateral*tx
    i,j = np.floor(a).astype(int),np.floor(d).astype(int)
    p = i+(T+1)*j
    u,v = a-i,d-j
    y = np.where(u+v<=1,h[p]*(1-u-v)+h[p+1]*u+h[p+T+1]*v,
                 h[p+T+2]*(u+v-1)+h[p+1]*(1-v)+h[p+T+1]*(1-u))
    top = low+np.minimum(np.arange(len(edges)-1),count)*(high-low)/count
    gap = np.tile(top,13)[:,None]-y*.01
    landings = gap.reshape(13,-1,len(lateral))[:,[0,-1]]
    return gap.min()>=.005 and gap.max()<=.49 and landings.max()<.30


def decisions(raw,existing=None):
    pairs = inventory().get((raw['i'],raw['k']),{})
    if not pairs:
        return
    owners = Counter(key for tile in inventory().values() for pair in tile for key in pair)
    reserved = set()
    pending = {}
    for pair,fit in sorted(pairs.items()):
        if pair in REVIEWED:
            section = flight(raw,fit)
            if section is None:
                raise ValueError(f'Recheck stair ties {pair}')
            reserved.update(i for i,_ in section['bed'])
            yield pair,'reviewed','existing',section
            continue
        if existing is not None and existing.query(sh.LineString(fit[:2]).buffer(fit[2]/2),
                                                    predicate='intersects').size:
            yield pair,'authored','crossing',None
            continue
        fitted = proposal(raw,fit,.6)
        if isinstance(fitted,str):
            yield pair,'uncertain',fitted,None
            continue
        reason = 'duplicate source' if any(owners[k]>1 for k in pair) else fit_landings(raw,fit,fitted)
        if reason:
            yield pair,'uncertain',reason,None
        else:
            pending[pair] = dict(fitted,landing=.6)
    samples = Counter(i for section in pending.values() for i,_ in section['bed'])
    for pair,section in pending.items():
        if any(i in reserved or samples[i]>1 for i,_ in section['bed']):
            yield pair,'uncertain','shared bed',None
        else:
            yield pair,'safe','fitted',section


def load():
    """Read the cached maps once, before tiles are packed in several processes."""
    inventory()
    obstacles()


def attach(raw):
    rows = [dict(source=list(pair),**section) for pair,_,_,section in decisions(raw) if section]
    if rows:
        raw['steps'] = rows
    else:
        raw.pop('steps',None)


def authored(paths):
    """Project existing Kansi tread meshes to avoid reporting their sloped beds."""
    for deck in paths['crossings']:
        for rows in [deck.get('kansiSteps',[]),*deck.get('bankSteps',[])]:
            if rows:
                yield sh.MultiPoint(np.array(rows).reshape(-1,3)[:,::2]).convex_hull


def update(apply=False):
    existing = sh.STRtree(list(authored(json.loads(gzip.decompress((OUT/'paths.rc').read_bytes())))))
    cells = set(read(OUT/'city.json')['cells'])
    sources = inventory()
    for cell in sorted(cells):
        i,k = map(int,cell.split('_'))
        pairs = sources.get((i,k),{})
        if not pairs and not apply:
            continue
        path = OUT/'tiles'/f'{cell}.rc'
        packed = gzip.decompress(path.read_bytes())
        if not pairs and b'"steps"' not in packed:
            continue
        raw = json.loads(packed)
        results = list(decisions(raw,existing))
        for pair,status,reason,section in results:
            a,b,_ = pairs[pair]
            print(path.stem,*pair,status,reason,'at',*np.round((a+b)/2,2),'ground',
                  *([section['axis']] if section else []))
        if apply:
            before = raw.get('steps')
            attach(raw)
            if {tuple(r['source']) for r in raw.get('steps',[])}!={p for p,_,_,s in results if s}:
                raise ValueError(f'Authored stair collision in {path.stem}')
            if before!=raw.get('steps'):
                pack(path,raw)
    if apply:
        audit = read(OUT/'audit.json')
        audit['bytes'] = sum((OUT/'tiles'/f'{cell}.rc').stat().st_size for cell in cells)
        write(OUT/'audit.json',compact(audit))


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument('--apply',action='store_true')
    update(parser.parse_args().apply)
