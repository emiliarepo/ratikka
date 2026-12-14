"""Compare tiny camera moves and opaque depth ties during a reversible Metal pass."""
from browser import ROOT, OUT, chromium, serve, hardware
from stage import INIT, PAGE, CAMERAS
import numpy as np
from PIL import Image
import base64
import gzip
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
  const {decorate}=await import('./view/decoration.js')
  const {file}=await import('./core/files.js')
  const {city,display,eye,scene}=r
  const kit=decorate(city,await file('fronts.json'))
  window.hook=ctx=>kit.update(ctx)
  eye.near=.065
  window.draw=([x,strict])=>{
    city.buildings.plaster.depthFunc=strict?r.T.LessDepth:r.T.LessEqualDepth
    const origin=eye.position.clone()
    eye.translateX(x)
    display.render(scene,eye)
    eye.position.copy(origin)
    return display.domElement.toDataURL().split(',')[1]
  }
}"""


def audit():
    """Count excess area once per extra layer, including opposite windings."""
    sys.path.insert(0,str(ROOT))
    import shapely as sh
    from compiler.facades import conflicts, redundant, REPLACED
    from compiler.geo import T
    arrays=[]
    for path in sorted((ROOT/'web/city/tiles').glob('*.rc')):
        with gzip.open(path) as f:
            tile=json.load(f)
        origin=np.array([T*tile['i']+T//2,0,T*tile['k']+T//2])*100
        for b in tile['buildings']:
            if not b.get('landmark') and b['id'] not in REPLACED:
                arrays.append(np.frombuffer(base64.b64decode(b['tri']),'<i4' if b.get('wide') else '<i2').reshape(-1,3,3)+origin)
    tri=np.concatenate(arrays)
    collapsed=~np.any(np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]),axis=1)
    print('faces',len(tri),'collapsed',collapsed.sum(),'duplicates',redundant(tri[~collapsed]).sum())
    area=np.zeros(3)
    for axis,plane,_,_,polys in conflicts(tri):
        excess=sh.area(polys).sum()-sh.union_all(polys).area
        area[axis]+=excess*np.linalg.norm(plane[:3])/plane[axis]*.0001
    print('excess m² by dominant normal',area,'total',area.sum())


def main():
    out = OUT/'facades'
    out.mkdir(exist_ok=True, parents=True)
    with serve(ROOT/'web') as url, chromium() as browser:
        p = browser.new_page(viewport={'width':960,'height':600})
        errors = []
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.on('console', lambda m: errors.append(m.text) if m.type=='error' else None)
        p.route(url+'/kit',lambda r:r.fulfill(body=PAGE,content_type='text/html'))
        p.goto(url+'/kit')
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
                      display.render(scene,eye)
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
