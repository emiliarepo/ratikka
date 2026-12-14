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
    """Compare rendered coverage on the original integer planes, including raw LOD mirrors."""
    sys.path.insert(0,str(ROOT))
    import shapely as sh
    from compiler.facades import conflicts, redundant, RENDER_EXCLUDED, shells
    tiles={}
    for path in sorted((ROOT/'web/city/tiles').glob('*.rc')):
        with gzip.open(path) as f:
            tile=json.load(f)
        tiles[tile['i'],tile['k']]=tile['buildings']
    records,origins,arrays=shells(tiles,RENDER_EXCLUDED)
    with gzip.open(ROOT/'web/city/horizon.rc') as f:
        sky=json.load(f)['skyline']
    raw={r[4]:r for rows in sky.values() for r in rows if r[8]}
    patches={}
    offset=mirrors=changed=0
    for b,origin,src in zip(records,origins,arrays):
        r=raw.get(b['id'])
        if r:
            assert r[8]==b['tri'] and (r[11] if len(r)>11 else None)==b.get('cuts'),b['id']
        if 'cuts' in b:
            changed+=1
            mirrors+=int(bool(r))
        for index,*coords in b.get('cuts',[]):
            assert 0<=index<len(src) and offset+index not in patches
            patches[offset+index]=np.array(coords).reshape(-1,3,3)+origin
        offset+=len(src)
    tri=np.concatenate(arrays)
    collapsed=~np.any(np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]),axis=1)
    print('source faces',len(tri),'collapsed',collapsed.sum(),'duplicates',redundant(tri[~collapsed]).sum())
    print('patched buildings',changed,'raw mirrors',mirrors,'patched faces',len(patches),
          'effective faces',len(tri)+sum(len(v)-1 for v in patches.values()))
    # Report the separate precision limit of world-space Float32 attributes.
    # Measure before GPU rasterisation, retaining the source winding as truth.
    if patches:
        pieces=np.concatenate(list(patches.values()))*.01
        gpu=pieces.astype('float32').astype('float64')
        def normals(a):
            return np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0])
        n=normals(pieces)
        facing=(n*normals(gpu)).sum(axis=1)
        print('Float32 cut fragments collapsed',int((facing==0).sum()),
              'requiring winding correction',int((facing<0).sum()),
              'collapsed input m²',np.linalg.norm(n[facing==0],axis=1).sum()*.5)
    area=np.zeros((5,3))
    distant=np.repeat([b["id"] in raw for b in records],list(map(len,arrays)))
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
            assert np.all(error<1e-6),i
            assert np.all(np.cross(faces[:,1]-faces[:,0],faces[:,2]-faces[:,0])[:,axis]*s>0),i
            parts=sh.polygons(faces[:,:,axes])
            assert sh.union_all(parts).difference(p).area<1e-5,i
            effective.extend(parts)
            if distant[i]:skyline.extend(parts)
        before=sh.union_all(polys)
        after=sh.union_all(effective)
        far=sh.union_all(skyline)
        scale=np.linalg.norm(plane[:3])/plane[axis]*.0001
        area[:,axis]+=np.array([sh.area(polys).sum()-before.area,
                                abs(sh.area(effective).sum()-after.area),
                                before.symmetric_difference(after).area,
                                abs(sh.area(skyline).sum()-far.area),
                                sh.union_all(polys[distant[ids]]).symmetric_difference(far).area])*scale
    assert not patches,'Cuts outside conflict groups'
    for label,row in zip(('source excess','render excess','changed coverage','skyline excess','skyline changed coverage'),area):
        print(label,'m² by dominant normal',row,'total',row.sum())
    if changed:
        assert area[1:].sum()<1e-6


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
