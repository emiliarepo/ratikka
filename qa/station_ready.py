"""Start trips at every Metro station, ride past them at speed and walk in, and check that none is drawn unfinished.

    python -m qa.station_ready CITY [--pictures FOLDER]
"""
from argparse import ArgumentParser
import json
from pathlib import Path

from qa.browser import ROOT, chromium
from qa.regional_rooms import expose_player
from qa.regional_selector import pinned_city

WATCH = """async ()=>{
  const {works,NEED}=await import('/core/works.js')
  const a=player,s=a.stage,hosts=new Map(a.subway.network.stations.group.children.map(g=>[g.userData.stationId,g]))
  const seen={drawn:0,covers:0,longest:0,bad:[]}
  const mean=(p,i)=>p.reduce((sum,v)=>sum+v[i],0)/p.length
  // Look at the scene at the moment it is drawn, unless the loading cover hides it.
  const before=s.scene.onBeforeRender
  s.scene.onBeforeRender=(...args)=>{
    before.apply(s.scene,args)
    if(a.loading||works.settling||!a.metro)return
    seen.drawn++
    const e=s.camera.position
    for(const st of s.metro.stations){
      const host=hosts.get(st.id),[x,y,z]=[0,1,2].map(i=>mean(st.platform,i))
      if(host&&Math.hypot(e.x-x,e.z-z)<NEED&&Math.abs(e.y-y)<8&&!(host.visible&&host.children.length))
        seen.bad.push(st.fi+' '+Math.round(Math.hypot(e.x-x,e.z-z)))
    }
  }
  const load=a.loadJourney.bind(a)
  a.loadJourney=async(label,...rest)=>{
    const from=performance.now()
    if(label==='Preparing the station')seen.covers++
    await load(label,...rest)
    seen.longest=Math.max(seen.longest,performance.now()-from)
  }
  window.seen=seen
}"""

START = """async ({line,direction,index})=>{
  const a=player,j=a.subway.cityJourney,wait=ms=>new Promise(done=>setTimeout(done,ms))
  const from=performance.now()
  a.subway.launch({mode:'walk',direction,index,time:36000,line})
  await wait(0)
  while(a.loading)await wait(10)
  const took=performance.now()-from
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
  return {at:j.station.fi,took:Math.round(took),stops:j.route.stops.length}
}"""

PASS = """async ({direction,index,rate,seconds})=>{
  const a=player,j=a.subway.cityJourney,wait=ms=>new Promise(done=>setTimeout(done,ms))
  a.subway.launch({mode:'ride',direction,index,time:36000,line:'M1'})
  while(a.loading||!j.train)await wait(20)
  const end=performance.now()+seconds*1000
  while(performance.now()<end&&j.train){j.rate=rate;await wait(50)}
  const at=j.station.fi
  // Leave in the middle of whatever is being built.
  a.subway.end()
  return at
}"""


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('--web', type=Path, default=ROOT / 'web')
    parser.add_argument('--phone', action='store_true')
    parser.add_argument('--pictures', type=Path)
    parser.add_argument('--only', choices=('starts', 'rides'))
    args = parser.parse_args()
    with pinned_city(args.stage, args.web) as url, chromium() as browser:
        size = {'width': 844, 'height': 390} if args.phone else {'width': 960, 'height': 600}
        page = browser.new_page(viewport=size, has_touch=args.phone, is_mobile=args.phone)
        page.set_default_timeout(120000)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        expose_player(page)
        # A phone waits for a choice in the menu before it builds anything, so the check goes past the menu.
        page.goto(url + '/?stage' if args.phone else url, wait_until='commit')
        page.wait_for_function('window.player?.stage')
        page.locator('#load').wait_for(state='hidden')
        # A phone builds the Metro only when somebody comes near it.
        page.evaluate('player.connectMetro().then(()=>{})')
        page.wait_for_function('window.player.subway?.cityJourney')
        page.locator('#load').wait_for(state='hidden')
        page.evaluate(WATCH)
        if args.only != 'rides':
            index, stops, order = 0, 1, []
            while index < stops:
                # Hop across the line, so that hardly any station is built already.
                got = page.evaluate(START, dict(line='M1', direction=0, index=index))
                stops = got['stops']
                order.append(f"{got['at']} {got['took']}")
                if args.pictures:
                    args.pictures.mkdir(parents=True, exist_ok=True)
                    page.locator('#load').wait_for(state='hidden')
                    page.screenshot(path=args.pictures / f"{index:02} {got['at']}.png")
                index += 1
            print('Started at, with milliseconds behind the cover:', ', '.join(order))
        if args.only != 'starts':
            for index in (8, 12):
                print('Rode past', page.evaluate(PASS, dict(direction=0, index=index, rate=8, seconds=14)))
        seen = page.evaluate('seen')
        print(json.dumps({**seen, 'bad': seen['bad'][:10], 'errors': errors[:5]}, ensure_ascii=False))
        assert seen['drawn'] and not seen['bad'] and not errors
