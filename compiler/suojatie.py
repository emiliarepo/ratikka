"""One marked passage per carriageway, resolved before cell boundaries and LOD."""
from collections import defaultdict
import math

import numpy as np
import shapely as sh

from .crossings import grade
from .geo import BOUND, T, Feature, Layer, parts, points_at
from .layout import ROAD_WIDTH, ROAD, ROADSETTS, CAST_ROAD, CYCLE, ASPHALT_CYCLE, metres
from .railcross import at_grade

ROOM=2.2  # Metres that people need under a bridge


def public(f):
    return (at_grade(f) and not f.get('construction') and f.get('area')!='yes'
            and f.get('indoor')!='yes' and f.get('access') not in ('no','private','customers')
            and f.get('foot') not in ('no','private') and
            (f.get('highway')!='cycleway' or f.get('foot') in ('yes','designated','permissive')))


def veto(f):
    return (f.get('crossing') in ('unmarked','informal','no')
            or f.get('crossing:markings') in ('no','dots','surface','ladder','lines'))


def marked(f):
    return (f.get('crossing') in ('marked','uncontrolled','traffic_signals','zebra')
            or f.get('crossing:markings','').startswith(('yes','zebra')))


def direction(line,p):
    s=line.project(p)
    a,b=points_at(line,[s-3,s+3])
    return (b-a)/max(.001,np.linalg.norm(b-a))


def candidates(city,roads):
    # A crossing node can also be the intersection of two cycle paths. Require
    # a real street centreline at this level. Never extend to a nearby parallel road.
    for n in city.nodes:
        if n.get('highway')!='crossing' or not BOUND.contains(n.g) or veto(n):
            continue
        hits=roads.near(n.g,.01)
        ways=city.ways.near(n.g,.01)
        paths=[w for w in ways if w.get('highway') in ('footway','pedestrian','cycleway','path')]
        if not hits:
            # Independent cycle tracks need both a crossing footway and a
            # surveyed cycle surface. A shared path alone is insufficient.
            paths=[w for w in paths if w.get('highway')!='cycleway']
            hits=[w for w in ways if w.get('highway')=='cycleway' and at_grade(w)]
            if not paths or not hits:
                if marked(n) and not city.tracks.touches(n.g,1.7):
                    city.issue(n,'crossing_disconnected','No at-grade road at mapped node')
                continue
        viable=[w for w in paths if public(w)]
        if not public(n) or (paths and not viable):
            city.issue(n,'crossing_access','No public pedestrian approach at ground level')
            continue
        way=max(viable,key=lambda w:(w.get('footway')=='crossing',marked(w),w.g.length),
                default=None)
        if way and veto(way):
            continue
        if not (marked(n) or (way and marked(way))):
            city.issue(n,'crossing_unknown','No marking evidence')
            continue
        yield n,way,hits
    # Some mapped passages have no tagged node on one or both carriageways.
    for w in city.ways:
        if (w.get('highway') not in ('footway','pedestrian','cycleway','path')
                or not public(w) or veto(w) or not w.g.intersects(BOUND)):
            continue
        tagged=w.get('footway')=='crossing' or w.get('cycleway')=='crossing'
        if not tagged and not marked(w):
            continue
        for r in roads.near(w.g):
            for p in parts(w.g.intersection(r.g)):
                if p.geom_type!='Point' or not BOUND.contains(p):
                    continue
                if any(n.get('highway')=='crossing' for n in city.nodes.near(p,.05)):
                    continue
                # A line crossing in projection isn't a topological connection.
                if min(p.distance(sh.Point(w.g.coords[i])) for i in (0,-1))<.01:
                    city.issue(w,'crossing_endpoint','Path ends at '+r.id)
                    continue
                if not all(np.min(sh.distance(sh.points(sh.get_coordinates(g)),p))<.01
                           for g in (r.g,w.g)):
                    city.issue(w,'crossing_disconnected','No common road vertex at '+r.id)
                    continue
                if not marked(w):
                    city.issue(w,'crossing_unknown','No marking evidence at '+r.id)
                    continue
                yield Feature(w.id+'-'+r.id,p,{}),w,[r]


