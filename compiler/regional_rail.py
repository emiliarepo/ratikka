"""Add scenic heavy rail to a prepared regional city without changing service paths."""
import argparse
from base64 import b64decode, b64encode
from functools import lru_cache
import gzip
import json
from pathlib import Path

import numpy as np
import osmium
from scipy.spatial import cKDTree
import shapely as sh
from shapely.ops import substring

from sources.hsl.convert import PROJECT
from scripts.compact_tiles import planes, unpack_heights
from .geo import T, pack, xz
from .rail_profile import fit
from .rata import LIMIT
from .yard import AREA


# Tracks on one formation differ less than this in height, crossing lines more.
LEVEL=3
SPAN=60
# From the middle of the track to the platform edge, as at the I and P stations.
EDGE=1.8
# Ground this far above a railhead is a road deck or a slope, not a rough bed.
HIGH=2.9
# Metres from a track that a deck keeps clear of ground.
UNDER=9


def survey(pbf):
    ways, switches, platforms = [], set(), []

    class Survey(osmium.SimpleHandler):
        def node(self, n):
            if n.tags.get('railway') == 'switch':
                switches.add(n.id)

        def way(self, w):
            kind = w.tags.get('railway')
            if kind != 'rail' or len(w.nodes)<2:
                return
            coords = xz([PROJECT.transform(n.lon, n.lat) for n in w.nodes])
            if w.tags.get('tunnel','no') != 'no' or w.tags.get('location')=='underground':
                return
            ways.append((f'w{w.id}',dict(w.tags),[n.ref for n in w.nodes],coords))

        def area(self, a):
            # Some platforms are relations, with holes for their stairs.
            if a.tags.get('railway') != 'platform':
                return
            uid=('w' if a.from_way() else 'r')+str(a.orig_id())
            for ring in a.outer_rings():
                platforms.append((uid,sh.Polygon(xz([PROJECT.transform(n.lon,n.lat) for n in ring]))))

    Survey().apply_file(pbf,locations=True)
    return ways,switches,platforms


def ground(city,index=None):
    @lru_cache(maxsize=96)
    def grid(i,k):
        with gzip.open(city/'tiles'/f'{i}_{k}.rc') as src:
            tile=json.load(src)
        if 'hPlanes' in tile:
            return unpack_heights(tile['hPlanes'])
        return np.frombuffer(b64decode(tile['h']),'<i2').reshape(T+1,T+1)

    cells=set(json.loads(((index or city)/'city.json').read_text())['cells'])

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
    """Fit the heights, holding tracks that meet a passenger line to its rails."""
    if not additions:
        return
    def held(xz,measured):
        distance,nearest=tree.query(xz)
        level=reference[nearest,1]
        return np.where((distance<1.2)&(abs(level-measured)<LEVEL),level,np.nan)
    for line,points in zip(additions,fit(additions,held),strict=True):
        line['points']=points


def station_decks(rata,platforms):
    """Join the mapped pieces of each platform and fit its edges to the tracks."""
    existing=[sh.Polygon(np.asarray(i['points'])[:,::2]) for i in rata['islands']]
    rail=samples(rata['lines'])
    tree=cKDTree(rail[:,::2])
    old=sh.STRtree(existing)
    pieces=[(uid,poly) for uid,poly in sorted(platforms) if poly.is_valid and not poly.intersects(AREA)
            and not any(poly.intersection(existing[i]).area>1 for i in old.query(poly,predicate='intersects'))
            and tree.query(np.array(poly.exterior.coords))[0].min()<18]
    if not pieces:
        return
    shapes=[poly for _,poly in pieces]
    tracks=[sh.LineString(np.asarray(line['points'])[:,::2]) for line in rata['lines']]
    near=sh.STRtree(tracks)
    joined=sh.union_all([poly.buffer(.4,join_style='mitre') for poly in shapes]).buffer(-.4,join_style='mitre')
    for poly in sh.get_parts(joined):
        ids=[uid for uid,part in pieces if part.representative_point().within(poly)]
        rim=np.array(poly.segmentize(5).exterior.coords)
        distance,idx=tree.query(rim)
        along=np.count_nonzero(distance<4)*5
        if poly.area<100 or poly.length<95 or along<40 or distance.max()>30 or np.ptp(rail[idx,1])>5:
            continue
        # Maps draw the edge up to half a metre off. Trains need the same gap everywhere.
        # Long straight tracks still cross vertical curves, so keep short edges.
        beside=[tracks[i] for i in near.query(poly.buffer(1),predicate='dwithin',distance=2)]
        edge=sh.union_all([t.buffer(EDGE) for t in beside])
        fitted=poly.union(poly.buffer(1).intersection(sh.union_all([t.buffer(EDGE+1) for t in beside])))
        fitted=max(sh.get_parts(fitted.buffer(.3).buffer(-.3).difference(edge).buffer(-.2).buffer(.2,join_style='mitre')),key=lambda g:g.area)
        if fitted.geom_type!='Polygon' or fitted.area<.8*poly.area:
            continue
        rim=np.array(sh.Polygon(fitted.exterior).simplify(.02).segmentize(5).exterior.coords)
        _,idx=tree.query(rim)
        points=np.column_stack((rim[:,0],rail[idx,1]+.55,rim[:,1]))
        rata['islands'].append(dict(ids=ids,points=points.round(3).tolist(),faces=paving(rim),scenic=True))


