"""Build only an explicit, source-checked local extension of the 12-station pack."""
from base64 import b64decode
from datetime import date,timedelta
from pathlib import Path
import argparse
import gzip
import hashlib
import json
from zipfile import ZipFile

import numpy as np
from scipy import sparse
from scipy.sparse.linalg import spsolve
from shapely import LineString, Point, Polygon

from compiler.metro import CACHE, ROOT, TRAIN, require, validate
from qa.metro_tapiola import TAPIOLA, access_events
from qa.metro_tapiola_fixture import compile_fixture
from qa.metro_tapiola_levels import tap_leg
from qa.metro_tapiola_return import build_return

APPROVAL='tapiola-local-v1'
MIN_RADIUS=190.
MAX_GRADE=.032
LOW=-32.0
LOW_AT=.645
APPROACH_BLEND=50.
OUTSIDE=350.
BASE_DIGEST='4856a19f7e1bc2ff22d752d7905166ae32dd11a06e9307e260267fdae31df0b9'
H_PROOF='f7956a2c6b5028197486212ce897066da232767e671feb346dad5022835fa310'
H_CITY='8e7505b4fc7f6c947dd0cfe675021f831aa3c503f678217f23e0c9689bc880e1'
H_TILE='f3c9b1a2221af380f8296c9b033ff854e4aa2aa4720176dc9d8ee4780970a429'
H_SOURCE='b01dea703024edace3aaf9a15bec3a26b98cc5c25be10b1910aa49292f6696b0'
H_LANDING=[-7852.096004954455,-24,-600.6650356843022]

def with_helmakuja(data,proof,city):
    # Only the H architecture worker's verified approximation can ship
    # in the private route; don't promote A/B/G, or infer a flush link
    # to the lower street from an elevated outdoor deck.
    raw=proof.read_bytes()
    require(hashlib.sha256(raw).hexdigest()==H_PROOF and
            hashlib.sha256((city/'city.json').read_bytes()).hexdigest()==H_CITY and
            hashlib.sha256((city/'tiles/-41_-3.rc').read_bytes()).hexdigest()==H_TILE,
            'exact public H surface proof and preview city bytes')
    p=json.loads(raw)
    require(p['schema']=='ratikka:helmakuja-walk-proof:v1' and p['source']=='Road_144130729' and
            p['citySha']==H_CITY and p['sourceSha']==H_SOURCE and not p['ordinaryStreetJoin'] and
            p['walkedMetres']==30 and len(p['samples'])==301,'bounded H evidence only')
    entrance=p['samples'][0]
    x,y,z=entrance[:3]
    deck=data['stations'][0]
    cut=Polygon(np.asarray(deck['platform'])[:,[0,2]])
    require(len(deck['entrances'])==0 and cut.contains(Point(H_LANDING[0],H_LANDING[2]))
            and cut.exterior.distance(Point(H_LANDING[0],H_LANDING[2]))>1.8
            and deck['platform'][0][1]==H_LANDING[1],'H lower bank meets the validated deck')
    deck['entrances']=[dict(id='n6901808975',label='H',x=x,y=y,z=z,landing=H_LANDING)]
    data['experimental']['helmakuja']=dict(citySha=H_CITY,tileSha=H_TILE)


def metric(path):
    return np.r_[0.,np.linalg.norm(np.diff(path,axis=0),axis=1).cumsum()]

def ease(pos,start,end,b,a):
    length=end-start
    c=np.clip(pos-start,0,length)
    m=(b-a)/(length-APPROACH_BLEND)
    first=c*c/(2*APPROACH_BLEND)
    last=length-APPROACH_BLEND-(length-c)**2/(2*APPROACH_BLEND)
    return a+m*np.where(c<APPROACH_BLEND,first,
                        np.where(c>length-APPROACH_BLEND,last,c-APPROACH_BLEND/2))

