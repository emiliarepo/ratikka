"""Compare the speed of the live version with the coming one, once for each release.

Run .venv/bin/python -m qa.release_speed STAGE --before LIVE_WEB [--web WEB] [--rounds 3] [--out FILE].
Each round opens both builds, and every other round goes backwards. The last round uses a phone page.
FILE keeps each build of a round, so a run that was cut short goes on where it stopped. Three rounds take
about fifteen minutes on a quiet Mac. --one stops after one round, for a Mac that others use too.
Prints only what got slower in every round of a kind, and new stops.
"""
import argparse
import json
import os
import re
import statistics
import subprocess
from pathlib import Path

from qa.regional_rooms import expose_player, keep_step, open_stage, start_on
from qa.regional_selector import ROOT, chromium, pinned_city

SLOWER, STOP = .5, 50  # Milliseconds of a usual picture, and of the longest one.
# The tram street is fast and long enough to load new streets on the way.
PLACES = [dict(name='tram street', key='1-0', s=1200, hour=17.5, seconds=20, speed=14),
          dict(name='busy crossing', key='4-0', s=2250, hour=17, seconds=10),
          dict(name='underpass at Kumpula', key='11-0', s=7440, hour=12, seconds=12),
          dict(name='train through Pasila', key='P-0', s=2860, hour=8.2, seconds=14),
          # A long-distance train runs past here at up to 170 km/h, some ten metres from the player.
          dict(name='passing train', passes='Koivukylä', hour=12, seconds=16),
          dict(name='Metro ride', hall='Kamppi', hour=8, seconds=40)]
RUN = """async([places,phone])=>{
  const a=window.player,s=a.stage,b=a.subway,g=s.game,out=[]
  const tick=()=>new Promise(requestAnimationFrame),done=()=>s.display.backend.device.queue.onSubmittedWorkDone()
  const middle=l=>[...l].sort((x,y)=>x-y)[l.length>>1]
  a.loading=true;a.playing=false
  Object.assign(a.settings,{live:false,season:'autumn',weather:'clear'},phone?{}:{graphics:4,quality:2,ultra:false,resolution:1,shadows:true,optics:true,reflections:true})
  s.resize()
  for(const p of places){
    if(b?.world)b.end()
    let draw=dt=>s.frame(dt,{}),nearest,closest=Infinity
    if(p.hall){
      const j=b.cityJourney,index=j.service.forLine('M1')[0].stations.findIndex(x=>x.fi===p.hall)
      j.start({line:'M1',mode:'ride',index,direction:0,time:p.hour*3600})
      await b.preparePosition();b.occupy(false);b.world.choose('saloon');await b.settle()
      draw=dt=>b.frame(performance.now(),dt,{})
    }else if(p.passes){
      const [route,stop]=Object.values(g.routes).filter(r=>!r.far&&r.vehicle==='sm5').flatMap(r=>r.stops.map(q=>[r,q])).find(([,q])=>q.name===p.passes)
      const at=route.pose(stop.s),place=e=>g.routes[e.key].pose(e.s)
      const far=t=>g.table.at(t).find(e=>{if(!g.routes[e.key].far||e.speed<=25)return;const q=place(e);return Math.hypot(q.x-at.x,q.z-at.z)<60})
      let time=p.hour*3600
      while(!far(time))if((time+=1)>p.hour*3600+36000)throw Error('No train passes '+p.passes)
      const x=at.x-at.tz*2.6*stop.side,z=at.z+at.tx*2.6*stop.side
      // Look towards the train while it comes.
      const {uid}=far(time),from=place(g.table.at(time-5).find(e=>e.uid===uid))
      await s.prepareEmergence({x,z,tx:at.tx,tz:at.tz})
      g.startOnFoot(time-9,{x,y:s.city.ground.surface(x,z,at.y+.6).y,z,bearing:Math.atan2(from.x-x,z-from.z),pitch:0})
      nearest=()=>Math.min(...g.traffic.filter(e=>e.stock==='kauko').map(e=>{const q=place(e);return Math.hypot(q.x-x,q.z-z)}))
    }else await s.prepare({mode:'drive',key:p.key,time:p.hour*3600,s:p.s,view:'chase'})
    for(let i=0;i<60;i++){await tick();draw(0)}
    const whole=[]
    for(let i=0;i<80;i++){await tick();const t=performance.now();draw(0);await done();whole.push(performance.now()-t)}
    let passed=0
    const script=[],began=performance.now();let then=began
    while(performance.now()-began<p.seconds*1000){
      await tick()
      const t=performance.now(),dt=Math.min(.1,(t-then)/1000)
      if(p.key)Object.assign(g.train,{speed:p.speed??8,holding:false})
      draw(dt);then=t
      script.push(performance.now()-t)
      if(nearest){const d=nearest();if(d<closest){closest=d;passed=script.length}}
    }
    out.push({name:p.name,script:middle(script),whole:middle(whole),late:[...script].sort((x,y)=>x-y)[Math.floor(script.length*.99)],stops:script.map((ms,i)=>[ms,i]).filter(([ms])=>ms>30).sort((x,y)=>y[0]-x[0]).slice(0,5)
      .map(([ms,i])=>[Math.round(ms),Math.round(100*i/script.length)]),failed:s.city.failed.size,...nearest&&{closest:Math.round(closest),passed:Math.round(100*passed/script.length),beside:Math.round(Math.max(...script.slice(Math.max(0,passed-90),passed+90)))}})
  }
  return out
}"""


