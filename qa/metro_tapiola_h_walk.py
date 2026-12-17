"""Real Planner and a full H passage through the opt-in loopback game."""
from pathlib import Path
import math
import argparse
from browser import ROOT, OUT, chromium, serve

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('fixture',type=Path,help='private runtime pack with source-backed H entrance')
parser.add_argument('--phone',action='store_true')
parser.add_argument('--quality',choices=('high','light'),default='light')
args=parser.parse_args()
pack=args.fixture

out=OUT/'tapiola-h-journey'
out.mkdir(parents=True,exist_ok=True)
with serve(ROOT/'web') as url,chromium() as browser:
 viewport=dict(width=390,height=844) if args.phone else dict(width=1320,height=820)
 page=browser.new_page(viewport=viewport)
 errors=[];msg=[]
 page.on('pageerror',lambda e: errors.append(str(e)))
 page.on('console',lambda e: msg.append(e.text) if e.type in ('warning','error') else None)
 page.route('**/city/metro-tapiola-preview.rc',lambda r:r.fulfill(path=pack,content_type='application/octet-stream'))
 page.add_init_script("""localStorage.setItem('ratikka.v1.preferences',JSON.stringify({muted:true,quality:%d,season:'summer',weather:'clouds',fov:66}))""" % (2 if args.quality=='high' else 0))
 page.goto(url+'/?qa&metro-preview=tapiola')
 page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")',timeout=90000)
 page.locator('#load').wait_for(state='hidden',timeout=90000)
 page.wait_for_function('ratikka.subway?.data.stations.length===13',timeout=20000)
 print('init',page.evaluate("ratikka.subway?.points.find(e=>e.entrance==='n6901808975')"),flush=True)
 assert not errors,errors
 page.get_by_role('button',name='Explore on foot').click()
 page.locator('#station').select_option('n6901808975')
 page.get_by_role('button',name='Start walking').click()
 page.wait_for_function("!ratikka.loading&&ratikka.playing&&ratikka.game.walking&&ratikka.game.walker.y>8",timeout=60000)
 page.locator('#load').wait_for(state='hidden',timeout=90000)
 p=page.evaluate('ratikka.game.walker')
 print('street from real planner',p,flush=True)
 assert math.dist((p['x'],p['y'],p['z']),(-7839.9284672,8.1270914,-554.9853392))<.035
 page.screenshot(path=out/'00-deck.png')
 page.locator('#world').focus()
 page.keyboard.down('w')
 try: page.wait_for_function("!!ratikka.metro?.journey.access?.route.lift",timeout=35000)
 except Exception:
  print('blocked physical ingress',page.evaluate('''() => {
    const a=ratikka,p=a.game.walker,c=a.subway,e=c.points.find(t=>t.entrance==='n6901808975')
    return {p,e,pace:a.game.pace,v:a.game.velocity,ground:a.stage.city.ground.surface(p.x,p.z,p.y),world:!!a.metro,metro:{s:a.metro?.journey.access?.s,h:a.metro?.journey.station?.id,phase:a.metro?.journey.access?.route.lift},
      picked:c.pickup,a:a.playing,k:a.input.keys}
  }'''),'errors',errors,'warnings',msg[-8:],flush=True)
  raise
 page.keyboard.up('w')
 page.screenshot(path=out/'01-in-door.png')
 print('physical ingress',page.evaluate("ratikka.metro.journey.access.route.station.id"),flush=True)
 page.evaluate("""() => {
   const a=ratikka,c=a.subway
   const frame=c.frame.bind(c)
   c.frame=()=>{}
   window.drawH=()=>frame(performance.now()+10000,0)
   window.runH=()=>{c.frame=frame}
   window.walkH=(within,inward)=>{
     const j=a.metro.journey,k=j.access,start=[j.person.x,j.person.y,j.person.z],dt=1/60
     let feet=0,steps=0,maxJump=0
     for(;steps<90*60;steps++){
       if(within==='lift'&&k.liftPrompt||within==='landed'&&!k.liftGoing||within==='end'&&k.reached)break
       const p=j.person,old=[p.x,p.y,p.z]
       const q=k.route.sample(k.s)
       const yaw=q.bearing+(inward?0:Math.PI),delta=Math.atan2(Math.sin(yaw-p.bearing),Math.cos(yaw-p.bearing))
       j.advance(dt,{forward:1,turn:delta/dt})
       c.stepAccess(old[0],old[2])
       maxJump=Math.max(maxJump,Math.hypot(p.x-old[0],p.y-old[1],p.z-old[2]))
       if(k.liftGoing&&Math.hypot(p.x-k.route.lift.x,p.z-k.route.lift.z)>.4)throw Error('left lift')
       if(!a.metro)break
     }
     if(steps>=90*60)throw Error('timed out '+JSON.stringify([within,inward,k.s,k.liftPrompt,k.liftGoing]))
     if(a.metro)drawH()
     return {steps,maxJump,start,reached:k.reached,prompt:k.liftPrompt,point:[j.person.x,j.person.y,j.person.z]}
   }
 }""")
 print('top lobby',page.evaluate("walkH('lift',true)"),flush=True)
 page.get_by_role('button',name='Take lift to ticket hall').click()
 print('down',page.evaluate("walkH('landed',true)"),flush=True)
 page.screenshot(path=out/'02-lift-arrival.png')
 print('platform from H',page.evaluate("walkH('end',true)"),flush=True)
 page.screenshot(path=out/'03-platform.png')
 assert page.evaluate("ratikka.metro.journey.station.id==='2000103'&&!ratikka.metro.journey.access")
 assert page.evaluate("(() => {ratikka.save();return ratikka.saved.station==='2000103'&&ratikka.saved.person.y===-24})()")
 page.locator('#world').focus()
 page.locator('#metro-actions [data-do=exits]').click()
 page.get_by_role('button',name='Exit H',exact=False).click()
 print('exit started',page.evaluate("!!ratikka.metro.journey.access"),flush=True)
 print('to lift',page.evaluate("walkH('lift',false)"),flush=True)
 page.get_by_role('button',name='Take lift to Helmakuja').click()
 print('up',page.evaluate("walkH('landed',false)"),flush=True)
 print('to deck',page.evaluate("walkH('end',false)"),flush=True)
 page.evaluate('runH()')
 page.wait_for_function("!ratikka.metro&&ratikka.game.walking&&ratikka.game.walker.y>8",timeout=15000)
 print('exit at original supported deck',page.evaluate("ratikka.game.walker"),flush=True)
 page.screenshot(path=out/'04-deck-return.png')
 assert page.evaluate("(() => {ratikka.save();return ratikka.saved.point.y>8})()")
 page.reload()
 page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")',timeout=90000)
 page.locator('#load').wait_for(state='hidden',timeout=90000)
 page.get_by_role('button',name='Continue',exact=False).click()
 page.wait_for_function("!ratikka.loading&&ratikka.playing&&ratikka.game.walking&&ratikka.game.walker.y>8",timeout=60000)
 print('continue restored deck level',page.evaluate("ratikka.game.walker"),flush=True)
 print('warnings',msg[-10:],flush=True)
 assert not errors,errors
