"""Hakaniemensilta after replacement. Drawings 31403/1–2 and 31415/1–2.

Build three separate decks using surface-specific municipal outlines. The two
rising paths and the carriageway occupy different heights over the same bank.
"""
import numpy as np
from scipy.interpolate import PchipInterpolator
import shapely as sh
from .geo import Feature, Layer, parts
from .landings import Patch, ease

ROAD={536,537,538,539,542,585,588,589,593,594}
WEST={540,552,553,557,558,609,610,612}
EAST={541,549,550,556,607,608,611,613,733}
# Station along the common centreline normal, from the north edge of the road.
# Marked levels of +4.7 at tram crossing, +6.9 over terrace, +8.2 at crown and
# +2.8 at both path abutments. Smooth interpolation in the unsurveyed intervals.
CENTRE=[(656.76,-910.48),(657.5,-894),(658.35,-867),(659.6,-848),
        (662.2,-828),(667.2,-810),(672.1,-796),(679.0,-780),(688.5,-765),
        (701.1,-750.3),(716.9,-737.0),(740,-722.5)]
AXIS=sh.LineString(CENTRE)
S=np.r_[0,np.cumsum(sh.length(sh.linestrings(np.stack([CENTRE[:-1],CENTRE[1:]],axis=1))))]
UPPER=PchipInterpolator([-27.,0.,42.,109.,142.,S[-2],S[-1]],
                        [4.67,5.48,6.98,8.20,7.86,6.38,5.94])
SIDE=PchipInterpolator([44.,51.,65.,94.,121.,151.,S[-2],S[-1]],
                       [2.78,2.85,3.54,5.28,6.43,6.84,6.38,5.94])


def level(points, side=False):
    a=sh.line_locate_point(AXIS,sh.points(points))
    # A gentle fall across the south junction. Blend out before the separate
    # levels emerge in the north. Keep crown and flanks on their own grades.
    across=points[:,0]-717-(points[:,1]+737)*1.44
    crossfall=np.clip(across/28.,-1.,1.)*.37*ease((a-135)/45)
    return (SIDE(np.maximum(a,44.)) if side else UPPER(a))-crossfall


def grade_banks(land):
    # The north road is a viaduct over a 12 m east-west walking route.
    # Do not grade that passage up to the road. It remains at terrace height.
    q=Patch(land,(585,-961,783,-840))
    x,z=q.x,q.z
    cover=ease((x-586)/32)*ease((780-x)/74)*ease((-z-839)/18)
    drystrip=ease((z+926)/15)*ease((-z-867)/44)
    # Both sides of the tram corridor follow its changing grade. A flat
    # +4.68 datum across the entire block would bank the westbound road
    # by 17% less than 50 m from the junction.
    from .terrain import project_rail
    d,_,rail=project_rail(land.routes[0],q.pts)
    crown=rail.reshape(q.h.shape)-.035
    crown+=(4.68-.0017*(x-655)-crown)*ease((d.reshape(q.h.shape)-11)/32)
    centre=656.85+.034*(z+910)
    offset=np.abs(centre-x)
    floor=2.79+.02*np.sin((x-650)/21)
    # The narrow north ramp stays between the pavement strips.
    h=floor+(crown-floor)*ease((-z-872)/50)
    h=np.where(z<-920,crown,h)
    h-=np.clip(-948-z,0,12)*.008
    h+=.84*drystrip*ease((15-offset)/5)
    w=ease((q.clearance()-3.8)/6.7)
    q.blend(h,cover*w)
    # Hold the approach across the first metre, then drop below the slab.
    q.blend(5.48+.034*(z+910.5),
            ease((z+922)/11)*ease((-z-901)/7)*ease((12.3-offset)/3)*w)
    q.blend(floor,ease((z+880)/6)*ease((-z-845)/5)*ease((x-603)/23)*ease((715-x)/24))
    # The south underpass is below the landward abutment. The older city DEM
    # includes the demolished western ramp, already removed in landings.prep.
    q=Patch(land,(618,-786,853,-642))
    x,z=q.x,q.z
    edge=z+737+.437*(x-717)
    near=ease((x-651)/28)*ease((833-x)/51)
    t=ease((z+786)/26)*ease((-z-648)/34)
    # Prevent a grassy hump from appearing through the waterfront footway.
    q.blend(1.74+.05*np.sin((x-686)/16),ease((x-620)/39)*near*t*ease((-edge-4)/8))
    # Approximate grade at and beyond Siltavuorenranta from the street plan.
    y=6.38-.018*(x-717)-.005*(z+737)
    weight=ease((edge+9)/8)*ease((60-edge)/35)*near*t
    q.blend(y,weight)


