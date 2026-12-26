"""Supplementary road, tram and pedestrian crossings outside the player route.

Use an independent vertical surface for every mapped bridge. The ground DEM
mostly describes the bottom of the gap. It is not a deck height observation.
"""
import mapbox_earcut as earcut
import numpy as np
from shapely import Polygon
import shapely as sh
from shapely.affinity import translate

from .geo import Feature, Layer, BOUND, parts, area_only
from .terrain import smooth
from . import raised_streets, secondary
from .layout import ROAD, PAVE, TRAM, CYCLE, SETT, CURB, STONE, width

# Landing heights in metres N2000. Approximations tie the current network to
# the dry samples on both banks. (north end, south end, midspan camber above
# linear interpolation). The source geometry controls all horizontal extents.
TIES={
    'w4263832':(4.44,4.14,.055),  # Väylänsuu shared road and footway
    'w1103242090':(3.193,3.642,0.),  # Hiekkasilta
    'w1103242089':(3.31,3.36,.06),  # Sompasilta
    'w637973475':(3.36,3.36,.08),
    'w637973481':(3.372,3.313,0.),
    'w442579249':(4.5,4.52,1.56),    # Korkeasaarensilta
    'w576469301':(3.5,3.82,1.52),
    'w442578579':(8.15,8.35,3.95),
    'w731943690':(9.43,9.45,3.86),
}
# A mapped bridge may be a proposed future connection, or the end of a
# floating marina jetty. Don't turn either into a new permanent street.
def traversable(f):
    kind=f.get('highway') or f.get('railway')
    return (kind not in (None,'proposed','construction','abandoned','disused','platform')
            and f.get('bridge') not in (None,'no') and not f.get('area')=='yes')


def carried(way, bridge, shape):
    """A road raised across a mapped deck. Mappers often tag only its layer.

    Returns the part on the deck. The rest of the way is an approach."""
    layer = way.get('layer', '0')
    if (not way.get('highway') or way.get('bridge') not in (None, 'no') or
            way.get('tunnel') not in (None, 'no') or way.get('area') == 'yes' or
            way.get('indoor') or not layer.isdecimal() or int(layer) < 1 or
            layer != bridge.get('layer', '1') or
            way.get('highway') in ('proposed', 'construction', 'platform', 'steps', 'elevator')):
        return None
    # Crossing both ends is what separates a deck from a road that stops there.
    if way.g.intersection(shape.boundary).geom_type != 'MultiPoint':
        return None
    inside = [g for g in parts(way.g.intersection(shape)) if g.geom_type == 'LineString']
    if not inside:
        return None
    part = max(inside, key=lambda g: g.length)
    return Feature(way.id, part, {**way.p, 'approach': way.g}) if part.length > 3 else None


def roadclass(f):
    if f.get('railway') in ('tram','light_rail','rail','subway'):
        return TRAM
    if f.get('highway') in ('path','steps','footway','pedestrian','bridleway'):
        return PAVE
    if f.get('highway')=='cycleway':
        return CYCLE
    return ROAD


def walkway_width(f):
    if f.get('railway'):
        return 2.925
    return width(f, f.get('highway','footway'))


def lanes(area, streets, members):
    """Build a partition in priority order, retaining the contributing IDs."""
    patches=[]
    for f in streets.near(area):
        if f.get('paatyyppi')!='Silta':
            continue
        kind=f.get('alatyyppi') or ''
        if 'Reunapalkki' in kind:
            label=CURB
        elif 'Erotusalue' in kind:
            label=SETT
        elif 'pyörä' in kind.lower():
            label=CYCLE
        elif 'jal' in kind.lower() or 'kävel' in kind.lower():
            label=STONE if 'kivi' in (f.get('materiaali') or '').lower() else PAVE
        elif 'Ajorata' in kind:
            label=SETT if 'kivi' in (f.get('materiaali') or '').lower() else ROAD
        else:
            continue
        patches.append((label,f.id,f.g))
    for f in sorted(members,key=lambda q:roadclass(q)==ROAD):
        g=f.g.buffer(walkway_width(f)*.5,cap_style='square',join_style='mitre')
        patches.append((roadclass(f),f.id,g))
    rest=area
    out=[]
    for kind,key,shape in patches:
        g=area_only(rest.intersection(shape))
        if g.area>.062:
            out.append((kind,key,g))
            rest=area_only(rest.difference(g))
    remainder=PAVE if any(roadclass(m) in (PAVE,CYCLE) for m in members) else ROAD
    if rest.area>.001:
        out.append((remainder,'infill',rest))
    return out