def derive_route(route,i,rail,stage):
    old=np.array(route['points'])
    ao=route['stops'][0 if i==0 else -1]['s']
    # Preserve the shared route (through Aalto and east) exactly. Use a
    # centreline join 44m west of Aalto, still inside its level berth.
    side=1-2*i
    j=np.argmin(abs(old[:,0]-(ao-side*44)))
    existing=old if i==0 else old[::-1]
    cut=j if i==0 else len(old)-j-1
    old_s=old[j,0]
    axis=rail if i==0 else LineString(list(rail.coords)[::-1])
    centre=np.array(stage['centre'])[[0,2]]
    tangent=np.asarray(stage['tangent'])*side
    tangent/=np.linalg.norm(tangent)
    ts=axis.project(Point(centre))
    js=axis.project(Point(existing[cut, [1,3]]))
    span=js-ts
    require(1600<span<1720 and ts>OUTSIDE+10,'Tapiola alignment margins')
    east=existing[cut:cut+45][:,[1,3]]
    # Match the exact established sampling at the preserved join. Smooth
    # sparse OSM bends but constrain each whole straight berth and old join.
    cut_len=(len(east)-1)*2
    west=np.arange(np.floor(-OUTSIDE-8),span,1.)
    keep=np.arange(0,cut_len+1,1.)
    ss=np.r_[west,span+keep]
    cand=np.array([axis.interpolate(ts+d).coords[0] for d in west])
    keep_xy=np.column_stack([np.interp(keep,np.arange(len(east))*2,east[:,k]) for k in (0,1)])
    all_xy=np.vstack((cand,keep_xy))
    berth=np.abs(ss)<=46
    all_xy[berth]=centre+ss[berth,None]*tangent
    w=np.ones(len(ss));w[berth]=1e10;w[len(west):]=1e10
    n=len(ss)
    d2=sparse.diags([1.,-2.,1.],[0,1,2],shape=(n-2,n))
    smooth=spsolve((sparse.diags(w)+35**4*(d2.T@d2)).tocsc(),w[:,None]*all_xy)
    # Resample on a 2m plan-chain grid and place the join exactly; the old
    # east piece (including its original chain spacing) is not refitted.
    old_join=existing[cut,[1,3]]
    smooth[len(west)]=old_join
    new=smooth[:len(west)+1]
    chain=metric(new)
    take=chain[-1]-np.arange(0,np.floor((chain[-1]-2)/2)+1)*2
    take=take[::-1]
    xz=np.column_stack([np.interp(take,chain,new[:,k]) for k in (0,1)])
    new_axis=LineString(xz)
    ps=new_axis.project(Point(centre))
    # Extra curvature is measured across the old/new join below.
    require(OUTSIDE<ps<OUTSIDE+17 and max(axis.distance(Point(p)) for p in xz)<2.1,
            'Tapiola alignment displaced from source')
    s=metric(xz)-ps
    p0=stage['centre'][1]
    sag=(span+44)*LOW_AT
    y=ease(s,45,sag,LOW,p0)
    y+=ease(s,sag,s[-1],float(old[j,2]),LOW)-LOW
    # A shallow west lead only. This is a declared game approximation,
    # not a trace of existing turnout rail or a fake public interlocking.
    y+=ease(-s,45,OUTSIDE,-26.9,p0)-p0
    assert abs(y[-1]-old[j,2])<.001
    g=np.column_stack((s,xz[:,0],y,xz[:,1]))
    p=old.copy()
    if i==0:
        # The new west endpoint is s=0; west distance plus the join's
        # new chainage minus its original chainage gives the exact delta.
        extra=ps+g[-1,0]-old_s
        p[:,0]+=extra
        train_stop=ps
        g[:,0]+=ps
        points=np.vstack([g[:-1],p[j:]])
        for stop in route['stops']:stop['s']+=extra
        for key in ('bore','surface','bridge','underpass'):
            if key in route:
                route[key]=[round(v+extra,5) if v else 0 for v in route[key]]
        route['limits']=[[0,80]]+[[s+extra,k] for s,k in route['limits'] if s>old_s]
    else:
        extra=0.
        train_stop=old_s+g[-1,0]
        g[:,0]=train_stop-g[:,0]
        points=np.vstack([p[:j],g[::-1]])
        route['bore'][1]=round(float(points[-1,0]),5)
        route['limits']=[[s,k] for s,k in route['limits'] if s<old_s]
    arr=np.diff(points,axis=0);ds=arr[:,0]
    u=arr[:,[1,3]]/ds[:,None]
    radius=1/(np.linalg.norm(np.diff(u,axis=0),axis=1)/ds[1:]+1e-12)
    grade=np.abs(arr[:,2]/ds)
    newly=np.arange(len(ds))<len(g)+1 if i==0 else np.arange(len(ds))>=j-2
    require(radius[newly[1:]].min()>MIN_RADIUS and grade[newly].max()<MAX_GRADE,
            f'Tapiola profile curvature/grade d={i}: {radius[newly[1:]].min():.3f}m, {100*grade[newly].max():.4f}%')
    require(np.max(abs(np.linalg.norm(arr[:,[1,3]],axis=1)-ds))<.0002, 'Tapiola metric chainage')
    route['points']=np.round(points,5).tolist()
    route['limits']=[[round(s,5),k] for s,k in route['limits']]
    return round(train_stop,3),float(extra),radius[newly[1:]].min(),grade[newly].max()

