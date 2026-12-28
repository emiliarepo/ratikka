"""Are the walls of the Metro stations in their colours on a phone?

Run .venv/bin/python -m qa.phone_walls STAGE.
Phones pack the baked light of a station tighter than computers do. Compare
the mean colour of five phone views on WebGPU with the values in EXPECTED.
"""
import argparse
from pathlib import Path

from qa.graphics import install
from qa.regional_rooms import expose_player, open_stage
from qa.regional_selector import ROOT, chromium, pinned_city
from qa.webgpu_views import TAKE, VIEWS

# Median RGB of three Balanced phone views per station on 3.2.1. Passing people moved Tapiola by up to six.
EXPECTED = {
    'metro-platform': [140, 128, 120],
    'metro-koivusaari': [106, 105, 112],
    'metro-university-hall': [146, 134, 123],
    'metro-sornainen': [105, 106, 101],
    'metro-tapiola': [120, 111, 110],
}
NEAR = 9
MEAN = """async view=>{
  const {api}=await (%s)(view),{stage,subway}=player
  subway.frame(performance.now(),0,{})
  const pixels=graphics.pixels(stage.display),sum=[0,0,0]
  for(let i=0;i<pixels.length;i++)if(i%%4<3)sum[i%%4]+=pixels[i]
  return {api,mean:sum.map(v=>Math.round(v*4/pixels.length)),fault:stage.gl.getError()}
}""" % TAKE


def colours(url, browser):
    page = browser.new_context(viewport=dict(width=844, height=390), is_mobile=True, has_touch=True).new_page()
    page.set_default_timeout(150000)
    expose_player(page)
    install(page)
    open_stage(page, url)
    page.evaluate('player.loading=true')
    found = {}
    for name in EXPECTED:
        shot = page.evaluate(MEAN, [VIEWS[name], 1, True])
        if shot['fault']:
            raise SystemExit(f'{name}: the graphics card complained')
        if shot['api'] != 'WebGPU':
            raise SystemExit(f"Expected WebGPU, got {shot['api']}")
        found[name] = shot['mean']
    page.context.close()
    return found


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('stage', type=Path)
    parser.add_argument('--web', type=Path, default=ROOT / 'web')
    args = parser.parse_args()
    wrong = []
    with pinned_city(args.stage, args.web) as url, chromium() as browser:
        for name, mean in colours(url, browser).items():
            off = max(abs(a - b) for a, b in zip(mean, EXPECTED[name]))
            print(f'WebGPU {name:24} {mean}, expected {EXPECTED[name]}', flush=True)
            if off > NEAR:
                wrong.append(name)
    if wrong:
        raise SystemExit('Wrong colours: ' + ', '.join(wrong))


if __name__ == '__main__':
    main()
