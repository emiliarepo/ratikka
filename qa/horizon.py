"""Replay the expanded city perimeter and tram controls on the installed client."""
import base64
import json
import math
import sys

from browser import ROOT, OUT, chromium, serve
from jokeri_gallery import OUTER, TAKE

VIEWS = {
    **OUTER,
    'southEnd': (None, [5472, 2496], [5472, 2492]),
    'nw': (None, [-8064, -7488], [-8060, -7484]),
    'ne': (None, [7488, -7488], [7484, -7484]),
    'se': (None, [7488, 2496], [7484, 2492]),
    'swCoast': (None, [-8064, 2112], [-8060, 2108]),
}


def main():
    out = OUT/'horizon'/sys.argv[1]
    out.mkdir(exist_ok=True, parents=True)
    records = {}
    with serve(ROOT/'web') as url, chromium() as client:
        page = client.new_page(viewport=dict(width=640, height=360), is_mobile=True, has_touch=True)
        page.goto(url+'/?qa')
        page.wait_for_function('window.__ratikkaSmoke', timeout=80000)
        assert page.evaluate('window.__ratikkaSmoke').startswith('PASS')
        page.evaluate("""()=>{
          ratikka.loading=true
          Object.assign(ratikka.settings,{quality:2,weather:'clear',shadows:true,optics:true,reflections:true})
        }""")

        def capture(tag, site, key='15-0', view='walk', hz=60):
            result = page.evaluate(TAKE, [tag, site, key, view, hz])
            (out/f'{tag}.png').write_bytes(base64.b64decode(result.pop('pixels')))
            records[tag] = result['eye']
            print(tag, records[tag], flush=True)

        for name, site in VIEWS.items():
            capture(name, site)
        # The southwest corner is offshore. Preserve the sea from a free camera.
        pixels = page.evaluate("""async ()=>{
          const s=ratikka.stage
          s.lens.free={x:-8060,y:8,z:2492,yaw:3*Math.PI/4,pitch:-.08,fov:60}
          await s.city.prepare(s.lens.free)
          s.frame(1/60,{})
          if(s.gl.getError()||s.city.failed.size)throw Error('Offshore render failed')
          return s.display.domElement.toDataURL().split(',')[1]
        }""")
        (out/'sw.png').write_bytes(base64.b64decode(pixels))
        for key in ('15-0', '15-1', '12-0', '12-1'):
            target = page.evaluate("""key=>{
              const r=ratikka.stage.routes[key],p=r.pose(r.stops[0].s+31)
              return [p.x,p.z]
            }""", key)
            for hz in (15, 60):
                capture(f'{key}-{hz}', [None, target, target], key, 'cab', hz)
            assert math.dist(records[key+'-15'], records[key+'-60']) < .05
    (out/'eyes.json').write_text(json.dumps(records, indent=2))


if __name__ == '__main__':
    main()
