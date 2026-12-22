"""Reject the current playable berth; export only an explicitly non-game render fixture."""
import argparse
from datetime import date,timedelta
import hashlib
import json
from math import sin
from pathlib import Path
import sys
from zipfile import ZipFile

import numpy as np
from scipy.optimize import minimize_scalar
from shapely import LineString, Point, Polygon
from shapely.ops import unary_union

from compiler.metro import CACHE, EDGE, ROOT, TRAIN, require
from qa.metro_tapiola import DOCK_LENGTH, TAPIOLA, WAYS, access_profiles, source

PLATFORM_LEVEL=-24.
PLATFORM_TEST_RANGE=(-25.,-23.)
STANDARD_TOLERANCE=3.5    # unchanged compiler direction_path default
STANDARD_MIN_RADIUS=190. # unchanged compiler validate() curvature cap
HALL_FEET={'west':(-7926.802,-576.655),'east':(-7850.214,-599.357)}
HALL_HEADS={'west':(-7940.395,-573.052),'east':(-7834.194,-603.643)}
# Endpoints projected from pinned public escalator ways; y is the isolated
# art fit, not a measured L elevation or a connected public entrance.
HALL_LEVEL=PLATFORM_LEVEL+6.8


def axis_for(ways, direction):
    return LineString([p for w in WAYS[direction] for p in ways[w].coords])


def fit(axis, centre_s):
    distance=np.linspace(-DOCK_LENGTH/2,DOCK_LENGTH/2,91)
    points=np.array([axis.interpolate(centre_s+s).coords[0] for s in distance])
    tangent, centre=np.polyfit(distance,points,1)
    tangent/=np.linalg.norm(tangent)
    left=tangent[::-1]*[1,-1]
    straight=centre+distance[:,None]*tangent
    error=np.linalg.norm(points-straight,axis=1).max()
    edge=centre+np.array([-DOCK_LENGTH/2,DOCK_LENGTH/2])[:,None]*tangent+EDGE*left
    return centre,tangent,left,edge,error


def clean(seq):
    return np.round(seq,4).tolist()


