"""Ordinary Explore replay at the existing railway main arch and J Metro stair.

The full route uses the actual upper K1/A balcony and Central platform.
The shorter first-stage check does not visit the Metro platform. Both
walk out past the old stone portico onto the ordinary Kaivokatu pavement
before crossing it in both directions. No pose setters or hidden moves.
"""
from argparse import ArgumentParser
from pathlib import Path
from urllib.parse import urlparse
import json
import math

from browser import chromium
from metro_street_threshold import test


def main():
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('base')
    parser.add_argument('side',choices=('west','east'))
    parser.add_argument('--joined-pilots',action='store_true',help='Mount and verify all 30 private physical entrances')
    parser.add_argument('--native-depth',action='store_true',help='Require all phases in original Stage and High optics depth')
    parser.add_argument('--short',action='store_true',help='Only visit the actual shared K1 hall, not the platform')
    parser.add_argument('--width',type=int,choices=(390,1320),default=1320)
    parser.add_argument('--quality',type=int,choices=(0,1,2),default=0)
    parser.add_argument('--out',type=Path)
    args=parser.parse_args()
    if args.native_depth:assert not args.short and args.joined_pilots and args.quality==2
    base=args.base.rstrip('/')
    url=urlparse(base)
    assert url.scheme=='http' and url.hostname in ('127.0.0.1','localhost') and not url.path
    if args.out:
        args.out.mkdir(parents=True,exist_ok=True)
    door={'west':'n315279614','east':'n315279616'}[args.side]
    profile=Path(__file__).parent/f'central-asematunneli-j-{args.side}-waypoints.json'
    route=json.loads(profile.read_text())
    if args.short:
        first=next(i for i,r in enumerate(route) if r['name']=='j-k1-retail-island')
        back=next(i for i,r in enumerate(route) if r['name']=='return-j-k1-railway-mouth')
        route=route[:first+1]+route[back:]
    else:
        assert any(r['name']=='platform' and r['point'][1]<-20 for r in route)
        for row in route:
            if row['name'] in ('j-k1-retail-island','platform'): row['observeWorld']=True
    x,_,z=route[-1]['point']
    approach=[dict(name='public-Kaivokatu-before-entry',
        point=[x+3.63*math.sin(.052),4.15,z+3.63*math.cos(.052)],radius=.26,heightTolerance=.23,capture=True)]
    with chromium() as chrome:
        r=test(chrome,base,door,args.width,args.out,True,route,args.quality,approach=approach,
               joint=True,central_east_k=True,central_east_l=True,central_east_j=True,joined=args.joined_pilots,
               extra_query='&central-railway-native-depth' if args.native_depth else '',
               native_stage=dict(station='1000103',host='Central railway native city depth: original platform and live Metro actors',
                                 level=-22,lowHall=-.8) if args.native_depth else None)
    print(json.dumps(r),flush=True)
    if not args.short: assert r['worldPhases'],r
    assert len(r['seam'])==2,('expected physical entry and exit',r['seam'])
    assert r['streetFrames']>0 and r['depthClears']==0 and r['suppressedStreetFrames']==0,r
    assert all(r['retained'][k] for k in ('separation','roads','table','fleet')) and r['retained']['elapsed']>0,r['retained']
    assert all(s['metres']<.29 and s['angle']<.035 and s['pitch']<.035 for s in r['seam']),r['seam']
    assert r['sourceSidewalk'] and not r['sourceSidewalk']['metro'],r['sourceSidewalk']


if __name__=='__main__':
    main()