def pavement(city,window,road,p):
    # Respect the same precedence as Space.paint, including railcross overrides.
    if road.get('highway')=='cycleway':
        return sh.union_all([g.g for g in city.streets.near(window)
                             if g.get('material') in (CYCLE,ASPHALT_CYCLE)]).intersection(window)
    surveyed=[]
    fallback=[]
    cuts=[]
    for f in city.surfaces.near(window):
        priority=f.get('priority')
        if priority==8 and f.get('material') in (ROAD,ROADSETTS,CAST_ROAD):
            fallback.append(f.g)
        if priority<12:
            continue
        if (f.get('alatyyppi') in ('Ajorata','Ajorata, muu','Pyöräilyalue/kaista')
                and f.get('material') in (ROAD,ROADSETTS,CAST_ROAD,CYCLE,ASPHALT_CYCLE)):
            surveyed.append(f.g)
        else:
            cuts.append(f.g)
    # A light rail bed can itself be inventoried as Ajorata, muu.
    # A mapped car lane sharing the rails is different from a reservation.
    # Require the street centreline itself on the tracks and ordinary YLRE road.
    shared=(road.get('highway') not in ('busway','service') and
            road.get('motor_vehicle') not in ('no','private') and
            any(g.get('alatyyppi')=='Ajorata' for g in city.streets.near(p))
            and city.tracks.touches(p,1.47))
    for t in city.tracks.near(window,1.47):
        if not at_grade(t):
            continue
        if shared and abs(direction(t.g,p)@direction(road.g,p))>.95 and t.g.distance(p)<4:
            continue
        cuts.append(t.g.buffer(1.47))
    cuts.extend(f.g for f in city.platforms.near(window))
    return sh.union_all(surveyed+fallback).intersection(window).difference(sh.union_all(cuts))


def covered(deck,points,ground):
    """Whether a bridge lies on this ground or too low over it to walk below. A bridge high above leaves the paint."""
    axis=deck.get('axis')
    if axis is None or deck.get('meshLevels'):
        return True
    return np.min(grade(axis,points)-deck.get('depth',0)-ground)<ROOM


def passage(city,n,way,hits):
    p=n.g
    road=hits[0]
    axis=direction(road.g,p)
    if any(abs(axis@direction(r.g,p))<.85 for r in hits[1:]):
        city.issue(n,'crossing_junction','Ambiguous road direction')
        return
    step=direction(way.g,p) if way else np.array([-axis[1],axis[0]])
    normal=np.array([-axis[1],axis[0]])
    sine=step@normal
    if abs(sine)<.5:
        city.issue(n,'crossing_angle','No transverse path')
        return
    if sine<0:
        step=-step
    origin=np.array(p.coords[0])
    ray=sh.LineString([origin-22*step,origin+22*step])
    window=ray.buffer(3.5,cap_style='flat')
    ground=pavement(city,window,road,p)
    spans=[g for g in parts(ray.intersection(ground)) if g.length>1.3]
    pieces=[g for g in spans if g.distance(p)<.65]
    # One two-way OSM street can put its only crossing node on the island.
    # Require the mapped pedestrian path to reach both carriageways. Preserve
    # a single stripe phase across them while cutting the island out of paint.
    refuge=way and any(f.get('alatyyppi')=='Koroke' for f in city.streets.near(p))
    if refuge:
        pair=[g for g in spans if g.distance(p)<3.5 and g.distance(way.g)<.35]
        if len(pair)==2:
            pair.sort(key=lambda g:ray.project(g.centroid))
            left,right=pair
            if (ray.project(left.centroid)<22<ray.project(right.centroid)
                    and all(g.centroid.distance(way.g)<.8 for g in pair)):
                pieces=[sh.LineString([left.coords[0],right.coords[-1]])]
    if len(pieces)!=1:
        city.issue(n,'crossing_extent','No unique paved street at '+road.id)
        return
    line=pieces[0]
    a,b=np.array(line.coords)[[0,-1]]
    # A projection through a broad intersection can run down a side street.
    # Bound it by the mapped crossing's approaches when the way spans both.
    if way and way.get('footway')=='crossing':
        station=way.g.project(p)
        if min(station,way.g.length-station)>1:
            low,high=sorted((np.array(q)-origin)@step for q in (way.g.coords[0],way.g.coords[-1]))
            if low<0<high:
                a=origin+step*max((a-origin)@step,low-.35)
                b=origin+step*min((b-origin)@step,high+.35)
                line=sh.LineString([a,b])
    if line.length<1.3 or line.length>32 or max(abs((a-origin)@step),abs((b-origin)@step))>21.95:
        city.issue(n,'crossing_extent','No complete pair of kerbs at '+road.id)
        return
    # Reject height discontinuities and blocked walking corridors, don't grade
    # or open the terrain to make a paint candidate pass.
    samples=points_at(line,np.linspace(0,line.length,math.ceil(line.length*2)+1))
    heights=city.land.height(samples)
    if (min(heights)<.26 or np.max(abs(np.diff(heights)))>.28
            or city.buildings.touches(line,.35) or city.platforms.touches(line.interpolate(.5,normalized=True))
            or city.bridges.touches(line)
            or any(covered(deck,samples,heights) for deck in city.crossings.near(line,0))):
        city.issue(n,'crossing_level','Obstructed or discontinuous surface at '+road.id)
        return
    minimum=4 if metres(road.get('maxspeed'),50)>50 else 2.5
    width=max(minimum,min(6,metres(way.get('width') if way else None,3)))
    side=axis*width/2
    footprint=sh.Polygon([a-side,b-side,b+side,a+side]).intersection(ground)
    paved_length=line.intersection(ground).length if refuge else line.length
    if footprint.area<paved_length*width*abs(sine)*.7:
        city.issue(n,'crossing_extent','Insufficient pavement for walking corridor')
        return
    return line,axis,step,footprint,road


