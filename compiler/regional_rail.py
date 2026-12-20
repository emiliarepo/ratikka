"""Add scenic heavy rail to a prepared regional city without changing service paths."""
import argparse
from base64 import b64decode, b64encode
from functools import lru_cache
import gzip
import json
from pathlib import Path

import numpy as np
import osmium
from scipy.sparse import coo_matrix,diags
from scipy.sparse.csgraph import dijkstra
from scipy.sparse.linalg import spsolve
from scipy.spatial import cKDTree
import shapely as sh

from sources.hsl.convert import PROJECT
from scripts.compact_tiles import planes, unpack_heights
from .geo import T, pack, xz
from .yard import AREA


def survey(pbf):
    ways, switches, platforms = [], set(), []

    class Survey(osmium.SimpleHandler):
        def node(self, n):
            if n.tags.get('railway') == 'switch':
                switches.add(n.id)

        def way(self, w):
            kind = w.tags.get('railway')
            if kind not in ('rail', 'platform') or len(w.nodes)<2:
                return
            coords = xz([PROJECT.transform(n.lon, n.lat) for n in w.nodes])
            if kind == 'platform':
                if w.is_closed() and len(coords)>=4:
                    platforms.append((f'w{w.id}',sh.Polygon(coords)))
                return
            if w.tags.get('tunnel','no') != 'no' or w.tags.get('location')=='underground':
                return
            ways.append((f'w{w.id}',dict(w.tags),[n.ref for n in w.nodes],coords))

    Survey().apply_file(pbf,locations=True)
    return ways,switches,platforms


