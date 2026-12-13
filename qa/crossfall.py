"""Measure longitudinal and transverse grade on mapped ground roads.

Sample across a lane-width envelope inside the mapped carriageway, excluding
underpasses, crossings of water and termini with no 3 m tangent. Data are
returned per road for inspection. The input is the shipped centimetre lattice.
"""
from pathlib import Path
import json
import gzip
import base64
import sys
import argparse
import numpy as np
import shapely as sh
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from compiler.geo import osm, points_at, GRID, BOUND, X0,Z0,T,OUT
from compiler.layout import width,main_surface


def sample(roads):
    fields=[]; names=[]
    for f in roads:
        kind=f.get('highway','')
        if kind.removesuffix('_link') not in ('primary','secondary','trunk','tertiary','unclassified',
                                              'residential','living_street'):
            continue
        if not main_surface(f) or f.get('area')=='yes' or f.g.length<9. or f.get('indoor'):
            continue
        line=f.g
        station=np.arange(3,line.length-3,2.)
        centre=points_at(line,station)
        vector=points_at(line,station+2)-points_at(line,station-2)
        mag=np.linalg.norm(vector,axis=1)
        good=(mag>3.65)&sh.contains_xy(BOUND.buffer(-10),*centre.T)
        if not good.any():
            continue
        tangent=vector[good]/mag[good,None]
        r=np.clip(width(f,kind)*.37,1.05,3.8)
        fields.append(np.column_stack([centre[good],tangent,station[good],np.full(good.sum(),r)]))
        names.extend([(f.id,f.get('name') or '')]*good.sum())
    params=np.concatenate(fields)
    return params,np.array(names)


def packed(city):
    h=np.full(GRID,np.nan,dtype=np.float32)
    for k in json.loads((city/'city.json').read_text())['cells']:
        row=json.load(gzip.open(city/'tiles'/f'{k}.rc'))
        x,z=row['i']*T-X0,row['k']*T-Z0
        h[z:z+T+1,x:x+T+1]=np.frombuffer(base64.b64decode(row['h']),dtype='<i2').reshape((T+1,T+1))*.01
    return h


def measure(h,params):
    xy=params[:,:2]
    tangent=params[:,2:4]
    normal=tangent[:,::-1]*(-1,1)*params[:,5,None]
    def get(points):
        pos=points-[X0,Z0]
        u,v=np.floor(pos).astype(int).T
        x,z=(pos-np.column_stack((u,v))).T
        a=h[v,u];b=h[v,u+1];c=h[v+1,u];d=h[v+1,u+1]
        return np.where(x+z<=1,a+x*(b-a)+z*(c-a),d+(1-x)*(c-d)+(1-z)*(b-d))
    left,right,centre=get(xy-normal),get(xy+normal),get(xy)
    before,after=get(xy-2*tangent),get(xy+2*tangent)
    valid=np.min(np.stack([left,right,centre,before,after]),axis=0)>.245
    across=abs(left-right)*50/params[:,5]
    slope=abs(before-after)*25
    bend=abs(centre-(left+right)*.5)
    return dict(valid=valid,cross=across,grade=slope,bump=bend)


def summary(params,names,report,near):
    good=report['valid']&near
    x=report['cross'][good]
    h=report['grade'][good]
    b=report['bump'][good]
    worst={}
    for i in np.flatnonzero(good)[np.argsort(x)[::-1]]:
        k,label=names[i]
        if k not in worst:
            worst[str(k)]=dict(street=str(label),xz=[float(round(n,1)) for n in params[i,:2]],
                            centreMetres=float(params[i,4]),crossfall=round(float(report['cross'][i]),2))
        if len(worst)>=40:
            break
    return dict(samples=int(good.sum()),over8=int(sum(x>8)),over15=int(sum(x>15)),
                over12Along=int(sum(h>12)),over20cmBump=int(sum(b>.20)),
                p95=round(float(np.percentile(x,95)),2),p99=round(float(np.percentile(x,99)),2),
                worst=worst)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city',nargs='?',type=Path,default=OUT)
    parser.add_argument('--out',type=Path)
    args=parser.parse_args()
    ways,_=osm()
    params,names=sample(ways)
    paths=json.load(gzip.open(args.city/'paths.rc'))
    route=sh.LineString(np.array(paths['routes']['12-0']['points'])[:,[0,2]])
    close=route.simplify(.35).buffer(110)
    sh.prepare(close)
    x,z=params[:,:2].T
    masks=dict(region=np.ones(len(x),bool),corridor=sh.contains_xy(close,x,z),
               hakaniemi=(x>=246)&(x<975)&(z<-768)&(z>-1010))
    metrics=measure(packed(args.city),params)
    rows={key:summary(params,names,metrics,mask) for key,mask in masks.items()}
    for key,row in rows.items():
        print(key,{k:v for k,v in row.items() if k!='worst'},next(iter(row['worst'].values())))
    if args.out:
        args.out.write_text(json.dumps(rows,ensure_ascii=False,indent=2))


if __name__=='__main__':
    main()
