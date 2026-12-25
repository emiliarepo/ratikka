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

from compiler.sources.hsl.convert import PROJECT
from scripts.compact_tiles import planes, unpack_heights
from .anchors import clear_walls
from .geo import T, pack, xz
from .rail_profile import fit
from .pasilansilta import local, world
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
# The survey shows a bridge this much wider than it is.
SMEAR=2.5
# From the middle of the outer track to the tunnel wall, as in the airport tunnel.
BORE=4
# From the rails to the underside of a building over them, above the wires.
HALL=6.2
# The walls of a stair house, on both sides together.
WALLS=.4


def survey(pbf):
    ways, switches, platforms, routes = [], set(), [], set()

    class Survey(osmium.SimpleHandler):
        def node(self, n):
            if n.tags.get('railway') == 'switch':
                switches.add(n.id)

        def way(self, w):
            kind = w.tags.get('railway')
            if kind != 'rail' or len(w.nodes)<2:
                return
            if w.tags.get('location')=='underground':
                return
            coords = xz([PROJECT.transform(n.lon, n.lat) for n in w.nodes])
            ways.append((f'w{w.id}',dict(w.tags),[n.ref for n in w.nodes],coords))

        def relation(self, r):
            if r.tags.get('route') == 'train':
                routes.update(f'w{m.ref}' for m in r.members if m.type=='w')

        def area(self, a):
            # Some platforms are relations, with holes for their stairs.
            if a.tags.get('railway') != 'platform':
                return
            uid=('w' if a.from_way() else 'r')+str(a.orig_id())
            for ring in a.outer_rings():
                platforms.append((uid,sh.Polygon(xz([PROJECT.transform(n.lon,n.lat) for n in ring]))))

    Survey().apply_file(pbf,locations=True)
    for uid,tags,_,_ in ways:
        tags['train']=uid in routes
    # Only passengers see a tunnel from inside. Freight tunnels stay closed.
    ways=[way for way in ways if way[1]['train'] or not bored(way[1])]
    return ways,switches,platforms


def client_bridges(pbf):
    """What the survey takes for ground below the bridges that the client draws itself. They have no crossing record."""
    from .layout import width
    from .road_decks import DRAWN
    out = []

    class Survey(osmium.SimpleHandler):
        def way(self, w):
            if f'w{w.id}' in DRAWN and len(w.nodes)>1:
                line = sh.LineString(xz([PROJECT.transform(n.lon, n.lat) for n in w.nodes]))
                half = width(dict(w.tags), w.tags.get('highway','footway'))/2+SMEAR
                out.append(dict(way=f'w{w.id}', outline=sh.get_coordinates(line.buffer(half, cap_style='flat')).tolist()))

    Survey().apply_file(pbf,locations=True)
    return out


def bored(tags):
    """Whether a track runs through the ground. A passage under a building has none above it."""
    return tags.get('tunnel','no') not in ('no','building_passage')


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