def ground(city):
    @lru_cache(maxsize=96)
    def grid(i,k):
        with gzip.open(city/'tiles'/f'{i}_{k}.rc') as src:
            tile=json.load(src)
        if 'hPlanes' in tile:
            return unpack_heights(tile['hPlanes'])
        return np.frombuffer(b64decode(tile['h']),'<i2').reshape(T+1,T+1)

    cells=set(json.loads((city/'city.json').read_text())['cells'])

    def height(x,z):
        i,k=int(x//T),int(z//T)
        if f'{i}_{k}' in cells:
            return grid(i,k)[round(z-k*T),round(x-i*T)]*.01
        return np.nan
    return height


def samples(lines):
    pieces = []
    for line in lines:
        pts=np.asarray(line['points'])
        for a,b in zip(pts,pts[1:]):
            n=max(1,int(np.ceil(np.hypot(*(b-a)[::2])/1.5)))
            pieces.append(a+(b-a)*np.arange(n)[:,None]/n)
        pieces.append(pts[-1:])
    return np.vstack(pieces)


def smooth_grade(additions,tree,reference):
    """Fit one vertical profile per connected formation, including shared switch nodes."""
    if not additions:
        return
    points=np.vstack([line['points'] for line in additions])
    xy,first,ids=np.unique(points[:,::2].round(3),axis=0,return_index=True,return_inverse=True)
    ids=ids.ravel()
    mask=np.ones(len(points)-1,dtype=bool)
    mask[np.cumsum([len(line['points']) for line in additions])[:-1]-1]=False
    a,b=ids[:-1][mask],ids[1:][mask]
    length=np.maximum(.05,np.linalg.norm(xy[a]-xy[b],axis=1))
    # A robust fit downweights isolated returns from roads crossing above the tracks.
    distance,nearest=tree.query(xy)
    tie=distance<1.2
    measured=points[first,1].copy()
    measured[tie]=reference[nearest[tie],1]
    row=np.arange(len(a))
    slope=coo_matrix((np.r_[1/length,-1/length],(np.r_[row,row],np.r_[a,b])),
                      shape=(len(a),len(xy))).tocsr()
    y=measured
    for _ in range(5):
        weight=np.where(tie,1e5,np.minimum(1,.4/np.maximum(.01,abs(y-measured))))
        stiffness=100*np.maximum(1,abs(slope@y)/.035)
        y=spsolve(diags(weight)+slope.T@diags(stiffness)@slope,weight*measured)
    # Bound both uphill and downhill changes along track distance, including
    # branches. A return from a road deck must not lift an entire turnout.
    def envelope(values):
        origin=len(xy)
        cost=np.r_[length*.035,values-values.min()+1]
        edges=coo_matrix((cost,(np.r_[a,np.full(origin,origin)],np.r_[b,np.arange(origin)])),
                         shape=(origin+1,origin+1)).tocsr()
        return dijkstra(edges,directed=False,indices=origin)[:-1]+values.min()-1

    points[:,1]=((envelope(y)-envelope(-y))/2)[ids]
    start=0
    for line in additions:
        pts=line['points']
        pts[:,1]=points[start:start+len(pts),1]
        start+=len(pts)


def station_decks(rata,platforms):
    existing=[sh.Polygon(np.asarray(i['points'])[:,::2]) for i in rata['islands']]
    rail=samples(rata['lines'])
    tree=cKDTree(rail[:,::2])
    for uid,poly in sorted(platforms):
        if not poly.is_valid or poly.area<100 or poly.interiors or poly.intersects(AREA):
            continue
        if any(poly.intersection(old).area>1 for old in existing if poly.intersects(old)):
            continue
        rim=np.array(poly.segmentize(5).exterior.coords)
        distance,idx=tree.query(rim)
        if np.median(distance)>4 or distance.max()>18 or distance.min()<.95:
            continue
        if poly.length<95 or np.ptp(rail[idx,1])>5:
            continue
        points=np.column_stack((rim[:,0],rail[idx,1]+.528,rim[:,1]))
        rata['islands'].append(dict(ids=[uid],points=points.round(3).tolist(),scenic=True))
        existing.append(poly)


def extend(rata, ways, switches, platforms, height):
    if any(line.get('scenic') for line in rata['lines']):
        raise ValueError('Use the original passenger overlay')
    reference=samples(rata['lines'])
    tree=cKDTree(reference[:,::2])
    known={line.get('id') for line in rata['lines']}
    additions=[]
    blades={}
    for uid,tags,ids,coords in sorted(ways):
        if uid in known or len(coords)<2 or np.all(coords==coords[0]):
            continue
        path=sh.LineString(coords).segmentize(6)
        xy=np.asarray(path.coords)
        distance,index=tree.query(xy)
        # Reuse the running rail grade across the formation. At turnouts the
        # two centre lines converge, so trim only edges already represented.
        nearby=reference[index,1]
        h=np.array([height(x,z) for x,z in xy])+.32
        valid=np.isfinite(h)&~sh.contains_xy(AREA,*xy.T)
        if not valid.any():
            continue
        weight=np.clip((distance-12)/24,0,1)
        if tags.get('bridge','no')!='no':
            weight=np.where(distance<35,0,weight)
        h=nearby+(h-nearby)*weight
        keep=valid[1:]&valid[:-1]&((distance[1:]>1.15)|(distance[:-1]>1.15))
        keep &= np.linalg.norm(np.diff(xy,axis=0),axis=1)>.001
        if not keep.any():
            continue
        marks={tuple(q):node for q,node in zip(coords,ids)}
        yard=tags.get('service') in ('yard','siding','spur','crossover')
        electric=tags.get('electrified','no' if yard else 'contact_line')=='contact_line'
        for start,end in np.flatnonzero(np.diff(np.r_[False,keep,False])).reshape(-1,2):
            pts=np.column_stack((xy[start:end+1,0],h[start:end+1],xy[start:end+1,1]))
            for i,(x,y,z) in enumerate(pts):
                node=marks.get((x,z))
                if node is None:
                    continue
                if node in switches and node not in blades:
                    blades[node]=(pts,i)
            additions.append(dict(id=uid,scenic=True,bridge=tags.get('bridge','no')!='no',points=pts,depot=yard,electrified=electric))
    smooth_grade(additions,tree,reference)
    old=np.array([p[:3:2] for p in rata['points']]).reshape(-1,2)
    for pts,i in blades.values():
        if len(old) and np.min(np.linalg.norm(old-pts[i,::2],axis=1))<2:
            continue
        d=pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]
        length=np.hypot(d[0],d[2])
        if length>.01:
            rata['points'].append([*pts[i].round(3).tolist(),*(d/length).round(5).tolist()])
    for line in additions:
        line['points']=line['points'].round(3).tolist()
    rata['lines'].extend(additions)
    station_decks(rata,platforms)
    return len(additions)


