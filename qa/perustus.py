"""List wall/terrain outliers near operating routes in an already packed city."""
import argparse
from base64 import b64decode
from functools import lru_cache
import gzip
import json
from pathlib import Path
import re
import sys

import numpy as np
from scipy.spatial import cKDTree

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from qa.packed_lanes import height_bytes
from compiler.geo import OUT, T, read
from compiler.perustus import SPECIAL, trace, triangle_height

GREEN = {'meadow','trees','shrub','garden'}


class PackedCity:
    def __init__(self,path):
        self.path = path
        meta = read(path/'city.json')
        if meta['version']!=1 or meta['tileSize']!=T:
            raise ValueError('Expected RC v1 with 192 m tiles')
        self.keys = tuple(meta['cells'])
        if any(not re.fullmatch(r'-?\d+_-?\d+',k) for k in self.keys):
            raise ValueError('Invalid tile key in city manifest')
        self.cells = set(self.keys)
        self.materials = meta['materials']

    @lru_cache(maxsize=24)
    def tile(self,key):
        if key not in self.cells:
            return
        try:
            with gzip.open(self.path/'tiles'/(key+'.rc')) as src:
                tile = json.load(src)
        except FileNotFoundError:
            return
        i,k = map(int,key.split('_'))
        factor = tile['factor']
        if (tile['version']!=1 or tile['i']!=i or tile['k']!=k or factor not in (1,3)):
            raise ValueError(f'Bad RC tile header for {key}')
        h = np.frombuffer(height_bytes(tile),'<i2').reshape(T+1,T+1)
        dim = T*factor+2
        ground = np.frombuffer(b64decode(tile['ground']),np.uint8).reshape(dim,dim)
        return tile['buildings'],h,ground,factor

    def buildings(self,keys):
        for key in keys:
            i,k = map(int,key.split('_'))
            tile = self.tile(key)
            if tile is None:
                raise ValueError(f'Missing selected building tile {key}; supply an available --tile')
            origin = np.array([i*T+T//2,0,k*T+T//2])
            for building in tile[0]:
                yield key,building,origin

    def seams(self,keys):
        """Compare both packed copies of each available border touching a selected tile."""
        pairs = set()
        for key in keys:
            i,k = map(int,key.split('_'))
            pairs.update((i+dx,k+dz,axis) for dx,dz,axis in (
                (0,0,'east'),(-1,0,'east'),(0,0,'south'),(0,-1,'south')))
        checked = 0
        differences = []
        for i,k,axis in sorted(pairs):
            a = f'{i}_{k}'
            b = f'{i+1}_{k}' if axis=='east' else f'{i}_{k+1}'
            left,right = self.tile(a),self.tile(b)
            if left is None or right is None:
                continue
            checked += 1
            L,R = left[1],right[1]
            first,last = (L[:,-1],R[:,0]) if axis=='east' else (L[-1,:],R[0,:])
            delta = int(np.max(abs(first.astype(int)-last.astype(int))))
            if delta:
                differences.append((a,b,delta))
        return checked,differences

    def sample(self,points):
        """Centimetres and material IDs, using the same tile owner as Ground.surface."""
        cells = np.floor(points/T).astype(int)
        unique,groups = np.unique(cells,axis=0,return_inverse=True)
        heights = np.full(len(points),np.nan)
        materials = np.full(len(points),-1,dtype=int)
        for group,(i,k) in enumerate(unique):
            take = np.flatnonzero(groups==group)
            tile = self.tile(f'{i}_{k}')
            if tile is None:
                continue
            _,h,ground,factor = tile
            # A position just west of zero can round to exactly T in local
            # coordinates. Interpolate the last cell at its far vertex.
            x,z = np.clip(points[take]-np.array([i,k])*T,0,T).T
            u,v = np.minimum([x,z],T-1).astype(int)
            a,b,c,d = np.array([h[v,u],h[v,u+1],h[v+1,u],h[v+1,u+1]],dtype=float)
            heights[take] = triangle_height(a,b,c,d,x-u,z-v)
            materials[take] = ground[(z*factor).astype(int)+1,(x*factor).astype(int)+1]
        return heights,materials


def bottom(b,origin,*,rendered=False,max_normal_y=.04):
    """Lowest horizontal foot per directed edge. Set max_normal_y=1 to include tilted faces."""
    t = np.frombuffer(b64decode(b['tri']),'<i4' if b.get('wide') else '<i2')
    t = t.reshape(-1,3,3).astype(np.int64)
    if rendered and b.get('cuts'):
        keep = np.ones(len(t),dtype=bool)
        replacements = []
        for index,*corners in b['cuts']:
            if (type(index) is not int or not 0<=index<len(t) or not keep[index]
                    or len(corners)%9 or not np.isfinite(corners).all()):
                raise ValueError(f"Invalid visual cut in {b['id']}")
            keep[index] = False
            replacements.append(np.asarray(corners,dtype=float).reshape(-1,3,3))
        t = np.concatenate([t[keep],*replacements])
    low = t[:,:,1].min(axis=1)
    n = np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0])
    ids = np.flatnonzero((((t[:,:,1]==low[:,None]).sum(axis=1)==2)
                          & (low<=round(b['base']*100))
                          & (abs(n[:,1])<=max_normal_y*np.linalg.norm(n,axis=1))))
    high = t[ids,:,1].argmax(axis=1)
    edges = t[ids[:,None],(high[:,None]+[2,1])%3][:,:,[0,2]]
    by_edge = {}
    for e,y in zip(edges,low[ids]):
        k = tuple(e.ravel())
        by_edge[k] = min(by_edge.get(k,y),y)
    e = np.array(list(by_edge)).reshape(-1,2,2)*.01+origin[[0,2]]
    return e,np.array(list(by_edge.values()))


