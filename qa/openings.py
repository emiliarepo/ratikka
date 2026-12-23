"""Render matched facade traverses at fixed simulation intervals."""
import base64
import sys

import numpy as np
from PIL import Image

from browser import ROOT, OUT, chromium, serve, hardware
from graphics import alike, kit
from stage import INIT
from facades import SETUP

VIEWS = {
    'mikonkatu': ([-55,6,-167],[-24,19,-143],56),
    'office': ([85,9,-221],[45,21,-273],50),
    'old': ([202,11,-411],[165,18,-360],54),
    'nihti': ([1564,8,-959],[1464,17,-972],47),
    'hopealaakso': ([4143,10,137],[4318,24,70],45),
    '12-0-old': ([199.27,8,-411.82],[210.15,11,-430.94],56),
    '12-1-old': ([179.19,7.7,-382.17],[168.35,11,-363.03],56),
    '12-0-east': ([5195.45,20.53,-527.26],[5216.92,24,-532.07],58),
    '12-1-east': ([5202.03,20.68,-533.35],[5180.56,24,-528.59],58),
    '13-sompasaari': ([1824.08,5.6,-1225.72],[1828.86,12,-1247.19],56),
    'hakaniemi': ([427,8,-928],[428,15,-964],48),
    'eteläranta': ([394,17,508],[356,16,509],56),
    'eteläranta-in': ([370,6,522],[356,16,509],56),
    'eteläranta-out': ([365,5,483],[356,16,509],56),
    'stair': ([392,5,639],[363,16,594],56),
    'upper': ([-75,33,-178],[-26,26,-146],56),
    'setback': ([-359,44,480],[-306,32,494],56),
    'bulevardi': ([-356,14,521],[-309,24,508],56),
    'tehtaankatu': ([41,12,1292],[90,24,1270],56),
}

def run_audit(keys):
    from subprocess import PIPE, Popen
    with Popen(['node','qa/openings.mjs',*keys],cwd=ROOT,stdout=PIPE) as process:
        yield from process.stdout
        if process.wait():
            raise RuntimeError('Building mesh extraction failed')


def audit(keys):
    import json
    from collections import Counter
    import shapely as sh
    if keys==['all']:
        keys=sorted(json.loads((ROOT/'web/city/city.json').read_text())['cells'])
    elif keys==['routes']:
        import gzip
        city=ROOT/'web/city'
        with gzip.open(city/'paths.rc') as f:
            routes=json.load(f)['routes']
        crossed={f'{int(x//192)}_{int(z//192)}' for k in ['12-0','12-1','13-0','13-1']
                 for x,_,z in routes[k]['points']}
        keys=sorted(crossed.intersection(json.loads((city/'city.json').read_text())['cells']))
        print('packed',len(keys),'outside manifest',sorted(crossed.difference(keys)))
    totals = Counter()
    for line in run_audit(keys):
        row=json.loads(line)
        count=Counter(tiles=1,vertices=row['vertices'],bytes=row['bytes'],cut=0)
        for p in row['planes']:
            wall=sh.union_all(sh.polygons(p['tri']),grid_size=.00001).buffer(.00002)
            sh.prepare(wall)
            for i in range(p['w']):
                for j in range(p['l']):
                    k=4*(i*p['l']+j)
                    width,sill,head,_=p['cells'][k:k+4]
                    core=sh.box(i+.27,j+.25,i+.73,j+.74)
                    if wall.covers(core):
                        count['whole']+=1
                        if width:
                            count['kept']+=1
                    elif wall.intersects(core):
                        count['partial']+=1
                    if not width:
                        continue
                    count['admitted']+=1
                    pane=sh.box(i+.5-width/255-.025,j+sill/255,i+.5+width/255+.025,j+head/255+.025)
                    if not wall.covers(pane):
                        count['cut']+=1
        print(row['key'],dict(count))
        totals.update(count)
    print('total',dict(totals))
    assert totals['admitted'] and not totals['cut']


if __name__ == '__main__' and sys.argv[1]=='audit':
    audit(sys.argv[2:])
elif __name__ == '__main__':
    out = OUT/'openings'/sys.argv[1]
    out.mkdir(exist_ok=True, parents=True)
    with serve(ROOT/'web') as url, chromium() as browser:
        p = browser.new_page(viewport={'width':960,'height':600})
        errors = []
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.on('console', lambda m: errors.append(m.text) if m.type=='error' else None)
        kit(p, url)
        print(hardware(p),flush=True)
        p.evaluate(INIT)
        p.evaluate(SETUP)
        for name, camera in VIEWS.items():
            p.evaluate('args=>capture(args)',[*camera,16,'summer','clear'])
            for direction in (1,-1):
                for hz in (15,60):
                    data=p.evaluate("""([direction,hz])=>{
                      const {eye,display,scene}=r
                      const start=eye.position.clone()
                      for(let i=0;i<=hz/3;i++){
                        eye.position.copy(start)
                        eye.translateZ(-direction*(9*i/hz-1.5))
                        graphics.draw(display,scene,eye)
                      }
                      eye.position.copy(start)
                      return display.domElement.toDataURL().split(',')[1]
                    }""",[direction,hz])
                    (out/f'{name}-{direction}-{hz}.png').write_bytes(base64.b64decode(data))
                    if hz==60 and not alike(*(np.asarray(Image.open(out/f'{name}-{direction}-{rate}.png').convert('RGB')) for rate in (15,60))):
                        raise RuntimeError(f'{name} cadence mismatch')
                    if errors:
                        raise RuntimeError(errors[0])
            print(name,flush=True)
