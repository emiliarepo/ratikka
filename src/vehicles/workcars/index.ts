// Shows the track maintenance cars that src/travel/workcars.ts sends out.
import {swept} from './swept.js'
import type {NightWork} from './night-work.js'
import type {Route} from '../../core/route.js'
import {part} from '../../core/part.js'
import * as T from 'three'
import type {Job,WorkRun} from '../../travel/workcars.js'
import {isWork,type WorkStock} from '../stock.js'
import type {Session,SessionTraffic} from '../../travel/session.js'
import type {Pose} from '../../core/route.js'
import type {Puffs} from '../../life/winter/puffs.js'
import type {WorkCar} from './models.js'
import {initialLevel} from '../../render/levels.js'
import {headlight,type Lamp} from '../../render/optics/lamps.js'

export interface Frame {
  clock:number
  night:number
  contactHeight?(p:{x:number;y:number;z:number}):number
}
export interface Seen {entry:SessionTraffic;run:WorkRun;pos:Pose;dist:number}
/** A working car for the ears. */
export interface WorkSound {stock:WorkStock;x:number;y:number;z:number;speed:number}

export const captions:Readonly<Record<WorkStock,string>>={
  sf50:'Väistäkää banaania. / Se upp för bananen.',
  harja:'Eläkepäivät on peruttu. / Pensionen är inställd.',
  ananas:'Ei sovellu pitsaan. / Passar inte på pizza.',
}
/** A turning beacon seen from one side. */
export const flash=(clock:number)=>Math.max(0,Math.cos(clock%60*Math.PI*2*1.2))**3

const v=new T.Vector3(),w=new T.Vector3()

