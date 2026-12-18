"""Ordinary keyboard Explore through private University B and back."""
from argparse import ArgumentParser
from datetime import datetime,timezone
from pathlib import Path
from urllib.parse import urlparse
import json

from browser import chromium
from fleet_menu import ready
from metro_street_threshold import INSTALL,route_walk

parser=ArgumentParser(description=__doc__)
parser.add_argument('base')
parser.add_argument('--width',type=int,default=1320)
parser.add_argument('--quality',type=int,default=0)
parser.add_argument('--hall-only',action='store_true')
parser.add_argument('--out',type=Path,default=Path('.local/university-walks'))
args=parser.parse_args()
if urlparse(args.base).hostname not in ('localhost','127.0.0.1','::1'):
    parser.error('This candidate only runs on loopback.')
args.out.mkdir(parents=True,exist_ok=True)
door='n2246154380'
with chromium() as c:
    page=c.new_page(viewport=dict(width=args.width,height=844 if args.width<500 else 820))
    page.set_default_timeout(45000)
    page.clock.set_fixed_time(datetime(2026,12,17,10,0,tzinfo=timezone.utc))
    page.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:%d,muted:true}));'%args.quality)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('console',lambda m: errors.append(m.text) if 'Shader Error' in m.text or 'street shell' in m.text.lower() else None)
    page.goto(args.base.rstrip('/')+'/?qa&university-street',wait_until='domcontentloaded')
    ready(page)
    page.wait_for_function('ratikka.subway?.data.stations.length===16')
    page.get_by_role('button',name='Explore on foot').click()
    page.locator('#station').select_option(door)
    page.get_by_role('button',name='Start walking').click()
    page.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
    page.locator('#load').wait_for(state='hidden')
    print('start',page.evaluate(INSTALL,door),flush=True)
    page.locator('#world').focus()
    def shot(name):
        page.screenshot(path=args.out/f'b-{args.width}-q{args.quality}-{name}.png')
    shot('outside')
    data=page.evaluate("""async ()=>{
      const {universityBWalk:p}=await import('/metro/central/university-public-geometry.js')
      const upper=p.at(-3),lower=p.at(-2)
      const blend=t=>upper.map((x,i)=>x+(lower[i]-x)*t)
      const list=[
        ['threshold',[72.93,6.035,-255.86],.14,false,.16],
        ['vestibule',p[2],.17,true,.13],
        ['turn',p[3],.16,false,.13],
        ['ramp',p[4],.18,true,.26],
        ['hall-level',p[5],.21,false,.16],
        ['hall-toe',p[6],.21,false,.16],
        ['retail-sightline',p[7],.22,true,.15],
        ['outside-bank-turn',p[8],.18,false,.15],
        ['head-approach',p[9],.19,false,.15],
        ['bank-head',upper,.16,true,.19],
        ['bank-middle',blend(.5),.19,true,.29],
        ['bank-foot',lower,.22,true,.22],
        ['island',p.at(-1),.21,true,.15],
      ].map(([name,point,radius,capture,heightTolerance])=>({name,point,radius,capture,heightTolerance,steerEvery:3.8}))
      return {list,street:p[0]}
    }""")
    try:
        rows=data['list']
        route_walk(page,rows[:8] if args.hall_only else rows,shot)
        if not args.hall_only:
            turn=[dict(r,name='return-'+r['name'],capture=False) for r in rows[:-1][::-1]]
            turn.append(dict(name='street-return',point=data['street'],radius=.26,capture=True,heightTolerance=.17))
            route_walk(page,turn,shot)
    except Exception:
        print('failure',page.evaluate('streetQA.snapshot()'),errors,flush=True)
        shot('failure')
        raise
    receipt=page.evaluate("""()=>({frame:streetQA.snapshot(),seam:streetQA.seam,
        streetDepthClears:streetQA.clears.length,insideFrames:streetQA.renderStates.filter(r=>r.metro).length,
        preservedOutdoor:streetQA.retained().separation})""")
    print('metrics',json.dumps(receipt),'browser errors',errors,flush=True)
    (args.out/f'b-{args.width}-q{args.quality}.json').write_text(json.dumps(receipt,indent=2))
    assert len(receipt['seam'])==(1 if args.hall_only else 2)
    assert receipt['frame']['metro']==args.hall_only
    assert receipt['insideFrames']>5 and receipt['preservedOutdoor'] and receipt['streetDepthClears']==0
    assert all(s['metres']<.19 and s['angle']<.08 and s['pitch']<.04 for s in receipt['seam']),receipt
    assert not errors,errors
