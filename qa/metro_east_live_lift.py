"""Private actual Siilitie Explore/Walk/exit/lift test. No mock service or initial lift position."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
from browser import ROOT, OUT, chromium
from fleet_menu import ready
from metro_checkpoint import action, test_site
from metro_east_admit import capture, comparable
from metro_east_live import SLOT, boot, freeze_motion, restore_motion
from metro_tapiola_h_acceptance import click

SETUP=r"""async({hz})=>{
 const a=ratikka,{stage}=a,c=a.subway
 const {siiliWorld,siiliStudyLevels:levels}=await import('/metro/siilitie/survey.js')
 const {siiliLiftAccess,siiliLiftCar}=await import('/metro/siilitie/lift.js')
 window.liftTrial=(command)=>{
   const w=a.metro,j=w.journey,p=j.person,walk=j.eastWalk,dt=1/hz
   let steps=0,maxY=0
   function step(f=0,r=0){
     const x=p.x,y=p.y,z=p.z
     j.advance(dt,{forward:f,right:r})
     c.stepAccess(x,z)
     maxY=Math.max(maxY,Math.abs(y-p.y));steps++
   }
   const pos=()=>[p.x,p.y,p.z]
   function go(t,tol=.043,stop=()=>false){
     const dist=()=>Math.hypot(p.x-t[0],p.z-t[2])
     for(let i=0;i<hz*55&&dist()>tol&&!stop();i++){
       const x=t[0]-p.x,z=t[2]-p.z,m=Math.min(1,dist()*14)/dist()
       step((x*Math.sin(p.bearing)-z*Math.cos(p.bearing))*m,
            (x*Math.cos(p.bearing)+z*Math.sin(p.bearing))*m)
     }
     if(dist()>tol&&!stop())throw Error(JSON.stringify({reason:'Blocked actual lift access',command,t,p,detail:walk.shape.debug()}))
   }
   const park=(level)=>siiliLiftAccess(level,levels,0)
   const cabin=(level)=>siiliLiftAccess(level,levels,1)
   const start=pos(),view=[p.bearing,p.pitch],prior=walk.lift?.state()
   if(command==='stairs'){
     if(walk.route.key!=='Siili A'||!walk.inbound)throw Error('Incorrect A entry')
     const points=walk.route.legs[0].slice(1)
     for(const q of points){if(!j.eastWalk)break;go(q,.049)}
     if(j.eastWalk)throw Error('Walked A stairs but missed platform')
   }
   if(command==='upper-lobby'){
     if(walk.route.key!=='Siili B'||walk.inbound||prior.available!=='street')throw Error('Incorrect live lift entry')
     const points=walk.route.legs[1].slice(1).reverse()
     for(const q of points)go(q,.052)
     go(park('hall'))
     // Let ordinary walking inertia settle before asking the empty car to move.
     for(let i=0;i<Math.ceil(.4*hz);i++)step()
     if(walk.prompt(p)!=='Call lift')throw Error('No empty hall call at its vestibule')
   }
   if(command==='wait-empty'||command==='ride-down'){
     for(let t=0;t<hz*18&&walk.lift.state().available===undefined;t++){
       step()
       if(walk.lift.state().phase!=='idle'&&walk.checkpoint('1'.repeat(64),p))throw Error('Unexpected mid-lift checkpoint')
     }
     const now=walk.lift.state(),goal=command==='wait-empty'?'hall':'street'
     if(now.available!==goal||Math.hypot(p.x-start[0],p.z-start[2])>1e-8||p.bearing!==view[0]||p.pitch!==view[1])
       throw Error(JSON.stringify({reason:'Empty call or admitted ride displaced a settled pose',command,start,now:pos(),view,available:now.available}))
     if(command==='wait-empty'&&(now.passengerY!==undefined||Math.abs(p.y-start[1])>1e-8))
       throw Error('An empty car moved the caller')
     if(command==='ride-down'&&(now.passengerY!==p.y||Math.abs(p.y-levels.b)>1e-6||walk.leg!==0))
       throw Error('Occupied car did not deliver exact lower level')
   }
   if(command==='board'){
     go(cabin('hall'))
     if(walk.prompt(p)!=='Ride lift to street')throw Error('The caller did not enter the real cabin')
   }
   if(command==='lower-lobby'){
     go(siiliWorld([siiliLiftCar.lowerThreshold+.153,levels.b,siiliLiftCar.z]))
     if(walk.lift.state().passengerY!==undefined||!walk.checkpoint('1'.repeat(64),p))
       throw Error('Leaving the perpendicular lower doorway failed')
   }
   if(command==='street'){
     go(walk.route.outside,.046,()=>walk.finished==='street')
     if(walk.finished!=='street')throw Error('Did not walk across the real street seam')
   }
   if(walk.route.key!=='Siili B'&&command!=='stairs'||maxY>.204&&command!=='ride-down')
     throw Error('Vertical or station access discontinuity')
   w.render(stage.display,dt,false)
   c.update()
   const gl=stage.display.getContext()
   if(gl.isContextLost()||gl.getError())throw Error('Real WebGL lift draw failed')
   return {command,start,end:pos(),steps,maxY,car:walk.lift?.state().available,level:walk.leg}
 }
}"""


def exercise(client,base,hz):
    touch=hz==60
    page=client.new_page(viewport=dict(width=390 if touch else 1320,height=844 if touch else 820),
                         has_touch=touch,is_mobile=touch)
    page.set_default_timeout(30000)
    notes=[];errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('console',lambda e: notes.append(e.text) if e.type in ['error','warning'] else None)
    page.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:%d,muted:true}));'%(0 if touch else 2))
    out=OUT/'metro-east-exact';out.mkdir(parents=True,exist_ok=True)
    act=lambda query:click(page,query,touch)
    try:
        boot(page,base)
        act('#menu [data-do=walk]')
        page.locator('#station').select_option('n2118430349')
        act('#screen [data-do=launch]')
        page.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
        page.wait_for_selector('#load',state='hidden')
        page.screenshot(path=out/f'Siilitie-entrance-A-{hz}.png')
        page.locator('#world').focus()
        page.keyboard.down('w')
        try: page.wait_for_function('ratikka.metro?.journey.eastWalk?.route.key==="Siili A"')
        finally: page.keyboard.up('w')
        freeze_motion(page)
        page.evaluate(SETUP,dict(hz=hz))
        data=[page.evaluate('liftTrial("stairs")')]
        act('#metro-actions [data-do=exits]')
        act('#screen [data-do=metro-exit][data-exit=n13070295133]')
        data.append(page.evaluate('liftTrial("upper-lobby")'))
        page.screenshot(path=out/f'Siilitie-lift-hall-{hz}.png')
        act('#metro-actions [data-do=east-lift]')
        data.append(page.evaluate('liftTrial("wait-empty")'))
        data.append(page.evaluate('liftTrial("board")'))
        act('#metro-actions [data-do=east-lift]')
        data.append(page.evaluate('liftTrial("ride-down")'))
        data.append(page.evaluate('liftTrial("lower-lobby")'))
        paused=capture(page)
        action(page,'pause')
        saved=page.evaluate('k=>JSON.parse(localStorage.getItem(k))',SLOT)
        assert saved['eastAccess']['entrance']=='n13070295133' and saved['eastAccess']['liftAt']=='street',saved
        restore_motion(page)
        action(page,'home')
        ready(page)
        page.reload(wait_until='domcontentloaded')
        ready(page)
        page.wait_for_function('!!ratikka.subway')
        page.evaluate("""()=>{const s=ratikka.subway,r=s.restore.bind(s);s.restore=v=>{
                const ok=r(v)
                if(ok)window.restoredPoint={...ratikka.metro.journey.person}
                return ok
        }}""")
        action(page,'continue')
        page.wait_for_function('ratikka.metro?.journey.eastWalk?.route.key==="Siili B"&&!!window.restoredPoint')
        current=capture(page);current['person']=page.evaluate('window.restoredPoint')
        assert comparable(paused,current)==0.0
        assert current['available']=='street'
        freeze_motion(page)
        page.evaluate(SETUP,dict(hz=hz))
        data.append(page.evaluate('liftTrial("street")'))
        restore_motion(page)
        page.wait_for_function('ratikka.playing&&!ratikka.metro&&ratikka.game.walking')
        assert not errors,errors
        print(json.dumps(dict(width=390 if touch else 1320,hz=hz,proof=data,homeRestore=0,street=capture(page))),flush=True)
    except Exception:
        print(json.dumps(dict(hz=hz,state=capture(page),notes=notes[-12:],errors=errors[-12:])),flush=True)
        raise
    finally:
        page.close()


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city',type=Path)
    parser.add_argument('metro_sha')
    parser.add_argument('--hz',type=int,choices=(15,60))
    args=parser.parse_args()
    assert sha256((args.city/'metro-east-preview.rc').read_bytes()).hexdigest()==args.metro_sha
    with test_site(ROOT/'web') as (base,mount),chromium() as c:
        mount(args.city)
        for hz in ([args.hz] if args.hz else [15,60]):
            exercise(c,base,hz)


if __name__=='__main__':
    main()
