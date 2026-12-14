"""Kamppi in the streamed city, with optional graded routes from a larger local build."""
import argparse
from pathlib import Path
from browser import ROOT, OUT, serve, chromium, hardware
from stage import INIT, PAGE

# Eye in site metres, or a route key, centre distance, camera, seat.
# Aim in site metres, vertical field of view, Helsinki hour.
VIEWS = {
    'square': ([57, 11.84, 55], [0, 24.7, 42], 49, 10.5),
    'doors': ([14, 11.61, 39], [0, 14.1, 38], 52, .35),
    'street': ([-47, 18.06, 97], [-36.5, 23.8, 80], 62, 15),
    'brick': ([-161, 20.7, 96], [-129, 25.6, 79], 54, 14.5),
    'bird': ([58, 119, 175], [-79, 27, 44], 49, 12.5),
    'rear': ([-102, 18, 8], [-127, 26, 30], 61, 17.5),
    'west-cab': (['7-1', 8702, 'cab', 0], [-36.4, 23, 80], 65, 12.5),
    'east-cab': (['7-0', 2320, 'cab', 0], [-182, 24, 79], 66, 14),
    'west-seat': (['7-1', 8788, 'saloon', 19], [-94, 21.75, 79], 67, 14),
    'east-seat': (['7-0', 2478, 'saloon', 16], [-70, 21.1, 77], 66, 16.5),
}

# The standalone branch can be inspected before south.ts registers the site.
# Populate the shared set before CityView builds either distance of the city.
PREPARE = """async()=>{
  const {replacements}=await import('./landmarks/replacements.js')
  const {createKamppi,replacedIds}=await import('./landmarks/kamppi/index.js')
  if(!replacements.has(replacedIds[0])){
    for(const id of replacedIds)replacements.add(id)
    window.standalone=createKamppi()
  }
}"""
SETUP = """async override=>{
  const {city,scene}=r
  const {file}=await import('./core/files.js')
  const {routesFrom}=await import('./core/route.js')
  const {decorate}=await import('./view/decoration.js')
  const {cameraInCar,makeCar,loadOperatorMark}=await import('./view/fleet.js')
  if(window.standalone)city.layers.landmarks.add(standalone.group)
  r.detail=decorate(city,await file('fronts.json'))
  r.trips=override?routesFrom(await file('kamppi-poses.rc')):r.routes
  if(!r.trips['7-0'])return false
  await loadOperatorMark()
  r.car=makeCar(r.trips['7-0'])
  scene.add(r.car.group)
  r.inCar=cameraInCar
  return true
}"""
DRAW = """async ([from,aim,fov,hour])=>{
  const {T,city,eye,display,sky,scene,car,trips,detail}=r
  const world=([x,y,z])=>new T.Vector3(x,y,z).applyAxisAngle(
    new T.Vector3(0,1,0),Math.atan2(44.48,65.88)).add(new T.Vector3(-682.27,0,-2.1))
  const ctx={time:80,hour,clock:hour*3600,season:'summer',weather:'clear',wind:.4,night:0}
  const riding=typeof from[0]==='string'
  if(car)car.group.visible=riding
  if(riding){
    const [key,s,mode,seat]=from
    car.setRoute(trips[key])
    car.pose(s,{s,doors:0,doorSide:1,speed:5},ctx)
    r.inCar(eye,car,mode,{pitch:0,yaw:0},false,seat)
  }else eye.position.copy(world(from))
  eye.lookAt(world(aim))
  eye.fov=fov
  eye.updateProjectionMatrix()
  const f=eye.getWorldDirection(new T.Vector3())
  const {x,y,z}=eye.position
  await city.prepare({x,z,tx:f.x,tz:f.z},()=>{},true)
  ctx.night=sky.update(ctx,eye,f)
  city.update(eye,f,ctx)
  detail.update(ctx)
  window.standalone?.update(ctx.night,ctx.clock)
  if(city.layers.landmarks.children.filter(c=>c.name==='Kampin keskus').length!==1)
    throw Error('Expected exactly one Kamppi')
  display.render(scene,eye)
  if(display.getContext().getError()||city.failed.size)throw Error('Failed scene')
  return [x,y,z].map(n=>n.toFixed(2))
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--paths', type=Path, help='optional network paths.rc with line 7')
    parser.add_argument('views', nargs='*')
    args = parser.parse_args()
    directory = OUT / 'kamppi'
    directory.mkdir(exist_ok=True, parents=True)
    with serve(ROOT / 'web') as url, chromium() as client:
        page = client.new_page(viewport=dict(width=1200, height=740))
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.route(url + '/kit', lambda route: route.fulfill(body=PAGE, content_type='text/html'))
        if args.paths:
            page.route(url + '/city/kamppi-poses.rc', lambda route: route.fulfill(path=args.paths.resolve()))
        page.goto(url + '/kit')
        print(hardware(page), flush=True)
        page.evaluate(PREPARE)
        page.evaluate(INIT)
        tram = page.evaluate(SETUP, bool(args.paths))
        for name in args.views or VIEWS:
            if isinstance(VIEWS[name][0][0], str) and not tram:
                if args.views:
                    raise ValueError('Provide --paths with line 7')
                print('Skipped', name, 'without line 7')
                continue
            print(name, page.evaluate(DRAW, VIEWS[name]), flush=True)
            assert not errors, errors[:2]
            page.screenshot(path=directory / (name + '.png'))


if __name__ == '__main__':
    main()