def fit_edges(rata,trains=frozenset(),bridge=None):
    """Keep the same gap to the trains along the whole of every platform where passengers board.

    The mapped edge lies up to a metre off, and the station compilers fit only the part
    around the berth. This moves the edges alone: the deck keeps its heights and the seams
    where two halves of one platform meet. `trains` names the mapped tracks with passenger
    trains. `bridge` is the bridge model at Pasila, which has its own tracks and platforms."""
    def placed(points):
        x,y,z=np.asarray(points,float).T
        return np.insert(world(np.column_stack((x,z))),1,y,axis=1)
    model=bridge or dict(lines=(),islands=())
    tracks=[line for line in model['lines'] if line['kind']=='rail']
    lines=[*(np.asarray(line['points'],float) for line in rata['lines']),*(placed(line['points']) for line in tracks)]
    axes=[sh.LineString(p[:,::2]) for p in lines]
    used=[*('id' not in line or line['id'] in trains for line in rata['lines']),
          *(not trains.isdisjoint(line['ids']) for line in tracks)]
    served=sh.STRtree([a for a,use in zip(axes,used,strict=True) if use])
    near=sh.STRtree(axes)
    islands=[i for i in rata['islands'] if not i.get('scenic')]
    rims=[np.asarray(i['points'],float) for i in islands]
    for island in model['islands']:
        level,grade=island['plane']
        rims.append(placed([(u,level+grade*v,v) for u,v in island['outline']]))
    decks=[sh.Polygon(rim[:,::2]) for rim in rims]
    shapes=sh.STRtree(decks)
    for n,(island,rim) in enumerate(zip([*islands,*model['islands']],rims,strict=True)):
        deck=decks[n]
        # The outlines of the bridge model lie further off than the mapped ones.
        wide=EDGE+(2 if 'outline' in island else 1)
        if not len(served.query(deck,predicate='dwithin',distance=wide)):
            continue
        level=float(np.median(rim[:,1]))
        beside=[]
        for i in near.query(deck,predicate='dwithin',distance=wide):
            # A track that passes over or under the platform has no edge here.
            inside=sh.dwithin(sh.points(lines[i][:,::2]),deck,60)
            if inside.any() and abs(np.median(lines[i][inside,1])-level)<LEVEL:
                beside.append(axes[i])
        if not beside:
            continue
        gap=sh.union_all([a.buffer(EDGE) for a in beside])
        reach=deck.intersection(sh.union_all([a.buffer(wide) for a in beside])).buffer(wide-EDGE)
        if 'outline' in island:
            # Only the sides move. The ends meet the platforms beyond the bridge.
            low,high=np.sort(np.asarray(island['outline'])[:,1])[[0,-1]]
            reach=reach.intersection(sh.Polygon(world([(-200,low),(200,low),(200,high),(-200,high)])))
        # A neighbour that is fitted already has grown too.
        others=[decks[i] for i in shapes.query(reach,predicate='dwithin',distance=2) if i!=n]
        fitted=deck.union(reach.difference(sh.union_all([gap,*others]))).difference(gap)
        if 'outline' in island:
            fitted=fitted.buffer(-.3,join_style='mitre').buffer(.3,join_style='mitre')
        fitted=max(sh.get_parts(fitted),key=lambda g:g.area)
        if fitted.area<.8*deck.area:
            raise ValueError(f"Platform {island['ids']} does not fit beside its tracks")
        decks[n]=fitted
        # Halves of one platform must still meet, within the centimetre the client allows.
        shape=np.array(sh.Polygon(fitted.exterior).simplify(.005).segmentize(5).exterior.coords)
        if 'outline' in island:
            island['outline']=local(shape).round(3).tolist()
            continue
        edge=sh.LineString(rim[:,::2])
        along=np.r_[0,np.cumsum(np.hypot(*np.diff(rim[:,::2],axis=0).T))]
        y=np.interp(sh.line_locate_point(edge,sh.points(shape)),along,rim[:,1])
        if 'seams' in island:
            seams=sh.union_all([sh.LineString(rim[k:k+2,::2]) for k in island['seams']])
            middle=sh.points((shape[1:]+shape[:-1])/2)
            island['seams']=np.flatnonzero(sh.distance(middle,seams)<.03).tolist()
        if 'faces' in island:
            island['faces']=paving(shape)
        island['points']=np.column_stack((shape[:,0],y,shape[:,1])).round(3).tolist()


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
            if line.get('tunnel') or b-a>SPAN and not line['bridge']:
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


def bores(lines):
    """One bore for the tracks that run side by side through a hill, on their middle line."""
    left=[np.asarray(line['points'],float) for line in lines if line.get('tunnel')]
    while left:
        group=[left.pop(0)]
        axis=sh.LineString(group[0][:,::2])
        beside=[p for p in left if sh.LineString(p[:,::2]).hausdorff_distance(axis)<12]
        left=[p for p in left if not any(p is q for q in beside)]
        n=max(2,int(np.ceil(axis.length/7))+1)
        rows=[]
        for p in group+beside:
            if (p[-1]-p[0])[::2]@(group[0][-1]-group[0][0])[::2]<0:
                p=p[::-1]
            along=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p[:,::2],axis=0),axis=1))]
            rows.append(np.column_stack([np.interp(np.linspace(0,along[-1],n),along,v) for v in p.T]))
        middle=np.mean(rows,axis=0)
        # The mouths are cut at a slant, so the ends of the tracks lie apart along the bore too.
        reach=max(sh.distance(sh.points(row[1:-1,::2]),sh.LineString(middle[:,::2])).max(initial=0) for row in rows)
        yield dict(points=middle.round(3).tolist(),width=round(float(reach)+BORE,2))