def vector(line):
    a,b=np.array(line.coords)[[0,-1]]
    delta=b-a
    if delta[1]<0:
        delta=-delta
    return delta/max(.001,np.linalg.norm(delta))


def projected(axis,xz):
    a,b,u,v,L,ya,yb,rise=axis
    return np.clip(((xz[...,0]-a)*u+(xz[...,1]-b)*v)/L,0,1)


def grade(axis,xz):
    t=projected(axis,xz)
    return axis[5]*(1-t)+axis[6]*t+4*t*(1-t)*axis[7]


def ends(land,p,axis):
    levels=[]
    for q,d in [(p[0],-1),(p[-1],1)]:
        coords=q+axis[None,:]*(np.arange(3,10)[:,None]*d)
        sample=land.height(coords)
        valid=(sample>.59)&~land.in_water(coords)
        levels.append(float(np.median(sample[valid])) if valid.any() else None)
    a=levels[0] or levels[1] or 2.4
    b=levels[1] or a
    return a,b


def reconcile(land,deck):
    """Meet both landings without filling the water column or burying paths below."""
    poly=deck.g
    axis=deck.get('axis')
    ll=axis[4]
    i,k,j,l=poly.bounds
    # Short bridges have shallow approaches, often above voids in the old DEM.
    west,north=land.x0,land.z0
    rows,cols=land.h.shape
    xx,zz=np.meshgrid(np.arange(max(int(i)-10,west),min(int(j)+11,west+cols)),
                      np.arange(max(int(k)-10,north),min(int(l)+11,north+rows)))
    flat=np.column_stack((xx.ravel(),zz.ravel()))
    p=projected(axis,flat)
    apron=np.minimum(p,1-p)*ll
    gz=flat[:,1]-north
    gx=flat[:,0]-west
    dry=~land.water[gz,gx]
    # Close 1-2 m shoreline water notches immediately outside dry bridge abutments
    # without filling the navigable channel under the span.
    h_w,w_w=land.water.shape
    near_dry=(~land.water[np.clip(gz-1,0,h_w-1),gx]|~land.water[np.clip(gz+1,0,h_w-1),gx]|
              ~land.water[gz,np.clip(gx-1,0,w_w-1)]|~land.water[gz,np.clip(gx+1,0,w_w-1)])
    bank=dry|((apron<2.5)&near_dry)
    use=(apron < min(8,ll*.4))&bank
    arr=flat[use]
    if not len(arr):
        return
    pts=sh.points(arr)
    d=sh.distance(pts,poly)
    changes=d<7.8
    for rail in land.routes:
        if rail.line.distance(poly)<22:
            changes &= sh.distance(pts,rail.line)>4.85
    if not changes.any():
        return
    x,z=arr[changes].T
    target=grade(axis,arr[changes])-.022
    w=smooth((7.8-d[changes])/6.25)
    if ll>65:
        w*=smooth((8-apron[use][changes])/3.6)
    y=land.h[z-north,x-west]
    land.put((z-north,x-west),y+(target-y)*w)


