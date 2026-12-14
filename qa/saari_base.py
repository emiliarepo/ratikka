"""Capture the Kruunuvuorensilta landing on lines 11 and 12 in a packed city."""
import argparse
import base64
import json
from pathlib import Path

from browser import ROOT, OUT, serve, chromium, hardware

# Route distances in metres. The two lines run in opposite key order.
APPROACH = {'12-0': 4951, '12-1': 2587, '11-1': 8231, '11-0': 1121}
SHOTS = {key: (key, distance, 'cab') for key, distance in APPROACH.items()}
SHOTS.update({
    'window-in': ('12-0', 5012, 'saloon'),
    'window-out': ('11-0', 1203, 'saloon'),
    'west': ('12-0', 4988, [3827, 71, 3844, 60]),
    'east': ('11-0', 1191, [3860, 71, 3844, 60]),
    'stair': ('12-0', 4988, [3836, 44, 3847, 39]),
    'yard': ('11-0', 1191, [3851.56, 41.56, 3846.56, 39.31]),
    'shore': ('12-0', 4880, [3749, 149, 3727, 153]),
})

TAKE = """async ([name,key,distance,eye,hz])=>{
  const a=window.ratikka,s=a.stage
  a.loading=true
  Object.assign(a.settings,{quality:2,season:'summer',weather:'clouds',resolution:1,
    shadows:true,optics:true,reflections:true})
  s.resize()
  const walk=Array.isArray(eye)
  await s.prepare({mode:'drive',key,time:14.5*3600,s:distance,view:walk?'exterior':eye})
  if(walk){
    const [x,z,u,v]=eye,ground=s.city.ground
    const p=ground.surface(x,z),q=ground.surface(u,v)
    if(p.blocked||p.missing||q.missing)throw Error('Check sight line '+eye)
    s.lens.fly({...p,y:p.y+1.65,pitch:Math.atan2(q.y+.75-p.y,Math.hypot(x-u,z-v)),
      yaw:Math.atan2(x-u,z-v),fov:58})
  }
  for(let i=0;i<hz/3;i++)s.frame(1/hz,{})
  if(s.gl.getError()||s.city.failed.size||a.game.key!==key)throw Error('Failed scene on '+key)
  if(name==='yard' && !s.city.ground.surface(3847,36).blocked)
    throw Error('Open floor under Kultaveneenkatu 2')
  const {x,y,z}=s.camera.position
  return {key,distance,x,y,z,hz,
    pixels:document.querySelector('#world').toDataURL('image/png').split(',')[1]}
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('names', nargs='*')
    parser.add_argument('--out', type=Path, default=OUT/'saari-base')
    args = parser.parse_args()
    args.out.mkdir(exist_ok=True, parents=True)
    with serve(ROOT/'web') as url, chromium() as client:
        page = client.new_page(viewport=dict(width=960, height=600))
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(url+'/?qa')
        page.wait_for_function('window.__ratikkaSmoke', timeout=80000)
        assert page.evaluate('window.__ratikkaSmoke').startswith('PASS'), errors
        print(hardware(page))
        for name in args.names or SHOTS:
            for hz in (15, 60):
                data = page.evaluate(TAKE, [name, *SHOTS[name], hz])
                (args.out/f'{name}-{hz}.png').write_bytes(base64.b64decode(data.pop('pixels')))
                print(name, json.dumps(data), flush=True)
        assert not errors, errors[:5]


if __name__ == '__main__':
    main()
