"""Use the live rail layer for matching island views and approaches."""
from base64 import b64decode
import gzip
import json
from pathlib import Path

from routebook import ROOT, TAKE, chromium, hardware, serve
from browser import OUT


def main():
    patches = ROOT/'.local/rail-verges'
    active = set(json.loads((patches/'active.json').read_text()))
    assert '12_-4.rc' in active, 'Run python -m qa.rail_verges on the central city'
    with serve(ROOT/'web') as url, chromium() as client:
        for phase in ('before', 'after'):
            page = client.new_page(viewport=dict(width=1440,height=1080))
            out = OUT/'rail-verges'/phase
            out.mkdir(parents=True,exist_ok=True)

            def replay(route):
                name = Path(route.request.url.split('?')[0]).name
                if name not in active:
                    return route.continue_()
                source = patches if phase=='after' else ROOT/'web/city/tiles'
                tile = json.loads(gzip.decompress((source/name).read_bytes()))
                tile.pop('edges',None)
                route.fulfill(body=gzip.compress(json.dumps(tile).encode()),
                              content_type='application/octet-stream')

            page.route('**/tiles/*.rc*',replay)
            page.goto(url+'/?qa')
            page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")',timeout=80000)
            print(phase,hardware(page)['renderer'],flush=True)
            shots = {}
            for key in ('12-0','12-1'):
                s = page.evaluate("""key=>{
                  const r=ratikka.stage.routes[key]
                  let best=Infinity,at=-1
                  for(let i=0;i<r.length;i+=1){
                    const p=r.pose(i),d=Math.hypot(p.x-2442,p.z+713)
                    if(d<best){best=d;at=i}
                  }
                  return at
                }""",key)
                shots[key+'-cab']=(key,s-38,71,'cab',None)
                shots[key+'-approach']=(key,s-3,60,'exterior',None)
            for name,x,z,h,fov in [('island',2240,-440,445,94),('eastern',2462,-716,95,85),
                                   ('verge',2442,-713,33,67)]:
                fixed=dict(eye=dict(x=x,y=h,z=z),aim=dict(x=x,y=0,z=z-.001))
                shots[name]=('12-0',shots['12-0-cab'][1]+38,fov,None,fixed)
            for name,(key,s,fov,view,fixed) in shots.items():
                for hz in (15,60):
                    data=page.evaluate(TAKE,[[key,s,0,0,0,0,0,fov,13],'clear','summer',view,2,hz,fixed])
                    (out/f'{name}-{hz}.png').write_bytes(b64decode(data.pop('pixels')))
                    print(phase,name,hz,s,data,flush=True)
            page.close()


if __name__=='__main__':
    main()