def extend(rata, ways, switches, platforms, height, natural=None, bridge=None):
    """Add the mapped tracks. height reads the city, natural the ground before
    the passenger railway was cut into it. bridge is the model of Pasila."""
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
        # The hall at Pasila has its own model.
        if bored(tags) and coords[:,1].max()>LIMIT and coords[:,0].max()>-2000:
            continue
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
        if tags.get('bridge','no')!='no' or bored(tags):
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
        yard=tags.get('service') in ('yard','siding','spur','crossover') and not tags.get('train')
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
            if bored(tags):
                additions[-1]['tunnel']=True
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
    found=list(bores(additions))
    if found:
        rata['tunnels']=[*rata.get('tunnels',()),*found]
    fit_edges(rata,{uid for uid,tags,*_ in ways if tags.get('train')},bridge)
    station_decks(rata,platforms)
    return len(additions)


def shelters(pbf):
    """The mapped open roofs, the stations by name, and what can be a stair house with the way in it."""
    roofs, stations, blocks, flights = {}, [], {}, {}

    class Shelters(osmium.SimpleHandler):
        def node(self, n):
            if n.tags.get('railway') in ('station','halt') and n.tags.get('train')=='yes' and 'name' in n.tags:
                stations.append((n.tags['name'],xz([PROJECT.transform(n.location.lon,n.location.lat)])[0]))

        def way(self, w):
            if w.tags.get('building')=='roof' and w.is_closed() and len(w.nodes)>3:
                poly=sh.Polygon(xz([PROJECT.transform(n.lon,n.lat) for n in w.nodes]))
                if poly.is_valid and poly.area>=80:
                    roofs[f'w{w.id}']=poly
            elif w.tags.get('building')=='transportation' and w.is_closed() and len(w.nodes)>3:
                poly=sh.Polygon(xz([PROJECT.transform(n.lon,n.lat) for n in w.nodes]))
                if poly.is_valid:
                    blocks[f'w{w.id}']=poly
            steps=w.tags.get('highway')=='steps'
            if (steps or w.tags.get('highway')=='footway' and w.tags.get('tunnel')=='yes') and 'conveying' not in w.tags:
                line=sh.LineString(xz([PROJECT.transform(n.lon,n.lat) for n in w.nodes]))
                count=w.tags.get('step_count','')
                flights[f'w{w.id}']=(line,int(count) if count.isdecimal() else None,steps)

    Shelters().apply_file(pbf,locations=True)
    return roofs,stations,blocks,flights


def canopies(rata, roofs, stations, house):
    """Put the mapped open roofs on the added platforms, the largest first. The city has these as solid houses,
    and house names the one that stands there."""
    for deck in rata['islands']:
        if not deck.get('scenic'):
            continue
        rim=np.array(deck['points'])
        platform=sh.Polygon(rim[:,::2])
        for ref,roof in sorted(roofs.items(),key=lambda item:-item[1].area):
            rect=sh.oriented_envelope(roof)
            if not platform.intersects(roof) or roof.area<.8*rect.area or platform.intersection(roof).area<.5*roof.area:
                continue
            a,b,c,d=np.array(rect.exterior.coords[:4])
            if np.linalg.norm(b-a)>np.linalg.norm(c-b):
                a,b,c,d=b,c,d,a
            axis=sh.LineString([(a+b)/2,(c+d)/2])
            # Trains pass close to the edge and stairs cut into the deck. Take the largest part with room for both.
            wide=np.linalg.norm(a-b)
            parts=[(part,min(wide,2*room)) for room in (1,1.5,2,3,wide/2)
                   for part in sh.get_parts(axis.intersection(platform.buffer(-room,join_style='mitre')))
                   if part.geom_type=='LineString' and part.length>=24]
            if not parts:
                continue
            axis,width=max(parts,key=lambda p:p[0].length*p[1])
            near=sh.distance(axis,sh.points(rim[:,::2]))
            y=round(float(np.median(rim[near<width,1])),3)
            middle=np.array(axis.centroid.coords[0])
            name=min(stations,key=lambda s:np.linalg.norm(s[1]-middle))[0]
            canopy=dict(id=house(roof) or ref,name=name,width=round(float(width),3),
                        axis=[[round(x,3),y,round(z,3)] for x,z in axis.coords])
            if 'canopy' in deck:
                deck.setdefault('roofs',[]).append(canopy)
            else:
                deck['canopy']=canopy


