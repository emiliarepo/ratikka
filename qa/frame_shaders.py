"""Name every shader that a frame of a ride builds itself, with the picture standing still meanwhile.

Run python -m qa.frame_shaders STAGE [--web web] [--rides 4 12 M1 train] [--screens high phone].
STAGE holds release.json beside city/. Each ride starts on a page of its own, because a shader is built once.
The ride moves on by frames and not by the clock, and each frame waits for the shaders that were ordered before it. So a busy
computer finds the same as an idle one: what no frame orders ahead.
Fails on a name that is not in KNOWN.
"""
import argparse
import re
from collections import Counter
from pathlib import Path

from qa.browser import ROOT, chromium
from qa.regional_rooms import expose_player
from qa.regional_selector import pinned_city

# Names without places and numbers, for each screen. Take one out once it is mended.
KNOWN = {'high': set(), 'phone': set()}
SCREENS = {
    'high': (dict(viewport=dict(width=1280, height=720)), dict(graphics=4, quality=2)),
    'phone': (dict(viewport=dict(width=390, height=844), device_scale_factor=2, is_mobile=True, has_touch=True),
              dict(graphics=2, quality=1)),
}
RIDES = {'4': dict(key='4-0', index=8), '12': dict(key='12-0', index=0), 'train': dict(key='P-0', index=0),
         'M1': dict(line='M1', direction=1, index=0, station='Kalasatama')}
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
  const clock=()=>a.metro?.journey??a.game,from=clock().clock,built=[]
  clock().rate=rate
  for(let i=0;i<frames;i++){
    do await tick()
    while(waiting)
    if(ride.line)a.subway.frame(performance.now(),1/60,{})
    else s.frame(1/60,{})
    for(const name of s.display.built)built.push([i,name])
  }
  return {built,seconds:Math.round(clock().clock-from),faults:s.display.faults.slice(0,3)}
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
                found = page.evaluate(RIDE, [RIDES[ride], settings, args.frames, RATE])
                page.close()
                assert not errors and not found['faults'], (errors, found['faults'])
                assert found['seconds'] > args.frames/60, f'{ride} hardly moved: {found["seconds"]} s'
                print(f'{screen}, {ride}: {len(found["built"])} in {found["seconds"]} s of the ride', flush=True)
                names = Counter(plain(name) for _, name in found['built'])
                first = {}
                for frame, name in found['built']:
                    first.setdefault(plain(name), (frame, name))
                for name, times in names.items():
                    new = name not in KNOWN[screen]
                    print(f'  {"new  " if new else "known"} {times} x {name}, first in frame {first[name][0]} as {first[name][1]}', flush=True)
                    if new:
                        fresh.add(f'{screen}: {name}')
    assert not fresh, 'Frames built shaders that they did not before:\n'+'\n'.join(sorted(fresh))


if __name__ == '__main__':
    main()
