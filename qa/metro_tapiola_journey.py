"""Launch the private western endpoint from RATIKKA's real Drive and Ride menus.

Also runs on the prior Aalto endpoint as a regression/control. Use the full
mounted city, never a rail-only fixture. The separate street test exercises
the actual lift and signed pedestrian approach.
"""
from argparse import ArgumentParser
import math
from pathlib import Path

from browser import ROOT, OUT, chromium, serve
from fleet_menu import ready
from metro_client import CONTROL, PROFILES
from metro_planner import launch_metro, select_metro

INSPECT = """()=> {
  const {journey:j}=ratikka.metro, f=j.train
  if(!f)throw Error('Missing active train')
  const p=j.route.pose(f.s)
  return {mode:j.mode,station:j.station.fi, direction:j.direction, line:f.run.trip.line,
          clock:j.clock, speed:f.speed, doors:f.doors, train:f.run.id,s:f.s,
          xyz:[p.x,p.y,p.z], rate:ratikka.subway.rate, arrived:j.arrived}
}"""

ARRIVE = """([target,hz])=>{
  const c=ratikka.subway,w=ratikka.metro,j=w.journey,render=w.render
  let moving=false,now=Math.max(performance.now(),c.refresh+1)
  // Only elide draw calls between stops. Run the exact client frame, same
  // clock, view state, speed multiplier, controls and normal dispatch.
  w.render=()=>{}
  try{
    for(let i=0;i<330*hz;i++){
      const f=j.train
      if(f?.speed>1){
        moving=true
        if(f.doors!==0)throw Error('Moving metro with open doors')
      }
      if(moving&&f?.stop!==undefined&&f.doors>.96&&j.route.stops[f.stop].station===target){
        if(f.speed!==0)throw Error('Open doors before stopping')
        const result=j.route.stops[f.stop].side
        // Render the verified arrival before inspecting the board/step-off
        // actions, then hold exactly this frame for the screenshot and input.
        c.frame(now+1005+i*1000/hz,0)
        return result
      }
      c.frame(now+1000*i/hz,1/hz)
    }
    throw Error('Did not arrive with real doors at '+target)
  }finally{
    w.render=render
    const frame=c.frame.bind(c)
    c.frame=(time,dt)=>frame(Math.max(time,now+400000),0)
    frame(now+400001,0)
  }
}"""

DOOR_PADS = """async sid=>{
  const {data,service}=ratikka.subway,j=ratikka.metro.journey
  const {stationFrame,platformFor}=await import('/metro/stations/frame.js')
  const {M300_DOORS,M300_DOOR_WIDTH,M300_FLOOR}=await import('/metro/m300/index.js')
  const station=data.stations.find(s=>s.id===sid)
  const rows=[]
  for(const route of service.routes){
    const stop=route.stops.find(s=>s.station===sid)
    const deck=stationFrame(platformFor(station,route.id))
    const side=stop.side==='left'?1:-1
    for(const door of M300_DOORS){
      // Two jambs of each real doorway, from both running directions.
      for(const jamb of [-M300_DOOR_WIDTH/2,M300_DOOR_WIDTH/2]){
        const p=route.pose(stop.s+door+jamb)
        const x=p.x+2.86*p.tz*side,z=p.z-2.86*p.tx*side
        const [u,v,w]=deck.local([x,p.y+M300_FLOOR,z])
        const inset=Math.min(u,deck.length-u,deck.half(u)-Math.abs(w))
        if(inset<.15||Math.abs(v)>.04||j.footing(platformFor(station,route.id),route.id,x,z)!=='clear')
          throw Error('Threshold outside playable platform: '+[route.id,door,jamb,inset,v])
        rows.push({dir:route.id,inset,step:Math.abs(v)})
      }
    }
  }
  if(rows.length!==48)throw Error('Both jambs of every door expected')
  return {jambs:rows.length,minInset:Math.min(...rows.map(p=>p.inset)),maxStep:Math.max(...rows.map(p=>p.step))}
}"""


DOOR_RENDER = """()=>{
  const {scene,journey:j}=ratikka.metro, train=j.train
  if(!train||train.doors<.94||train.speed!==0)throw Error('No physical train at open platform')
  const p=j.route.pose(train.s)
  const distance=m=>{
    const cars=m.children.slice(0,4)
    return Math.hypot(...['x','z'].map(k=>cars.reduce((s,c)=>s+c.position[k],0)/4-p[k]))
  }
  const model=scene.getObjectsByProperty('name','M300').sort((a,b)=>distance(a)-distance(b))[0]
  if(!model||distance(model)>1)throw Error('Wrong visible train')
  const right=+(j.route.stops[train.stop].side==='right')
  return model.children.slice(0,4).map(car=>{
    const leaves=[]
    car.traverse(o=>{if(o.morphTargetInfluences?.length===2)leaves.push(o.morphTargetInfluences)})
    return leaves.length>0&&leaves.every(w=>w[right]>.94&&w[1-right]===0)
  })
}"""


