"""Tap every stop of the centre and Pasila on the phone map, and take its pictures.

    .venv/bin/python -m qa.phone_map STAGE [--web WEB] [--atlas kartta.rc] [--out DIR] [--pictures-only] [--desktop]

Runs the real trip page at 390 x 844 without the 3D game, so it is quick. `--atlas` shows a
map file from `compiler.cartography` before a city has it. `--desktop` takes only the
pictures, in a window of 1280 x 844.
"""
import argparse
from pathlib import Path
import re

from playwright.sync_api import sync_playwright

from qa.regional_selector import ROOT, pinned_city

BOOT = """async()=>{
  const [{file},{routesFrom},{dutyRoutes,DutyTable},{Session},{Ground},{fitBridges,section},{Pages}]=await Promise.all(
    ['town/ground/files','core/route','travel/duties','travel/session','town/ground/spatial','town/bridges/index','ui/pages'].map(p=>import('/'+p+'.js')))
  const [meta,paths,network,timetable]=await Promise.all(['city.json','paths.rc','network.rc','timetable.rc'].map(file))
  paths.bridges=fitBridges(paths.bridges,paths.routes)
  const routes=dutyRoutes(routesFrom(paths),paths.turns),table=new DutyTable(routes,timetable,paths.turns)
  const game=new Session(routes,table,new Ground(meta,paths,section))
  game.clock=12*3600;game.refresh();document.querySelector('#load').hidden=true
  window.pages=new Pages({stage:{meta,routes,network,table,game},settings:{time:43200,season:'summer',weather:'clear',live:false},
    today:{label:'',season:'summer'},bests:{},playing:false,setting(){}})
  pages.show('trip');window.trip=pages.trip??pages
}"""
# Line, middle and width of the view in metres. Without a place the whole line is shown.
VIEWS = {
    'centre': ('4-0', (300, -300, 900)), 'centre-wide': ('4-0', (300, -500, 1500)), 'inner-city': ('4-0', (300, -700, 3000)),
    'hakaniemi': ('3-0', (900, -1500, 900)), 'pasila': ('9-0', (-700, -3150, 900)), 'pasila-wide': ('9-0', (-700, -3150, 1500)),
    'line-4': ('4-0', None), 'line-15': ('15-0', None), 'lakes': ('15-0', (-11500, -8800, 9000)),
}
SHOW = """([key,at])=>{Object.assign(trip.form,{key,index:0,spot:null});trip.render('line');if(at)pages.map.focus(...at)}"""
# Every tram stop inside the visible part of the map, by name, and whether it has a dot.
STOPS = """async()=>{
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
  return pages.map.stops().map(({name,u,v,key,index})=>({name,u,v,key,index}))
}"""
WANTED = """([x,z,size])=>[...new Set(pages.directions.filter(d=>d.ride&&!d.metro&&!d.vehicle).flatMap(d=>d.stops)
  .filter(s=>Math.abs(s.x-x)<size*.45&&Math.abs(s.z-z)<size*.45).map(s=>s.name.replace(/ \\(M\\)$/,'').replace('Katajanokan term.','Katajanokan terminaali')))]"""


def taps(page, name, key, at):
    """Tap each dot in the open part of the map, and expect the page to show that stop."""
    page.evaluate(SHOW, [key, at])
    seen = page.evaluate(STOPS)
    # The visible part is 390 pixels wide and `size` metres high.
    missing = set(page.evaluate(WANTED, list(at)))-{s['name'] for s in seen}
    assert not missing, (name, 'no dot', missing)
    for i, a in enumerate(seen):
        for b in seen[i+1:]:
            gap = ((a['u']-b['u'])**2+(a['v']-b['v'])**2)**.5
            assert a['name'] == b['name'] or gap > 12, (name, a, b, gap)
    count = 0
    top = page.evaluate("document.querySelector('#page').getBoundingClientRect().top")
    for stop in seen:
        u, v = stop['u'], stop['v']
        free = page.evaluate("([x,y])=>document.elementFromPoint(x,y)?.matches('#atlas canvas')", [u, v])
        # A phone pulls a tap beside the copyright link onto the link.
        if not free or not (8 < u < 382 and 8 < v < top-45):
            continue
        page.touchscreen.tap(u, v)
        got = page.evaluate("""()=>{const f=trip.form,d=pages.directions.find(d=>d.key===f.key)
          return f.spot?.name??d.stops[f.index].name.replace(/ \\(M\\)$/,'')}""")
        assert got == stop['name'], (name, stop, got)
        count += 1
        page.evaluate(SHOW, [key, at])
        page.evaluate(STOPS)
    print(name, len({s['name'] for s in seen}), 'stops drawn,', count, 'tapped', flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('stage', type=Path)
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--atlas', type=Path)
    parser.add_argument('--out', type=Path, default=ROOT/'.local/phone-map/after')
    parser.add_argument('--pictures-only', action='store_true')
    parser.add_argument('--desktop', action='store_true')
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    errors, unnumbered = [], []
    with pinned_city(args.stage, args.web) as url, sync_playwright() as pw:
        browser = pw.chromium.launch(channel='chromium')
        phone = not args.desktop
        page = browser.new_page(viewport=dict(width=390 if phone else 1280, height=844), is_mobile=phone,
                                has_touch=phone, device_scale_factor=2 if phone else 1)
        page.on('pageerror', lambda e: errors.append(str(e)))

        def bare(route):
            answer = route.fetch()
            route.fulfill(response=answer, body=re.sub(r'<script type="module" src="[^"]*main.js"></script>', '', answer.text()))
        page.route(url+'/', bare)
        if args.atlas:
            page.route('**/kartta.rc', lambda r: r.fulfill(path=args.atlas, content_type='application/octet-stream'))
        page.goto(url+'/')
        page.evaluate(BOOT)
        page.wait_for_timeout(5000)
        for name, (key, at) in VIEWS.items():
            page.evaluate(SHOW, [key, at])
            page.wait_for_timeout(400)
            # An older build has no such list.
            missing = page.evaluate('pages.map.unnumbered?.()??[]')
            if missing:
                print(name, 'lines without a number:', *missing, flush=True)
            unnumbered += missing
            page.screenshot(path=args.out/f'{name}.png')
        if phone and not args.pictures_only:
            for name in ('centre', 'centre-wide', 'hakaniemi', 'pasila', 'pasila-wide'):
                taps(page, name, *VIEWS[name])
        browser.close()
    assert not errors, errors[:3]
    assert not unnumbered, unnumbered


if __name__ == '__main__':
    main()
