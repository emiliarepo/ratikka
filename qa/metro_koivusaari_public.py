"""Walk actual Sotkatie pavement, the modelled three-belt bank, and the island via ordinary Explore."""
from argparse import ArgumentParser
from datetime import datetime,timezone
import json
import sys
from pathlib import Path
from urllib.parse import urlparse
from browser import chromium
from fleet_menu import ready
from metro_street_threshold import INSTALL,ANGLE,wait_key,route_walk
parser=ArgumentParser()
parser.add_argument('base')
parser.add_argument('--width',type=int,default=1320)
parser.add_argument('--quality',type=int,default=0)
parser.add_argument('--out',type=Path,default=Path('.local/captures'))
parser.add_argument('--joint',action='store_true',help='Keep Central A/B/O registered in the same game build')
parser.add_argument('--negative',action='store_true',help='Test a solid neighbor of the public jamb from ordinary street')
parser.add_argument('--resume',action='store_true',help='Check a real cold Continue in the upper ticket hall')
args=parser.parse_args()
base=urlparse(args.base)
assert base.scheme=='http' and base.hostname in ('127.0.0.1','localhost') and not base.path
args.out.mkdir(parents=True,exist_ok=True)
with chromium() as c:
    p=c.new_page(viewport=dict(width=args.width,height=844 if args.width==390 else 820),has_touch=args.width==390,is_mobile=args.width==390)
    p.clock.set_fixed_time(datetime(2026,12,17,10,0,tzinfo=timezone.utc))
    p.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:%d,muted:true}));'%args.quality)
    errors=[]; request=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.on('response', lambda r:request.append((r.status,r.url)) if r.status>=400 and '/metro/' in r.url else None)
    shot=lambda name:p.screenshot(path=args.out/f'{args.width}-{name}.png',timeout=20000)
    flags='&central-street&central-kaivotalo&central-tram-island' if args.joint else ''
    p.goto(args.base+'/?qa&koivusaari-street'+flags,wait_until='domcontentloaded')
    ready(p);p.wait_for_function('ratikka.subway?.data.stations.length===16')
    p.get_by_role('button',name='Explore on foot').click()
    p.locator('#station').select_option('n4107592801')
    p.get_by_role('button',name='Start walking').click()
    p.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
    game=p.evaluate("""()=>{
      const q=ratikka.stage.streetAccess?.portals.atStation('1000119')[0];
      if(!q||q.station!=='1000119')throw Error('Missing local Sotkatie physical portal');
      return {pose:ratikka.game.walker,door:q.threshold,streetStart:q.streetStart}
    }""")
    # Existing harness observes the true doorway, not the planner marker.
    p.evaluate(INSTALL,'n4107592801')
    p.locator('#world').focus()
    p.evaluate("""()=>{const render=ratikka.stage.display.render;
      const group=ratikka.stage.streetAccess.portals.atStation('1000119')[0].group
      const seen={outside:0,inside:0,below:0}; window.sotkatieRender=seen;
      ratikka.stage.display.render=function(scene,camera){
        if(group.parent===scene&&camera.isPerspectiveCamera&&ratikka.playing){
          if(!ratikka.metro)seen.outside++
          else if(ratikka.metro.journey.person.y> -5)seen.inside++
          else seen.below++
        }
        return render.call(this,scene,camera)
      }
    }""")
    route=p.evaluate("""async()=>{
      const {sotkatieWorld:w,sotkatieShaftRun:r,sotkatieShaftRise:h}=await import('/metro/west/koivusaari-street.js'),
      {escalatorHeight:e}=await import('/metro/escalator/index.js');
      const p=(s,d)=>w([s,0,d]),z=(s,d)=>w([s,e(s+r,r,h)-h,d]);
      return [
        ['outside',p(-19.75,-16.6),.24,true],
        ['door',p(-19.75,-13.6),.24,true],
        ['vestibule',p(-19.75,-11.52),.28,false],
        ['gallery',p(-17.65,-9.6),.33,true],
        ['lift-side',p(4.44,-7.43),.33,true],
        ['bank-head-align',p(5.2,.9),.29,false],
        ['bank-head',p(1.6,.9),.25,true],
        ['shaft-top',z(-7,.9),.24,false],
        ['shaft-mid',z(-24,.9),.24,true],
        ['shaft-bottom',z(-42,.9),.26,false],
        ['lower-comb',z(-r-.88,.9),.25,false],
        ['apron',z(-r-4.75,0),.24,true],
        ['platform',z(-r-9.15,.85),.32,true],
        ['apron-return',z(-r-4.55,0),.23,false],
        ['up-lane',z(-r-1.05,-.9),.18,false],
        ['up-mid',z(-27,-.9),.29,false],
        ['up-comb',z(1.48,-.9),.2,true],
        ['upper-turn',p(4.6,-.9),.27,false],
        ['return-gallery-east',p(5.08,-7.55),.28,false],
        ['return-gallery-west',p(-17.65,-9.6),.29,false],
        ['return-vestibule',p(-19.75,-11.52),.26,false],
        ['street',p(-19.75,-16.55),.27,true],
      ].map(([name,point,radius,capture])=>({name,point,radius,capture,heightTolerance:.27}))
    }""")
    print(json.dumps({'start':game,'route':route}),flush=True)
    if args.negative:
        steps=p.evaluate("""async()=>{
          const {sotkatieWorld:w}=await import('/metro/west/koivusaari-street.js');
          return [{name:'before-panel',point:w([-21.01,0,-16.76]),radius:.17}];
        }""")
        route_walk(p,steps,shot)
        turn=p.evaluate(f'()=>({ANGLE})(streetQA.e.bearing+Math.PI,streetQA.snapshot().pose.bearing)')
        if abs(turn)>.06:
            wait_key(p,'ArrowRight' if turn>0 else 'ArrowLeft',f'()=>Math.abs(({ANGLE})(streetQA.e.bearing+Math.PI,streetQA.snapshot().pose.bearing))<.035')
        p.keyboard.down('w')
        p.wait_for_timeout(1750)
        p.keyboard.up('w')
        denied=p.evaluate('streetQA.snapshot()')
        assert denied['offset']>=0 and not denied['metro'] and not errors and not request,(denied,errors,request)
        shot('solid-neighbor')
        wait_key(p,'s',f"streetQA.snapshot().offset>{denied['offset']+.34}")
        print(json.dumps(dict(negative=True,denied=denied,retreated=p.evaluate('streetQA.snapshot()'))),flush=True)
        sys.exit(0)
    if args.resume:
        route_walk(p,route[:5],shot)
        p.wait_for_timeout(260)
        before=p.evaluate("""()=>{ratikka.save();return streetQA.snapshot()}""")
        assert before['station']=='1000119' and before['metro'],before
        p.reload(wait_until='domcontentloaded')
        ready(p);p.wait_for_function('ratikka.subway?.data.stations.length===16')
        p.evaluate("""()=>{const sub=ratikka.subway,restore=sub.restore.bind(sub);
          sub.restore=(...args)=>{const ok=restore(...args);if(ok)window.savedSotkatie={...ratikka.metro.journey.person};return ok}
        }""")
        p.locator('[data-do="continue"]').click()
        p.wait_for_function('window.savedSotkatie&&ratikka.metro?.journey.station.id==="1000119"')
        after=p.evaluate('savedSotkatie')
        assert all(abs(after[k]-before['pose'][k])<1e-8 for k in ('x','y','z','bearing','pitch')) and not errors and not request,(before,after,errors,request)
        print(json.dumps(dict(coldContinue=True,before=before,after=after)),flush=True)
        sys.exit(0)
    try:
        m=route_walk(p,route,shot)
    except Exception:
        print(json.dumps(dict(state=p.evaluate("streetQA.snapshot()"),render=p.evaluate('sotkatieRender'),errors=errors,request=request)),flush=True)
        shot('blocked')
        raise
    state=p.evaluate("""()=>{
      const {snapshot,seam,clears,retained,renderStates}=streetQA;
      return {end:snapshot(),seam,depth:clears.length,retained:retained(),
      frames:renderStates.length,suppressed:renderStates.filter(r=>r.metro&&r.actors.every(v=>!v)).length, render:sotkatieRender}
    }""")
    print(json.dumps(dict(final=state,m=m,errors=errors,request=request)),flush=True)
    assert not errors and not request and not state['end']['metro'], (state,errors,request)
    assert state['end']['offset']>1.3 and state['retained']['separation'],state
    assert len(state['seam'])==2 and all(r['metres']<.16 and r['angle']<.025 and r['pitch']<.018 for r in state['seam']),state
    assert state['depth']==0 and state['suppressed']==0 and min(state['render'].values())>2,state