def triangles(poly,axis,sample=None,*,overhang=0.):
    """Slice into transverse strips before triangulating curved vertical profiles."""
    org=np.array(axis[:2]);t=np.array(axis[2:4]);n=t[::-1]*(-1,1)
    L=axis[4]
    step=2.85 if sample else 4.5 if L>44 else 16
    intervals=np.linspace(-.08,L+.08,int(np.ceil(L/step))+1)
    if overhang:
        # Keep the original sections between bearings. The short approach
        # slabs outside them have a constant end grade.
        intervals=np.r_[-overhang-.08,intervals,L+overhang+.08]
    batches=[]
    for a,b in zip(intervals,intervals[1:]):
        p=Polygon([org+t*a+n*150,org+t*a-n*150,org+t*b-n*150,org+t*b+n*150])
        for shape in parts(poly.intersection(p)):
            if shape.geom_type!='Polygon' or shape.area<.002:
                continue
            rings=[np.array(r.coords)[:-1,:2] for r in [shape.exterior,*shape.interiors]]
            verts=np.vstack(rings)
            ends=np.cumsum([len(r) for r in rings],dtype=np.uint32)
            ix=earcut.triangulate_float64(verts,ends).reshape(-1,3)
            if not len(ix):
                continue
            y=sample(verts) if sample else grade(axis,verts)
            xyz=np.column_stack((verts[:,0],y,verts[:,1]))
            batches.append(xyz[ix[:,::-1]])
    return np.concatenate(batches).round(3).reshape(-1).tolist() if batches else []


def entrances(members,ways):
    """Continue the member paths through the deck rim onto their mapped banks."""
    openings=[]
    for f in members:
        if not f.get('highway'):
            continue
        if f.get('approach'):
            size=np.clip(width(f,f.get('highway'))*.5+.18,.79,5.25)
            openings.extend(f.get('approach').intersection(sh.Point(f.g.coords[end]).buffer(5.7)).buffer(size)
                            for end in (0,-1))
            continue
        for end in (0,-1):
            p=sh.Point(f.g.coords[end])
            for approach in ways.near(p,.012):
                kind=approach.get('highway')
                if (not kind or approach.get('bridge') or approach.get('tunnel') or
                        approach.get('area')=='yes' or approach.get('level','0')!='0'):
                    continue
                # Only remove a fence where a *connected* access path crosses
                # it. Parallel walkways below a bridge must leave it untouched.
                for k in (0,-1):
                    if sh.Point(approach.g.coords[k]).distance(p)>.012:
                        continue
                    size=np.clip(width(approach,kind)*.5+.18,.79,5.25)
                    line=approach.g if k==0 else sh.reverse(approach.g)
                    from shapely.ops import substring
                    openings.append(substring(line,0,5.7).buffer(size))
    return sh.union_all(openings)


def crossing(official,polygon,members,land,streets,estimate,ways):
    if official.id=='w1284482371':
        from .hakaniemi import hakaniemensilta
        return hakaniemensilta(official,members,land,streets)
    through=max(members,key=lambda f:f.g.length)
    tangent=vector(through.g)
    if np.linalg.norm(tangent)<.9:
        return None
    footprint=area_only(polygon)
    # OSM boundaries can fall a metre or two short of current municipal banks.
    # Extend in the direction of travel only, keeping the mapped clear width.
    join=2.04 if estimate else 2.42 if footprint.area<840 else 1.24
    p=translate(footprint,*(-tangent*join))
    q=translate(footprint,*(tangent*join))
    if official.id=='w1447845265':
        q=translate(footprint,*(tangent*(join+1.85)))
    footprint=area_only(sh.union_all([footprint,p,q])).simplify(.034)
    footprint=max((g for g in parts(footprint) if g.geom_type=='Polygon'),key=lambda g:g.area)
    vertices=np.array(footprint.exterior.coords)[:-1].round(3)
    middle=np.array(footprint.centroid.coords[0])
    u=(vertices-middle)@tangent
    origin=middle+tangent*u.min()
    length=u.max()-u.min()
    if length<2:
        return None
    raised=raised_streets.TIES.get(official.id)
    if raised or official.id in TIES:
        a,b,rise=raised or TIES[official.id]
    else:
        a,b=ends(land,[origin,origin+tangent*length],tangent)
        # Reject any extreme cross-channel discrepancy in the two DEM samples.
        a,b=np.clip([a,b],(a+b)/2-.029*length,(a+b)/2+.029*length)
        rise=min(length*.009,1.63)
    axis=[*origin,*tangent,length,a,b,rise]
    surfaces=lanes(footprint,streets,members)
    faces=[]
    for kind,src,g in surfaces:
        tris=triangles(g,axis)
        if tris:
            faces.append([kind,src,tris])
    outside=np.array(footprint.exterior.segmentize(2.4).coords)
    y=grade(axis,outside)
    vv=(outside[1:]-outside[:-1])
    parallel=(abs(vv@tangent)>.64*np.linalg.norm(vv,axis=1))
    passages=entrances(members,ways)
    if not passages.is_empty:
        parallel &= ~sh.intersects(passages,sh.linestrings(np.stack([outside[:-1],outside[1:]],axis=1)))
    railings=np.column_stack((outside[:,0],y,outside[:,1],np.r_[parallel,False].astype(int)))
    # Keep only verified public channels with at least one real transport way.
    info=dict(way=official.id,name=official.get('name') or through.get('name') or '',
        source='estimated-width' if estimate else 'outline',axis=np.round(axis,7).tolist(),
        ties=bool(raised or official.id in TIES),outline=vertices.tolist(),rim=railings.round(3).tolist(),
        members=[f.id for f in members],faces=faces,
        kinds=sorted({roadclass(f) for f in members}))
    model=Feature(official.id,footprint,info)
    if official.id=='w442578579':
        secondary.kulosaari(model)
    return model


