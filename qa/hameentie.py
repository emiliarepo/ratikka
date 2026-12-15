"""Matched headless views of Hämeentie and unaffected line 12 approaches."""
import base64
from io import BytesIO

from PIL import Image, ImageChops
from browser import ROOT, OUT, chromium, serve, hardware
from stage import INIT, PAGE

VIEWS = [
    ('arena', [256, -1146], [248, 6, -1151.5], 13),
    ('arena-night', [256, -1146], [248, 6, -1151.5], 0),
    ('arena-tram', ['7-0', 5190], [252, 12, -1154], 13),
    ('kansa', [976, -2032], [985, 21.7, -2029], 13),
    ('kansa-night', [976, -2032], [985, 21.7, -2029], 0),
    ('kansa-tower', [950, -2021], [987, 39, -2028], 13),
    ('kansa-tram', ['7-0', 6365], [987, 30, -2030], 13),
    ('12-out', ['12-0', 1115], None, 13),
    ('12-in', ['12-1', 6574], None, 13),
]

SETUP = """async()=>{
  const {scene,eye,city,routes,display}=r
  const {makeCar,cameraInCar}=await import('./view/fleet.js')
  const {Cab,FixedClock}=await import('./core/drive.js')
  const {createHameentie}=await import('./landmarks/hameentie/index.js')
  const {decorate}=await import('./view/decoration.js')
  const {file}=await import('./core/files.js')
  const {createTrack}=await import('./view/track.js')
  const {DutyTable,dutyRoutes}=await import('./core/duties.js')
  const table=new DutyTable(dutyRoutes(routes,r.paths.turns),await file('timetable.rc'),r.paths.turns)
  const track=createTrack(routes,r.paths,table)
  scene.add(track.railLayer,track.wireLayer,track.stops)
  const decor=decorate(city,await file('fronts.json'))
  const tram=makeCar(routes['7-0'])
  scene.add(tram.group)
  city.layers.landmarks.getObjectByName("Hämeentie")?.removeFromParent()
  const kit=createHameentie()
  city.layers.landmarks.add(kit.group)
  window.hook=ctx=>{
    ctx.clock=ctx.hour*3600
    decor.update(ctx)
    track.update(eye,ctx)
    kit.update(ctx,eye.position)
  }
  window.compare=async ([origin,target,hour,hz])=>{
    const [key,distance]=origin
    let pos
    tram.group.visible=typeof key==='string'
    if(tram.group.visible){
      const route=routes[key],cab=new Cab(route,distance,{speed:6,holding:false}),clock=new FixedClock()
      for(let i=0;i<hz;i++)clock.add(1/hz,dt=>cab.step(dt))
      tram.setRoute(route)
      tram.pose(cab.s,cab,{night:0,clock:46800,time:80,weather:'clear'})
      cameraInCar(eye,tram,'cab',{yaw:0,pitch:0},false)
      pos=eye.position.toArray()
      if(!target){
        const ahead=route.pose(cab.s+55)
        target=[ahead.x,ahead.y+3,ahead.z]
      }
    }else{
      await city.prepare({x:key,z:distance,tx:0,tz:1},()=>{},true)
      const ground=city.ground.surface(key,distance)
      if(ground.blocked)throw Error('Blocked camera '+origin)
      pos=[key,ground.y+1.67,distance]
    }
    await capture([pos,target,60,hour,'summer','clear'])
    const images=[false,true].map(on=>{
      kit.group.visible=on
      display.render(scene,eye)
      return display.domElement.toDataURL().split(',')[1]
    })
    return {images,pos}
  }
}"""


def main():
    out = OUT/'hameentie'
    out.mkdir(exist_ok=True, parents=True)
    with serve(ROOT/'web') as url, chromium() as browser:
        for quality in (0, 2):
            page = browser.new_page(viewport={'width': 960, 'height': 576})
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.route(url+'/kit', lambda route: route.fulfill(body=PAGE, content_type='text/html'))
            page.goto(url+'/kit')
            print(hardware(page), flush=True)
            page.evaluate(INIT.replace('horizon,sky,1)', f'horizon,sky,{quality})'))
            page.evaluate(SETUP)
            for name, origin, aim, hour in VIEWS:
                for hz in (15, 60):
                    data = page.evaluate('args=>compare(args)', [origin, aim, hour, hz])
                    pair = []
                    for phase, encoded in zip(('before', 'after'), data['images']):
                        frame = Image.open(BytesIO(base64.b64decode(encoded))).convert('RGB')
                        frame.save(out/f'{quality}-{name}-{hz}-{phase}.png')
                        pair.append(frame)
                    if hz == 15:
                        pos = data['pos']
                    assert pos == data['pos']
                    box = ImageChops.difference(*pair).getbbox()
                    print(quality, name, hz, pos, box, flush=True)
                    assert bool(box) == (not name.startswith('12-'))
            assert not errors, errors
            page.close()


if __name__ == '__main__':
    main()
