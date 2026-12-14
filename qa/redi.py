"""Reproduce the two reported REDI views and check the crossing in both directions."""
import argparse
import base64
from pathlib import Path
from urllib.parse import urlparse

from browser import ROOT, OUT, serve, chromium, hardware

# East, N2000, south in the REDI frame. Target in the same frame, then vertical FOV.
CAMERAS = {
    'bird': (273, 26, -1, 120, -15, -3, 66),
    'east': (281, 25.1, -7.4, 129, -16.2, 6.3, 60.4),
    'copper': (111, 9.5, 126, 88, 11.6, 94, 29),
    'corner': (100.85, 10.28, 122.24, 85.6, 13.65, 85.5, 29),
    'street': (104, 5.3, 119, 88, 11.2, 86, 62),
    'return': (96, 5.4, 69, 113, 13, 96, 62),
    'park': (208, 43, 26, 107, 17, 12, 48),
    'plan': (108, 157, 17, 107, 20, 15, 57),
    'road': (237, 15, 9, 130, 16, 9, 66),
    'west': (-37, 15, 22, 32, 16, 22, 61),
    'track': (261, 15.4, -14, 162, 15.4, -14, 64),
    'under': (.4, 5.4, -5, 20, 7, -9, 59),
    'platform': (-14, 14.95, -7, -42, 14.8, -11, 61),
}
RIDES = {'cab-out': (1246, 'cab'), 'cab-back': (4607, 'cab'),
         'saloon-out': (1249, 'saloon'), 'saloon-back': (4636, 'saloon')}

TAKE = """async ([pose,distance,view,hour,phone])=>{
  const a=window.ratikka,s=a.stage,key=distance<3000?'13-0':'13-1'
  a.loading=true
  Object.assign(a.settings,{quality:phone?0:2,season:'summer',weather:'clouds',
    resolution:1,shadows:!phone,optics:!phone,reflections:!phone})
  s.resize()
  await s.prepare({mode:'drive',key,time:hour*3600,s:distance,view})
  if(pose){
    const [u,y,v,r,h,t,fov]=pose,angle=Math.atan2(.222,.975),c=Math.cos(angle),b=Math.sin(angle)
    const x=1742+c*u-b*v,z=-1942+b*u+c*v,dx=c*(u-r)-b*(v-t),dz=b*(u-r)+c*(v-t)
    s.lens.fly({x,y,z,pitch:Math.atan2(h-y,Math.hypot(dx,dz)),yaw:Math.atan2(dx,dz),fov})
  }
  for(let i=0;i<8;i++)s.frame(phone?1/15:1/60,{})
  if(s.gl.getError()||s.city.failed.size||a.game.key!==key||!s.city.redi)throw Error('Failed scene on '+key)
  const {calls,triangles}=s.display.info.render
  return {calls,triangles,pixels:document.querySelector('#world').toDataURL('image/png').split(',')[1]}
}"""


def capture(client, url, out, shots, hour, phone, before=None):
    out.mkdir(parents=True, exist_ok=True)
    view = dict(width=844, height=390) if phone else dict(width=1870, height=1030)
    page = client.new_page(viewport=view, has_touch=phone)
    if before:
        def baseline(route):
            name = Path(urlparse(route.request.url).path).name
            route.fulfill(path=before / name, content_type='application/javascript')
        page.route('**/landmarks/redi/*.js', baseline)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.goto(url + '/?qa')
    page.wait_for_function('window.__ratikkaSmoke', timeout=80000)
    assert page.evaluate('window.__ratikkaSmoke').startswith('PASS'), errors[:3]
    print(hardware(page), flush=True)
    for name in shots:
        distance, camera = RIDES.get(name, (1246, 'exterior'))
        data = page.evaluate(TAKE, [CAMERAS.get(name), distance, camera, hour, phone])
        (out / (name + '.png')).write_bytes(base64.b64decode(data.pop('pixels')))
        print(out.name, name, data, flush=True)
        assert not errors, errors[:3]
    page.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('shots', nargs='*')
    parser.add_argument('--before', type=Path, help='optional directory of baseline REDI browser modules')
    parser.add_argument('--out', type=Path, default=OUT / 'redi')
    parser.add_argument('--phone', action='store_true')
    parser.add_argument('--hour', type=float, default=13.5)
    args = parser.parse_args()
    shots = args.shots or [*CAMERAS, *RIDES]
    for shot in shots:
        if shot not in CAMERAS and shot not in RIDES:
            parser.error(f'unknown view {shot}')
    with serve(ROOT / 'web') as url, chromium() as client:
        if args.before:
            capture(client, url, args.out / 'before', shots, args.hour, args.phone, args.before)
        capture(client, url, args.out / 'after' if args.before else args.out, shots, args.hour, args.phone)
