"""Hard physical gates for the local Aalto–Tapiola alignment study."""
import argparse
import gzip
import json
from pathlib import Path

import numpy as np
import rasterio
from shapely import LineString, Point, Polygon
import shapely as sh

from compiler.metro import ROOT,TRAIN,require
from qa.metro_tapiola_levels import surface_height,train_width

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
    require(not new['entrances'],'No unverified surface access in rail-only scope')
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
                minOpposingBodyClearance=round(float(min(distance)),3))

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
