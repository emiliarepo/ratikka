"""Loopback-only ordinary Explore checks for the Hakaniemi north candidate.

This test walks the physical stair branches, not the (as yet unimplemented)
accessible lift. It measures the real street seam and repeated ordinary
movement; it does not grant all-entrance or visual-release acceptance.
"""
from argparse import ArgumentParser
from urllib.parse import urlparse
from datetime import datetime,timezone
from pathlib import Path
import json
from browser import chromium
from fleet_menu import ready
from metro_street_threshold import INSTALL,route_walk
parser=ArgumentParser(description=__doc__)
parser.add_argument('base')
parser.add_argument('letter',choices=['A','B'])
parser.add_argument('--hall-only',action='store_true')
parser.add_argument('--combined',action='store_true')
parser.add_argument('--width',type=int,default=1320)
parser.add_argument('--quality',type=int,default=0)
parser.add_argument('--out',type=Path,default=Path('.local/hakaniemi-walks'))
args=parser.parse_args()
letter,base=args.letter,args.base.rstrip('/')
if urlparse(base).hostname not in ('localhost','127.0.0.1','::1'):
    parser.error('The fixture may be tested only on loopback.')
doorid={'A':'n189412266','B':'n10719145719'}[letter]
hall_only=args.hall_only
out=args.out
out.mkdir(parents=True,exist_ok=True)
with chromium() as c:
 p=c.new_page(viewport=dict(width=args.width,height=844 if args.width<500 else 820))
 p.set_default_timeout(55000)
 p.clock.set_fixed_time(datetime(2026,12,17,10,0,tzinfo=timezone.utc))
 p.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:%d,muted:true}));'%args.quality)
 errors=[]
 p.on('pageerror',lambda e: errors.append(str(e)))
 p.on('console',lambda m: errors.append(m.text) if 'THREE.WebGLProgram: Shader Error' in m.text else None)
 pilot='&central-street&central-kaivotalo&central-tram-island&central-sokos&koivusaari-street&lauttasaari-street&lauttis-upper-qa' if args.combined else ''
 p.goto(base+'/?qa&hakaniemi-north'+pilot,wait_until='domcontentloaded')
 ready(p)
 p.wait_for_function('ratikka.subway?.data.stations.length===16')
 p.get_by_role('button',name='Explore on foot').click()
 choices=p.locator('#station option').evaluate_all("opts=>opts.map(v=>[v.value,v.textContent]).filter(v=>v[1].includes('Hakaniemi'))")
 print('selector',choices,flush=True)
 assert {v[0] for v in choices if v[0].startswith('n')}=={'n189412266','n10719145719'}
 p.locator('#station').select_option(doorid)
 p.get_by_role('button',name='Start walking').click()
 p.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
 p.locator('#load').wait_for(state='hidden')
 start=p.evaluate(INSTALL,doorid)
 print('start',start,flush=True)
 p.locator('#world').focus()
 def shot(name):
  p.screenshot(path=out/f'{letter}-{args.width}-q{args.quality}-{name}.png')
 shot('outside')
 path=p.evaluate("""async label=>{
   const m=await import('/metro/east/hakaniemi-north-fit.js')
   const d=ratikka.stage.streetAccess.portals.doors.find(q=>q.station==='1000105'&&q.label===label)
   const a=m.hakaniemiNorthAnchors[label],f=m.hakaniemiNorthBank
   const q=(i,frac,d=0)=>{const s=m.hakaniemiNorthFlightFit(f[i]);return s.frame(s.run*frac,d)}
   const inD=(n)=>{const {point,outward}=d.threshold; return [point[0]-Math.sin(outward)*n,point[1],point[2]+Math.cos(outward)*n]}
   const i=label==='A'?0:1
   const path=[
    ['threshold',inD(.15),.13,true,.08],
    ['inside',inD(.42),.17,false,.12],
    ['upper-comb',q(i,.02),.22,true,.20],
    ['first-shaft-mid',q(i,.5),.22,false,.23],
    ['first-foot',q(i,.99),.19,false,.25],
    ['hall-side',[f[i].to[0],.66,-1286.35],.26,true,.12],
    ['shared-hall',[205.6,.66,-1286.35],.24,true,.12],
    ['bank-head',q(2,.015),.24,true,.12],
    ['bank-top',q(2,.155),.23,false,.12],
    ['bank-mid',q(2,.5),.22,true,.24],
    ['bank-foot',q(2,.975),.25,false,.22],
    ['bottom-turn',[207.5,-16.6,-1235],.26,true,.14],
    ['lower-cross',[227,-16.6,-1235],.23,true,.14],
    ['platform-stair-head',q(3,0),.21,false,.16],
    ['platform-stair-mid',q(3,.61),.19,false,.24],
    ['platform-stair-join',q(4,0),.23,false,.19],
    ['platform-stair-foot',q(4,.98),.22,true,.18],
    ['island',[226.1,-21,-1214.6],.25,true,.10],
   ].map(([name,point,radius,capture,heightTolerance])=>({name,point,radius,capture,heightTolerance,steerEvery:3.5}))
   return {path,out:a.pavement}
 }""",letter)
 try:
  selected=path['path'][:7] if hall_only else path['path']
  route_walk(p,selected,shot)
  if not hall_only:
   back=[dict(row,name='return-'+row['name'],capture=False) for row in path['path'][:-1][::-1]]
   back.append(dict(name='street-return',point=path['out'],radius=.27,capture=True,heightTolerance=.16))
   route_walk(p,back,shot)
 except Exception:
  print('failure',p.evaluate("streetQA.snapshot()"),errors,flush=True)
  shot('failure')
  raise
 metrics=p.evaluate("""()=>({frame:streetQA.snapshot(),seam:streetQA.seam,depthClears:streetQA.clears.length,
   witnesses:streetQA.renderStates.filter(r=>r.metro).length,retained:streetQA.retained()})""")
 print('metrics',json.dumps(metrics), 'browserErrors',errors,flush=True)
 expected=1 if hall_only else 2
 assert len(metrics['seam'])==expected
 assert metrics['frame']['metro']==hall_only
 assert metrics['depthClears']==0 and not errors and metrics['witnesses']>5 and metrics['retained']['separation']
 assert all(s['metres']<.19 and s['angle']<.08 and s['pitch']<.04 for s in metrics['seam']),metrics
