"""The far city by itself, without a stage: every house, the ground and the lamps under the real sky.

python3 qa/turn.py quick .venv/bin/python -m qa.far_city CITY --out DIR [--houses houses.rc]
[--views high,low] [--sky dusk,noon] [--size 1600 900]

CITY is the `city` folder of a stage. A turn has 90 seconds, so ask for about four pictures at a time.
"""
import argparse
import base64
import json
from pathlib import Path

from qa.browser import ROOT, chromium, serve
from qa.graphics import kit

# Where the eye is, what it looks at, and the height of the lens in degrees.
VIEWS = {
    'high': ([-900, 1500, 3300], [100, 0, -900], 46),
    'low': ([-300, 330, 1100], [100, 0, -600], 50),
    'wide': ([2500, 2600, 5200], [-600, 0, -1500], 46),
    'suburb': ([5200, 420, -3800], [6000, 0, -5200], 50),
    'down': ([200, 900, -200], [260, 0, -700], 50),
}
SKIES = {'dusk': [19.35, 'clear', 'autumn'], 'night': [22.5, 'clear', 'autumn'], 'rain': [19.9, 'rain', 'autumn'], 'noon': [12.3, 'clear', 'winter'], 'summer': [14, 'clear', 'summer']}
FILES = ('minimap.rc', 'lamps.rc', 'horizon.rc', 'city.json')