def idle():
    """How many percent of the processor nobody uses, before a build is opened. macOS only."""
    shares = re.findall(r'([\d.]+)% idle', subprocess.run(['top', '-l', '2', '-s', '4', '-n', '0'], capture_output=True, text=True).stdout)
    return round(float(shares[-1])) if shares else None


def ride(stage, web, phone):
    free = idle()
    shape = dict(viewport=dict(width=390, height=844), device_scale_factor=2, is_mobile=True, has_touch=True) if phone \
        else dict(viewport=dict(width=1200, height=750))
    with pinned_city(stage, web) as url, chromium() as browser:
        page = browser.new_page(**shape)
        page.set_default_timeout(150000)
        expose_player(page)
        if not phone:
            start_on(page, 4)
        open_stage(page, url)
        keep_step(page)
        return dict(places=page.evaluate(RUN, [PLACES, phone]), load=os.getloadavg()[0], idle=free)


def report(rounds):
    """What got slower in every round of a kind, and stops that the live version did not have in any."""
    lines = []
    for phone in (False, True):
        mine = [r for r in rounds if r['phone'] == phone]
        for i, place in enumerate(PLACES if mine else []):
            pairs = [(r['before']['places'][i], r['after']['places'][i]) for r in mine]
            where = f"{'phone' if phone else 'High'}, {place['name']}"
            for part in ('script', 'whole'):
                more = [b[part] - a[part] for a, b in pairs]
                if min(more) > SLOWER:
                    was = statistics.median(a[part] for a, _ in pairs)
                    lines.append(f'{where}: {part} {was:.1f} ms became {was + statistics.median(more):.1f} ms')
            worst = [max((ms for r in pairs for ms, _ in r[side]['stops']), default=0) for side in (0, 1)]
            if worst[1] > STOP and worst[1] > 1.3 * worst[0]:
                lines.append(f'{where}: longest stop {worst[0]} ms became {worst[1]} ms')
            if sum(b['failed'] for _, b in pairs):
                lines.append(f'{where}: tiles failed to load')
    return lines


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('stage', type=Path)
    parser.add_argument('--before', type=Path, required=True)
    parser.add_argument('--web', type=Path, default=ROOT / 'web')
    parser.add_argument('--rounds', type=int, default=3)
    parser.add_argument('--out', type=Path, default=ROOT / '.local/release-speed.json')
    parser.add_argument('--one', action='store_true', help='stop after one more round')
    args = parser.parse_args()
    rounds = json.loads(args.out.read_text()) if args.out.exists() else []
    args.out.parent.mkdir(parents=True, exist_ok=True)
    for i in range(args.rounds):
        phone, order = i == args.rounds - 1, [('before', args.before), ('after', args.web)]
        if i == len(rounds):
            rounds.append(dict(phone=phone))
        row = rounds[i]
        if 'before' in row and 'after' in row:
            continue
        for name, web in order if i % 2 == 0 else order[::-1]:
            if name not in row:
                row[name] = ride(args.stage, web, phone)
                args.out.write_text(json.dumps(rounds))
        for name in ('before', 'after'):
            print(i + 1, 'phone' if phone else 'High', name, f"idle {row[name]['idle']} %, load {row[name]['load']:.0f}", '; '.join(
                f"{p['name']} {p['script']:.1f}/{p['whole']:.1f} ms, stops {p['stops'][:3]}"
                + (f", {p['closest']} m at {p['passed']} %, worst beside it {p['beside']} ms" if 'closest' in p else '') for p in row[name]['places']), flush=True)
        if args.one:
            break
    if len(rounds) == args.rounds:
        print('\n'.join(report(rounds)) or 'Nothing got slower.')