def hakaniemensilta(source,members,land,streets):
    from .crossings import lanes, triangles, roadclass
    from .layout import ROAD as ASPHALT
    grade_banks(land)
    sources={n:streets.by_id['s646'+str(n)] for n in ROAD|WEST|EAST}
    def outline(ids):
        pieces=[sources[k].g for k in sorted(ids)]
        return sh.Polygon(max(parts(sh.union_all(pieces).buffer(.34,join_style='mitre')
                        .buffer(-.335,join_style='mitre').simplify(.026)),key=lambda p:p.area).exterior)
    road=outline(ROAD)
    # Strip the thin wing-wall tail from the walking surface, keeping its
    # bearing edge and all mapped cycle and footpaths.
    west=outline(WEST).intersection(sh.box(600,-925,772,-728.2))
    east=outline(EAST)
    footprint=sh.union_all([west,road,east]).convex_hull
    if not (3100<road.area<3700 and 900<west.area<1400 and 700<east.area<1100):
        raise ValueError('Check Hakaniemensilta YLRE 646 model in updated street inventory')
    axis=[656.75,-911,0.,1.,189.5,5.48,6.38,2.25]
    # The parser retains every contributing YLRE ID and the OSM identity.
    faces=[]; rims=[]
    for shape,keys,side in [(road,ROAD,False),(west,WEST,True),(east,EAST,True)]:
        def grade(pts):
            return level(pts,side)
        layer=Layer(sources[i] for i in sorted(keys))
        infra=[m for m in members if (roadclass(m)==ASPHALT)!=side]
        for kind,name,poly in lanes(shape,layer,infra):
            packed=triangles(poly,axis,grade)
            if packed:
                faces.append([kind,name,packed])
        xy=np.array(shape.exterior.segmentize(1.95).coords)
        y=grade(xy)
        mid=(xy[:-1]+xy[1:])*.5
        station=sh.line_locate_point(AXIS,sh.points(mid))
        # Keep handrails on the sides, never across the ends. Open up the
        # shared apron and the final pedestrian crossing at Siltavuorenranta.
        end=mid[:,1]+737+.437*(mid[:,0]-717)
        keep=(mid[:,1]>(-854.4 if side else -905))&(end<-6.)
        rim=np.column_stack((xy[:,0],y,xy[:,1],np.r_[keep,False]))
        rims.append(rim.round(3).tolist())
    # Each support is emitted only under its own deck. Estimated chainages
    # avoid the pedestrian passages on both shores and the main water channel.
    supports=[]
    for s in (21,61,97,135,174):
        a,b,c=sh.get_coordinates(sh.line_interpolate_point(AXIS,[s-.5,s,s+.5]))
        delta=c-a
        u,v=delta/np.linalg.norm(delta)
        for t in ([-4.,4.] if s<50 else [-12.7,-4.,4.,11.92]):
            x,z=b+np.array([-v,u])*t
            if not any(poly.contains(sh.Point(x,z)) for poly in [road,west,east]):
                continue
            h=level(np.array([[x,z]]),abs(t)>8)[0]
            supports.append(np.round([x,h,z,u,v,abs(t)>8],4).tolist())
    info=dict(way=source.id,name='Hakaniemensilta',ties=True,source='YLRE 646 + 31415/1',
              axis=axis,outline=np.array(footprint.exterior.coords)[:-1].round(3).tolist(),
              meshLevels=True,rim=rims[0],flanks=rims[1:],depth=.91,supports=supports,
              members=[f.id for f in members],faces=faces,
              kinds=sorted({roadclass(f) for f in members}))
    return Feature(source.id,sh.union_all([west,road,east]),info)
