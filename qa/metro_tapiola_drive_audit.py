"""Hard physical gates for the local Aalto–Tapiola alignment study."""
import argparse
import gzip
import json
from pathlib import Path

import numpy as np
import rasterio
from shapely import LineString, Point, Polygon
from shapely.ops import substring
import shapely as sh

from compiler.metro import ROOT,TRAIN,require
from qa.metro_tapiola_drive import H_CITY,H_TILE,H_LANDING
from qa.metro_tapiola_levels import surface_height,train_width
from qa.metro_tapiola_turnback import articulated, pose

def sweep_gap(a, a_limits, a_step, b, b_limits, b_step):
    # First sweep the entire bounds; densify all near-minimum pairs in a
    # neighbourhood of the coarse sample for the tightly coupled locks.
    def around(axis,lo,hi,step):
        d=np.linspace(lo,hi,max(2,int(np.ceil((hi-lo)/step))+1))
        return d,np.array([articulated(axis,s) for s in d],dtype=object)
    u,cached_a=around(a,*a_limits,a_step)
    v,cached_b=around(b,*b_limits,b_step)
    route=sh.STRtree(cached_b)
    hit,gaps=route.query_nearest(cached_a,return_distance=True,all_matches=False)
    if min(gaps)>8:
        return float(min(gaps))
    minima=[]
    options=np.where(gaps<min(gaps)+.2)[0]
    # Consolidate local bounded windows around every near-min region
    # (including the exact hold endpoint, not the next sample).
    runs=np.split(options,np.flatnonzero(np.diff(options)>1)+1)
    for run in runs:
        aa=u[hit[0,run]];bb=v[hit[1,run]]
        _,lhs=around(a,max(a_limits[0],aa.min()-a_step),min(a_limits[1],aa.max()+a_step),.025)
        _,rhs=around(b,max(b_limits[0],bb.min()-b_step),min(b_limits[1],bb.max()+b_step),.025)
        distances=sh.STRtree(rhs).query_nearest(lhs,return_distance=True,all_matches=False)[1]
        minima.append(float(min(distances)))
    return min(minima)

def check_pocket(data, terrain):
    # Recompute after unpacking, rather than trusting builder annotations.
    # This includes the vehicle noses beyond the reversing centre.
    paths = data['tapiolaPocket']
    results, shapes = [], []
    for key, direction in (('west', 1), ('east', 0)):
        samples = np.asarray(paths[key])
        step = np.diff(samples, axis=0)
        xz = samples[:, [1, 3]]
        ds = np.linalg.norm(step[:, [1, 3]], axis=1)
        grades = np.abs(step[:, 2] / ds)
        t = step[:, [1, 3]] / ds[:, None]
        radii = 1 / (np.linalg.norm(np.diff(t, axis=0), axis=1) * 2 / (ds[1:] + ds[:-1]) + 1e-12)
        require(np.max(np.abs(ds - step[:, 0])) < .00004 and ds.max() < 1.1 and
                grades.max() < .01 and radii.min() > 190, 'serialized Tapiola pocket motion')
        axis = LineString(xz)
        shapes.append(axis)
        margin = TRAIN['length']/2 + 3.
        n = int(np.ceil(axis.length + 2 * margin))
        d = np.linspace(-margin, axis.length + margin, n+1)
        ground = surface_height(terrain, train_width(np.array([pose(dist, axis) for dist in d])))
        roof = np.interp(d, samples[:, 0], samples[:, 2]) + TRAIN['height']
        cover = float(np.min(ground - np.tile(roof, 3)))
        require(cover > 18, 'pocket source DEM over entire M300 incl. reversing overhang')
        # The protected opposite through rail is independent of the
        # through track to which this branch leads.
        other = data['directions'][1-direction]
        station = other['stops'][0 if direction else -1]['s']
        # A long enough cut includes all overlapping through and berth
        # positions, including entire body over the playable rail cut.
        old = LineString(np.array(other['points'])[:, [1, 3]])
        rail = substring(old,max(0,station-470),min(old.length,station+470))
        opposite_gap=sweep_gap(axis,(0,axis.length),1,rail,(0,rail.length),2)
        require(opposite_gap > 10, 'pocket vs. opposite full train envelopes')
        # While stopped at a staging signal, the branch train must have
        # cleared its own through track even if it is occupied next.
        own = data['directions'][direction]
        station = own['stops'][-1 if direction else 0]['s']
        axis_own = LineString(np.array(own['points'])[:, [1, 3]])
        source_side = substring(axis_own,max(0,station-470),min(axis_own.length,station+470))
        left_at = paths['westHold'] if direction else 0.
        right_at = axis.length if direction else paths['eastHold']
        clear=sweep_gap(axis,(left_at,right_at),.5,source_side,(0,source_side.length),1)
        require(clear>3.025,f'pocket {key} holds clear own main for through traffic: {clear:.4f} m')
        results.append(dict(direction=direction, minRadius=round(float(radii.min()),3),
                            maxGrade=round(float(grades.max()),6), roofCover=round(cover,3),
                            oppositeTrainGap=round(opposite_gap,3), sameMainAfterProtection=round(clear,3)))
    w,e=shapes
    a=sweep_gap(w,(0,paths['westHold']),.5,e,(0,e.length),.5)
    b=sweep_gap(w,(paths['westHold'],w.length),.5,e,(paths['eastRelease'],e.length),.5)
    require(a>=3.225 and b>=3.525,f'packed articulated staging gates: {a:.4f}, {b:.4f}')
    return dict(paths=results, branchGapBeforeEntry=round(a,3),branchGapAfterRelease=round(b,3))

