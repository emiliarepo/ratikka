"""Capture steep banks and rock at eye height, and time the same frames.

Run PYTHONPATH=.:qa python -m qa.rock STAGE --out DIR [names] [--quality 0..3] [--measure].
STAGE is a pinned regional city. Each place is a fixed eye and target in local metres.
Two clients compare fairly with --web, which takes another built web folder.
"""
import argparse
import json
from pathlib import Path

from qa.metro_outer_views import HIDE, RENDER
from qa.regional_rooms import expose_player
from qa.regional_selector import ROOT, chromium, pinned_city

PLACES = {
    'finnoo-bank': (-13153.5, 1.75, 1980.4, -13149.3, 4.4, 1958.8),
    'soukka-cutting': (-15187.6, 27.46, 2937, -15198, 24.9, 2943),
    'espoonlahti-bank': (-16235.2, 16.14, 2237, -16213, 15.6, 2243),
    'kivenlahti-hall': (-17136.5, 15.58, 1635.9, -17148, 14.9, 1616),
    'elaintarha': (-420.5, 8.21, -1768.3, -412, 13.7, -1783),
    'elaintarha-ridge': (-518, 16.16, -1876.2, -512, 15.1, -1854),
    'kallio-tram': (-66, None, -1838, -69, 13, -1863),
    'metro-east-cutting': (6356, 20.33, -5105, 6356, 25.8, -5128),
    'siilitie': (5406.5, 15.51, -3903.3, 5415, 13.5, -3918),
    'forest-outcrop': (-2521.5, 21.79, -3364.7, -2513, 22.7, -3350),
    'grass-slope': (-2091.9, 11.53, -4888.5, -2072, 15.6, -4900),
    'grass-bank': (5847.1, 19.83, -4312.4, 5844, 24.1, -4324),
    'laajasalo-shore': (3570, 2, -127, 3580, 3, -138),
    'zoo-ridge': (2042, 26, -702, 2075, 19, -695),
}
TIME = """async count=>{
  const s=player.stage,gl=s.display.getContext(),ext=gl.getExtension('EXT_disjoint_timer_query_webgl2')
  const tick=()=>new Promise(requestAnimationFrame),gpu=[],cpu=[]
  let calls=0,triangles=0
  s.display.info.autoReset=false
  for(let i=-10;i<count;i++){
    const q=ext&&i>=0?gl.createQuery():null
    if(q)gl.beginQuery(ext.TIME_ELAPSED_EXT,q)
    s.display.info.reset()
    const at=performance.now()
    s.display.render(s.scene,s.camera)
    if(i>=0)cpu.push(performance.now()-at)
    if(q)gl.endQuery(ext.TIME_ELAPSED_EXT)
    calls=s.display.info.render.calls;triangles=s.display.info.render.triangles
    await tick()
    if(q){
      for(let n=0;n<90&&!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE);n++)await tick()
      gpu.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6)
      gl.deleteQuery(q)
    }
  }
  s.display.info.autoReset=true
  const mid=a=>a.length?+a.sort((x,y)=>x-y)[a.length>>1].toFixed(2):null
  return {gpu:mid(gpu),best:+Math.min(...gpu).toFixed(2),submit:mid(cpu),calls,triangles,...s.display.info.memory,
    build:+s.city.budget.peak.toFixed(1),heap:Math.round(performance.memory.usedJSHeapSize/1048576)}
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('names', nargs='*', default=[])
    parser.add_argument('--out', type=Path, default=ROOT/'.local/rock')
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--quality', type=int, choices=(0, 1, 2, 3), default=2, help='3 is Ultra')
    parser.add_argument('--season', default='summer', choices=('spring', 'summer', 'autumn', 'winter'))
    parser.add_argument('--weather', default='clouds', choices=('clear', 'clouds', 'rain'))
    parser.add_argument('--view', action='append', default=[], help='Six comma-separated numbers')
    parser.add_argument('--mobile', action='store_true')
    parser.add_argument('--measure', action='store_true')
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    places = {name: PLACES[name] for name in args.names or ([] if args.view else PLACES)}
    places.update({f'view-{i}': [float(n) for n in v.split(',')] for i, v in enumerate(args.view)})
    with pinned_city(args.stage, args.web.resolve()) as url, chromium() as browser:
        page = browser.new_page(viewport={'width': 1120, 'height': 700}, has_touch=args.mobile)
        page.set_default_timeout(180000)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('console', lambda m: errors.append(m.text[:3000]) if m.type == 'error' else None)
        expose_player(page)
        page.goto(url, wait_until='commit')
        page.wait_for_function('window.player?.subway?.cityJourney')
        page.add_style_tag(content=HIDE)
        page.evaluate("""([quality,season,mobile,weather])=>{
          player.loading=true;player.playing=false
          Object.assign(player.settings,{quality:Math.min(quality,2),ultra:quality===3,season,weather})
          player.stage.resize()
          if(mobile)player.stage.city.setMobile(true)
        }""", [args.quality, args.season, args.mobile, args.weather])
        for name, v in places.items():
            page.evaluate(RENDER, [list(v[:3]), list(v[3:])])
            page.locator('canvas').first.screenshot(path=str(args.out/f'{name}.png'))
            row = page.evaluate(TIME, 24) if args.measure else {}
            print(json.dumps(dict(name=name, **row)), flush=True)
        assert not errors, errors[:3]


if __name__ == '__main__':
    main()
