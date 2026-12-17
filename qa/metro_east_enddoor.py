"""Use actual game walking, platform footing and open terminal-door boarding."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
from browser import ROOT, OUT, chromium
from metro_checkpoint import test_site
from metro_east_admit import capture
from metro_east_live import boot, freeze_motion
from metro_tapiola_h_acceptance import click

RIDE_BEGIN=r"""async({hz})=>{
 const a=ratikka,c=a.subway,w=a.metro,j=w.journey,route=j.eastWalk.route,p=j.person,dt=1/hz
 const {M300_DOORS}=await import('/metro/m300/index.js')
 if(route.key!=='Itis C'||j.direction!==1)throw Error('Wrong actual Itäkeskus C passage')
 const pos=()=>[p.x,p.y,p.z]
 const len=(t)=>Math.hypot(t[0]-p.x,t[2]-p.z)
 const step=(forward=0,right=0)=>{
   const q=pos(),before=p.y
   j.advance(dt,{forward,right})
   c.stepAccess(q[0],q[2])
   if(Math.abs(p.y-before)>.2031)throw Error('Walk jumped a vertical discontinuity')
 }
 const go=(t,tolerance=.047)=>{
   for(let n=0;n<hz*80&&len(t)>tolerance;n++){
     const x=t[0]-p.x,z=t[2]-p.z,m=Math.min(1,len(t)*10)/len(t)
     step((x*Math.sin(p.bearing)-z*Math.cos(p.bearing))*m,
          (x*Math.cos(p.bearing)+z*Math.sin(p.bearing))*m)
   }
   if(len(t)>tolerance)throw Error(JSON.stringify({reason:'Blocked actual foot',target:t,pos:pos(),step:len(t),
     foot:j.eastWalk?.shape.debug(),outer:!!j.eastWalk}))
 }
 const feet=[]
 for(const item of route.legs[0].slice(1)){
   if(!j.eastWalk)break
   go(item,.169)
   feet.push(pos())
 }
 if(j.eastWalk||j.station.id!=='1000111'||j.direction!==1)
    throw Error(JSON.stringify({reason:'Actual final handoff did not reach westbound platform',pos:pos(),feet:feet.slice(-2)}))
 // Clear the doorway before turning back along the platform; the app
 // should naturally re-enter the stairs if turned back at the seam.
 const lip=route.landing,prior=route.legs[0].at(-2),u=lip[0]-prior[0],v=lip[2]-prior[2],m=Math.hypot(u,v)
 go([lip[0]+u*.48/m,lip[1],lip[2]+v*.48/m],.035)
 if(j.eastWalk)throw Error('Stepping forward re-entered the stairs')
 const stop=j.route.stops[0],length=M300_DOORS.length
 function at(s,d,gap=2.86){
  const q=j.route.pose(s+M300_DOORS[d]),side=stop.side==='left'?1:-1
  return [q.x+q.tz*gap*side,j.station.platform[0][1],q.z-q.tx*gap*side]
 }
 const ends=[0,length-1].sort((a,b)=>len(at(stop.s,a))-len(at(stop.s,b)))
 const d=ends[0],door=at(stop.s,d)
 if(!j.usable(door[0],door[2]))throw Error('Art physically blocks the end door stand')
 // A straight ray would cut through the pavilion/stair walls. Search at
 // walking scale with genuine Ground/Journey probes, then take the detour
 // with native velocity/footing. Every probe uses a detached scratch pose.
 const start=pos(),grid=.30,key=(x,z)=>x+','+z
 const seed={x:0,z:0,p:start,g:0},open=[seed],seen=new Map([[key(0,0),seed]])
 let reached
 const pass=(from,to)=>{
   const n=Math.max(1,Math.ceil(Math.hypot(to[0]-from[0],to[2]-from[2])/.14))
   const q={...p,x:from[0],y:from[1],z:from[2]}
   for(let i=1;i<=n;i++){
     if(!j.move(q,from[0]+(to[0]-from[0])*i/n-q.x,from[2]+(to[2]-from[2])*i/n-q.z))
       return false
   }
   return true
 }
 const dist=(q)=>Math.hypot(q[0]-door[0],q[2]-door[2])
 for(let inspected=0;open.length&&inspected<16000;inspected++){
   open.sort((a,b)=>a.g+dist(a.p)-b.g-dist(b.p))
   const n=open.shift()
   if(n!==seen.get(key(n.x,n.z)))continue
   if(dist(n.p)<.8&&pass(n.p,door)){reached=n;break}
   for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
     if(!dx&&!dz)continue
     const x=n.x+dx,z=n.z+dz,k=key(x,z),g=n.g+Math.hypot(dx,dz)*grid
     if(seen.has(k)&&seen.get(k).g<=g)continue
     const q=[start[0]+x*grid,start[1],start[2]+z*grid]
     if(dist(q)>120||!pass(n.p,q))continue
     const c={x,z,p:q,g,parent:n}
     seen.set(k,c);open.push(c)
   }
 }
 if(!reached)throw Error(JSON.stringify({reason:'No actual detour to an end door',start,door,checked:seen.size}))
 const detour=[door]
 for(let n=reached;n.parent;n=n.parent)detour.push(n.p)
 for(const target of detour.reverse())go(target,.012)
 for(let tick=0;tick<hz*20*60&&!j.canBoard();){
   for(let m=0;m<Math.max(1,Math.floor(hz/10));m++,tick++)step()
 }
 if(!j.canBoard())throw Error('No genuine fully open train packs at the far/near end door')
 const actual=j.frames(1).find(f=>f.stop===0&&f.doors>.94&&!f.path)
 if(!actual)throw Error('Missing open frame at approved public berth')
 const closest=Array.from(M300_DOORS,(_,i)=>i).sort((a,b)=>len(at(actual.s,a))-len(at(actual.s,b)))[0]
 if(!actual||closest!==d||len(at(actual.s,d))>.12)throw Error('Not really at an end door')
 w.render(a.stage.display,dt,false)
 c.update()
 const gl=a.stage.display.getContext()
 if(gl.isContextLost()||gl.getError())throw Error('Rendered door frame failed')
 return {feet:feet.length,detour:detour.length,station:j.station.id,deck:j.direction,door:d+1,of:length,
   dist:len(at(actual.s,d)),trip:actual.run.id,open:actual.doors,walkingAt:pos()}
}"""


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city',type=Path)
    parser.add_argument('metro_sha')
    parser.add_argument('--hz',type=int,choices=(15,60))
    args=parser.parse_args()
    assert sha256((args.city/'metro-east-preview.rc').read_bytes()).hexdigest()==args.metro_sha
    with test_site(ROOT/'web') as (base,mount), chromium() as client:
        mount(args.city)
        for hz in ([args.hz] if args.hz else [15,60]):
            touch=hz==60
            p=client.new_page(viewport=dict(width=390 if touch else 1320,height=844 if touch else 820),
                              has_touch=touch,is_mobile=touch)
            errors=[];notes=[]
            p.on('pageerror',lambda e: errors.append(str(e)))
            p.on('console',lambda e: notes.append(e.text) if e.type in ['error','warning'] else None)
            p.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:%d,muted:true}));'%(0 if touch else 2))
            p.set_default_timeout(30000)
            try:
                boot(p,base)
                click(p,'#menu [data-do=walk]',touch)
                p.locator('#station').select_option('n664811218')
                click(p,'#screen [data-do=launch]',touch)
                p.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
                p.wait_for_selector('#load',state='hidden')
                p.locator('#world').focus()
                p.keyboard.down('w')
                try:
                    p.wait_for_function('ratikka.metro?.journey.eastWalk?.route.key==="Itis C"')
                finally:
                    p.keyboard.up('w')
                freeze_motion(p)
                found=p.evaluate(RIDE_BEGIN,dict(hz=hz))
                assert found['door'] in [1,found['of']] and found['open']>.94 and found['dist']<=.12,found
                out=OUT/'metro-east-exact';out.mkdir(parents=True,exist_ok=True)
                p.screenshot(path=out/f'Itis-C-end-jamb-{hz}.png')
                click(p,'#metro-actions [data-do=transfer]',touch)
                ride=p.evaluate('()=>{const j=ratikka.metro.journey;return {mode:j.mode,trip:j.train?.run.id,stop:j.train?.stop,deck:j.direction}}')
                assert ride==dict(mode='ride',trip=found['trip'],stop=0,deck=1),ride
                assert not errors,errors
                print(json.dumps(dict(width=390 if touch else 1320,hz=hz,found=found,ride=ride)),flush=True)
            except Exception:
                print(json.dumps(dict(hz=hz,state=capture(p),notes=notes[-12:],errors=errors[-12:])),flush=True)
                raise
            finally:
                p.close()


if __name__=='__main__':
    main()