export function createYard(puffs:Puffs){
  const group=new T.Group(),cars=new Map<string,WorkCar>(),greeted=new Set<string>()
  group.name='Työvaunut'
  let models:typeof import('./models.js')|undefined,loading=false,last=NaN
  let player:WorkCar|undefined,trail:ReturnType<typeof swept>|undefined,own:WorkSound|undefined
  const visible:Seen[]=[]
  function load(){
    if(loading)return
    loading=true
    part(import('./models.js')).then(m=>{models=m},error=>console.warn('Maintenance cars unavailable',error))
  }
  function drop(uid:string){
    cars.get(uid)?.dispose()
    cars.delete(uid)
  }
  const yard={
    group,visible,
    /** Told once about each car that comes past. */
    on:undefined as ((stock:WorkStock)=>void)|undefined,
    async start(route:Route,shift:NightWork){
      models??=await part(import('./models.js'))
      player=models.createWorkCar('sf50',2012,shift.tool,false)
      trail=swept(route,shift)
      group.add(player.group,trail.mesh)
    },
    reset(){
      player?.dispose()
      trail?.dispose()
      player=trail=own=undefined
      greeted.clear()
      last=NaN
    },
    update(game:Session,ctx:Frame,camera:T.PerspectiveCamera,quality:number,mobile:boolean){
      const now=game.clock,step=now-last,flows=step>0&&step<1,eye=camera.position
      last=now
      if(player&&game.work){
        const {tool,working}=game.work,{s,speed}=game.train
        player.pose(game.route,s,false,{...ctx,working})
        trail?.update()
        const pos=game.route.pose(s)
        own={stock:'sf50',x:pos.x,y:pos.y,z:pos.z,speed}
        if(flows&&working)work(player.group.children[0],{stock:'sf50',job:tool},false,speed,pos,now,step,mobile?.5:1)
      }
      visible.length=0
      const range=quality===0?260:quality===1?420:520,near=mobile?35:quality===0?50:90
      const using=new Set<string>()
      for(const entry of game.traffic){
        if(!isWork(entry.stock))continue
        const pos=game.routes[entry.key].pose(entry.s),dist=(pos.x-eye.x)**2+(pos.z-eye.z)**2
        if(dist>range*range)continue
        if(!models){load();continue}
        const {uid}=entry,run=entry.run as WorkRun,{stock,job}=run.work,known=cars.get(uid)
        // Keep the simple car a little longer on the way out than on the way in.
        const low=dist>(near*(known&&!known.low?1.15:1))**2
        if(known?.low!==low){
          drop(uid)
          const car=models.createWorkCar(stock,entry.number??run.number??0,job,low)
          cars.set(uid,car)
          group.add(car.group)
        }
        const car=cars.get(uid)!,working=entry.speed>.4
        using.add(uid)
        car.shadows(dist<(quality===0?80:130)**2)
        car.pose(game.routes[entry.key],entry.s,!!entry.flip,{...ctx,clock:now,working})
        visible.push({entry,run,pos,dist})
        if(flows&&working&&dist<150**2)work(car.group.children[0],run.work,!!run.flip,entry.speed,pos,now,step,mobile?.5:1)
        if(flows&&dist<26**2&&!greeted.has(uid)){
          greeted.add(uid)
          yard.on?.(stock)
        }
      }
      for(const uid of cars.keys())if(!using.has(uid))drop(uid)
    },
    /** Headlights, tail lamps, the beacon and the glow of the grinding stones. */
    lamps(list:Lamp[],beam:number,clock:number){
      // The windows of other trams are in the list already. On Ultra they are so many that a limit on all of it left the work cars dark.
      const from=list.length,most=from+Math.max(0,initialLevel.passes===3?12:11-from)
      for(const {entry,run,pos,dist} of visible){
        if(dist>90**2||list.length>=most)continue
        const {x,y,z,tx,tz}=pos,half=run.work.stock==='harja'?4:run.work.stock==='sf50'?6.3:10
        list.push(headlight(x+tx*half,y+1.1,z+tz*half,tx,tz,beam),
          [x-tx*(half+2),y+1.1,z-tz*(half+2),7,beam*1.8,1,.14,.08],
          [x+tx*half*.7,y+4.1,z+tz*half*.7,15,beam*5*flash(clock),1,.5,.08])
        if(run.work.job==='grind'&&entry.speed>.4)
          list.push([x,y+.3,z,6,beam*(2.4+1.4*Math.sin(clock%60*71)*Math.sin(clock%60*43)),1,.6,.22])
      }
    },
    sound():WorkSound|undefined{
      if(own)return own
      const near=visible.reduce<Seen|undefined>((a,b)=>a&&a.dist<=b.dist?a:b,undefined)
      if(!near||near.dist>150**2)return
      const {entry:{speed},run:{work:{stock}},pos:{x,y,z}}=near
      return {stock,x,y,z,speed}
    },
    dispose(){
      yard.reset()
      for(const uid of [...cars.keys()])drop(uid)
      group.removeFromParent()
    },
  }
  function work(body:T.Object3D,{stock,job}:WorkRun["work"],flip:boolean,speed:number,pos:Pose,clock:number,dt:number,share:number){
    const {tx,tz}=pos
    const put=(kind:Parameters<Puffs['add']>[0],x:number,y:number,z:number,vx:number,vy:number,vz:number,life:number,from:number,to:number,alpha:number)=>{
      // Local places on the car, but world speeds along and to the right of the track.
      body.localToWorld(v.set(x,y,z))
      w.set(tx*vz-tz*vx,vy,tz*vz+tx*vx)
      puffs.add(kind,clock-dt*Math.random(),v.x,v.y,v.z,w.x,w.y,w.z,life,from,to,alpha)
    }
    const times=(rate:number)=>Math.floor(dt*rate*share+Math.random()),r=(a:number,b:number)=>a+(b-a)*Math.random()
    if(job==='brush'){
      const nose=stock==='sf50'?-8.4:-4.5,power=Math.min(1,.35+speed/9)
      // A cloud to the right, lumps that fall and what the hood lets past.
      for(let n=times(70);n>0;n--)put('breath',r(-.2,1.3),r(.35,.8),nose+r(-.3,.3),r(2,8)*power,r(1.1,3.2)*power,speed*.4+r(0,2.4),r(.9,1.8),.3,r(1.1,1.9),r(.4,.62))
      for(let n=times(34);n>0;n--)put('spray',r(0,1.2),r(.2,.5),nose+r(-.3,.3),r(2,5.5)*power,r(1,2.8),speed*.6+r(0,2),.75,.12,.5,.75)
      for(let n=times(10);n>0;n--)put('breath',r(-1,1),.35,r(1,4),r(-.6,.8),r(.5,1.1),speed*.55,1.5,.35,1.1,.24)
    }else if(job==='grind'){
      for(const side of [-1,1])for(let n=times(130);n>0;n--)
        put('spark',side*r(.5,.72),r(.05,.14),r(-.45,.45),side*r(-.2,2.6),r(.4,2.6),-r(.5,6)+speed*.5,r(.25,.65),.07,.02,1)
      for(let n=times(16);n>0;n--)put('breath',r(-.8,.8),.12,r(0,1.6),r(-.7,.7),r(.3,.9),speed*.35,1.7,.25,1.15,.2)
    }else{
      // Two nozzles by the contact shoe wet the wire.
      const z=flip?.4:-.4,height=5.3
      for(let n=times(52);n>0;n--)put('breath',r(-.45,.45),height+r(-.08,.18),-1.55-z,r(-.5,.5),r(.1,.7),speed*.6,r(.8,1.7),.16,r(.6,1.2),r(.4,.6))
      for(let n=times(8);n>0;n--)put('spray',r(-.4,.4),height,-1.55,r(-.4,.4),r(-.2,.4),speed*.7,.8,.03,.05,.7)
    }
  }
  return yard
}
