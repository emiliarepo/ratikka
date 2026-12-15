"""Inspect the two reported rail verges in the installed, fully baked game."""
from base64 import b64decode

from browser import ROOT, OUT, chromium, serve
from routebook import TAKE as ROUTE
from tram_strip_views import SHOTS, GARDEN


def island(page):
    for key in ('12-0', '12-1'):
        at = page.evaluate("""key=>{
          const r=ratikka.stage.routes[key]
          let d=Infinity,at=-1
          for(let s=0;s<r.length;s++){
            const p=r.pose(s),gap=Math.hypot(p.x-2442,p.z+713)
            if(gap<d){at=s;d=gap}
          }
          if(d>10)throw Error('Missing Korkeasaari alignment')
          return at
        }""", key)
        yield key+'-cab', key, at-38, 71, 'cab', None
        yield key+'-approach', key, at-3, 60, 'exterior', None
        if key == '12-0':
            for name, x, z, h, fov in [('island', 2240, -440, 445, 94), ('east', 2462, -716, 95, 85),
                                        ('west', 2025, -790, 115, 93), ('verge', 2442, -713, 33, 67)]:
                fixed = dict(eye=dict(x=x, y=h, z=z), aim=dict(x=x, y=0, z=z-.001))
                yield name, key, at, fov, None, fixed


def capture():
    with serve(ROOT/'web') as url, chromium() as client:
        for location, size in [('island', (1440, 1080)), ('garden', (960, 600))]:
            page = client.new_page(viewport=dict(width=size[0], height=size[1]))
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            out = OUT/'release-verges'/location
            out.mkdir(exist_ok=True, parents=True)
            page.goto(url+'/?qa')
            page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")', timeout=80000)
            shots = {}
            if location == 'island':
                for name, key, s, fov, view, fixed in island(page):
                    shots[name] = [(ROUTE, [[key, s, 0, 0, 0, 0, 0, fov, 13], 'clear', 'summer', view, 2, hz, fixed])
                                   for hz in (15, 60)]
            else:
                for name, shot in SHOTS.items():
                    shots[name] = [(GARDEN, [name, *shot, hz]) for hz in (15, 60)]
            for name, pair in shots.items():
                points = []
                for hz, (script, args) in zip((15, 60), pair):
                    data = page.evaluate(script, args)
                    (out/f'{name}-{hz}.png').write_bytes(b64decode(data.pop('pixels')))
                    print(location, name, hz, data, flush=True)
                    points.append(tuple(data[k] for k in ('x', 'y', 'z')))
                assert points[0] == points[1], (name, points)
                assert not errors, errors
            page.close()


if __name__ == '__main__':
    capture()
