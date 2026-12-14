"""Review matching public-client views against a local directory of changed tiles."""
import argparse
import base64
import gzip
import json
from pathlib import Path

import numpy as np

from browser import ROOT, OUT, chromium, hardware, serve
from haakon import TAKE

CELLS = ('29_-5','30_-5','29_-3','28_-3','28_-4','-7_4','-3_-2','24_-1','27_-4')
VIEWS = {
    'lawn':('12-0',7519,[5757,-909,5756,-918]),
    'garden':('12-0',7174,[5707,-562,5698,-557]),
    'scrub':('9-0',2031,[-1245,790,-1235,787]),
    'out':('12-0',7519,'cab'),
    'back':('12-1',190,'cab'),
}


def compare(folder):
    total = 0
    for key in CELLS:
        path = folder/f'{key}.rc'
        old = json.load(gzip.open(ROOT/'web/city/tiles'/path.name))
        new = json.load(gzip.open(path))
        for field in ('h','blocked','rails','paths','roads','buildings','factor'):
            assert old[field]==new[field],(path,field)
        assert [p for p in old['plants'] if len(p)>6]==[p for p in new['plants'] if len(p)>6],path
        def ground(tile):
            n = 192*tile['factor']+2
            return np.frombuffer(base64.b64decode(tile['ground']),np.uint8).reshape(n,n)[1:-1,1:-1]
        a,b = ground(old),ground(new)
        changed = a!=b
        assert not a[changed].any() and np.isin(b[changed],[1,2,3,14]).all(),path
        area = np.bincount(b[changed],minlength=15)/old['factor']**2
        total += area.sum()
        print(path.stem,'new grass, wood, scrub, flower m²',area[[1,2,3,14]].round(1))
    assert total>0,'No recovered ground in review cells'


def review(folder,out):
    out.mkdir(parents=True,exist_ok=True)
    with serve(ROOT/'web') as url, chromium() as client:
        for edition in ('before','after'):
            page = client.new_page(viewport=dict(width=960,height=600))
            errors = []
            page.on('pageerror',lambda e: errors.append(str(e)))
            if edition=='after':
                served = set()
                def replace(route):
                    name = route.request.url.split('/')[-1]
                    served.add(name)
                    route.fulfill(path=folder/name)
                for key in CELLS:
                    page.route('**/tiles/'+key+'.rc',replace)
            page.goto(url+'/?qa')
            page.wait_for_function('window.__ratikkaSmoke',timeout=80000)
            assert page.evaluate('window.__ratikkaSmoke').startswith('PASS'),errors
            print(hardware(page),flush=True)
            for name,shot in VIEWS.items():
                for quality in (0,2):
                    for fps in ((15,60) if name in ('out','back') else (15,)):
                        take = TAKE.replace('1/15',f'1/{fps}').replace('i<8',f'i<{8*fps//15}')
                        data = page.evaluate(take,[*shot,quality])
                        target = out/f'{name}-{quality}-{fps}-{edition}.png'
                        target.write_bytes(base64.b64decode(data.pop('pixels')))
                        print(target.name,data,flush=True)
            assert not errors,errors[:5]
            if edition=='after':
                assert {'29_-5.rc','30_-5.rc','29_-3.rc','-7_4.rc'} <= served,served
            page.close()


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('tiles',type=Path)
    parser.add_argument('--out',type=Path,default=OUT/'landcover')
    args = parser.parse_args()
    compare(args.tiles)
    review(args.tiles,args.out)
