"""Look straight down on every ring station and Metro street entrance for holes.

    .venv/bin/python -m qa.ground_holes STAGE [names] [--web WEB] [--out DIR] [--rail | --metro]

STAGE holds a prepared city and is only read. The sea, sky and trees are
hidden, so anything the city fails to cover stays magenta. Each place prints
its uncovered area. Any place over the limit fails the run and saves a picture.
"""
import argparse
import base64
import json
from pathlib import Path
from time import monotonic

from .immersion import open_game
from .regional_selector import ROOT, chromium, pinned_city
from .ring_views import SETUP

PLACES = """([rail,metro])=>{
  const s=player.stage,out=[],seen=new Set()
  if(rail)for(const key of ['I-0','P-0']){
    const r=s.routes[key]
    if(!r)continue
    for(const stop of r.stops)for(const d of [-105,0,105]){
      const p=r.pose(stop.s+d),id=stop.name+d
      if(seen.has(id))continue
      seen.add(id)
      out.push({name:stop.name,x:p.x,y:p.y+.55,z:p.z,half:62})
    }
  }
  if(metro)for(const door of s.streetAccess?.doors??[]){
    const [x,y,z]=door.threshold.point
    out.push({name:'Metro '+(door.roomName??door.station)+' '+(door.label??''),x,y,z,half:45})
  }
  return out
}"""

DOWN = """async p=>{
  const T=await import('three'),s=player.stage,c=s.city,r=s.gl?.setRenderTarget?s.gl:s.display.renderer??s.display,n=900
  await c.prepare({x:p.x,z:p.z,tx:0,tz:1},()=>{},true)
  const y=c.ground.surface(p.x,p.z,p.y).y
  player.game.startOnFoot(13*3600,{x:p.x,y,z:p.z,bearing:0,pitch:0})
  player.title=false
  s.frame(1/60);s.frame(1/60)
  const hide=['Taivas','Itämeri','Aurinko','trees','Street life','Vesiliikenne','Sade'],was=[]
  for(const o of s.scene.children)if(hide.includes(o.name)){was.push([o,o.visible]);o.visible=false}
  const camera=new T.OrthographicCamera(-p.half,p.half,p.half,-p.half,1,400)
  camera.position.set(p.x,y+250,p.z);camera.up.set(0,0,-1);camera.lookAt(p.x,y,p.z);camera.updateMatrixWorld(true)
  const target=new T.WebGLRenderTarget(n,n),fog=s.scene.fog,background=s.scene.background,tone=r.toneMapping
  s.scene.fog=null;s.scene.background=new T.Color(1,0,1);r.toneMapping=T.NoToneMapping
  const auto=r.autoClear;r.autoClear=true
  r.setRenderTarget(target);r.render(s.scene,camera)
  const px=new Uint8Array(n*n*4);r.readRenderTargetPixels(target,0,0,n,n,px)
  r.setRenderTarget(null);r.autoClear=auto;s.scene.fog=fog;s.scene.background=background;r.toneMapping=tone;target.dispose()
  for(const [o,v] of was)o.visible=v
  let holes=0,sum=[0,0]
  for(let i=0;i<n*n;i++){
    if(px[4*i]<250||px[4*i+1]>4||px[4*i+2]<250)continue
    const x=p.x+((i%n+.5)/n*2-1)*p.half,z=p.z-((Math.floor(i/n)+.5)/n*2-1)*p.half
    const tile=c.active.get(Math.floor(x/192)+'_'+Math.floor(z/192))?.tile
    // Open water has no drawn bed, and ground beyond the loaded tiles is not ours to judge.
    if(!tile||tile.h[Math.floor(z-tile.z)*193+Math.floor(x-tile.x)]<=60){px[4*i]=px[4*i+2]=90;continue}
    holes++;sum[0]+=x;sum[1]+=z
  }
  const area=holes*(2*p.half/n)**2,result={area:+area.toFixed(2),at:holes?sum.map(v=>+(v/holes).toFixed(1)):null}
  if(area>p.limit){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=n
    const image=new ImageData(n,n)
    for(let k=0;k<n;k++)image.data.set(px.subarray(4*n*(n-1-k),4*n*(n-k)),4*n*k)
    for(let i=3;i<image.data.length;i+=4)image.data[i]=255
    canvas.getContext('2d').putImageData(image,0,0)
    result.pixels=canvas.toDataURL('image/jpeg',.85).split(',')[1]
  }
  return result
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('names', nargs='*', help='Keep places whose name contains one of these')
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--out', type=Path, default=ROOT/'.local/ground-holes')
    parser.add_argument('--limit', type=float, default=.3, help='Square metres a place may leave open')
    only = parser.add_mutually_exclusive_group()
    only.add_argument('--rail', action='store_true')
    only.add_argument('--metro', action='store_true')
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    errors, bad = [], []
    with pinned_city(args.stage.resolve(), args.web.resolve()) as url, chromium() as browser:
        page = open_game(browser, url, errors, 960)
        page.evaluate(SETUP, 1)
        places = page.evaluate(PLACES, [not args.metro, not args.rail])
        places = [p for p in places if not args.names or any(n.lower() in p['name'].lower() for n in args.names)]
        assert places, 'No place to look at'
        began = monotonic()
        for i, place in enumerate(places):
            found = page.evaluate(DOWN, {**place, 'limit': args.limit})
            if 'pixels' in found:
                name = f"{place['name']}-{i}.jpg".replace('/', ' ').replace(' ', '-')
                (args.out/name).write_bytes(base64.b64decode(found.pop('pixels')))
                bad.append(place['name'])
            print(place['name'], round(place['x']), round(place['z']), json.dumps(found), flush=True)
        print(len(places), 'places', f'{monotonic()-began:.0f} s')
    assert not errors, errors[:5]
    assert not bad, f'Holes at {sorted(set(bad))}'


if __name__ == '__main__':
    main()
