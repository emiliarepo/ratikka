"""Change trips through the map as a phone does, and count the bytes on the graphics card before and after each.

Every buffer and texture that the page asks the graphics driver for is counted from the
moment it is made until it is destroyed. After a round trip the count must be back where it was.

    PYTHONPATH=.:qa .venv/bin/python -m qa.trip_memory STAGE [--web WEB] [--webgl] [--rounds 3] [--what]
"""
import argparse
import json
from pathlib import Path

from qa.graphics import COUNT_BYTES
from qa.regional_selector import ROOT, chromium, pinned_city

PREFERENCES = dict(live=False, season='winter', weather='overcast', quality=0, ultra=False, shadows=False, reflections=False,
                   optics=False, resolution=1, reduced=True, touch=True)

TRIPS = [('walk', '13-0', 'Korkeasaari'), ('ride', '12-1', 'Hakaniemi'), ('ride', 'P-0', 'Kivistö'), ('walk', '15-0', 'Keilaniemi')]

CHANGE = """async ([mode,key,name])=>{
  const a=window.ratikka,tick=()=>new Promise(requestAnimationFrame),{log}=graphicsBytes
  if(a.playing){a.open('trip');for(let i=0;i<40;i++)await tick()}
  const map=log.total;log.peak=log.total
  const routes=a.stage.routes,has=k=>routes[k]?.stops.findIndex(s=>s.name.includes(name))??-1
  const line=has(key)>=0?key:Object.keys(routes).find(k=>has(k)>=0)
  if(!line)return {missing:name}
  await a.start({mode,key:line,index:has(line),time:11*3600})
  const change=log.peak
  const until=performance.now()+6000;while(performance.now()<until)await tick()
  const mb=n=>Math.round(n/1e5)/10,kinds=Object.fromEntries(Object.entries(log.kinds).filter(([,n])=>n>4e5).sort((x,y)=>y[1]-x[1]).map(([k,n])=>[k,mb(n)]))
  const {memory}=a.stage.display.info
  return {trip:mode+' '+line+' '+name,playing:a.playing,map:mb(map),peak:mb(change),now:mb(log.total),geometries:memory.geometries,textures:memory.textures,programs:memory.programs??a.stage.display.info.programs?.length,lost:log.lost,kinds}
}"""

LARGEST = """()=>{const rows=[...graphicsBytes.held].map(([o,[n,k]])=>[n,k,(o.label??'')+(o.width?' '+o.width+'×'+o.height+'×'+(o.depthOrArrayLayers??1)+' mips '+o.mipLevelCount+' samples '+o.sampleCount:'')])
  return rows.sort((a,b)=>b[0]-a[0]).slice(0,45).map(([n,k,l])=>(n/1e6).toFixed(2)+' '+k+' '+l)}"""


def run(stage, web, webgl=False, rounds=3, what=False):
    totals = {}
    with pinned_city(stage, web) as url, chromium() as browser:
        page = browser.new_context(viewport=dict(width=420, height=746), device_scale_factor=3, is_mobile=True, has_touch=True).new_page()
        page.set_default_timeout(150000)
        page.on('pageerror', lambda e: print('page:', str(e)[:300], flush=True))
        page.on('console', lambda m: m.type == 'error' and print('page:', m.text[:300], flush=True))
        page.add_init_script(f'({COUNT_BYTES})()')
        page.add_init_script(f"localStorage['ratikka.v1.preferences']??={json.dumps(json.dumps(PREFERENCES))}")
        tools = page.context.new_cdp_session(page)

        def script():
            """Megabytes of script: all before a clean-up, then objects and the arrays outside them."""
            use = tools.send('Runtime.getHeapUsage')
            before = round((use['usedSize']+use.get('backingStorageSize', 0))/1e6)
            tools.send('HeapProfiler.collectGarbage')
            use = tools.send('Runtime.getHeapUsage')
            return before, round(use['usedSize']/1e6), round(use.get('backingStorageSize', 0)/1e6)

        page.goto(url+'?qa'+('&webgl' if webgl else ''), wait_until='commit')
        page.wait_for_function('window.ratikka?.stage&&!ratikka.loading')
        for n in range(rounds):
            for trip in TRIPS:
                row = page.evaluate(CHANGE, trip)
                kinds = row.pop('kinds', {})
                row['uncollected'], row['objects'], row['arrays'] = script()
                print(n+1, row, flush=True)
                if what:
                    print('   ', kinds, flush=True)
                totals.setdefault(row.get('trip'), []).append((row.get('now'), row['objects'], row['arrays']))
        if what:
            print(*page.evaluate(LARGEST), sep='\n')
    return totals


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('stage', type=Path)
    parser.add_argument('--web', type=Path, default=ROOT / 'web')
    parser.add_argument('--webgl', action='store_true')
    parser.add_argument('--rounds', type=int, default=3)
    parser.add_argument('--what', action='store_true', help='Also list what holds the memory')
    args = parser.parse_args()
    for trip, totals in run(args.stage, args.web, args.webgl, args.rounds, args.what).items():
        print(trip, totals)
