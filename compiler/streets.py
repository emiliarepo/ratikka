"""Shape a common road bed before placing kerbs, tracks, traffic and buildings.

A ground survey has single-cell spikes at walls, former ramps and construction
sites. Fit smooth centre elevations to connected roads, then spread each cross
section across the carriageway. Each junction is solved once on the same grid.
"""
import numpy as np
from scipy.ndimage import gaussian_filter
import shapely as sh
from .geo import GRID, X0,Z0,X1,Z1, points_at
from .layout import width,main_surface
from .landings import ease

MAJOR={'trunk','primary','secondary','tertiary','unclassified','residential','living_street'}


def guides(city):
    """Sample every ground street with its own local tangent and design width."""
    rails=city.mainline.simplify(.35).buffer(290)
    sh.prepare(rails)
    records=[]
    for f in city.ways:
        kind=f.get('highway','')
        major=kind.removesuffix('_link') in MAJOR
        if not major and kind not in ('cycleway','service','footway','pedestrian'):
            continue
        if not main_surface(f) or f.get('area')=='yes' or f.get('indoor') or f.get('level','0') not in ('0','0.0'):
            continue
        if f.get('access')=='private' or not major and not rails.intersects(f.g):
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
        records.append(np.column_stack((centre[valid],normal[valid],along[valid],np.full(valid.sum(),radius),
                                        np.full(valid.sum(),strength))))
    return np.concatenate(records)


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


def road_bed(city):
    g=guides(city)
    height,active=fit(city,g)
    active&=~city.land.in_water(g[:,:2])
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
    city.counts['street_sections']=int(active.sum())