def stairwells(rata, blocks, flights, house, height):
    """Open the houses over the stairs and ramps that lead down from the added platforms. The city has these as
    solid blocks. The way ends at the street under the tracks, where the ground is low."""
    for deck in rata['islands']:
        if not deck.get('scenic'):
            continue
        rim=np.array(deck['points'])
        platform=sh.Polygon(rim[:,::2])
        for ref,block in sorted(blocks.items()):
            if not platform.intersects(block) or platform.intersection(block).area<.8*block.area:
                continue
            a,b,c,_=np.array(sh.oriented_envelope(block).exterior.coords[:4])
            wide,deep=sorted((np.linalg.norm(b-a),np.linalg.norm(c-b)))
            inside=[(line.intersection(block).length,uid) for uid,(line,*_) in flights.items() if line.intersects(block)]
            if wide<1.6 or not inside or max(inside)[0]<.7*deep:
                continue
            uid=max(inside)[1]
            line,count,steps=flights[uid]
            ends=np.array(line.coords)[[0,-1]]
            top,bottom=sorted(ends,key=lambda p:-height(*p))
            level=float(rim[np.argsort(np.linalg.norm(rim[:,::2]-top,axis=1))[:4],1].mean())
            floor,length=height(*bottom),float(np.linalg.norm(bottom-top))
            if min(level,height(*top))-floor<2.5 or line.length>1.02*length:
                continue
            axis=(bottom-top)/length
            count=(count or round((level-floor)/.16)) if steps else 0
            deck.setdefault('wells',[]).append(dict(
                id=uid,house=house(block) or ref,width=round(float(wide)-WALLS,3),steps=count,
                open=round(float(min(length,((np.array(block.exterior.coords)-top)@axis).max())),3),
                points=[[round(float(x),3),round(float(y),3),round(float(z),3)] for (x,z),y in ((top,level),(bottom,floor))]))