def stripes(line,axis,step,footprint):
    # Helsinki's 500 mm white / 500 mm gap is measured normal to traffic.
    a,b=np.array(line.coords)[[0,-1]]
    along=step/abs(step@np.array([-axis[1],axis[0]]))
    count=math.floor(line.length/np.linalg.norm(along)+.45)
    bars=[]
    for i in range(count):
        c=(a+b)/2+along*(i-(count-1)/2)
        u,v=along*.25,axis*3.1
        bars.append([c-u-v,c+u-v,c+u+v,c-u+v])
    if bars:
        return sh.intersection(sh.polygons(bars),footprint)
    return []


def resolve(city,props):
    roads=Layer(w for w in city.ways if w.get('highway','').removesuffix('_link') in ROAD_WIDTH
                and w.id not in city.land.obsolete and at_grade(w) and w.get('area')!='yes')
    tiles=defaultdict(dict)
    occupied=defaultdict(list)
    for n,way,hits in candidates(city,roads):
        result=passage(city,n,way,hits)
        if not result:
            continue
        line,axis,step,footprint,road=result
        pasila=getattr(city,'pasila_outline',None)
        if pasila is not None and pasila.intersects(footprint):
            continue
        x,z=line.centroid.coords[0]
        if not BOUND.contains(line):
            continue
        left,top,right,bottom=footprint.bounds
        keys=[(i,k) for i in range(math.floor(left/T),math.floor(right/T)+1)
                    for k in range(math.floor(top/T),math.floor(bottom/T)+1)]
        if any(g.intersection(footprint).area>.1 for key in keys for g in occupied[key]
               if g.intersects(footprint)):
            city.issue(n,'crossing_overlap','Pavement already assigned to another crossing')
            continue
        signal=any(f.get('crossing')=='traffic_signals' or f.get('crossing:signals')=='yes'
                   for f in (n,way) if f)
        bars=stripes(line,axis,step,footprint)
        written=False
        for i,k in keys:
            corner=np.array([i*T,k*T])
            cell=sh.box(*corner,*(corner+T))
            rings=[]
            for g in bars if len(keys)==1 else sh.intersection(bars,cell):
                for part in parts(g):
                    if part.area<.001:
                        continue
                    poly=part.simplify(.015)
                    # Convex pieces can be split directly on terrain diagonals.
                    pieces=[poly] if poly.equals(poly.convex_hull) else sh.get_parts(
                        sh.constrained_delaunay_triangles(poly))
                    for piece in pieces:
                        vertices=np.array(piece.exterior.coords)[:-1]
                        rings.append(np.rint((vertices-corner)*100).astype(int).ravel().tolist())
            if rings:
                tiles[i,k][n.id]=[way.id if way else None,road.id,signal,rings]
                occupied[i,k].append(footprint)
                written=True
        if written:
            props[math.floor(x/T),math.floor(z/T)].append(
                ['zebra',round(x,2),round(city.land.at(x,z),2),round(z,2),
                 round(math.atan2(axis[1],axis[0]),3),round(line.length,2),n.id])
            city.counts['zebra']+=1
            city.counts['crossing_refuge']+=int(any(g.get('alatyyppi')=='Koroke' for g in city.streets.near(n.g)))
            city.counts['crossing_cycle']+=int(road.get('highway')=='cycleway')
            city.counts['crossing_signals']+=int(signal)
            city.counts['crossing_way_only']+=int(n.id.startswith('w'))
    return tiles
