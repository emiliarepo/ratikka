"""One ordinary Explore ride through Hakaniemi B's actual street-to-hall lift."""
from argparse import ArgumentParser
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse
import json

from browser import chromium
from fleet_menu import ready
from metro_combined_pilots import require_packaged_revision
from metro_street_threshold import INSTALL, phase_receipt, route_walk

parser=ArgumentParser(description=__doc__)
parser.add_argument('base')
args=parser.parse_args()
assert urlparse(args.base).hostname in ('localhost','127.0.0.1','::1')
out=Path('.local/captures/hakaniemi-b-street-lift')
out.mkdir(parents=True,exist_ok=True)
with chromium() as browser:
    page=browser.new_page(viewport=dict(width=1320,height=820))
    page.set_default_timeout(45000)
    page.clock.set_fixed_time(datetime(2026,12,17,10,0,tzinfo=timezone.utc))
    page.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:2,muted:true}));')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda e:errors.append(e.text) if e.type=='error' and 'shader' in e.text.lower() else None)
    page.goto(args.base.rstrip('/')+'/?qa&hakaniemi-north&hakaniemi-b-street-lift',wait_until='domcontentloaded')
    require_packaged_revision(page)
    ready(page)
    page.wait_for_function("ratikka.subway?.data.stations.length===16&&typeof ratikka.stage.streetAccess?.portals.atStation('1000105')[0]?.contact.interaction==='function'")
    page.get_by_role('button',name='Explore on foot').click()
    choices=page.locator('#station option').evaluate_all("q=>q.filter(x=>x.textContent.includes('Hakaniemi')&&x.value.startsWith('n')).map(x=>x.value)")
    assert set(choices)=={'n189412266','n10719145719'},choices
    door='n10719145719'
    page.locator('#station').select_option(door)
    page.get_by_role('button',name='Start walking').click()
    page.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
    page.locator('#load').wait_for(state='hidden')
    page.locator('#world').focus()
    start=page.evaluate(INSTALL,door)
    assert not start['metro'] and start['offset']>1.3,start
    outdoor=phase_receipt(page)
    print('start',start,flush=True)
    data=page.evaluate("""()=>{
      const B=ratikka.stage.streetAccess.portals.atStation('1000105').find(d=>d.label==='B')
      let point=d=>[B.threshold.point[0]-d*Math.sin(B.threshold.outward),B.threshold.point[1],
        B.threshold.point[2]+d*Math.cos(B.threshold.outward)]
      const c=(name,point,capture=false,radius=.115,steerEvery=1.5)=>
        ({name,point,capture,radius,steerEvery,heightTolerance:.165})
      return {board:[c('original-B-sill',point(.19)),c('original-B-inside',point(.48)),
        c('flat-vestibule-before-stairs',[217.24,5.92,-1274.37]),c('right-hand-branch',[218.82,5.92,-1275.33]),
        c('signed-B-lift-from-vestibule',[220.166,5.92,-1276.91],true),
        c('inside-actual-street-lift',[220.1341,5.92,-1278.82],true)],
        finish:[c('hall-side-opposite-doors',[220.1341,.66,-1280.59],true),
        c('same-native-K1-transfer',[222.406,.66,-1281.75],true)]}
    }""")
    def shot(name):
        page.screenshot(path=out/(name+'.png'),timeout=14000)
    try:
        route_walk(page,data['board'],shot)
        action=page.locator('#metro-actions button[data-do=station-lift]').filter(has_text='To ticket hall')
        action.wait_for(state='visible')
        page.wait_for_function("""()=>{
          const p=streetQA.snapshot().pose,k=[p.x,p.y,p.z,p.bearing,p.pitch].join(' ')
          const c=window.BStill??(window.BStill={k,n:0})
          if(c.k!==k){c.k=k;c.n=0}
          return ++c.n>7
        }""")
        page.evaluate("""()=>{
          window.BRide=[];window.BRideActive=true
          function loop(){if(!BRideActive)return;BRide.push(streetQA.snapshot());requestAnimationFrame(loop)}
          requestAnimationFrame(loop)
        }""")
        page.keyboard.press('e')
        page.wait_for_function("Math.abs(streetQA.snapshot().pose.y-.66)<.005&&document.querySelector('[data-do=station-lift]')?.textContent.includes('Porthaninkatu')")
        rows=page.evaluate("()=>{BRideActive=false;return BRide}")
        assert len(rows)>65
        assert all(r['metro'] and r['station']=='1000105' and not r['loading'] and r['play'] for r in rows)
        first=rows[0]['pose']
        assert all(all(abs(r['pose'][k]-first[k])<.001 for k in ('x','z','bearing','pitch')) for r in rows)
        max_step=max(abs(p['pose']['y']-q['pose']['y']) for p,q in zip(rows,rows[1:]))
        assert first['y']-rows[-1]['pose']['y']>5.24 and max_step<.18,rows[-1]
        route_walk(page,data['finish'],shot)
        r=page.evaluate("""()=>({end:streetQA.snapshot(),seams:streetQA.seam,depth:streetQA.clears.length,
          retained:streetQA.retained(),cityFrames:streetQA.renderStates.length,playing:ratikka.playing})""")
        assert r['end']['station']=='1000105' and r['end']['metro'] and r['end']['play'] and not r['end']['loading']
        assert abs(r['end']['pose']['y']-.66)<.02
        assert all(r['retained'][k] for k in ('separation','roads','table','fleet','stage','city','scene','surfaceCamera','metroService')),r
        assert len(r['seams'])==1 and r['seams'][0]['inward'] and r['seams'][0]['metres']<.15 and r['seams'][0]['angle']<.026
        assert not errors and not r['depth'] and r['cityFrames']>5
        print(json.dumps(dict(outdoor=outdoor,layout='B ground → first public through-car → K1 (not the island)',
            poses=len(rows),maxStep=max_step,rideStart=first,rideEnd=rows[-1]['pose'],result=r,errors=errors)),flush=True)
    except Exception:
        print('failure',page.evaluate('streetQA.snapshot()'),errors,flush=True)
        shot('failed')
        raise