def houses(city):
    """Find the city building with the outline of a mapped roof. It can have a register number."""
    def find(roof):
        x,z=roof.centroid.coords[0]
        # A tile owns some buildings that reach over its edge.
        for i,k in sorted({(int((x+dx)//T),int((z+dz)//T)) for dx in (-60,0,60) for dz in (-60,0,60)}):
            path=city/'tiles'/f'{i}_{k}.rc'
            if not path.exists():
                continue
            with gzip.open(path) as stream:
                tile=json.load(stream)
            for b in tile['buildings']:
                shape=sh.Polygon(b['rings'][0][0]).buffer(0)
                if shape.intersection(roof).area>.9*max(shape.area,roof.area):
                    return b['id'][1:]
        return None
    return find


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

    lines=[line for line in rata['lines'] if line.get('scenic') and not line['bridge'] and not line.get('tunnel')]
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
        clear_walls(i,k,fitted/100,tile.get('plants'))
        pack(output/name,tile)


def above(tile, i, k, lines, own=(), room=HALL):
    """Lift the houses of a tile that tracks run through, with no walls below. Returns the new foot of each by name.

    Leaves out measured houses, which show how they stand, and those in `own`, which have a model."""
    axes=[sh.LineString(p[:,::2]) for p in lines]
    near=sh.STRtree(axes)
    found={}
    for b in tile['buildings']:
        ring=sh.Polygon(b['rings'][0][0]).buffer(0)
        under=[n for n in near.query(ring,predicate='intersects') if axes[n].intersection(ring).length>2]
        if b['id'] in own or b['mesh'] or not under:
            continue
        rail=max(np.interp(axes[n].project(ring.centroid),np.r_[0,np.cumsum(np.hypot(*np.diff(lines[n][:,::2],axis=0).T))],
                           lines[n][:,1]) for n in under)
        if b['base']>rail+room-1:
            continue
        low=round(float(rail)+room,2)
        # The city guesses the height of an unmeasured building from its storeys. Keep one above the wires.
        top=max(b['top'],low+4)
        kind='<i4' if b.get('wide') else '<i2'
        tri=np.frombuffer(b64decode(b['tri']),kind).reshape(-1,3).copy()
        tri[tri[:,1]==tri[:,1].max(),1]=round(top*100)
        tri[:,1]=np.maximum(tri[:,1],round(low*100))
        # Players see it from below. Corners count from the middle of the tile.
        floor=[np.array(t.exterior.coords[:3]) for t in sh.constrained_delaunay_triangles(ring).geoms]
        floor=[t if np.cross(np.append(t[1]-t[0],0),np.append(t[2]-t[0],0))[2]>0 else t[::-1] for t in floor]
        floor=np.array([[round((x-(i+.5)*T)*100),round(low*100),round((z-(k+.5)*T)*100)] for t in floor for x,z in t])
        b.update(base=low,top=round(top,2),tri=b64encode(np.vstack((tri,floor)).astype(kind).tobytes()).decode())
        # Its walls no longer meet those of a neighbour.
        b.pop('cuts',None)
        found[b['id']]=low
    if found:
        tile['walls']=[w for w in tile['walls'] if w[0] not in found]
    return found


def raise_halls(city, output, rata, trains):
    """Put a building that passenger tracks run through above them, with no walls at the platforms."""
    # A roof with its own model is left out of the city.
    own={'b'+c['id'] for i in rata['islands'] for c in [i.get('canopy'),*i.get('roofs',[])] if c}
    lines=[np.asarray(line['points'],float) for line in rata['lines'] if line.get('id') in trains and not line.get('tunnel')]
    raised=[]
    for i,k in sorted({tuple(c) for p in lines for c in np.floor(sh.get_coordinates(sh.LineString(p[:,::2]).segmentize(20))/T).astype(int)}):
        name=f'tiles/{i}_{k}.rc'
        source=output/name if (output/name).exists() else city/name
        if not source.exists():
            continue
        with gzip.open(source) as src:
            tile=json.load(src)
        if found:=above(tile,i,k,lines,own):
            pack(output/name,tile)
            raised.extend(found)
    return raised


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
    ways,switches,platforms=survey(args.pbf)
    count=extend(data,ways,switches,platforms,ground(args.city),
                 ground(args.ground,args.city) if args.ground else None,
                 paths.get('pasila'))
    roofs,stations,blocks,flights=shelters(args.pbf)
    canopies(data,roofs,stations,houses(args.city))
    stairwells(data,blocks,flights,houses(args.city),ground(args.city))
    print(count,'scenic sections',len(data['points']),'switches')
    from .rail_equipment import build_equipment
    from .rail_depot import build_depot
    data["equipment"]=build_equipment(args.pbf,args.city,data["lines"])
    data["depotScene"]=build_depot(args.pbf,args.city,data["lines"])
    if args.beds:
        fit_beds(args.city,args.output.parent,data,[*paths.get('crossings',()),*client_bridges(args.pbf)])
        from .platform_ground import clear
        print('Ground lowered at platforms',clear(args.city,args.output.parent,data))
        print('Raised',raise_halls(args.city,args.output.parent,data,{uid for uid,tags,*_ in ways if tags['train']}))
    pack(args.output,paths)


if __name__=='__main__':
    main()
