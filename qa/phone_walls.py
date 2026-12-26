"""Are the walls of the Metro stations in their colours on a phone?

Run .venv/bin/python -m qa.phone_walls STAGE.
Phones pack the baked light of a station tighter than computers do, and each
renderer reads that in its own way. This stands in a few stations as a phone, on
WebGPU and on the WebGL 2 fallback, and compares the mean colour of the picture
with the one in `EXPECTED`. Where a browser has no WebGPU, the first line of the
output says so and only the fallback counts.
"""
import argparse
from pathlib import Path

from qa.graphics import install
from qa.regional_rooms import expose_player
from qa.regional_selector import ROOT, chromium, pinned_city
from qa.webgpu_views import TAKE, VIEWS

# Red, green and blue of the whole picture, 0 to 255, on Balanced. People only move it by a few steps.
EXPECTED = {
    'metro-platform': [156, 142, 133],
    'metro-koivusaari': [105, 104, 111],
    'metro-university-hall': [154, 141, 129],
    'metro-sornainen': [111, 112, 107],
    'metro-tapiola': [119, 109, 106],
}
NEAR = 9
MEAN = """async view=>{
  const {api}=await (%s)(view),{stage,subway}=player
  subway.frame(performance.now(),0,{})
  const pixels=graphics.pixels(stage.display),sum=[0,0,0]
  for(let i=0;i<pixels.length;i++)if(i%%4<3)sum[i%%4]+=pixels[i]
  return {api,mean:sum.map(v=>Math.round(v*4/pixels.length)),fault:stage.gl.getError()}
}""" % TAKE


def colours(url, browser, query):
    page = browser.new_context(viewport=dict(width=844, height=390), is_mobile=True, has_touch=True).new_page()
    page.set_default_timeout(150000)
    expose_player(page)
    install(page)
    page.goto(url + query, wait_until='commit')
    page.wait_for_function('window.player?.subway?.cityJourney')
    page.evaluate('player.loading=true')
    found = {}
    for name in EXPECTED:
        shot = page.evaluate(MEAN, [VIEWS[name], 1, True])
        if shot['fault']:
            raise SystemExit(f'{name}: the graphics card complained')
        found[name] = shot['api'], shot['mean']
    page.context.close()
    return found


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('stage', type=Path)
    parser.add_argument('--web', type=Path, default=ROOT / 'web')
    args = parser.parse_args()
    wrong = []
    with pinned_city(args.stage, args.web) as url, chromium() as browser:
        for query in ('', '?webgl'):
            for name, (api, mean) in colours(url, browser, query).items():
                off = max(abs(a - b) for a, b in zip(mean, EXPECTED[name]))
                print(f'{api:8} {name:24} {mean}, expected {EXPECTED[name]}', flush=True)
                if off > NEAR:
                    wrong.append(f'{name} on {api}')
            if query == '' and api != 'WebGPU':
                print('This browser has no WebGPU, so only the fallback is checked.')
                break
    if wrong:
        raise SystemExit('Wrong colours: ' + ', '.join(wrong))


if __name__ == '__main__':
    main()
