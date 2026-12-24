"""Replay the expanded city perimeter and tram controls on the installed client."""
import base64
import gzip
import json
import math
import sys

from PIL import Image, ImageChops, ImageStat

from browser import ROOT, OUT, chromium, serve
from jokeri_gallery import OUTER, TAKE
from graphics import install

VIEWS = {
    **OUTER,
    'southEnd': (None, [5472, 2496], [5472, 2492]),
    'nw': (None, [-8064, -7488], [-8060, -7484]),
    'ne': (None, [7488, -7488], [7484, -7484]),
    'se': (None, [7488, 2496], [7484, 2492]),
    'swCoast': (None, [-8064, 2112], [-8060, 2108]),
}


def audit():
    root = ROOT/'web/city'
    meta = json.loads((root/'city.json').read_text())
    with gzip.open(root/'horizon.rc') as source:
        skyline = json.load(source)['skyline']
    cells = set(meta['cells'])
    assert not skyline.keys()-cells, 'Skyline owner outside the detailed city'
    left, top, right, bottom = meta['bounds']
    overhang = {}
    for rows in skyline.values():
        for _, _, _, ring, feature, *_ in rows:
            xs, zs = ring[::2], ring[1::2]
            distance = max(left-min(xs), max(xs)-right, top-min(zs), max(zs)-bottom)
            if distance > 0:
                overhang[feature] = max(overhang.get(feature, 0), distance)
    print('Overhanging buildings', len(overhang), 'maximum metres', max(overhang.values(), default=0))


def compare(out, baseline, records):
    eyes = json.loads((baseline/'eyes.json').read_text())
    for tag, eye in records.items():
        assert math.dist(eyes[tag], eye) < .05, tag
    for frame in sorted(out.glob('*.png')):
        with Image.open(frame) as a, Image.open(baseline/frame.name) as b:
            change = ImageChops.difference(a.convert('RGB'), b.convert('RGB'))
            mean = sum(ImageStat.Stat(change).mean)/3
            print(frame.stem, 'mean RGB change', round(mean, 3))
            if frame.stem.startswith(('12-', '15-')):
                assert mean < 1, frame.stem


def main():
    audit()
    out = OUT/'horizon'/sys.argv[1]
    out.mkdir(exist_ok=True, parents=True)
    records = {}
    with serve(ROOT/'web') as url, chromium() as client:
        page = client.new_page(viewport=dict(width=640, height=360), is_mobile=True, has_touch=True)
        install(page)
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
            # Test the actual visible coarse patches while detail tiles are absent.
            coverage = page.evaluate("""()=>{
              const c=ratikka.stage.city,far=c.terrain.distant.children.filter(m=>m.visible)
              const boxes=far.map(m=>{
                if(!m.geometry.boundingBox)m.geometry.computeBoundingBox()
                return m.geometry.boundingBox
              })
              const rows=[...c.horizon.byKey.values()].filter(r=>r.building?.visible)
              return {count:rows.length,missing:rows.filter(r=>c.active.has(r.key)||!boxes.some(
                b=>b.min.x<=r.x&&r.x<=b.max.x&&b.min.z<=r.z&&r.z<=b.max.z)).map(r=>r.key)}
            }""")
            print(tag, records[tag], coverage, flush=True)
            assert not coverage['missing'], tag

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
    if len(sys.argv) > 2:
        compare(out, out.parent/sys.argv[2], records)


if __name__ == '__main__':
    main()