def paving(rim):
    """Triangles between near corners. Long slivers would sag where the track curves up or down."""
    tree=cKDTree(rim[:-1])
    faces=[tree.query(np.array(t.exterior.coords[:3]))[1].tolist()
           for t in sh.constrained_delaunay_triangles(sh.Polygon(rim)).geoms]
    return [face for face in faces if len(set(face))==3]


def decks(lines, height):
    """Carry the rails on a deck wherever the ground drops away under them.

    Bridges, footpaths under the line and other railways all leave such a gap,
    and maps tag only some of them. An untagged gap longer than SPAN is a bank
    that the elevation model has not seen yet, so it gets no deck."""
    for line in lines:
        points=np.asarray(line['points'])
        axis=sh.LineString(points[:,::2])
        if axis.length<2:
            continue
        s=np.linspace(0,axis.length,int(np.ceil(axis.length))+1)
        x,z=sh.get_coordinates(sh.line_interpolate_point(axis,s)).T
        along=np.r_[0,np.cumsum(np.linalg.norm(np.diff(points[:,::2],axis=0),axis=1))]
        bed=np.interp(s,along,points[:,1])-.385
        gap=bed-np.array([height(*p) for p in zip(x,z)])>1.25
        edges=np.flatnonzero(np.diff(np.r_[False,gap,False])).reshape(-1,2)
        joined=[]
        for a,b in edges:
            if joined and a-joined[-1][1]<8:
                joined[-1][1]=b
            else:
                joined.append([a,b])
        for a,b in joined:
            if b-a>SPAN and not line['bridge']:
                continue
            section=substring(axis,max(0,s[a]-2),min(axis.length,s[min(b,len(s)-1)]+2))
            rim=np.array(section.simplify(.05).buffer(2.16,cap_style='flat').exterior.coords)
            top=np.interp(sh.line_locate_point(axis,sh.points(rim)),along,points[:,1])-.4
            yield dict(points=np.column_stack((rim[:,0],top,rim[:,1])).round(3).tolist(),
                       axes=[],road=0,thickness=1.05,viaduct=True)


def settle(rata):
    """Drop bridge tracks that the passenger lines now cover, and set their deck to those rails.

    The first bake lays them at Ilmala before the passenger railway exists."""
    passenger=[line for line in rata['lines'] if 'id' not in line]
    if not passenger:
        return
    rail=samples(passenger)
    tree=cKDTree(rail[:,::2])
    near=sh.union_all([sh.LineString(np.asarray(line['points'])[:,::2]).buffer(.5) for line in passenger])
    sh.prepare(near)
    covered={line['id'] for line in rata['lines'] if 'id' in line
             and near.covers(sh.LineString(np.asarray(line['points'])[:,::2]))}
    rata['lines'][:]=[line for line in rata['lines'] if line.get('id') not in covered]
    for deck in rata['spans']:
        if deck.get('id') in covered:
            rim=np.array(deck['points'])
            rim[:,1]=rail[tree.query(rim[:,::2])[1],1]-.36
            deck['points']=rim.round(3).tolist()