INIT = """async ()=>{
  const {startGraphics}=await import('/render/levels.js')
  startGraphics(5)
  const T=await import('three'),{createSky}=await import('/render/weather.js'),{installFilm}=await import('/render/film.js')
  const {FarHouses,readHouses}=await import('/town/far/houses.js'),{FarLand,farSight}=await import('/town/far/ground.js'),{GAPS,paintRegion}=await import('/scene/above/region.js')
  const {readLight}=await import('/ui/map/light.js'),{createLampDots}=await import('/render/optics/lamp-dots.js'),{shoreLight}=await import('/town/far/shore.js'),{LowClouds}=await import('/scene/above/clouds.js')
  const open=async name=>new Response((await fetch('/city/'+name)).body.pipeThrough(new DecompressionStream('gzip')))
  const spent={},clock=(name,from)=>{spent[name]=Math.round(performance.now()-from)}
  let t=performance.now()
  const display=await graphics.stand(),scene=new T.Scene(),eye=new T.PerspectiveCamera(46,innerWidth/innerHeight,.3,40000)
  display.adopt?.(eye)
  installFilm(display)
  const sky=createSky(scene,display),u=sky.u,meta=await (await fetch('/city/city.json')).json()
  clock('sky',t);t=performance.now()
  const list=readHouses(await (await open('houses.rc')).arrayBuffer())
  clock('read houses',t);t=performance.now()
  const horizon=await (await open('horizon.rc')).json(),lamps=await (await open('lamps.rc')).json()
  const all=[]
  for(const [key,flat] of Object.entries(lamps.tiles)){
    const [i,k]=key.split('_').map(Number)
    let x=0,y=0
    for(let n=0;n<flat.length;n+=5){x+=flat[n+1];y+=flat[n+2];all.push([i*192+x*.2,k*192+flat[n+3]*.2,1,y*.2+7])}
  }
  clock('lamps',t);t=performance.now()
  const {ways:shapes,bounds}=await readLight(GAPS)
  clock('map read',t);t=performance.now()
  const paint=paintRegion(shapes,meta.bounds,all,8)
  let step=paint.next()
  while(!step.done)step=paint.next()
  clock('map painted',t)
  const [l,n,r,b]=meta.bounds,hills=Uint8Array.from(atob(horizon.relief),c=>c.charCodeAt(0))
  const land=new FarLand(step.value,{regional:true,hills,step:horizon.step,columns:(r-l)/8+1,rows:(b-n)/8+1,bounds:meta.bounds},u)
  scene.add(land.mesh)
  const houses=new FarHouses(u,step.value,meta.bounds)
  for(const square of list.squares)houses.add(list,square)
  scene.add(houses.group)
  clock('shapes',t);t=performance.now()
  const dots=createLampDots(all.length,u.haze)
  dots.begin()
  for(const [x,z,,y] of all)dots.add([x,y,z,20,1,1,.72,.42])
  dots.end()
  scene.add(dots.mesh)
  const {data,width}=step.value.image,shore=shoreLight(all.map(([x,z])=>[x,z]),(x,z)=>data[4*(Math.floor((z-meta.bounds[1])/8)*width+Math.floor((x-meta.bounds[0])/8))]>128,u)
  scene.add(shore.mesh)
  const clouds=new LowClouds({scene,sky},0,0)
  window.far={T,eye,display,scene,sky,houses,land,dots,spent,
    async take([from,aim,fov],[hour,weather,season]){
      eye.position.fromArray(from);eye.fov=fov;eye.updateProjectionMatrix();eye.lookAt(...aim);eye.updateMatrixWorld()
      const ahead=eye.getWorldDirection(new T.Vector3),ctx={time:80,hour,season,weather,wind:.4,night:0,over:{x:aim[0],z:aim[2],sight:SIGHT||1,shutter:2.6,iris:.8,above:1,pools:1,dim:.8,arcs:0,calm:0}}
      houses.look(eye.position,2*Math.tan(fov*Math.PI/360)/innerHeight)
      let shots=0
      for(;shots<40&&(shots<6||display.missed);shots++){
        ctx.night=sky.update(ctx,eye,ahead)
        if(!SIGHT)ctx.over.sight=farSight(u.haze.value*ctx.over.sight)
        u.awake.value.set(.95,.4)
        dots.night.value=ctx.night*.85
        clouds.show(eye,1,.02)
        shore.pixel.value=2*Math.tan(fov*Math.PI/360)/innerHeight
        display.beginFrame();display.render(scene,eye)
        await new Promise(requestAnimationFrame)
      }
      if(display.health.getError())throw Error('Drawing failed: '+display.faults.join(' ').slice(0,1800))
      display.beginFrame();display.render(scene,eye)
      const {drawCalls,triangles}=display.info.render,data=display.domElement.toDataURL('image/jpeg',.93).split(',')[1]
      return {shots,night:ctx.night,drawCalls,triangles,data}
    }}
  return {houses:houses.count,squares:list.squares.length,lamps:all.length,spent}
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('city', type=Path)
    parser.add_argument('--out', type=Path, default=ROOT/'.local/far')
    parser.add_argument('--houses', type=Path, help='A houses.rc that the city does not have yet')
    parser.add_argument('--views', default='high')
    parser.add_argument('--sky', default='dusk')
    parser.add_argument('--sight', type=float, default=0, help='How many times as far as in the street one sees, or 0 for what the game takes')
    parser.add_argument('--size', type=int, nargs=2, default=(1600, 900))
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    errors, files = [], {name: args.city/name for name in FILES} | {'houses.rc': args.houses or args.city/'houses.rc'}
    with serve(ROOT/'web') as url, chromium() as browser:
        page = browser.new_page(viewport=dict(width=args.size[0], height=args.size[1]))
        page.set_default_timeout(85000)
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.route('**/city/*', lambda route: route.fulfill(body=files[route.request.url.split('?')[0].rsplit('/', 1)[1]].read_bytes()))
        kit(page, url)
        try:
            print(json.dumps(page.evaluate(INIT.replace('SIGHT', str(args.sight)))), flush=True)
            for sky in args.sky.split(','):
                for view in args.views.split(','):
                    found = page.evaluate('([v,s])=>far.take(v,s)', [VIEWS[view], SKIES[sky]])
                    (args.out/f'{view}-{sky}.jpg').write_bytes(base64.b64decode(found.pop('data')))
                    print(view, sky, json.dumps(found), flush=True)
        finally:
            for error in errors[:4]:
                print(error[:1800], flush=True)
    assert not errors


if __name__ == '__main__':
    main()
