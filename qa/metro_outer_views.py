"""Capture street views of Metro entrances from a pinned regional city.

Run PYTHONPATH=.:qa python -m qa.metro_outer_views STAGE Finnoo Kaitaa --out DIR.
Each entrance gets street, air and far frames aimed at the door. Pass --view to
add x,y,z,targetX,targetY,targetZ frames in local metres (repeatable). These
frames show how a hall meets its surroundings. They do not test walking.
"""
import argparse
import json
from pathlib import Path

from qa.regional_rooms import expose_player
from qa.regional_selector import ROOT, chromium, pinned_city

HIDE = ('body *{visibility:hidden!important} canvas{visibility:visible!important;'
        'z-index:99999!important;position:fixed!important}')
STATIONS = """()=>{
  const s=player.stage,rooms=new Map(s.westRooms.map(r=>[r.station,r]))
  player.loading=true
  player.playing=false
  return s.metro.stations.map(t=>({fi:t.fi,doors:(rooms.get(t.id)?.points??t.entrances??[]).map(e=>
    ({name:e.label??e.name??e.ref??e.id,x:e.x,y:e.y,z:e.z,bearing:e.bearing??0}))}))
}"""
RENDER = """async ([eye,target])=>{
  const s=player.stage,dx=target[0]-eye[0],dz=target[2]-eye[2],d=Math.hypot(dx,dz)||1
  await s.prepareEmergence({x:target[0],z:target[2],tx:dx/d,tz:dz/d})
  if(eye[1]===null)eye[1]=s.city.ground.surface(eye[0],eye[2],target[1]).y+1.7
  player.game.startOnFoot(43200,{x:eye[0],y:eye[1]-1.7,z:eye[2],bearing:0,pitch:0})
  for(let i=0;i<3;i++)s.frame(1/60,{})
  s.camera.position.set(...eye)
  s.camera.lookAt(...target)
  s.camera.updateMatrixWorld(true)
  s.display.beginFrame()
  s.display.render(s.scene,s.camera)
  return eye[1]
}"""


def frames(door):
    from math import cos, sin
    x, y, z, t = (door[k] for k in ('x', 'y', 'z', 'bearing'))
    for name, away, up in (('street', 22, None), ('air', 55, 32), ('far', 110, 14)):
        yield name, [x+away*sin(t), None if up is None else y+up, z-away*cos(t)], [x, y+1, z]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('stations', nargs='*', help='Finnish name prefixes')
    parser.add_argument('--out', type=Path, default=ROOT/'.local/outer-views')
    parser.add_argument('--view', action='append', default=[], help='Six comma-separated numbers')
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    with pinned_city(args.stage, ROOT/'web') as url, chromium() as browser:
        page = browser.new_page(viewport={'width': 960, 'height': 600})
        page.set_default_timeout(180000)
        page.on('pageerror', lambda error: print('error', error))
        page.on('console', lambda m: m.type in ('error', 'warning') and print(m.type, m.text[:400]))
        expose_player(page)
        page.goto(url, wait_until='commit')
        page.wait_for_function('window.player?.subway?.cityJourney')
        page.add_style_tag(content=HIDE)
        rows = page.evaluate(STATIONS)

        def shoot(name, eye, target):
            height = page.evaluate(RENDER, [eye, target])
            page.locator('canvas').first.screenshot(path=str(args.out/f'{name}.png'))
            print(json.dumps(dict(name=name, eye=[eye[0], height, eye[2]], target=target),
                             ensure_ascii=False), flush=True)

        # A room whose street fit failed opens no doors and says nothing.
        shut = [w for w in args.stations if not any(
            r['doors'] for r in rows if r['fi'].lower().startswith(w.lower()))]
        assert not shut, f'No street entrances at {shut}'
        for i, view in enumerate(args.view):
            v = [float(n) for n in view.split(',')]
            shoot(f'view-{i}', v[:3], v[3:])
        for row in rows:
            if not any(row['fi'].lower().startswith(w.lower()) for w in args.stations):
                continue
            for door in row['doors']:
                for name, eye, target in frames(door):
                    shoot(f"{row['fi']}-{door['name']}-{name}", eye, target)


if __name__ == '__main__':
    main()
