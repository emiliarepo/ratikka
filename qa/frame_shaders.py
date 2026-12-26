"""Name every shader that a frame of a ride builds itself, with the picture standing still meanwhile.

Run python -m qa.frame_shaders STAGE [--web web] [--rides 4 12 M1 train] [--screens high phone].
STAGE holds release.json beside city/. Each ride starts on a page of its own, because a shader is built once.
The ride moves on by frames and not by the clock, and each frame waits for the shaders that were ordered before it. So a busy
computer finds the same as an idle one: what no frame orders ahead.
Fails on a name that is not in KNOWN, and when something large in view stays left out for more than a second. For the ride
`church` the eye jumps to Helsinki Cathedral.
"""
import argparse
import re
from collections import Counter
from pathlib import Path

from qa.browser import ROOT, chromium
from qa.regional_rooms import expose_player
from qa.regional_selector import pinned_city

# Names without places and numbers, for each screen. Take one out once it is mended. These two rooms of a station come up close
# before their shader is there, in some of the runs.
KNOWN = {'high': {'Sörnäinen · escalator landing', 'Sörnäinen · Vaasanpuistikko, Kurvi and ticket hall'}, 'phone': set()}
SCREENS = {
    'high': (dict(viewport=dict(width=1280, height=720)), dict(graphics=4, quality=2)),
    'phone': (dict(viewport=dict(width=390, height=844), device_scale_factor=2, is_mobile=True, has_touch=True),
              dict(graphics=2, quality=1)),
}
RIDES = {'4': dict(key='4-0', index=8), '12': dict(key='12-0', index=0), 'train': dict(key='P-0', index=0),
         'M1': dict(line='M1', direction=1, index=0, station='Kalasatama'),
         'church': dict(key='4-0', index=8, eye=[365, 12, 65], to=[345, 30, -56], frames=300)}
# Frames of a sixtieth of a second at eight times the speed: four minutes of the timetable.
FRAMES, RATE = 1800, 8
RIDE = """async ([ride,settings,frames,rate])=>{
  const a=window.player,s=a.stage,tick=()=>new Promise(requestAnimationFrame)
  a.frame=()=>{}
  Object.assign(a.settings,settings,{ultra:false,season:'summer',weather:'clear',live:false,muted:true,reduced:false})
  s.resize()
  if(ride.line){
    await a.connectMetro()
    const {stations}=a.subway.cityJourney.service.forLine(ride.line)[ride.direction]
    a.subway.launch({mode:'ride',line:ride.line,direction:ride.direction,time:43200,index:stations.findIndex(x=>x.fi===ride.station)})
  }else a.start({mode:'ride',key:ride.key,index:ride.index,time:43200})
  for(let i=0;!(a.playing&&!a.loading&&(!ride.line||a.metro));i++){
    if(i>7000)throw Error('The ride did not start')
    await tick()
  }
  // Shaders under way.
  const {device}=s.display.backend,order=device.createRenderPipelineAsync.bind(device)
  let waiting=0
  device.createRenderPipelineAsync=what=>{
    const made=order(what),done=()=>{waiting--}
    waiting++
    made.then(done,done)
    return made
  }
  // Frames for which something large was left out: how many one after the other, and the longest of them by name.
  const late=new Map(),longest={},draw=s.display.renderObject,at=s.camera.position.clone()
  let offered=new Set()
  s.display.renderObject=(...args)=>{
    if(args[1]===s.scene&&!args[1].overrideMaterial&&args[2]===s.camera)offered.add(args[0])
    draw(...args)
  }
  function look(){
    for(const o of late.keys())if(!offered.has(o))late.delete(o)
    for(const o of offered){
      const ball=o.geometry?.boundingSphere
      if(!ball||Array.isArray(o.material)||s.hold.drawn(o)){late.delete(o);continue}
      if(ball.radius<.2*at.copy(ball.center).applyMatrix4(o.matrixWorld).distanceTo(s.camera.position))continue
      const n=(late.get(o)??0)+1
      late.set(o,n)
      let named=o
      while(named&&!named.name)named=named.parent
      const name=named?.name??o.type
      longest[name]=Math.max(longest[name]??0,n)
    }
    offered=new Set()
  }
  const clock=()=>a.metro?.journey??a.game,from=clock().clock,built=[]
  clock().rate=rate
  if(ride.eye){
    const [x,y,z]=ride.eye,[u,v,w]=ride.to
    s.lens.fly({x,y,z,pitch:Math.atan2(v-y,Math.hypot(u-x,w-z)),yaw:Math.atan2(x-u,z-w),fov:62})
  }
  for(let i=0;i<frames;i++){
    do await tick()
    while(waiting)
    if(ride.line)a.subway.frame(performance.now(),1/60,{})
    else s.frame(1/60,{})
    // A picture that cuts to another place builds all of it.
    if(!ride.eye)for(const name of s.display.built)built.push([i,name])
    look()
  }
  return {built,longest,seconds:Math.round(clock().clock-from),faults:s.display.faults.slice(0,3)}
}"""


def plain(name):
    """The name without the tile, station or number that only says where it was."""
    return re.sub(r'-?\d+(_-?\d+)?', '*', name)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('stage', type=Path)
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--rides', nargs='+', choices=RIDES, default=list(RIDES))
    parser.add_argument('--screens', nargs='+', choices=SCREENS, default=list(SCREENS))
    parser.add_argument('--frames', type=int, default=FRAMES)
    args = parser.parse_args()
    fresh = set()
    with pinned_city(args.stage.resolve(), args.web.resolve()) as url, chromium() as browser:
        for screen in args.screens:
            shape, settings = SCREENS[screen]
            for ride in args.rides:
                page = browser.new_page(**shape)
                page.set_default_timeout(180000)
                errors = []
                page.on('pageerror', lambda e: errors.append(str(e)))
                expose_player(page)
                page.goto(url, wait_until='commit')
                page.wait_for_function('window.player?.subway?.cityJourney')
                found = page.evaluate(RIDE, [RIDES[ride], settings, RIDES[ride].get('frames', args.frames), RATE])
                page.close()
                assert not errors and not found['faults'], (errors, found['faults'])
                assert found['seconds'] > 5 or 'eye' in RIDES[ride], f'{ride} hardly moved: {found["seconds"]} s'
                print(f'{screen}, {ride}: {len(found["built"])} in {found["seconds"]} s of the ride', flush=True)
                for name, frames in found['longest'].items():
                    if frames > 60:
                        print(f'  left out for {frames} frames: {name}', flush=True)
                        fresh.add(f'{screen}: {name} was left out for {frames} frames')
                names = Counter(plain(name) for _, name in found['built'])
                first = {}
                for frame, name in found['built']:
                    first.setdefault(plain(name), (frame, name))
                for name, times in names.items():
                    new = name not in KNOWN[screen]
                    print(f'  {"new  " if new else "known"} {times} x {name}, first in frame {first[name][0]} as {first[name][1]}', flush=True)
                    if new:
                        fresh.add(f'{screen}: {name}')
    assert not fresh, 'New since the last time:\n'+'\n'.join(sorted(fresh))


if __name__ == '__main__':
    main()
