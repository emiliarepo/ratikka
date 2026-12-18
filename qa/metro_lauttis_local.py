"""Walk both independently mapped mall doors to/from the same B hall.

Only against the unpacked loopback candidate, at noon Helsinki; this test
neither proves public opening hours nor flattens unopened mall entrances.
"""
from argparse import ArgumentParser
from datetime import datetime, timezone
import json
from pathlib import Path
from urllib.parse import urlparse
from browser import chromium
from fleet_menu import ready
from metro_street_threshold import INSTALL, route_walk

parser=ArgumentParser(description=__doc__)
parser.add_argument('base')
parser.add_argument('side',choices=['west','east'])
parser.add_argument('--width',type=int,default=1320)
parser.add_argument('--quality',type=int,default=0)
args=parser.parse_args()
assert urlparse(args.base).hostname in ('localhost','127.0.0.1','::1')
east=args.side=='east'
key='n3407718427' if east else 'n4418310984'
out=Path('.local/captures')/f'lauttis-{args.side}-{args.width}'
out.mkdir(parents=True,exist_ok=True)
with chromium() as c:
    page=c.new_page(viewport={'width':args.width,'height':820});page.set_default_timeout(45000)
    page.clock.set_fixed_time(datetime(2026,12,17,10,0,tzinfo=timezone.utc))
    page.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:%d,muted:true}));'%args.quality)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text) if 'Shader Error' in m.text else None)
    page.goto(args.base+'/?qa&lauttasaari-street&lauttis-upper-qa',wait_until='domcontentloaded')
    ready(page);page.wait_for_function('ratikka.subway?.data.stations.length===16')
    page.get_by_role('button',name='Explore on foot').click()
    page.locator('#station').select_option(key)
    page.get_by_role('button',name='Start walking').click()
    page.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
    page.locator('#world').focus();page.locator('#load').wait_for(state='hidden')
    install=INSTALL.replace('const e=a.subway.points.find(e=>e.entrance===key)',
      'const {point,outward}=s.streetAccess.portals.doors.find(d=>d.entrance===key).threshold; const e={x:point[0],y:point[1],z:point[2],bearing:outward}')
    start=page.evaluate(install,key)
    print('start',start,flush=True)
    data=page.evaluate('''async key=>{
      const {lauttisLink:m,lauttisUpperEast:e}=await import('/metro/west/lauttasaari-street.js')
      const station=ratikka.stage.streetAccess.portals.atStation('1000118'),door=station.find(d=>d.entrance===key)
      if(station.some(d=>d.entrance==='n14431253795')||new Set(station.map(d=>d.group)).size!==2)throw Error('Wrong physical groups or unsupported lane')
      const {point:[x,y,z],outward:a}=door.threshold,at=d=>[x+Math.sin(a)*d,y,z-Math.cos(a)*d]
      const q=(name,point,capture=false,radius=.28)=>({name,point,capture,radius,heightTolerance:.25})
      const gallery=key===e?[q('market-east',[-3590.262,y,1092.837],true),q('east-bend',[-3608.617,y,1096.916])]:[q('market-west',[-3628.873,y,1093.258],true)]
      const links=[q('concourse-junction',[-3611.622,y,1097.256],true),q('bank-bend',[-3612.219,y,1099.137])],
        hall=[q('side-gallery',[-3625.89,4.69,1101.397]),q('second-gallery-bend',[-3633.811,4.69,1102.731]),
          q('mall-side-hall',[-3638.029,4.69,1108.060],true),q('shared-B-ticket-hall',[-3643.848,4.69,1110.701],true)]
      const f=(up)=>{const d=m.lanesC[up?0:1];return (up?[-1.17,1.13,m.run-.92,m.run+1.18]:[m.run+1.18,m.run-.92,1.13,-1.17]).map((s,i)=>
        q((up?'up':'down')+'-mall-'+i,m.xyz(s,d),i===1,.23))}
      return [q('outer-door',at(.89),true),q('past-outer-door',at(-.56),true),...gallery,...links,...f(false),...hall,
        ...hall.slice(0,-1).reverse(),...f(true),...links.slice().reverse(),...gallery.slice().reverse(),q('return-door',at(-.56)),q('same-side-pavement',at(1.67),true)]
    }''',key)
    try:
        arrived=route_walk(page,data,lambda n:page.screenshot(path=out/f'{n}.png'))
        r=page.evaluate('''()=>({final:streetQA.snapshot(),crossed:streetQA.seam,depth:streetQA.clears,retain:streetQA.retained()})''')
        print(json.dumps({'door':key,'waypoints':len(arrived),'result':r,'errors':errors}),flush=True)
        assert not errors and not r['final']['metro'] and len(r['crossed'])==2 and not r['depth'],r
        assert all(s['metres']<.18 and s['angle']<.035 and s['pitch']<.025 for s in r['crossed']),r
        assert r['retain']['separation']
    except Exception:
        print('failure',page.evaluate('streetQA.snapshot()'),errors,flush=True)
        page.screenshot(path=out/'failure.png')
        raise