def compile_fixture(pbf):
    _,_,ways=source(pbf)
    polygons=[Polygon(ways[p]) for p in TAPIOLA['platforms']]
    centre=unary_union(polygons).centroid
    rows,fit_info,bounds,edges=[],[],[],[]
    for i,polygon in enumerate(polygons):
        axis=axis_for(ways,i)
        s=axis.project(centre)
        c,t,n,edge,error=fit(axis,s)
        mapped=np.array(polygon.exterior.coords)
        # Exact projection provides a lower bound independent of stopping
        # marker. A translation of a 90 m straight edge cannot fit a shorter
        # outline even if we allow all of the tolerance along the axis
        # for both ends, with no error allowance in the transverse axis.
        # Test around the entire approximate berth orientation envelope.
        projected=(mapped-c)@t
        phi=np.radians(1)
        possible=np.vstack((t*np.cos(phi)+n*np.sin(phi), t*np.cos(phi)-n*np.sin(phi)))
        upper=float(np.ptp(projected)+
                    np.ptp((mapped-c)@n)*np.sin(phi))
        span=float(np.ptp(projected))
        lower=(DOCK_LENGTH-upper)/2
        # Even if the berth chord is shortened by the whole in-game
        # curvature allowance, it cannot fit the polygon in any orientation:
        # the outline's diameter is the maximum distance between any pair.
        diameter=float(np.linalg.norm(mapped[:,None,:]-mapped[None,:,:],axis=2).max())
        min_chord=2*STANDARD_MIN_RADIUS*sin(DOCK_LENGTH/(2*STANDARD_MIN_RADIUS))
        all_orientations=(min_chord-diameter)/2
        require(lower>STANDARD_TOLERANCE and all_orientations>STANDARD_TOLERANCE
                and np.all(np.ptp((mapped-c)@possible.T,axis=0)<=upper),
                'Tapiola independent along-track berth refusal')
        # Continuous translation optimum on the chosen straight fit; no
        # alternate spur or invented platform geometry counts in this test.
        def residual(offset):
            return max(polygon.distance(Point(q)) for q in edge+offset*t)
        best=minimize_scalar(residual,bounds=(-25,25),method='bounded',options={'xatol':1e-8})
        require(best.success and abs(best.x)<24 and best.fun>lower, 'Tapiola mapped fit residual')
        compiler_s=axis.project(polygon.centroid)
        _,_,_,compiler_edge,_=fit(axis,compiler_s)
        bounds.append(dict(direction=i,mappedAlongMetres=round(span,3),
                           independentLowerBoundMetres=round(lower,3),
                           outlineDiameterMetres=round(diameter,3),
                           anyOrientationEvenAtMinimumRadiusLowerBoundMetres=round(all_orientations,3),
                           originalSharedCentreErrorsMetres=[round(polygon.distance(Point(q)),3) for q in edge],
                           compilerSideCentreErrorsMetres=[round(polygon.distance(Point(q)),3) for q in compiler_edge],
                           bestStraightTranslationMetres=round(best.x,3),
                           bestStraightResidualMetres=round(best.fun,3)))
        edges.extend(edge)
        rows.append(dict(direction=i,code=('E0005','E0006')[i],centre=clean([c[0],PLATFORM_LEVEL-TRAIN['floor'],c[1]]),
                         tangent=clean(t),doorSide='left',type='static display track'))
        fit_info.append((c,t,n))
        require(error<.18,'Tapiola straight fixture representative of mapped rails')
    island=Polygon(edges)
    require(island.is_valid and island.minimum_clearance>16,'Tapiola render island')
    checks=[]
    for i,(c,t,n) in enumerate(fit_info):
        nominal=LineString([c-45*t,c+45*t])
        local_landings=[Point(v) for v in HALL_FEET.values()]
        keepout=island.distance(nominal)
        require(abs(keepout-EDGE)<.006,'Tapiola straight rail to render deck')
        require(all(island.buffer(-.5).contains(p) for p in local_landings), 'Tapiola art bank landings')
        doors=[]
        for shift in (-5.,0.,5.):
            for d in TRAIN['doors']:
                for jamb in (d-TRAIN['doorWidth']/2,d+TRAIN['doorWidth']/2):
                    point=c+(jamb+shift)*t
                    gap=island.distance(Point(point+n*TRAIN['width']/2))
                    require(.07<gap<.09 and island.contains(Point(point+n*3)),
                            'Tapiola render jamb fit')
                    doors.append(gap)
        checks.append(dict(direction=i,testedJambs=len(doors),doorGapRangeMetres=clean([min(doors),max(doors)]),
                           railGapMetres=round(keepout,4)))
    halls={}
    for key,p in HALL_FEET.items():
        head=HALL_HEADS[key]
        rise=HALL_LEVEL-PLATFORM_LEVEL
        run=np.hypot(*(np.array(head)-p))
        require(rise/(run-2.15)<.585, 'Tapiola render escalator cap')
        halls[key]=dict(foot=clean([p[0],PLATFORM_LEVEL,p[1]]),head=clean([head[0],HALL_LEVEL,head[1]]),
                        horizontalMetres=round(run,3),islandEdgeMarginMetres=round(island.boundary.distance(Point(p)),3))
    return dict(schema='ratikka:tapiola-render-only:v1',playable=False,geometryAcceptedForRuntime=False,
                heightStudy=dict(floor=PLATFORM_LEVEL,range=list(PLATFORM_TEST_RANGE),surveyed=False),
                stationFixture=dict(id=TAPIOLA['id'],fi=TAPIOLA['fi'],sv=TAPIOLA['sv'],
                                    platform=clean([[x,PLATFORM_LEVEL,z] for x,z in edges]),entrances=[]),
                hallAnchors=halls,displayTracks=rows,fitChecks=checks,
                refusal=dict(requiredMappedResidualMetres=STANDARD_TOLERANCE,stationFit=bounds,
                             sourceStatus='Current outlines cannot locate both ends of a 90 m berth',
                             streetAccess={'A':'generated shell conflict','B':'elevated floor/shell conflict',
                                           'G':'threshold unresolved','H':'threshold and lift unresolved'}))


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--pbf',type=Path,default=CACHE/'osm/Helsinki.osm.pbf')
    parser.add_argument('--feed',type=Path,default=CACHE/'hsl/hsl.zip')
    parser.add_argument('--require-runtime',action='store_true',help='fail closed if the source cannot form a safe runtime pack')
    args=parser.parse_args()
    pin=json.loads((ROOT/'compiler/sources/metro/central.json').read_text())
    for k,path in [('pbf',args.pbf),('gtfs',args.feed)]:
        with path.open('rb') as f:
            require(hashlib.file_digest(f,'sha256').hexdigest()==pin[k],'pinned '+k)
    fixture=compile_fixture(args.pbf)
    if args.require_runtime:
        print(json.dumps(fixture['refusal'],indent=2),file=sys.stderr)
        raise SystemExit(2)
    start=date.fromisoformat(pin['week'])
    with ZipFile(args.feed) as f:
        calls=access_profiles(f,[(start+timedelta(days=i)).isoformat() for i in range(7)])
    # Keep proof metadata separate from the render station. A production
    # reader requires actual access and a different timetable schema.
    fixture['sourceCallsNotPlayable']=calls
    fixture['sourceSha256']={k:pin[k] for k in ('pbf','gtfs')}
    print(json.dumps(fixture,indent=2))


if __name__=='__main__':
    main()