def build(base,pbf,feed):
    raw=base.read_bytes()
    require(hashlib.sha256(raw).hexdigest()==BASE_DIGEST,'exact prior 12-stop pack')
    data=json.loads(gzip.decompress(raw))
    validate(data)
    station=compile_fixture(pbf)
    # This is explicitly a relative authoring approximation. The original
    # mapped-edge discrepancy is retained verbatim, not hidden by changing
    # the standard limit. No entrance may seed terrain or walker graphs.
    data['experimental']={'id':APPROVAL,'baseSha':BASE_DIGEST,
                          'surveyed':False,'fit':station['refusal']['stationFit'],
                          'sources':{'platformLength':90,'approximateFloor':-24}}
    data['stations'].insert(0,station['stationFixture'])
    epoch=date.fromisoformat(data['week'])
    with ZipFile(feed) as f:
        calls={v['id']:v for v in access_events(f,[(epoch+timedelta(days=i)).isoformat() for i in range(7)])}
    audit=[]
    rails=list(tap_leg(pbf,full_axes=True))
    for i,route in enumerate(data['directions']):
        stop,shift,radius,grade=derive_route(route,i,rails[i],station['displayTracks'][i])
        end=route['points'][-1][0]
        if i==0: require(stop>=350 and shift>1600,'Tapiola entry length')
        else: require(end-stop>=350 and shift==0,'Tapiola exit length')
        route['stops'].insert(0 if i==0 else len(route['stops']),
                     {'station':TAPIOLA['id'],'stopId':('2211601','2211602')[i],
                      'code':('E0005','E0006')[i],'s':stop,'side':'left'})
        for t in route['trips']:
            actual=calls.pop(t['date']+'/'+t['id'])
            require(actual['direction']==i and actual['line']==t['line'] and actual['arrive']==actual['depart'],
                    'Tapiola added source calls')
            raw_time=actual['depart']-(date.fromisoformat(t['date'])-epoch).days*86400
            at=0 if i==0 else len(t['departures'])
            t['departures'].insert(at,raw_time);t['arrivals'].insert(at,raw_time)
            t['tapiolaCall']=actual['access']
        audit.append(dict(direction=i,stop=stop,shift=shift,minRadius=round(radius,3),maxGrade=round(grade,6)))
    require(not calls,'Consume exact pinned Tapiola service inventory')
    data['tapiolaPocket']=build_return(pbf,data)
    return data,audit

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--base',type=Path,default=ROOT/'.local/metro-aalto/metro.rc')
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--experimental',choices=[APPROVAL],required=True)
    parser.add_argument('--helmakuja-proof',type=Path)
    parser.add_argument('--city',type=Path,default=ROOT/'web/city')
    args=parser.parse_args()
    output=args.output.resolve()
    require(output!=args.base.resolve() and output.name=='metro-tapiola-preview.rc' and
            output.is_relative_to(ROOT/'.local') and not output.is_symlink(),
            'explicit private output under .local only')
    pin=json.loads((ROOT/'sources/metro/central.json').read_text())
    pbf= CACHE/'osm/Helsinki.osm.pbf'
    feed=CACHE/'hsl/hsl.zip'
    for k,path in [('pbf',pbf),('gtfs',feed)]:
        with path.open('rb') as f:
            require(hashlib.file_digest(f,'sha256').hexdigest()==pin[k],'pinned '+k)
    data,audit=build(args.base,pbf,feed)
    if args.helmakuja_proof:
        with_helmakuja(data,args.helmakuja_proof,args.city)
    payload=gzip.compress(json.dumps(data,separators=(',',':'),ensure_ascii=False).encode(),mtime=0)
    output.parent.mkdir(exist_ok=True,parents=True)
    partial=output.with_suffix('.next')
    partial.write_bytes(payload);partial.replace(output)
    print(json.dumps(dict(sha=hashlib.sha256(payload).hexdigest(),rail=audit),indent=2))

if __name__=='__main__':main()