# Other modules author these bridges.
OWNED=('w155457229','w205152112','w205152114','w581960522','w220224297','w16109649')


def mapped(f,shape,ways,land,streets):
    """Build one deck from its mapped outline and the ways it carries."""
    members=[]
    buf=shape.buffer(.83)
    for s in ways.near(buf):
        if not traversable(s):
            if part := carried(s,f,shape):
                members.append(part)
            continue
        if f.id==secondary.METRO and s.id in secondary.BRYGA:
            continue
        occupied=s.g.intersection(buf).length
        if occupied>min(3.,.75*s.g.length) and occupied>.25*s.g.length:
            members.append(s)
    return crossing(f,shape,members,land,streets,False,ways) if members else None


class ShoreBridges:
    def __init__(self,city,streets):
        ways=city.ways
        land=city.land
        water=land.sea.union(BOUND)
        sh.prepare(water)
        registered={b.id for b in city.bridges}
        footprints=[];models=list(secondary.bryga(ways))
        for f in ways:
            if f.get('man_made')!='bridge' or not f.g.is_ring:
                continue
            shape=area_only(Polygon(f.g))
            if shape.is_empty:
                continue
            footprints.append(Feature(f.id,shape.buffer(1.7),{}))
            if f.id in registered or f.id in OWNED or not shape.intersects(BOUND) or not water.intersects(shape):
                continue
            model=mapped(f,shape,ways,land,streets) if shape.intersection(water).area>=3 else None
            if model:
                models.append(model)
        coverage=Layer(footprints)
        for f in ways:
            if not traversable(f) or not f.g.intersects(BOUND) or not water.intersects(f.g):
                continue
            if f.g.intersection(water).difference(coverage.union(f.g)).length < 2:
                continue
            if f.g.is_ring or f.g.length<3.0:
                continue
            shape=f.g.buffer(walkway_width(f)/2+.24,cap_style='flat',join_style='mitre')
            model=crossing(f,shape,[f],land,streets,True,ways)
            if model:
                models.append(model)
        self.layer=Layer(models)
        self.runs={}
        self.by_way={member:model for model in models for member in model.p['members']}
        for model in models:
            if not model.get("meshLevels") or model.id=='w442578579':
                reconcile(land,model)
        city.counts['water_crossings']=len(models)
        city.counts['crossing_members']=len(self.by_way)
        city.counts['crossing_inferred']=sum(m.get('source')=='estimated-width' for m in models)

    def heights(self,way,points,fallback):
        deck=self.by_way.get(way.id)
        if way.id in self.runs:
            from .road_decks import run
            return run(self.runs[way.id],points)+.035
        if deck:
            return grade(deck.p['axis'],points)+.035
        d=self.layer.near(way.g,3)
        if not d:
            return fallback
        result=fallback.copy()
        for candidate in d:
            dist=sh.distance(candidate.g,sh.points(points))
            weight=smooth((3-dist)/2.6)
            result=result+(grade(candidate.get('axis'),points)+.035-result)*weight
        return result
