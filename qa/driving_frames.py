"""Run python -m qa.driving_frames PACKAGE [--web web] on a pinned regional city."""

import argparse
import statistics
from pathlib import Path

from qa.metro_planner import launch_metro, select_metro
from qa.regional_rooms import expose_player
from qa.regional_selector import ROOT, chromium, pinned_city

# Drive a fixed amount of simulation per browser callback. Measure the callback
# interval separately from the time spent inside the game's frame handler.
DRIVE = """async ([tram,frames])=>{
  const intervals=[],handler=[],s=player.stage,j=tram?null:player.metro.journey
  const start=tram?s.game.train.s:j.train.s
  let last=0
  for(let i=0;i<frames;i++){
    await new Promise(requestAnimationFrame)
    const t=performance.now()
    if(i>20)intervals.push(t-last)
    last=t
    if(tram)s.frame(1/30,{power:.9,forward:1})
    else player.subway.frame(t,1/30,{power:1,forward:1})
    handler.push(performance.now()-t)
  }
  if(s.display.getContext().getError()||s.city.failed.size)throw Error('Rendering or streaming failure')
  const distance=(tram?s.game.train.s:j.train.s)-start
  if(!(distance>10))throw Error('Drive stalled')
  return {intervals,handler,distance}
}"""


def measure(page, tram, frames=320):
    page.wait_for_function('window.player?.subway?.cityJourney')
    if tram:
        page.evaluate("""async()=>{
          player.loading=true
          await player.stage.prepare({mode:'drive',key:'12-0',time:43200,s:300,view:'cab'})
        }""")
    else:
        page.evaluate("()=>{window.ratikka=player}")
        select_metro(page, 'drive', 5, 1, 'M1')
        launch_metro(page, 'drive', 'M1')
        page.locator('#load').wait_for(state='hidden')
        page.evaluate("""()=>{
          player.frame=()=>{}
          const j=player.metro.journey,start=j.train.s
          if(j.train.doors===1)j.toggleDoors()
          for(let i=0;i<2000&&j.train.s-start<20;i++)j.advance(.1,{power:1})
        }""")
    session = page.context.new_cdp_session(page)
    session.send('HeapProfiler.collectGarbage')
    usage = session.send('Runtime.getHeapUsage')
    mib = (usage['usedSize'] + usage['backingStorageSize']) / 2**20
    result = page.evaluate(DRIVE, [tram, frames])
    print('12' if tram else 'M1', round(result['distance'], 1), 'm', round(mib, 1), 'MiB JS and backing storage')
    for key in ('intervals', 'handler'):
        values = sorted(result[key])
        print(key, 'median/p95/max ms', *(round(v, 2) for v in (
            statistics.median(values), values[int(len(values)*.95)], values[-1])))
    gaps = result['intervals']
    worst = max(range(len(gaps)), key=gaps.__getitem__)
    print('intervals over 24 ms', sum(dt > 24 for dt in gaps), 'of', len(gaps),
          'longest gap after frame', worst + 20)
    session.detach()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('package', type=Path)
    parser.add_argument('--web', type=Path, default=ROOT / 'web')
    parser.add_argument('--long', action='store_true', help='Drive through the city centre and the next tunnel sections')
    args = parser.parse_args()
    frames = 1250 if args.long else 320
    with pinned_city(args.package.resolve(), args.web.resolve()) as url, chromium() as browser:
        page = browser.new_page(viewport={'width': 1440, 'height': 900})
        page.set_default_timeout(120000)
        expose_player(page)
        page.goto(url, wait_until='commit')
        measure(page, True, frames)
        page.reload(wait_until='commit')
        measure(page, False, frames)
