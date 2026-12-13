"""Resolve line 12 crossing strips before rasterising the shared city ground."""
import numpy as np
import shapely as sh

from .geo import Feature, Layer, parts
from .layout import (ASPHALT_CYCLE, ASPHALT_WALK, CYCLE, GRASS, ROAD, ROAD_WIDTH,
                     main_surface, width)


def at_grade(f):
    return main_surface(f) and all(f.get(k,'0')=='0' for k in ('layer','level'))


def transverse(a,b,p):
    """Reject tangencies and streets running along the tracks."""
    def direction(line):
        s=line.project(p)
        d=np.asarray(line.interpolate(min(line.length,s+1)).coords[0])-np.asarray(
            line.interpolate(max(0,s-1)).coords[0])
        return d/max(np.linalg.norm(d),1e-8)
    return abs(direction(a) @ direction(b)) < .87


def cycle_finish(city,way,strip):
    # A coloured continuation needs matching municipal approaches at BOTH
    # ends of this way's passage through the strip. A bicycle tag isn't paint.
    for segment in parts(way.g.intersection(strip.g)):
        if segment.geom_type!='LineString':
            continue
        if all(any(f.get('material')==CYCLE and f.g.intersects(way.g)
                   for f in city.streets.near(sh.Point(end),.3))
               for end in (segment.coords[0],segment.coords[-1])):
            return CYCLE
    return ASPHALT_CYCLE


def resolve(city):
    """YLRE records both beds and independent crossings as Ajorata, muu."""
    green=[]
    paths=[]
    for f in city.streets.near(city.mainline):
        if f.get('alatyyppi')!='Ajorata, muu' or f.get('material')!=ROAD:
            continue
        tracks=[t for t in city.tracks.near(f.g) if not t.get('operating') and at_grade(t)]
        if not tracks:
            continue
        ways=[w for w in city.ways.near(f.g) if w.get('highway') and at_grade(w)
              and w.id not in city.land.obsolete and w.get('area')!='yes']
        roads=[w for w in ways if w.get('highway').removesuffix('_link') in ROAD_WIDTH
               and w.g.intersection(f.g).length>1]
        if f.get('materiaali')=='Nurmikivi':
            # A road can run right through a grass-paver record (Hopeakaivoksentie).
            # Retain the original asphalt classification where sources conflict.
            if not roads and not any(w.g.intersection(f.g).intersects(city.mainline)
                                     for w in ways):
                f.p.update(material=GRASS,road=False)
                green.append(f)
            continue
        if f.get('materiaali')!='Asfalttibetoni':
            continue
        crossings=[w for w in ways if w.get('highway') in ('cycleway','footway')
                   and any(p.geom_type=='Point' and f.g.covers(p) and transverse(t.g,w.g,p)
                           for t in tracks for p in parts(t.g.intersection(w.g)))]
        for w in crossings:
            kind=w.get('highway')
            # A surveyed standalone strip supplies its own width. On a shared
            # junction constrain the inferred path to the mapped way's width.
            g=f.g
            if roads or len(crossings)>1:
                g=g.intersection(w.g.buffer(width(w,kind)/2))
                # Avoid isolated patches in the middle of continuous asphalt.
                if not any(a.get('paatyyppi')=='Kevyt liikenne' for a in city.streets.near(g,.3)):
                    continue
            mat=cycle_finish(city,w,f) if kind=='cycleway' else ASPHALT_WALK
            paths.append(Feature(f'{f.id}-{w.id}',g,dict(material=mat,priority=15,path=True)))
    city.grass_beds=Layer(green)
    city.counts['grass_beds']=len(green)
    city.counts['rail_crossing_strips']=len(paths)
    return paths