MANUAL_LEG = """target=>{
  const c=ratikka.subway,w=ratikka.metro,j=w.journey
  const stop=j.route.stops.find(s=>s.station===target)
  let origin=j.train.s,moving=false
  for(let n=0;n<15000;n++){
    const f=j.train
    if(f.stop!==undefined&&j.route.stops[f.stop].station===target&&f.speed===0){
      if(!moving||f.s<origin+100||f.doors!==0)throw Error('Incorrect manual approach')
      c.refresh=0
      c.frame(performance.now()+10000,0)
      return {stop:f.stop,speed:f.speed,metres:f.s-origin}
    }
    const dt=1/60,r=stop.s-f.s,v=f.speed,next=Math.min(j.route.limit(f.s),v+1.12*dt)
    if(v>3)moving=true
    if(f.doors!==0)throw Error('Doors open underway')
    const brake=(r<290&&v>11)||r<=(v*v+next*next)/(2*2*1.25)+(v+next)*dt/4+1
    j.advance(dt,brake?{brake:1}:{power:1})
  }
  throw Error('Could not reach manual berth '+[j.route.id,j.train.s,stop.s,j.train.speed])
}"""


def action(page, name, root, touch):
    target = page.locator(f'{root} [data-do={name}]').first
    target.tap() if touch else target.click()


def checkpoint(page, touch, key):
    action(page, 'pause', '#underground', touch)
    before = page.evaluate(INSPECT)
    saved = page.evaluate("key=>JSON.parse(localStorage.getItem(key))", key)
    assert saved['kind'] == 'metro' and saved['train']['runId'] == before['train'], before
    action(page, 'home', '#screen', touch)
    ready(page)
    assert page.evaluate("key=>JSON.parse(localStorage.getItem(key))", key) == saved
    # Observe the restored instant before animation shifts the played world.
    page.evaluate("""()=>{
      const controller=ratikka.subway,restore=controller.restore.bind(controller)
      controller.restore=state=>{
        const ok=restore(state)
        if(ok){
          const j=ratikka.metro.journey
          window.restorePoint=j.route.pose(j.train.s)
        }
        return ok
      }
    }""")
    action(page, 'continue', '#menu', touch)
    page.wait_for_function('ratikka.playing&&window.restorePoint')
    restored = page.evaluate(INSPECT)
    assert restored['train'] == before['train'] and restored['mode'] == before['mode'], restored
    xyz = page.evaluate("[restorePoint.x,restorePoint.y,restorePoint.z]")
    assert math.dist(before['xyz'], xyz) < .05, (before, xyz)


