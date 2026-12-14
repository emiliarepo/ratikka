"""One fixed WebGL pass with the game car, seat and cab transforms."""
import argparse
import gzip
import json
from pathlib import Path

from browser import ROOT, OUT, chromium, serve, hardware
from stage import INIT, PAGE

# Route, car centre (m), seat (-1 for driver), yaw, pitch, vertical FOV, hour.
VIEWS = [
    ('4-0', 2880, -1, -.44, .12, 65, 14),
    ('10-0', 2112, 19, -.36, .12, 59, 15),
    ('4-1', 4832, -1, .78, .12, 65, 15),
    ('10-1', 4696, 16, .37, .13, 59, 15),
]

PREPARE = """async routes=>{
  const {T,scene,eye,city}=r
  const {Route}=await import('./core/route.js')
  const {makeCar,cameraInCar}=await import('./view/fleet.js')
  const {createFinlandia}=await import('./landmarks/finlandia/index.js')
  const {decorate}=await import('./view/decoration.js')
  const {file}=await import('./core/files.js')
  const decor=decorate(city,await file('fronts.json'))
  const tram=makeCar(new Route('4-0',routes['4-0']))
  scene.add(tram.group)
  const hall=window.standalone?createFinlandia(1):null
  if(hall)city.layers.landmarks.add(hall.group)
  window.hook=ctx=>{
    hall?.update(ctx.night)
    decor.update(ctx)
    if(city.layers.landmarks.children.filter(b=>b.name==='Finlandia-talo').length!==1)
      throw Error('Expected exactly one Finlandia Hall')
  }
  window.ride=async ([key,s,seat,yaw,pitch,lens,hour])=>{
    tram.setRoute(new Route(key,routes[key]))
    tram.pose(s,{doors:0,doorSide:1,speed:8},{night:0,clock:hour*3600,time:80,weather:'clear'})
    cameraInCar(eye,tram,seat<0?'cab':'saloon',{yaw,pitch},false,seat)
    const aim=eye.getWorldDirection(new T.Vector3()).add(eye.position)
    await capture([eye.position.toArray(),aim.toArray(),lens,hour,'summer','clear'])
  }
  window.bay=async ()=>{
    tram.group.visible=false
    await capture([[-509,34,-723],[-683,15,-667],44,10,'summer','clear'])
  }
  window.park=async ()=>{
    await capture([[-757,11.65,-632],[-699,16,-685],51,23.5,'summer','clear'])
  }
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('paths', type=Path, nargs='?', default=ROOT/'web/city/paths.rc')
    args = parser.parse_args()
    with gzip.open(args.paths) as stream:
        routes = json.load(stream)['routes']
    if any(v[0] not in routes for v in VIEWS):
        parser.error('Supply a paths.rc containing lines 4 and 10')
    out = OUT/'finlandia'
    out.mkdir(exist_ok=True, parents=True)
    with serve(ROOT/'web') as url, chromium() as browser:
        page = browser.new_page(viewport={'width': 1152, 'height': 696})
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.route(url+'/kit', lambda r: r.fulfill(body=PAGE, content_type='text/html'))
        page.goto(url+'/kit')
        print(hardware(page), flush=True)
        # Allow this isolated branch to be checked before shared registration lands.
        page.evaluate("""async ()=>{
          const {replacements}=await import('./landmarks/replacements.js')
          window.standalone=!replacements.has('b739694')
          if(standalone)replacements.add('b739694')
        }""")
        page.evaluate(INIT)
        page.evaluate(PREPARE, {v[0]: routes[v[0]] for v in VIEWS})
        for view in VIEWS:
            page.evaluate('v=>ride(v)', view)
            page.screenshot(path=out/(view[0]+'.png'))
        for name in ['bay', 'park']:
            page.evaluate('key=>window[key]()', name)
            page.screenshot(path=out/(name+'.png'))
        if errors:
            raise RuntimeError(errors)
        print('Saved six views in', out)


if __name__ == '__main__':
    main()
