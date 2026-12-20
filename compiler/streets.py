"""Shape a common road bed before placing kerbs, tracks, traffic and buildings.

A ground survey has single-cell spikes at walls, former ramps and construction
sites. Fit smooth centre elevations to connected roads, then spread each cross
section across the carriageway. Each junction is solved once on the same grid.
"""
import numpy as np
from scipy.ndimage import gaussian_filter
import shapely as sh
from .geo import GRID, X0,Z0,X1,Z1, points_at
from .layout import width,main_surface,municipal,CURB
from .landings import ease

MAJOR={'trunk','primary','secondary','tertiary','unclassified','residential','living_street'}


def guides(city):
    """Separate fitted road beds from ways eligible only for local repairs."""
    rails=city.mainline.simplify(.35).buffer(290)
    sh.prepare(rails)
    records=[]
    isolated=[]
    for f in city.ways:
        kind=f.get('highway','')
        major=kind.removesuffix('_link') in MAJOR
        if not major and kind not in ('cycleway','service','footway','pedestrian','path'):
            continue
        if not main_surface(f) or f.get('area')=='yes' or f.get('indoor') or f.get('level','0') not in ('0','0.0'):
            continue
        if f.get('access')=='private':
            continue
        if f.g.length<1.6:
            continue
        # Garage ramps, steps and pass-throughs have separate profiles.
        if (f.get('service') in ('driveway','parking_aisle') or f.get('incline')
                or f.get('conveying') or f.get('covered')=='yes'):
            continue
        spacing=(1.34 if major else 1.72)
        along=np.linspace(0,f.g.length,int(np.ceil(f.g.length/spacing))+1)
        centre=points_at(f.g,along)
        heading=points_at(f.g,along+1.9)-points_at(f.g,along-1.9)
        normal=heading[:,::-1]*(-1,1)/np.maximum(.05,np.linalg.norm(heading,axis=1)[:,None])
        radius=width(f,kind)*.5
        strength=1 if major else .4 if kind=='cycleway' else .25 if kind=='service' else .11
        valid=(centre[:,0]>X0+2)&(centre[:,1]>Z0+2)&(centre[:,0]<X1-2)&(centre[:,1]<Z1-2)
        if not valid.any():
            continue
        bed=major or (kind!='path' and rails.intersects(f.g))
        rows=records if bed else isolated
        rows.append(np.column_stack((centre[valid],normal[valid],along[valid],np.full(valid.sum(),radius),
                                    np.full(valid.sum(),strength))))
    return tuple(np.concatenate(rows) if rows else np.empty((0,7)) for rows in (records,isolated))


def fit(city,g):
    land=city.land
    spine=g[:,:2]
    across=g[:,2:4]*g[:,5,None]
    xz=np.stack([spine+across*r for r in (-.68,-.32,0,.32,.68)])
    z=land.height(xz.reshape(-1,2)).reshape(5,-1)
    z=np.where(z>.26,z,np.nan)
    void=~np.isfinite(z).any(axis=0)
    z[:,void]=.3
    h=np.nanmedian(z,axis=0)
    # The rail surface remains authoritative at a crossing. Exclude the
    # lower roads beneath grade-separated structures and respect the water.
    dist=np.full(len(h),100.)
    pinned=np.zeros(len(h))
    for route in land.routes:
        d,i=route.tree.query(spine,distance_upper_bound=24)
        mask=(d<24)&(d<dist)
        ip=i[mask]
        shift=np.sum((spine[mask]-route.xy[ip])*route.tangent[ip],axis=1)
        y=np.interp(route.station[ip]+shift,route.station,route.h)-.035
        delta=np.abs(y-h[mask])
        allowed=delta<np.maximum(2.4,.15*d[mask])
        dist[mask]=np.where(allowed,d[mask],dist[mask])
        pinned[mask]=np.where(allowed,y,pinned[mask])
    factor=ease((15.-dist)/10)
    h+=(pinned-h)*factor
    # Project adjacent pairs onto a bounded grade. The chain resets at
    # each OSM way end. Blend at the common junction when painting below.
    ds=np.diff(g[:,4])
    valid=(ds>0)&(ds<=2.1)&(~void[1:])&(~void[:-1])
    limit=np.where(g[:-1,6]>.45,.079,.119)*np.maximum(ds,0)
    keep=factor*.88
    init=h.copy()
    # All approaches that share the same OSM node must agree at the kerb.
    # Do not weld overpasses or almost coincident parallel streets.
    terminals=np.flatnonzero(np.r_[~valid,True]|np.r_[True,~valid])
    _,group,size=np.unique(np.rint(spine[terminals]*100.).astype(np.int32),axis=0,
                           return_inverse=True,return_counts=True)
    mask=size[group]>1
    group=group[mask]
    terminals=terminals[mask]
    priorities=g[terminals,6]
    mass=np.bincount(group,priorities)
    for _ in range(56):
        dh=np.diff(h)
        transfer=np.where(valid,.44*dh-.318*np.clip(dh,-limit,limit),0.)
        h[:-1]+=transfer
        h[1:]-=transfer
        h+=(init-h)*keep
        average=np.bincount(group,h[terminals]*priorities)/np.maximum(.01,mass)
        h[terminals]=average[group]
    return h,~void


