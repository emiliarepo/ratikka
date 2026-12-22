"""Line 15 combined production replay. Run with python qa/jokeri_gallery.py."""
import base64
import gzip
import json
import math
import subprocess

import numpy as np

from PIL import Image, ImageDraw
from browser import ROOT, OUT, chromium, serve

CAST = 'regatta studio reeds cello harvest yarn podium dragon heifer'.split()
SITES = {
    'maunula': ('-4_-36', [-675, -6865], [-662, -6876]),
    'korona': ('19_-34', [3688, -6399], [3663, -6381]),
    'sello': ('-39_-29', [-7326, -5402], [-7346, -5484]),
    'vare': ('-36_-10', [-6640, -1657], [-6627, -1668]),
}
OUTER = {
    'westEnd': (None, [-8064,-5376], [-8060,-5376]),
    'northEnd': (None, [-768,-7488], [-768,-7484]),
    'eastEnd': (None, [7488,-4224], [7484,-4224]),
    'west': (None, [-8064,-5376], [-7950,-5376]),
    'north': (None, [-768,-7488], [-768,-7380]),
    'east': (None, [7488,-4224], [7370,-4224]),
}
TAKE = """async ([name,site,key,view,hz])=>{
  const {stage:s,game:g,settings}=ratikka
  const side=key==='15-0'?1:-1
  let hour=12,point,target
  settings.season='summer'
  if(site){
    const [, [x,z], [px,pz]]=site
    point={x:px,z:pz}
    target={x,z}
  }else{
    const {street,onStage}=await import('/life/encounters/street.js')
    const scene=street.find(a=>a.cast[0][0]===name)
    const d=s.paths.platforms.find(k=>k.code===scene.code)
    settings.season=scene.season??'summer'
    while(!onStage(d.code,key,hour)&&hour<21.5)hour+=.5
    if(!onStage(d.code,key,hour))throw Error('Quiet arrival '+name)
    const route=s.routes[d.track],at=d.s+scene.along
    point=route.pose(at+side*3.1,d.side*2.1)
    target=route.pose(at,d.side*(1.35+Math.min(3.18,d.width-.55)))
    target.y+=1.46
  }
  const time=hour*3600+2.25
  if(view==='walk'){
    point.bearing=Math.atan2(target.x-point.x,point.z-target.z)
    point.pitch=site ? .08 : 0
    await s.prepare({mode:'walk',key,point,time})
  }else{
    const r=s.routes[key]
    let best=Infinity,at=0
    for(let i=0;i<r.length;i++){
      const p=r.pose(i),d=Math.hypot(p.x-target.x,p.z-target.z)
      if(d<best){best=d;at=i}
    }
    await s.prepare({mode:'drive',key,s:Math.max(0,at-(view==='cab'?31:13)),time,
      view,seat:side>0?11:8,stock:'x54'})
    if(g.view!==view||g.stock!=='x54')throw Error('Wrong tram view')
    Object.assign(g.train,{speed:3.5,holding:false})
    if(view==='saloon'){
      const {x,y,z}=s.camera.position,dx=target.x-x,dz=target.z-z
      s.lens.yaw=Math.atan2(-dx,-dz)-Math.atan2(-s.forward.x,-s.forward.z)
      s.lens.pitch=Math.atan2((target.y??y+2)-y,Math.hypot(dx,dz))-Math.asin(s.forward.y)
    }
  }
  for(let i=0;i<hz/15;i++)s.frame(1/hz,{})
  const gl=s.gl
  const read=()=>{
    const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,b=new Uint8Array(w*h*4)
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,b)
    return b
  }
  const pixels=s.display.domElement.toDataURL().split(',')[1]
  function difference(group){
    const a=read()
    group.visible=false
    s.optics.render(s.ctx,settings.quality)
    group.visible=true
    const b=read()
    s.optics.render(s.ctx,settings.quality)
    let count=0
    for(let i=0;i<a.length;i+=4)
      if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>30)count++
    return count
  }
  const landmark=difference(s.city.jokeri.group),cast=difference(s.hetki.group)
  if(gl.getError()||s.city.failed.size||g.key!==key)throw Error('Render failed')
  return {pixels,landmark,cast,eye:s.camera.position.toArray()}
}"""