def check(raw,old,city,pocket):
    data=json.loads(gzip.decompress(raw.read_bytes()))
    base=json.loads(gzip.decompress(old.read_bytes()))
    require(data['experimental']['id']=='tapiola-local-v1' and data['stations'][1:]==base['stations'],
            'preserve both-direction prior platforms')
    new=data['stations'][0]
    surface=Polygon(np.array(new['platform'])[:,[0,2]])
    level=new['platform'][0][1]
    require(surface.is_valid and surface.minimum_clearance>15.9,'Tapiola island dimensions')
    require(all(abs(np.linalg.norm(np.array(new['platform'])[a]-np.array(new['platform'])[b])-90)<.001
                for a,b in [(0,1),(2,3)]),'Tapiola nominal deck length')
    gate=data['experimental'].get('helmakuja')
    if gate is None:
        require(not new['entrances'],'No unverified surface access in rail-only scope')
    else:
        require(gate==dict(citySha=H_CITY,tileSha=H_TILE)
            and new['entrances']==[dict(id='n6901808975',label='H',x=-7841.472,
                y=8.09740389133882,z=-554.564,landing=H_LANDING)], 'Only validated Helmakuja H geometry')
        pos=Point(H_LANDING[0],H_LANDING[2])
        require(surface.contains(pos) and surface.exterior.distance(pos)>1.8 and H_LANDING[1]==level,
                'H short bank exits on supported platform')

    envelopes=[]
    evidence=[]
    for i,d in enumerate(data['directions']):
        previous=base['directions'][i]
        stops=d['stops']
        retained=stops[1:] if i==0 else stops[:-1]
        delta=retained[0]['s']-previous['stops'][0]['s']
        old_idx=0 if i==0 else -1
        new_idx=1 if i==0 else -2
        for now,then in zip(retained,previous['stops'],strict=True):
            require(dict(now,s=then['s'])==then and abs(now['s']-then['s']-delta)<.00003,'retained calls')
        for t,was in zip(d['trips'],previous['trips'],strict=True):
            sliced=slice(1,None) if i==0 else slice(None,-1)
            require(dict((k,v) for k,v in t.items() if k not in ('tapiolaCall','arrivals','departures'))
                       =={k:v for k,v in was.items() if k not in ('arrivals','departures')}
                    and all(t[k][sliced]==was[k] for k in ('arrivals','departures')),'retained trips/times')
        # Shared journey frames and stops to the east of the Aalto centre
        # are byte-identical except for the known plan-distance shift.
        pts=np.asarray(d['points']); old_pts=np.asarray(previous['points'])
        subset = (pts[:,0]>=stops[new_idx]['s']) if i==0 else pts[:,0]<=stops[new_idx]['s']
        before=(old_pts[:,0]>=previous['stops'][old_idx]['s']) if i==0 else old_pts[:,0]<=previous['stops'][old_idx]['s']
        require(np.array_equal(pts[subset,1:],old_pts[before,1:]),'unchanged shared world rail')
        stop=stops[0 if i==0 else -1]['s']
        sample=pts[~subset]
        # Independently inspect terrain over the integrated approach. Use
        # the NLS sheet at the west cut-off, where HRI can be missing.
        cover=[]
        for t in (sample[sample[:,1]>=-8050],sample[sample[:,1]<-8050]):
            if len(t)<2:continue
            xz=t[:,[1,3]]
            elevations=surface_height(city if t[:,1].min()>=-8050 else pocket,train_width(xz))
            cover.extend(elevations-np.tile(t[:,2]+TRAIN['height'],3))
        require(min(cover)>12,'Tapiola tunnel covered under source DEM')
        s=pts[:,0]
        def pose(at):
            return np.column_stack([np.interp(np.atleast_1d(at),s,pts[:,k]) for k in (1,2,3)])
        gaps=[]
        for position in (-5.,0.,5.):
            for jamb in (np.array(TRAIN['doors'])[:,None]+[-TRAIN['doorWidth']/2,TRAIN['doorWidth']/2]).ravel():
                at=stop+jamb+position
                p=pose(at)[0];before,after=pose([at-1,at+1])
                t=(after-before)[[0,2]]
                n=t[::-1]*[1,-1]/np.linalg.norm(t)
                edge=Point(p[[0,2]]+n*TRAIN['width']/2)
                gap=surface.distance(edge)
                # The passenger avatar needs solid floor, not merely a
                # mathematically covered threshold on a 4-centimetre inset.
                require(.07<gap<.09 and surface.contains(Point(p[[0,2]]+n*2.86))
                        and abs(p[1]+TRAIN['floor']-level)<.001,'Tapiola all-jambs fit')
                gaps.append(gap)
        # 22.11 m articulated chunks use the same 7.85m bogie half span
        # as the visual M300. Sweep both cuts and the actual live approach.
        from qa.metro_tapiola_turnback import articulated
        geometry=LineString(pts[:,[1,3]])
        limit=stops[new_idx]['s']
        checks=np.arange(0,limit+44,2) if i==0 else np.arange(limit-44,s[-1],2)
        sweep=np.array([articulated(geometry,q) for q in checks],dtype=object)
        envelopes.append(sweep)
        evidence.append(dict(direction=i,minRoofToTerrain=round(float(min(cover)),3),
                 jambGap=[round(min(gaps),5),round(max(gaps),5)],bodyPoses=len(sweep)))
    _,distance=sh.STRtree(envelopes[0]).query_nearest(envelopes[1],return_distance=True,all_matches=False)
    require(min(distance)>3.,'opposite articulated vehicles in the western bores')
    return dict(status='private relative geometry only; no surveyed ends',tracks=evidence,
                minOpposingBodyClearance=round(float(min(distance)),3),
                pocket=check_pocket(data,pocket))

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--pack',type=Path,required=True)
    parser.add_argument('--base',type=Path,default=ROOT/'.local/metro-aalto/metro.rc')
    parser.add_argument('--terrain',type=Path,required=True)
    parser.add_argument('--pocket-terrain',type=Path,required=True)
    args=parser.parse_args()
    with rasterio.open(args.terrain) as city,rasterio.open(args.pocket_terrain) as pocket:
        print(json.dumps(check(args.pack,args.base,city,pocket),indent=2))

if __name__=='__main__':main()
