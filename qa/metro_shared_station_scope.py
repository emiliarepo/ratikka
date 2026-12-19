"""Both real stations in one fresh browser and one normal Explore session sequence.

The chosen map entrance, physical contact/render ownership, and saved
topology must not be inherited from the previously visited station.
"""
from argparse import ArgumentParser
from datetime import datetime, timezone
from urllib.parse import urlparse
import json

from browser import chromium
from fleet_menu import ready
from metro_street_threshold import ANGLE, CENTRAL, INSTALL, route_walk, wait_key

KOIVU = 'n4107592801'
FLAGS = '?qa&central-street&central-kaivotalo&central-tram-island&koivusaari-street'
METRO_START = "ratikka.playing&&ratikka.game.walking&&!ratikka.loading"
ACTIVE = """()=>{
  const a=ratikka,s=a.stage,w=a.metro?.journey
  return {station:w?.station.id,walk:w?.walking,
    central:w?.mappedWalk?.contains([-317.3,-.8,-74.18]),
    koivu:w?.mappedWalk?.contains([-5040.63395,.34,733.01984]),
    roomDraws:window.scopedRoomDraws.filter(draw=>draw.station===w?.station.id)}
}"""
ROOM_WITNESS = """()=>{
  const a=ratikka,s=a.stage,render=s.display.render
  const c=s.centralStreet.bank.group,k=s.streetAccess.portals.atStation('1000119')[0].group
  window.scopedRoomDraws=[]
  s.display.render=function(scene,camera){
    const j=a.metro?.journey
    if(scene===a.metro?.scene&&j?.walking&&camera.isPerspectiveCamera){
      const rows=window.scopedRoomDraws
      const now={station:j.station.id,central:c.parent===scene,koivu:k.parent===scene}
      if(!rows.some(r=>r.station===now.station&&r.central===now.central&&r.koivu===now.koivu))rows.push(now)
    }
    return render.call(this,scene,camera)
  }
}"""


def start(page, door):
    page.get_by_role('button', name='Explore on foot').click()
    page.locator('#station').select_option(door)
    page.get_by_role('button', name='Start walking').click()
    page.wait_for_function(METRO_START)
    page.locator('#load').wait_for(state='hidden')
    start = page.evaluate('ratikka.game.walker')
    page.evaluate(INSTALL, door)
    page.locator('#world').focus()
    return start


def turn_in(page):
    target = f'()=>({ANGLE})(streetQA.e.bearing+Math.PI,streetQA.snapshot().pose.bearing)'
    turn = page.evaluate(target)
    if abs(turn)>.047:
        wait_key(page,'ArrowRight' if turn>0 else 'ArrowLeft',f'()=>Math.abs(({target})())<.045')


def central(page):
    first=start(page, CENTRAL)
    wait_key(page,'w','streetQA.snapshot().offset>1.8&&!streetQA.snapshot().metro')
    turn_in(page)
    wait_key(page,'d','()=>{const {e}=streetQA,p=streetQA.snapshot().pose;return (p.x-e.x)*Math.cos(e.bearing)+(p.z-e.z)*Math.sin(e.bearing)<-.83}')
    wait_key(page,'w','()=>{const q=streetQA.snapshot();return q.station==="1000103"&&q.pose.y<3.79}')
    state=page.evaluate(ACTIVE)
    assert state['station']=='1000103' and state['central'] and not state['koivu'] and not any(r['koivu'] for r in state['roomDraws']),state
    wait_key(page,'s','()=>{const q=streetQA.snapshot();return !q.metro&&q.offset>1.3}')
    assert page.evaluate('streetQA.retained().separation'),state
    page.keyboard.press('Escape')
    page.locator('[data-do=home]:visible').click()
    page.locator('#load').wait_for(state='hidden')
    return first,state


def koivu(page):
    first = start(page, KOIVU)
    rows = page.evaluate("""async()=>{
      const {sotkatieWorld:w,sotkatieShaftRun:r,sotkatieShaftRise:h}=await import('/metro/west/koivusaari-street.js'),
      {escalatorHeight:e}=await import('/metro/escalator/index.js');
      return [[-19.75,0,-13.6],[-19.75,0,-11.52],[-17.65,0,-9.6],[4.44,0,-7.43],
              [5.2,0,.9],[1.6,0,.9],[-14,e(r-14,r,h)-h,.9]].map((coord,i)=>({
        name:'Sotkatie-'+i,point:w(coord),radius:.28,heightTolerance:.30
      }));
    }""")
    route_walk(page,rows,lambda _:None)
    state=page.evaluate(ACTIVE)
    assert state['station']=='1000119' and state['koivu'] and not state['central'] and not any(r['central'] for r in state['roomDraws']),state
    assert any(r['koivu'] for r in state['roomDraws']),state
    return first,state


if __name__=='__main__':
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('base')
    parser.add_argument('--sokos',action='store_true',help='Also register both Sokos doors with one owned component')
    args=parser.parse_args()
    base=args.base.rstrip('/')
    url=urlparse(base)
    assert url.scheme=='http' and url.hostname in ('127.0.0.1','localhost') and not url.path
    with chromium() as browser:
        p=browser.new_page(viewport=dict(width=1320,height=820))
        p.clock.set_fixed_time(datetime(2026,12,17,10,0,tzinfo=timezone.utc))
        p.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:0,muted:true}));')
        errors=[]
        p.on('pageerror',lambda e: errors.append(str(e)))
        p.goto(base+'/'+FLAGS+('&central-sokos' if args.sokos else ''),wait_until='domcontentloaded')
        ready(p)
        p.wait_for_function('ratikka.subway?.data.stations.length===16')
        doors=p.evaluate('ratikka.stage.streetAccess.portals.doors.map(d=>[d.station,d.entrance])')
        expected=[['1000103',CENTRAL],['1000103','n2261292458'],['1000103','n1003278927'],['1000119',KOIVU]]
        if args.sokos:
            expected.extend([['1000103','n1110731829'],['1000103','n664317439']])
            assert p.evaluate("""()=>{
              const r=ratikka.stage.streetAccess.portals
              const e=r.doors.find(d=>d.entrance==='n1110731829')
              const s=r.doors.find(d=>d.entrance==='n664317439')
              return !!e&&!!s&&e.group===s.group&&r.components.filter(d=>d.group===e.group).length===1
            }""")
        assert sorted(doors)==sorted(expected),doors
        p.evaluate(ROOM_WITNESS)
        a,check_a=central(p)
        b,check_b=koivu(p)
        assert abs(a['x']-b['x'])>4000 and not errors,(a,b,errors)
        print(json.dumps(dict(doors=doors,central=check_a,koivusaari=check_b)),flush=True)