def audit(b,origin,city):
    edges,foot = bottom(b,origin)
    d = edges[:,1]-edges[:,0]
    length = np.linalg.norm(d,axis=1)
    use = length>.1
    if not use.any():
        return
    edges,foot = edges[use],foot[use]
    tangent = d[use]/length[use,None]
    points,owner = trace(edges)
    normal = tangent[owner][:,[1,0]]*[1,-1]
    outside = points+normal
    probes = np.concatenate((points,outside,outside-tangent[owner],outside+tangent[owner]))
    h,material = city.sample(probes)
    if not np.isfinite(h).all():
        return
    grade,outside,left,right = np.split(h,4)
    return points,material[len(points):2*len(points)],dict(
        gap=foot[owner]-grade,burial=grade-100*b['base'],
        crossfall=abs(outside-grade),step=abs(2*outside-left-right))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city',type=Path,nargs='?',default=OUT)
    parser.add_argument('--radius',type=float,default=80)
    parser.add_argument('--limit',type=int,default=5)
    parser.add_argument('--tile',action='append',help='Scan buildings stored in this packed tile; repeat for more tiles')
    parser.add_argument('--green',action='store_true',help='Keep probes facing a meadow, tree, shrub or garden material')
    parser.add_argument('--building',action='append',default=[],metavar='ID',
                        help='Limit to these stable packed building IDs; repeat for several. Use with --tile.')
    args = parser.parse_args()
    city = PackedCity(args.city)
    keys = list(dict.fromkeys(args.tile)) if args.tile else city.keys
    if any(key not in city.cells for key in keys):
        parser.error('A selected --tile is not listed in city.json')
    with gzip.open(args.city/'paths.rc') as src:
        paths = json.load(src)
    lines = {}
    for route in paths['routes'].values():
        lines.setdefault(str(route['line']),[]).extend(route['points'])
    trees = {line:cKDTree(np.asarray(track)[:,[0,2]]) for line,track in lines.items()}
    kinds = {'gap':5,'burial':120,'crossfall':25,'step':25}
    hits = {line:{name:[] for name in kinds} for line in trees}
    green = [i for i,name in enumerate(city.materials) if name in GREEN]
    incomplete = audited = 0
    selected,found = set(args.building),set()
    for tile,b,o in city.buildings(keys):
        key = b['id']
        if selected and key not in selected:
            continue
        found.add(key)
        if b.get('landmark') or key in SPECIAL:
            if selected:
                print('protected custom shell',key,'in',tile)
            continue
        result = audit(b,o,city)
        if result is None:
            incomplete += 1
            if selected:
                print('incomplete building',key,'in',tile)
            continue
        audited += 1
        p,material,values = result
        if selected:
            # Always summarize both the high and low sides for the building.
            # The green and track filters below only change the outlier rows.
            g,bury,fall = (values[n] for n in ('gap','burial','crossfall'))
            print('building',key,'in',tile,'probes',len(p),
                  'max gap/burial/crossfall cm',*(round(float(v.max()),1) for v in (g,bury,fall)))
        facing = np.isin(material,green) if args.green else np.ones(len(p),dtype=bool)
        if not facing.any():
            continue
        c = (p.min(axis=0)+p.max(axis=0))*.5
        extent = np.linalg.norm(np.ptp(p,axis=0))*.5
        for line,tree in trees.items():
            if tree.query(c)[0] > args.radius+extent:
                continue
            d = tree.query(p,distance_upper_bound=args.radius)[0]
            eligible = facing & np.isfinite(d)
            if not eligible.any():
                continue
            for name,v in values.items():
                j = np.argmax(np.where(eligible,v,-np.inf))
                m = material[j]
                surface = city.materials[m] if 0<=m<len(city.materials) else 'unknown'
                row = (round(v[j],1),key,b.get('address',''),*p[j].round(2),round(d[j],1),tile,surface)
                hits[line][name].append(row)
    if missing := selected-found:
        parser.error('Building IDs not found in scanned tiles: '+', '.join(sorted(missing)))
    print('audited',audited,'incomplete terrain or geometry',incomplete)
    checked,seams = city.seams(keys)
    print('checked packed ground seams',checked,'mismatches',len(seams))
    for a,b,delta in seams[:args.limit]:
        print(' ',a,b,'max difference',delta,'cm')
    for line,metrics in hits.items():
        for name,threshold in kinds.items():
            cases = [v for v in metrics[name] if v[0]>threshold]
            print('line',line,name,'>',threshold,'cm',len(cases),'of',len(metrics[name]))
            for row in sorted(cases,reverse=True)[:args.limit]:
                print(' ',*row)


if __name__ == '__main__':
    main()