def correct_reversals(city,g,height,active,survey):
    """Interpolate short reversals where the raster disagrees with the fitted bed."""
    land=city.land
    y=land.height(g[:,:2])
    # Three guide intervals span about 4–5 m each way. Require both sides
    # to return to a common grade on the same uninterrupted, dry way.
    ds=np.diff(g[:,4])
    chain=np.cumsum(np.r_[True,(ds<=0)|(ds>2.1)] | ~active)
    left,mid,right=y[:-6],y[3:-3],y[6:]
    sign=np.sign(mid-height[3:-3])
    candidates=np.flatnonzero((chain[:-6]==chain[6:]) & active[:-6] &
        ((mid-y[2:-4])*sign>=0) & ((mid-y[4:-2])*sign>=0) &
        (abs(left-right)<.35) & ((mid-left)*sign>.25) & ((mid-right)*sign>.25) &
        (abs(mid-height[3:-3])>.20) & (abs(mid-height[3:-3])<1.))+3
    patches=[]
    for i in candidates:
        # A long, steady climb followed by a descent can have the same
        # amplitude as a survey spike. Only intervene if a local segment
        # also exceeds the grade used by the road-bed fitter.
        limit=.079 if g[i,6]>.45 else .119
        if not np.any(abs(np.diff(survey[i-2:i+3])) > limit*ds[i-2:i+2]):
            continue
        segment=sh.LineString(g[i-3:i+4,:2])
        if (city.tracks.touches(segment,5) or city.bridges.touches(segment,2)
                or city.buildings.touches(segment,2)):
            continue
        if any(f.get('entrance') or f.get('kerb') or f.get('door')
               for f in city.nodes.near(segment,2)):
            continue
        if any(f.get('highway')=='steps' or f.get('incline') or f.get('railway') or
               f.get('barrier') or f.get('building') or not main_surface(f) or f.get('layer','0')!='0' or
               f.get('covered')=='yes' or f.get('service')=='driveway' or
               f.get('level','0') not in ('0','0.0') or f.get('indoor')
               for f in city.ways.near(segment,2)):
            continue
        if any(municipal(f)==CURB or (f.get('alatyyppi') or '').lower().endswith('portaat')
               or f.get('paatyyppi')=='Silta' for f in city.streets.near(segment,2)):
            continue
        # Taper across the pavement and at both ends to limit the edit
        # to the centre of the through way.
        radius=min(1.6,g[i,5]+.5)
        x0,z0,x1,z1=segment.bounds
        z,x=np.mgrid[int(np.floor(z0-radius)):int(np.ceil(z1+radius))+1,
                     int(np.floor(x0-radius)):int(np.ceil(x1+radius))+1]
        points=sh.points(x,z)
        along=sh.line_locate_point(segment,points)
        d=sh.distance(segment,points)
        target=np.interp(along,g[[i-3,i+3],4]-g[i-3,4],y[[i-3,i+3]])
        w=ease((radius-d)/.8)*ease(np.minimum(along,segment.length-along)/2)
        take=(w>0)&~land.water[z-Z0,x-X0]
        patches.append(((z[take]-Z0)*GRID[1]+x[take]-X0,w[take],target[take]))
    if not patches:
        return
    # Overlapping windows share one target and one displacement limit.
    cells,weights,targets=map(np.concatenate,zip(*patches))
    cells,group=np.unique(cells,return_inverse=True)
    total=np.bincount(group,weights)
    target=np.bincount(group,weights*targets)/total
    h=land.h.flat[cells]
    land.h.flat[cells]=h+np.minimum(total,1.)*np.clip(target-h,-.8,.8)


def paint_bed(city,g,height,active):
    h=city.land.h
    weight=np.zeros_like(h)
    total=np.zeros_like(h)
    # The rounded raster uses sub-metre lateral samples and longitudinal
    # interpolation. Shared accumulation prevents last-writer junctions.
    for i in range(0,len(g),16384):
        q=g[i:i+16384]
        rr=q[:,5]
        d=np.arange(-np.ceil(rr.max()+3),np.ceil(rr.max()+3)+.01,.60)
        dx,dz=q[:,2,None],q[:,3,None]
        cap=np.where(q[:,6]>.45,1.22,.25)
        w=ease((rr[:,None]+cap[:,None]+1.-np.abs(d))/1.15)*q[:,6,None]
        m=(w>.004)&active[i:i+len(q),None]
        j,k=np.nonzero(m)
        x=np.rint(q[j,0]+dx[j,0]*d[k]).astype(int)-X0
        z=np.rint(q[j,1]+dz[j,0]*d[k]).astype(int)-Z0
        v=(x>=0)&(x<GRID[1])&(z>=0)&(z<GRID[0])
        x,z,j,k=x[v],z[v],j[v],k[v]
        np.add.at(weight,(z,x),w[j,k])
        np.add.at(total,(z,x),w[j,k]*height[j+i])
    # Small and large kernels give a stable street floor and a soft shoulder
    # into the landscape. Their support ends at the original shoreline.
    for sigma in (3.3,1.24):
        w=gaussian_filter(weight,sigma,truncate=2.6)
        target=gaussian_filter(total,sigma,truncate=2.6)
        np.divide(target,np.maximum(w,1e-5),out=target)
        target-=h
        # A steep hillside beside a road should survive beyond the pavement.
        strength=ease((w-.018)/.32) if sigma<2 else ease((w-.038)/.49)*.63
        h+=target*strength*~city.land.water


def road_bed(city):
    bed,isolated=guides(city)
    city.counts['street_sections']=0
    for g in (bed,isolated):
        if not len(g):
            continue
        survey=city.land.height(g[:,:2])
        height,active=fit(city,g)
        active&=~city.land.in_water(g[:,:2])
        # Remote minor ways and trails retain their survey outside each repair.
        if g is bed:
            paint_bed(city,g,height,active)
            city.counts['street_sections']=int(active.sum())
        correct_reversals(city,g,height,active,survey)
