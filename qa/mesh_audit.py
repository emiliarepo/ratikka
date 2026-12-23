"""Check coverage, orientation and single ownership of visible stock shells."""
import argparse
from base64 import b64decode
import gzip
import json
from pathlib import Path

import numpy as np
import shapely as sh

from compiler.facades import conflicts, redundant, RENDER_EXCLUDED, shells
from qa import metro_hertsi_portals as hertsi


# The two walk-only entrances produced by hertsi.delta on the surveyed shell.
DOORWAY_SHA = '22ebc8bb15c9397fc9abbdb97bceec169580c54ec1e9acb7ef72825fbecaa30a'


def packed(city):
    tiles = {}
    manifest = json.loads((city/'city.json').read_text())
    for key in sorted(manifest['cells']):
        with gzip.open(city/f'tiles/{key}.rc') as source:
            tile = json.load(source)
        if f"{tile['i']}_{tile['k']}" != key:
            raise ValueError(f'Tile identity mismatch in {key}')
        tiles[tile['i'],tile['k']] = tile['buildings']
    with gzip.open(city/'horizon.rc') as source:
        sky = json.load(source)['skyline']
    return dict(tiles=len(tiles), **measure(tiles,sky))


def measure(tiles,sky):
    records,origins,arrays=shells(tiles,RENDER_EXCLUDED)
    raw={r[4]:r for rows in sky.values() for r in rows if r[8]}
    patches={}
    doorways=set()
    offset=mirrors=changed=0
    for b,origin,src in zip(records,origins,arrays):
        r=raw.get(b['id'])
        cuts=b.get('cuts')
        if b['id']==hertsi.SHELL and cuts and not b.get('wide') and (
                hertsi.sha(b64decode(b['tri']))==hertsi.SHELL_SHA and
                hertsi.sha(json.dumps(cuts,separators=(',',':')).encode())==DOORWAY_SHA):
            key=tuple(map(int,hertsi.TILE.split('_')))
            if not r or r not in sky.get(hertsi.TILE,[]) or b not in tiles.get(key,[]):
                raise ValueError('Missing Herttoniemi doorway owner')
            doorways.update(offset+row[0] for row in cuts)
            cuts=None
        # A house from the finest model has a simple shape of its own on the skyline, without cuts.
        if r and b.get('refined') and len(r)==11:
            del raw[b['id']]
            r=None
        # Its underground base is added to the tile alone.
        if r and (not b['tri'].startswith(r[8]) or bool(len(r)>10 and r[10])!=bool(b.get('wide'))
                  or (r[11] if len(r)>11 else None)!=cuts):
            raise ValueError(f"Different skyline mesh for {b['id']}")
        if 'cuts' in b:
            changed+=1
            mirrors+=int(bool(r and cuts is not None))
        for index,*coords in b.get('cuts',[]):
            if (type(index) is not int or not 0<=index<len(src) or offset+index in patches
                    or len(coords)%9 or not np.isfinite(coords).all()):
                raise ValueError(f"Invalid visual cut in {b['id']}")
            patches[offset+index]=np.array(coords).reshape(-1,3,3)+origin
        offset+=len(src)
    tri=np.concatenate(arrays)
    collapsed=~np.any(np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]),axis=1)
    report = dict(sourceFaces=len(tri), collapsedFaces=int(collapsed.sum()),
                  duplicateFaces=int(redundant(tri[~collapsed]).sum()),
                  patchedBuildings=changed, skylineMirrors=mirrors,
                  doorwayFaces=len(doorways), patchedFaces=len(patches),
                  effectiveFaces=len(tri)+sum(len(v)-1 for v in patches.values()),
                  float32Collapsed=0, float32Corrected=0, float32CollapsedAreaM2=0.)
    if patches:
        pieces=np.concatenate(list(patches.values()))*.01
        gpu=pieces.astype('float32').astype('float64')
        def normals(a):
            return np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0])
        n=normals(pieces)
        facing=(n*normals(gpu)).sum(axis=1)
        report.update(float32Collapsed=int((facing==0).sum()),
                      float32Corrected=int((facing<0).sum()),
                      float32CollapsedAreaM2=float(np.linalg.norm(n[facing==0],axis=1).sum()*.5))
    area=np.zeros((5,3))
    lengths=list(map(len,arrays))
    distant=np.repeat([b["id"] in raw for b in records],lengths)
    # A wall shared with a house from the finest model has no exact partner on the skyline.
    refined=np.repeat([bool(b.get('refined')) for b in records],lengths)
    for axis,plane,ids,signs,polys in conflicts(tri):
        axes=[(axis+1)%3,(axis+2)%3]
        effective=[]
        skyline=[]
        for i,s,p in zip(ids,signs,polys):
            if i not in patches:
                effective.append(p)
                if distant[i]:skyline.append(p)
                continue
            faces=patches.pop(i)
            error=abs(faces@plane[:3]-plane[3])/plane[axis]
            if not np.all(error<1e-6):
                raise ValueError(f'Off-plane cut on face {i}')
            if not np.all(np.cross(faces[:,1]-faces[:,0],faces[:,2]-faces[:,0])[:,axis]*s>0):
                raise ValueError(f'Reversed visual face {i}')
            parts=sh.polygons(faces[:,:,axes])
            if sh.union_all(parts).difference(p).area>=1e-5:
                raise ValueError(f'Visual face {i} extends beyond its parent')
            effective.extend(parts)
            if distant[i]:skyline.extend(parts)
        before=sh.union_all(polys)
        after=sh.union_all(effective)
        mirrored=distant[ids]
        if refined[ids].any():
            skyline,mirrored=[],np.zeros(len(ids),bool)
        far=sh.union_all(skyline)
        scale=np.linalg.norm(plane[:3])/plane[axis]*.0001
        area[:,axis]+=np.array([sh.area(polys).sum()-before.area,
                                abs(sh.area(effective).sum()-after.area),
                                before.symmetric_difference(after).area,
                                abs(sh.area(skyline).sum()-far.area),
                                sh.union_all(polys[mirrored]).symmetric_difference(far).area])*scale
    # Doorways remove wall area intentionally and must lie outside shared planes.
    if patches.keys()!=doorways:
        raise ValueError('Cuts outside conflict groups')
    labels = ('sourceExcessM2','renderExcessM2','coverageChangeM2','skylineExcessM2','skylineCoverageChangeM2')
    report.update({name:float(row.sum()) for name,row in zip(labels,area)})
    report['valid'] = bool(area[1:].sum()<1e-6 and not collapsed.any())
    return report


if __name__ == '__main__':
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('city',type=Path,nargs='?',default=Path('web/city'))
    report = packed(args.parse_args().city)
    print(json.dumps(report,sort_keys=True,allow_nan=False))
    raise SystemExit(0 if report['valid'] else 1)