def fit_beds(city, output, rata):
    """Write changed tiles only. Keep the passenger formation and separate grades intact."""
    # Earlier overlays have unlabelled auxiliary tracks beneath Dixi. Distinguish
    # these short platform tracks from the through routes, including tunnels.
    hall=rata.get('dixi',{}).get('hall',{}).get('center')
    def auxiliary(line):
        if line.get('scenic') or line.get('bridge'):
            return False
        if line.get('id') or line.get('platformTrack'):
            return True
        return hall is not None and all(np.hypot(x-hall[0],z-hall[2])<400
                                        for x,_,z in line['points'])

    lines=[line for line in rata['lines'] if line.get('scenic') and not line['bridge']]
    existing=[line for line in rata['lines'] if auxiliary(line)]
    if not lines and not existing:
        return
    new=samples(lines) if lines else np.empty((0,3))
    rail=np.vstack((new,samples(existing))) if existing else new
    nearby=cKDTree(rail[:,::2])
    protected=[line for line in rata['lines'] if not line.get('scenic') and not auxiliary(line)]
    passenger=cKDTree(samples(protected)[:,::2] if protected else np.empty((0,2)))
    cells=set(json.loads((city/'city.json').read_text())['cells'])
    touched=set()
    for dx in (-5,5):
        for dz in (-5,5):
            touched.update(map(tuple,np.floor((rail[:,::2]+[dx,dz])/T).astype(int)))
    for i,k in sorted(touched):
        key=f'{i}_{k}'
        if key not in cells:
            continue
        name='tiles/'+key+'.rc'
        with gzip.open(city/name) as src:
            tile=json.load(src)
        grid=unpack_heights(tile['hPlanes']) if 'hPlanes' in tile else np.frombuffer(
            b64decode(tile['h']),'<i2').reshape(T+1,T+1)
        z,x=np.mgrid[k*T:k*T+T+1,i*T:i*T+T+1]
        xy=np.stack((x,z),axis=-1)
        dist,idx=nearby.query(xy,distance_upper_bound=4)
        mask=dist<4
        old=grid[mask]*.01
        delta=rail[idx[mask],1]-.385-old
        clearance=passenger.query(xy[mask],distance_upper_bound=5)[0]
        weight=np.clip((4-dist[mask])/1.8,0,1)*np.clip((clearance-2.3)/1.2,0,1)
        # Existing decks may cross lower streets, so only remove intrusions.
        # A high terrain return above a siding needs a cut, whereas a large
        # void below it must not be filled with an artificial embankment.
        prior=idx[mask]>=len(new)
        limit=np.where(prior,1.15,np.where(delta<0,2.9,1.25))
        weight*=np.clip((limit-abs(delta))/.55,0,1)
        weight[prior & (delta>0)]=0
        fitted=grid.copy()
        fitted[mask]=np.rint((old+weight*delta)*100).astype('<i2')
        if np.array_equal(grid,fitted):
            continue
        raw=b64encode(fitted.tobytes()).decode()
        if 'hPlanes' in tile:
            tile['hPlanes']=planes(raw)
        else:
            tile['h']=raw
        pack(output/name,tile)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('pbf',type=Path)
    parser.add_argument('city',type=Path)
    parser.add_argument('output',type=Path)
    parser.add_argument('--beds', action='store_true',help='write fitted tiles alongside paths.rc')
    args=parser.parse_args()
    if args.output.resolve()==(args.city/'paths.rc').resolve() or args.output.parent.resolve()==args.city.resolve():
        parser.error('Choose an isolated output directory')
    with gzip.open(args.city/'paths.rc') as src:
        paths=json.load(src)
    data=paths['rata']
    count=extend(data,*survey(args.pbf),ground(args.city))
    print(count,'scenic sections',len(data['points']),'switches')
    from .rail_equipment import build_equipment
    from .rail_depot import build_depot
    data["equipment"]=build_equipment(args.pbf,args.city,data["lines"])
    data["depotScene"]=build_depot(args.pbf,args.city,data["lines"])
    if args.beds:
        fit_beds(args.city,args.output.parent,data)
    pack(args.output,paths)


if __name__=='__main__':
    main()