def audit():
    root = ROOT/'web/city'

    def load(name):
        with gzip.open(root/f'{name}.rc') as source:
            return json.load(source)

    assert len(load('paths')['routes']) == 32
    skyline = load('horizon')['skyline']
    sites = json.loads(subprocess.check_output([
        'node', '--input-type=module', '-e',
        "import {sites} from './web/town/landmarks/jokeri/sites.js'; console.log(JSON.stringify(sites))"
    ], cwd=ROOT))
    for name, (cell, _, _) in SITES.items():
        site = sites[name]
        tile = load('tiles/'+cell)
        building, = [b for b in tile['buildings'] if b['id'] == site['id']]
        assert building['rings'] == [[site['ring']]], name
        assert all(building[k] == site[k] for k in ('base', 'top')), name
        assert any(w[0] == site['id'] for w in tile['walls']), name
        assert [k for k, rows in skyline.items() for row in rows if row[4] == site['id']] == [cell], name

    def grid(i, j):
        data = load(f'tiles/{i}_{j}')
        return np.frombuffer(base64.b64decode(data['h']), '<i2').reshape(193, 193)

    cells = [tuple(map(int, cell.split('_'))) for cell, _, _ in SITES.values()]
    cells.extend([(-42, -28), (-4, -39), (38, -22)])
    for i, j in cells:
        heights = grid(i, j)
        for dx, dz in [(1, 0), (-1, 0), (0, 1), (0, -1)]:
            if not (root/f'tiles/{i+dx}_{j+dz}.rc').exists():
                continue
            other = grid(i+dx, j+dz)
            a, b = (heights.T, other.T) if dx else (heights, other)
            if dx+dz < 0:
                a, b = b, a
            assert np.array_equal(a[-1], b[0]), (i, j, dx, dz)


def sheet(out):
    tags = [f'{name}-1-walk-2-60' for name in [*SITES, *CAST, *OUTER]]
    tags.append('dragon-0-cab-0-15')
    image = Image.new('RGB', (4*256, 5*164))
    draw = ImageDraw.Draw(image)
    for i, tag in enumerate(tags):
        x, y = i%4*256, i//4*164
        with Image.open(out/f'{tag}.png') as frame:
            image.paste(frame.resize((256, 144)), (x, y))
        draw.text((x+4, y+146), tag)
    image.save(out/'contact.jpg', quality=90)


def main():
    audit()
    out = OUT/'jokeri-gallery'
    out.mkdir(exist_ok=True, parents=True)
    records = {}
    with serve(ROOT/'web') as url, chromium() as client:
        for quality in (0, 2):
            page = client.new_page(viewport=dict(width=640, height=360), is_mobile=not quality, has_touch=not quality)
            page.goto(url+'/?qa')
            page.wait_for_function('window.__ratikkaSmoke', timeout=80000)
            assert page.evaluate('window.__ratikkaSmoke').startswith('PASS')
            page.evaluate("""q=>{
              ratikka.loading=true
              Object.assign(ratikka.settings,{quality:q,weather:'clear',
                shadows:!!q,optics:!!q,reflections:!!q})
            }""", quality)
            for name in [*SITES, *CAST, *OUTER]:
                site = SITES.get(name) or OUTER.get(name)
                for direction in (0, 1):
                    for view in (['walk'] if name in OUTER else ['walk','cab','saloon']):
                        for hz in (15, 60):
                            tag = f'{name}-{direction}-{view}-{quality}-{hz}'
                            result = page.evaluate(TAKE, [name,site,f'15-{direction}',view,hz])
                            (out/f'{tag}.png').write_bytes(base64.b64decode(result.pop('pixels')))
                            records[tag] = result
                            print(tag, result, flush=True)
            page.close()
    (out/'results.json').write_text(json.dumps(records, indent=2))
    check(out, records)


def check(out, records):
    sheet(out)
    for tag, result in records.items():
        name, _, view, _, hz = tag.split('-')
        if hz == '15':
            assert math.dist(result['eye'], records[tag[:-2]+'60']['eye']) < .05, tag
        if view == 'walk' and name not in OUTER:
            assert result['cast' if name in CAST else 'landmark'] > 0, tag


if __name__ == '__main__':
    main()