def run(browser, url, profile, endpoint, out, lines, modes, cab):
    touch = profile != 'desktop'
    hz = 60 if touch else 15
    width, height = PROFILES[profile]
    out.mkdir(exist_ok=True, parents=True)
    for mode in modes:
        for direction in (0, 1):
            for line in lines:
                errors = []
                page = browser.new_page(viewport={'width': width, 'height': height},
                                        has_touch=touch, is_mobile=touch)
                page.set_default_timeout(25000)
                page.on('pageerror', lambda error: errors.append(str(error)))
                page.on('response', lambda r: errors.append((r.status, r.url)) if r.status >= 400 else None)
                try:
                    page.goto(url, wait_until='domcontentloaded')
                    ready(page)
                    page.wait_for_function('!!ratikka.subway')
                    ids = page.evaluate('ratikka.subway.data.stations.map(s=>s.id)')
                    assert len(ids) == {'2000102': 12, '2000103': 13}[endpoint] and ids[0] == endpoint
                    page.evaluate("""hz=>{
                      const c=ratikka.subway,frame=c.frame.bind(c)
                      c.frame=(now,dt=1/hz)=>frame(now,dt)
                    }""", hz)
                    select_metro(page, mode, direction, direction, line, touch=touch)
                    if cab:
                        assert 'no depot movements' in page.inner_text('.plan')
                        assert page.evaluate('ratikka.subway.service.tapiolaCabPractice&&!ratikka.subway.service.tapiola')
                    elif endpoint == '2000103':
                        assert page.evaluate('!ratikka.subway.service.tapiolaCabPractice&&ratikka.subway.service.tapiola.duties.length===876')
                    prior = page.evaluate("()=>[localStorage.getItem('ratikka.v1.session'),localStorage.getItem('ratikka.v1.session-tapiola-preview')]")
                    key = f'{profile}-{mode}-{direction}-{line}'
                    page.screenshot(path=out / f'{key}-planner.png')
                    launch_metro(page, mode, line, touch)
                    init = page.evaluate(INSPECT)
                    assert init['direction'] == direction and init['line'] == line, init
                    if mode == 'drive':
                        assert init['rate'] == 1
                        if init['doors'] > 0:
                            action(page, 'doors', '#underground', touch)
                        page.wait_for_function('ratikka.metro.journey.train.doors===0')
                        if touch:
                            pedal = page.locator('#pedals button[data-hold=power]').bounding_box()
                            assert pedal, key
                            page.mouse.move(pedal['x']+8, pedal['y']+8)
                            page.mouse.down()
                        else:
                            page.keyboard.down('w')
                        page.wait_for_function('ratikka.metro.journey.train.speed>2')
                        if touch:
                            page.mouse.up()
                        else:
                            page.keyboard.up('w')
                        moving = page.evaluate(INSPECT)
                        assert moving['doors'] == 0 and moving['s'] > init['s'] + 1, moving
                        save_key = 'ratikka.v1.session' + ('-tapiola-cab-practice' if cab else
                                                     '-tapiola-preview' if endpoint == '2000103' else '')
                        checkpoint(page, touch, save_key)
                        if cab:
                            actual = page.evaluate("()=>[localStorage.getItem('ratikka.v1.session'),localStorage.getItem('ratikka.v1.session-tapiola-preview')]")
                            assert actual == prior, (prior, actual)
                            arrived = page.evaluate(MANUAL_LEG, ids[1] if direction == 0 else ids[0])
                            assert arrived['stop'] == (1 if direction == 0 else len(ids)-1) and arrived['speed'] == 0, arrived
                            action(page, 'doors', '#underground', touch)
                            page.wait_for_function('ratikka.metro.journey.train.doors>.94')
                            assert page.evaluate(DOOR_RENDER) == [True]*4
                            assert page.evaluate(DOOR_PADS, endpoint)['jambs'] == 48
                            page.screenshot(path=out / f'{profile}-drive-{direction}-{line}-arrival.png')
                    else:
                        other = ids[1] if direction == 0 else ids[0]
                        assert page.evaluate(ARRIVE, [other, hz]) == 'left'
                        page.wait_for_function('ratikka.metro?.journey.train?.doors>.94')
                        assert page.evaluate(DOOR_RENDER) == [True]*4, key
                        assert page.evaluate(DOOR_PADS, endpoint)['jambs'] == 48
                        assert not page.evaluate(CONTROL), key
                        page.screenshot(path=out / f'{key}-arrival.png')
                        if direction == 1:
                            action(page, 'transfer', '#underground', touch)
                            page.wait_for_function('ratikka.metro.journey.walking')
                            state = page.evaluate("""()=> {
                              const j=ratikka.metro.journey,p=j.person
                              return [j.station.id,j.usable(p.x,p.z),j.nearerTrack(),j.canBoard()]
                            }""")
                            assert state == [endpoint, True, 1, False], state
                    assert not errors, (key, errors[:4])
                    print(key, 'PASS', flush=True)
                finally:
                    page.close()


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--out', type=Path, default=OUT/'tapiola-journey')
    parser.add_argument('--control', action='store_true', help='Use the verified Aalto-ending 12-stop preview')
    parser.add_argument('--profile', choices=('desktop', 'phone'), action='append')
    parser.add_argument('--line', choices=('M1', 'M2'), action='append')
    parser.add_argument('--mode', choices=('drive', 'ride'), action='append')
    parser.add_argument('--cab-practice', action='store_true')
    args = parser.parse_args()
    assert not (args.cab_practice and args.control)
    query = '?qa' if args.control else '?qa&metro-preview=tapiola'
    if args.cab_practice:
        query += '&metro-cab=practice'
    with serve(args.web) as host, chromium() as client:
        for profile in args.profile or ['desktop', 'phone']:
            run(client, host + '/' + query, profile, '2000102' if args.control else '2000103',
                args.out, args.line or ['M1', 'M2'], args.mode or (['drive'] if args.cab_practice else ['drive', 'ride'] if args.control else ['ride']), args.cab_practice)


if __name__ == '__main__':
    main()
