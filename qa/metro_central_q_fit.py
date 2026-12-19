"""Ordinary Explore proof for the fitted east Citycenter Q stair only."""
from argparse import ArgumentParser
from pathlib import Path
from urllib.parse import urlparse
import json

from browser import chromium
from metro_street_threshold import test


def row(name, x, y, z, capture=False, radius=.18):
    return dict(name=name,point=[x,y,z],radius=radius,heightTolerance=.20,capture=capture)


def q_route():
    baseline=json.loads(Path(__file__).with_name('central-asematunneli-j-west-waypoints.json').read_text())
    start=next(i for i,r in enumerate(baseline) if r['name']=='j-k1-retail-island')
    end=next(i for i,r in enumerate(baseline) if r['name']=='return-j-k1-retail-island')
    shared=baseline[start:end+1]
    for r in shared:
        r['capture']=r['name'] in ('j-k1-retail-island','ticket-hall-ahead','platform','return-j-k1-retail-island')
        if r['name'] in ('j-k1-retail-island','platform'):r['observeWorld']=True
    stairs=[
        row('q-upper-fixed-stone-flight',-220.35,2.74,-44.085,True),
        row('q-lower-fixed-stone-flight',-225.20,.65,-43.855),
        row('q-ribbed-gate',-229.02,-.80,-43.677,True,.112),
        row('q-retained-column-southeast',-229.40,-.80,-42.70,False,.11),
        row('q-retained-column-southwest',-231.14,-.80,-42.72,False,.11),
        row('q-original-k1-socket',-233.329,-.80,-43.558,True,.11),
        row('q-open-retail-aisle',-235.20,-.80,-45.60),
        row('q-wrap-original-shop-west',-247.20,-.80,-57.60),
        row('q-k1-west-of-retail',-259.20,-.80,-69.60),
        row('q-k1-west-turn',-261.20,-.80,-71.60,False,.13),
        row('q-k1-west-column',-260.80,-.80,-73.60,False,.13),
        row('q-k1-railway-side',-260.40,-.80,-74.00),
        row('q-k1-connection-north',-254.40,-.80,-80.00),
    ]
    return [*stairs,*shared,*[dict(r,name='return-'+r['name']) for r in reversed(stairs)],
            row('citycenter-east-original-paving',-215.16,3.68,-44.329,True)]


def main():
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('base')
    parser.add_argument('--width',type=int,choices=(390,1320),default=1320)
    parser.add_argument('--out',type=Path)
    args=parser.parse_args()
    url=urlparse(args.base)
    assert url.scheme=='http' and url.hostname in ('127.0.0.1','localhost') and not url.path
    if args.out: args.out.mkdir(parents=True,exist_ok=True)
    route=q_route()
    with chromium() as chrome:
        seen=test(chrome,args.base,'n4733960685',args.width,args.out,True,route,2,
            approach=[row('citycenter-near-Q-public-paving',-215.06,3.66,-44.332,True)],
            joint=True,central_east_k=True,central_east_l=True,central_east_j=True,joined=True,
            central_q=True,extra_query='&central-q-native-depth',
            native_stage=dict(station='1000103',host='Central railway native city depth: original platform and live Metro actors',
                              level=-22,lowHall=-.8))
    assert len(seen['seam'])==2 and seen['worldPhases'] and seen['sourceSidewalk'] and seen['nativeStage'],seen
    assert seen['depthClears']==0 and seen['suppressedStreetFrames']==0,seen
    assert all(x['metres']<.10 and x['angle']<.004 and x['pitch']<.004 for x in seen['seam']),seen
    print(json.dumps(seen),flush=True)


if __name__=='__main__':
    main()
