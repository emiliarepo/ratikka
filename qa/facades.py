"""Compare tiny camera moves and opaque depth ties during a reversible Metal pass."""
from browser import ROOT, OUT, chromium, serve, hardware
from graphics import kit
from stage import INIT, CAMERAS
import numpy as np
from PIL import Image
import base64
import io
import json
import sys

VIEWS = {
    'redi': ([1813,48,-1784],[1797,25,-1836],44),
    'casino': ([-63,6,-222],[-33,12,-220],55),
    'viher': ([427,8,-928],[428,15,-964],48),
    'nihti': CAMERAS['nihti'][:3],
    'zoo': CAMERAS['zoo'][:3],
    'station': ([545,184,-141],[-214,24,-212],15),
    'kaisa': CAMERAS['street'][:3],
}
SETUP = """async()=>{
  const {decorate}=await import('./town/buildings/decoration.js')
  const {file}=await import('./town/ground/files.js')
  const {city,display,eye,scene}=r
  const kit=decorate(city,await file('fronts.json'))
  // A recording would keep the depth test that it was made with.
  if(display.recorder)display.recorder.on=false
  window.hook=ctx=>kit.update(ctx)
  window.draw=([x,strict])=>{
    city.layers.buildings.traverse(o=>{
      for(const m of [o.material??[]].flat())if(!m.transparent)m.depthFunc=strict?r.T.LessDepth:r.T.LessEqualDepth
    })
    const origin=eye.position.clone()
    eye.translateX(x)
    graphics.draw(display,scene,eye)
    eye.position.copy(origin)
    return display.domElement.toDataURL().split(',')[1]
  }
}"""


def audit():
    sys.path.insert(0,str(ROOT))
    from qa.mesh_audit import packed
    report=packed(ROOT/'web/city')
    print(json.dumps(report,sort_keys=True,allow_nan=False))
    if not report['valid']:
        raise SystemExit(1)


def main():
    out = OUT/'facades'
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
        for name in sys.argv[1:] or VIEWS:
            if name=='station':
                p.evaluate('()=>r.city.loadMonuments()')
            p.evaluate('args=>capture(args)',[*VIEWS[name],16,'summer','clear'])
            if errors:
                raise RuntimeError(errors[0])
            # A one-second, four-metre traverse in each direction. Render at
            # fixed sample intervals without relying on the host frame clock.
            if name in ('redi','casino','nihti'):
                p.evaluate("""()=>{
                  const {eye,display,scene}=r
                  const start=eye.position.clone()
                  for(const hz of [15,60])for(const direction of [1,-1]){
                    for(let i=0;i<=hz;i++){
                      eye.position.copy(start)
                      eye.translateX(direction*(4*i/hz-2))
                      graphics.draw(display,scene,eye)
                    }
                  }
                  eye.position.copy(start)
                }""")
            deltas=[]
            ties=[]
            for i,x in enumerate([-2,-1,0,1,2,1,0,-1,-2]):
                def render(offset,strict=False):
                    data=base64.b64decode(p.evaluate('x=>draw(x)',[offset,strict]))
                    return Image.open(io.BytesIO(data)).convert('RGB')
                a=render(x)
                b=render(x+.0001)
                c=render(x,True)
                tie=np.max(abs(np.asarray(a,dtype=int)-np.asarray(c,dtype=int)),axis=2)
                ties.append(int((tie>32).sum()))
                a.save(out/f'{name}-{i}.png')
                diff=np.max(abs(np.asarray(a,dtype=int)-np.asarray(b,dtype=int)),axis=2)
                deltas.append(int((diff>32).sum()))
                if i==2:
                    Image.fromarray(np.minimum(255,diff*3).astype('uint8')).save(out/f'{name}-delta.png')
            print(name,'jitter',deltas,'ties',ties,flush=True)
        if errors:
            raise RuntimeError(errors[0])


if __name__=='__main__':
    audit() if '--audit' in sys.argv else main()
