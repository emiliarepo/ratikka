"""Reproduce the Finkensilta pass from real service, both directions, on WebGL."""
import argparse
import base64
from pathlib import Path
from browser import ROOT, OUT, chromium, serve, hardware
from stage import PAGE

INIT="""async()=>{
 const {makeStage}=await import('./view/stage.js')
 const eye=document.createElement('canvas')
 document.body.append(eye)
 const stage=await makeStage(eye,{quality:1,shadows:true,resolution:1,reduced:true,fov:66,volume:0,muted:true,
   season:'summer',weather:'clear',reflections:true},()=>{})
 const {fleet,game,table,camera,display,scene}=stage
 const bridge=stage.paths.bridges.find(d=>d.kind==='finken')
 // The sample week includes the 07:21 outbound and 07:20 inbound. Locate the
 // same encounter by track projection if the timetable or the epoch changes.
 function encounter(){
   const tryTime=t=>{
     const entries=table.at(t)
     const a=entries.find(e=>e.key==='12-0'&&Math.abs(e.s-bridge.s0)<10)
     const b=entries.find(e=>e.key==='12-1'&&Math.abs(e.s-bridge.r1)<30)
     if(!a||!b)return
     const p=stage.routes[a.key].pose(a.s),q=stage.routes[b.key].pose(b.s)
     const dx=q.x-p.x,dz=q.z-p.z
     if(Math.abs(dx*p.tx+dz*p.tz)>34||Math.abs(dz*p.tx-dx*p.tz)>2.57)return
     return {cars:[a,b],t}
   }
   const monday=tryTime(27065)
   if(monday)return monday
   for(let t=21600;t<25*3600;t++){const test=tryTime(t);if(test)return test}
   throw Error('No opposing pair found near the Nihti bridge landing')
 }
 const {cars,t}=encounter()
 window.trip=async ([n,hz,mode,seconds])=>{
   const player=cars[n],other=cars[1-n],key=player.key
   const time=t-3,a=table.at(time).find(e=>e.uid===player.uid)
   await stage.prepare({mode:'ride',key,s:a.s,time,rideId:a.run.uid,offset:a.offset,view:'cab'})
   if(mode==='drive')game.takeOver()
   const first=fleet.visible.find(v=>v.entry.uid===other.uid)?.train
   let missing=0,stale=0,duplicates=0,swapped=0,closest=Infinity,sample,frame
   for(let i=1;i<=hz*seconds;i++){
     stage.frame(1/hz,{})
     const e=game.traffic.find(row=>row.uid===other.uid)
     if(!e)throw Error('No longer scheduled')
     const p=stage.routes[key].pose(game.train.s),q=stage.routes[e.key].pose(e.s)
     closest=Math.min(closest,Math.hypot(p.x-q.x,p.z-q.z))
     const seen=fleet.visible.filter(v=>v.entry.uid===other.uid)
     if(seen.length>1)duplicates++
     const train=seen[0]?.train
     if(!train?.group.visible)missing++
     else{
       if(first!==train)swapped++
       if(train.sections.some(s=>!s.group.visible))stale++
     }
     if(i===4*hz){
       // A broadside view at the failure frame. Capture the real scene and
       // the same vehicle pool used by the cab with an offset camera.
       const pose=stage.routes[key].pose(game.train.s,n?28:-28)
       const position=camera.position.clone(),rotation=camera.quaternion.clone()
       camera.position.set(pose.x,pose.y+8,pose.z)
       camera.lookAt(q.x,q.y+1.6,q.z)
       display.render(scene,camera)
       sample=game.clock
       frame=eye.toDataURL('image/jpeg',.93).split(',')[1]
       camera.position.copy(position);camera.quaternion.copy(rotation)
     }
   }
   if(stage.gl.getError())throw Error('GL error')
   return {key,hz,mode,pair:cars.map(c=>c.run.id),frames:hz*seconds,missing,stale,duplicates,swapped,closest,sample,frame}
 }
}"""


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--web',type=Path,default=ROOT/'web')
    parser.add_argument('--out',type=Path,default=OUT/'passing')
    parser.add_argument('--baseline',action='store_true',help='Measure the old behaviour without asserting')
    args=parser.parse_args()
    args.out.mkdir(parents=True,exist_ok=True)
    with serve(args.web.resolve()) as url, chromium() as browser:
        p=browser.new_page(viewport=dict(width=1152,height=720))
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('console',lambda m:errors.append(m.text[:520]) if m.type=='error' else None)
        p.route(url+'/kit',lambda r:r.fulfill(body=PAGE,content_type='text/html'))
        p.goto(url+'/kit')
        print(hardware(p),flush=True)
        p.evaluate(INIT)
        problems=0
        for n in (0,1):
            for mode,hz in [('ride',15),('ride',60),('drive',15)]:
                result=p.evaluate('args=>trip(args)',[n,hz,mode,9])
                label=f"{result['key']}-{mode}-{hz}"
                (args.out/(label+'.jpg')).write_bytes(base64.b64decode(result.pop('frame')))
                print(label,result,flush=True)
                assert result['closest']<12,result
                problems+=sum(result[k] for k in ('missing','stale','duplicates','swapped'))
        assert not errors,errors[:5]
        if not args.baseline:
            assert problems==0,problems


if __name__=='__main__':
    main()