def extend(rata, ways, switches, platforms, height, natural=None):
    """Add the mapped tracks. height reads the city, natural the ground before
    the passenger railway was cut into it."""
    natural=natural or height
    if any(line.get('scenic') for line in rata['lines']):
        raise ValueError('Use the original passenger overlay')
    reference=samples(rata['lines'])
    tree=cKDTree(reference[:,::2])
    known={line.get('id') for line in rata['lines']}
    settle(rata)
    additions=[]
    blades={}
    for uid,tags,ids,coords in sorted(ways):
        if len(coords)<2 or np.all(coords==coords[0]):
            continue
        if uid in known:
            # The passenger model ends at Pasila. Go on where its track stops.
            if not coords[:,1].min()<LIMIT<coords[:,1].max():
                continue
            beyond=sh.LineString(coords).intersection(sh.box(-1e6,-1e6,1e6,LIMIT))
            if beyond.geom_type!='LineString':
                continue
            coords=np.array(beyond.coords)
            ids=[None]*len(coords)
        path=sh.LineString(coords).segmentize(6)
        xy=np.asarray(path.coords)
        distance,index=tree.query(xy)
        # Reuse the running rail grade across the formation. At turnouts the
        # two centre lines converge, so trim only edges already represented.
        nearby=reference[index,1]
        h=np.array([natural(x,z) for x,z in xy])+.32
        valid=np.isfinite(h)&~sh.contains_xy(AREA,*xy.T)
        if not valid.any():
            continue
        weight=np.clip((distance-12)/24,0,1)
        if tags.get('bridge','no')!='no':
            weight=np.where(distance<35,0,weight)
        else:
            # A line that crosses well above or below has its own formation.
            weight=np.where(abs(h-nearby)>LEVEL,1,weight)
        h=nearby+(h-nearby)*weight
        keep=valid[1:]&valid[:-1]&((distance[1:]>1.15)|(distance[:-1]>1.15))
        # A track that passes over another one shares only a few metres of the map with it.
        apart=abs(h-nearby)>LEVEL
        for start,end in np.flatnonzero(np.diff(np.r_[True,keep,True])).reshape(-1,2):
            if 0<start and end<len(keep) and end-start<3 and apart[start:end+1].all() and valid[start:end+1].all():
                keep[start:end]=True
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
    rata['spans'].extend(decks(additions,height))
    station_decks(rata,platforms)
    return len(additions)


def fit_beds(city, output, rata, decks=()):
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
    slabs=[sh.Polygon(row['outline']) for row in decks if len(row.get('outline',()))>3]
    # Ground also fills the narrow gaps between neighbouring decks.
    slabs=sh.get_parts(sh.union_all([g.buffer(5) for g in slabs if g.is_valid]).buffer(-5))
    above=sh.STRtree(slabs)
    touched=set()
    for dx in (-UNDER-1,UNDER+1):
        for dz in (-UNDER-1,UNDER+1):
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
        dist,idx=nearby.query(xy,distance_upper_bound=UNDER)
        # The terrain model shows some road decks as ground. Between the tracks
        # below a deck nothing carries it but the drawn piers.
        solid=dist<UNDER
        solid[solid]=grid[solid]*.01-rail[idx[solid],1]>HIGH
        tile_box=sh.box(i*T,k*T,(i+1)*T,(k+1)*T)
        solid&=sh.contains_xy(sh.union_all(slabs[above.query(tile_box)]),x,z)
        mask=(dist<4)|solid
        old=grid[mask]*.01
        delta=rail[idx[mask],1]-.385-old
        clearance=passenger.query(xy[mask],distance_upper_bound=5)[0]
        weight=np.clip((4-dist[mask])/1.8,0,1)*np.clip((clearance-2.3)/1.2,0,1)
        # Existing decks may cross lower streets, so only remove intrusions.
        # High ground above a track needs a cut, whereas a large void below it
        # must not be filled with an artificial embankment.
        prior=idx[mask]>=len(new)
        limit=np.where(prior,1.15,np.where(delta<0,np.inf,1.25))
        weight*=np.clip((limit-abs(delta))/.55,0,1)
        weight[solid[mask] & ~prior]=np.clip((clearance[solid[mask] & ~prior]-2.3)/1.2,0,1)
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
    parser.add_argument('--ground',type=Path,help='city before the passenger railway was cut into its tiles')
    parser.add_argument('--beds', action='store_true',help='write fitted tiles alongside paths.rc')
    args=parser.parse_args()
    if args.output.resolve()==(args.city/'paths.rc').resolve() or args.output.parent.resolve()==args.city.resolve():
        parser.error('Choose an isolated output directory')
    with gzip.open(args.city/'paths.rc') as src:
        paths=json.load(src)
    data=paths['rata']
    count=extend(data,*survey(args.pbf),ground(args.city),
                 ground(args.ground,args.city) if args.ground else None)
    print(count,'scenic sections',len(data['points']),'switches')
    from .rail_equipment import build_equipment
    from .rail_depot import build_depot
    data["equipment"]=build_equipment(args.pbf,args.city,data["lines"])
    data["depotScene"]=build_depot(args.pbf,args.city,data["lines"])
    if args.beds:
        fit_beds(args.city,args.output.parent,data,paths.get('crossings',()))
    pack(args.output,paths)


if __name__=='__main__':
    main()
