"""Matched production cameras. Run before registration and again after it."""
import base64
import json
import math
import sys

from jokeri_gallery import TAKE, ROOT, OUT, chromium, serve

CAMERAS = {
    'square': ([-6591,-1760], [-6629,-1678]),
    'west': ([-7040,-1915], [-7048,-1882]),
    'library': ([-6548,-1645], [-6544,-1636]),
    'metro': ([-6666,-1655], [-6658,-1646]),
    'hall': ([-6595,-1803], [-6606,-1807]),
    'south': ([-6619.49,-1703.12], [-6625,-1697]),
    'wing': ([-6612.43,-1742.45], [-6621,-1745]),
    'tuas': ([-7013,-1898], [-7015,-1888]),
    'innovation': ([-7189,-1945], [-7192,-1935]),
    'fan': ([-6568,-1785], [-6568,-1749]),
    'bird': ([-6596,-1758], [-6629,-1678]),
}
# Keep the real loaded scene, moving only the overview camera after the walking frame.
OVERVIEW = """
  if(name==='bird'){
    s.camera.position.set(-6710,134,-1518)
    s.camera.lookAt(-6596,12,-1758)
    s.camera.updateMatrixWorld()
    s.optics.render(s.ctx,settings.quality)
  }
"""
CAPTURE = TAKE.replace('site ? .08', "name==='fan' ? .4 : site ? .08").replace('  const gl=s.gl', OVERVIEW+'  const gl=s.gl')
CAPTURE = CAPTURE[:CAPTURE.index('  function difference')] + """
  if(gl.getError()||s.city.failed.size||g.key!==key)throw Error('Render failed')
  return {pixels,eye:s.camera.position.toArray()}
}"""


def main(label):
    out = OUT/('aalto-'+label)
    out.mkdir(exist_ok=True, parents=True)
    records = {}
    with serve(ROOT/'web') as url, chromium() as client:
        for quality in (0, 2):
            page = client.new_page(viewport=dict(width=960, height=540),
                                   is_mobile=not quality, has_touch=not quality)
            page.goto(url+'/?qa')
            page.wait_for_function('window.__ratikkaSmoke', timeout=80000)
            smoke = page.evaluate('window.__ratikkaSmoke')
            assert smoke.startswith('PASS'), smoke
            page.evaluate("""q=>{
              ratikka.loading=true
              Object.assign(ratikka.settings,{quality:q,weather:'clear',
                shadows:!!q,optics:!!q,reflections:!!q})
            }""", quality)
            for name, (target, eye) in CAMERAS.items():
                for direction in (0, 1):
                    views = ['walk','cab','saloon'] if name in ('square','west') else ['walk']
                    for view in views:
                        for hz in (15, 60):
                            tag = f'{name}-{direction}-{view}-{quality}-{hz}'
                            result = page.evaluate(CAPTURE, [name,[None,target,eye],f'15-{direction}',view,hz])
                            (out/f'{tag}.png').write_bytes(base64.b64decode(result.pop('pixels')))
                            records[tag] = result['eye']
                            if hz == 60:
                                assert math.dist(records[tag],records[tag[:-2]+'15']) < .05
                            print(tag, records[tag], flush=True)
            page.close()
    (out/'results.json').write_text(json.dumps(records, indent=2))


if __name__ == '__main__':
    main(sys.argv[1])
