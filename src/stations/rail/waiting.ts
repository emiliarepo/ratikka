import {frustumOf} from '../../render/depth.js'
import {Frustum,Matrix4,Vector3,type Camera} from 'three'
import type {StreetPerson} from '../../life/people/index.js'
import {xyz,type Point} from '../../render/mesh.js'
import {trains,trainStock,type TrainStock} from '../../vehicles/train-type.js'
import {doorsAlong,halfTrain,mostUnits,stockOf,unitLength,unitsOf,unitsThatFit,type Coupled} from '../../vehicles/commuter/coupling.js'
import type {Routes} from '../../core/route.js'
import type {AtPlatform} from '../../vehicles/long-distance/spec.js'
import {signedBerths,type Berth} from './berths.js'

interface Hit {y:number,blocked?:boolean,kind?:string}
interface Train extends Coupled {key:string,s:number,speed:number,doors?:number}
interface Frame {
  dt:number,clock:number,camera:Pick<Camera,'position'|'projectionMatrix'|'matrixWorldInverse'|'coordinateSystem'|'reversedDepth'>
  trains:readonly Train[],people:(StreetPerson&{d:number})[],share:number
  /** Long-distance trains at any platform, with the places of their doors. */
  far?:readonly AtPlatform[]
  /** The next train of a route that leaves one of its stops. */
  next?(key:string,index:number):{departure:number,run:Coupled & {uid?:string}}|undefined
}
interface Waiter {
  id:number,home:Point,yaw:number,door:number
  state:'coming'|'waiting'|'boarding'|'aboard'
  /** Distance walked towards the door, and how long until the next step of the wait. */
  walked:number,rest:number,length:number,towards:number
  /** The same two for the door of a commuter train, where the crowd has gathered. */
  usual:readonly [length:number,towards:number]
  /** Where somebody comes from who walks up to wait here. */
  from?:Point
}
/** A crowd at a platform. Those who wait for the outer units of a longer train are a crowd of their own. */
interface Platform {
  /** The least units of a train that comes for them, and the doors that they wait at. */
  units:number,stock:TrainStock,doors:readonly number[],asked:number
  /** Half the length of the next train. */
  expected:number
  berth:Berth,centre:Point,seed:number,crowd:Waiter[],guests:Waiter[],next:number,loaded:boolean,visit:number,edge:number,served:boolean,wanted:number}

const NEAR=170,DRAWN=120,PLACES=14,GUESTS=12,PACE=1.35
// Trains stop well inside this distance of the mark.
const STOPPED=4
const busy=new Set(['Pasila','Tikkurila','Huopalahti','Malmi','Lentoasema','Aviapolis','Myyrmäki','Oulunkylä'])
const random=(n:number)=>{
  let h=Math.imul(n^n>>>15,0x2c1b3c6d)
  h=Math.imul(h^h>>>12,0x297a2d39)
  return ((h^h>>>15)>>>0)/4294967296
}

/** The part of a full platform that waits at this time of day. */
export function demand(clock:number){
  const hour=(clock/3600%24+24)%24
  const table=[[0,.2],[1.5,.08],[4.5,.08],[6.5,.7],[8,1],[9.5,.6],[14,.6],[16,1],[17.5,.9],[19,.55],[22,.35],[24,.2]] as const
  const i=table.findIndex(([h])=>h>hour),[a,p]=table[i-1],[b,q]=table[i]
  return p+(q-p)*(hour-a)/(b-a)
}

/** People who wait for commuter trains, step in through the open doors and are replaced out of sight. */
export function createWaiting(paths:unknown,surface:(x:number,z:number,y:number)=>Hit,
    /** The door for prams and wheelchairs, in metres along the track. The crowd leaves it free. */
    wheels:(berth:Berth)=>number=()=>NaN,routes:Routes={}){
  /** The stops of the timetable at a platform. */
  const stopsAt=({marks}:Berth)=>Object.entries(marks).flatMap(([key,s])=>{
    const index=Object.hasOwn(routes,key)?routes[key].stops.findIndex(stop=>Math.abs(stop.s-s)<.01):-1
    return index<0?[]:[{key,index,route:routes[key]}]
  })
  /** Metres along a platform to the doors of a train that stops there. */
  function doorsAt(berth:Berth,route:Routes[string],index:number,units:number,stock:TrainStock){
    const {x,z,tx,tz}=berth.at(0)
    return doorsAlong(route,index,units,stock).map(d=>{
      const p=route.pose(route.stops[index].s+d)
      return (p.x-x)*tx+(p.z-z)*tz
    })
  }
  const platforms=signedBerths(paths).flatMap((berth,i):Platform[]=>{
    const stock=trainStock(berth.line),crowds=[trains[stock].doorCentres]
    for(const {route,index} of stopsAt(berth))for(let n=crowds.length+1;n<=unitsThatFit(route,mostUnits(route.line,stock),stock);n++){
      const ends=crowds.flat(),west=Math.min(...ends)-4,east=Math.max(...ends)+4
      crowds.push(doorsAt(berth,route,index,n,stock).filter(d=>d<west||d>east))
    }
    return crowds.map((doors,n)=>({units:n+1,stock,doors,expected:0,asked:NaN,berth,centre:xyz(berth.at(0)),seed:52000000+i*1000+n*250,
      crowd:[],guests:[],next:0,loaded:false,visit:0,edge:0,served:false,wanted:0}))
  })
  let last=NaN
  const frustum=new Frustum(),matrix=new Matrix4(),at=new Vector3()

  /** The deck beside a train, if a person has room there. */
  function room(p:Platform,r:number,s:number,clear=.32):Point|undefined{
    const pose=p.berth.at(s)
    let found:Point|undefined
    for(const [u,v] of clear?[[0,0],[clear,0],[-clear,0],[0,clear],[0,-clear]]:[[0,0]]){
      const [x,y,z]=xyz(pose,p.berth.side*(r+u),0,v),hit=surface(x,z,y+.5)
      if(hit.kind!=='platform'||hit.blocked||Math.abs(hit.y-y-.5)>1)return undefined
      found??=[x,hit.y,z]
    }
    return found
  }
  // The first deck beside the track, looking outwards from the train.
  function edgeOf(p:Platform){
    for(const s of [0,12,-12])for(let r=1.4;r<3.2;r+=.1)if(room(p,r,s,0))return r
    return 0
  }
  /** A free place to wait, with a clear way to a door. */
  function waiter(p:Platform,n:number,id:number):Waiter|undefined{
    // People gather beside the doors. A few stand well back.
    const {doors:doorCentres}=p
    const door=Math.floor(random(n)*doorCentres.length),back=random(n+1)>.7
    if(!doorCentres.length)return
    const s=doorCentres[door]+(random(n+2)<.5?-1:1)*(1+random(n+3)*(back?3.4:1.9))
    const r=p.edge+(back?2.4+1.7*random(n+4):1.05+1.3*random(n+4))
    const free=p.units>1?NaN:wheels(p.berth)
    if(Math.abs(doorCentres[door]-free)<4.5||Math.abs(s-free)<3.7&&r<p.edge+2.4)return
    const home=room(p,r,s)
    if(!home||[...p.crowd,...p.guests].some(o=>Math.hypot(o.home[0]-home[0],o.home[2]-home[2])<.62))return
    // Keep the way to the door clear of columns and benches.
    for(const t of [.35,.7])if(!room(p,r+(p.edge+.35-r)*t,s+(doorCentres[door]-s)*t,.2))return
    const pose=p.berth.at(s),yaw=Math.atan2(-pose.tz*p.berth.side,pose.tx*p.berth.side)
    const [x,,z]=xyz(p.berth.at(doorCentres[door]),p.berth.side*(p.edge-.35))
    const length=Math.hypot(x-home[0],z-home[2]),towards=Math.atan2(home[0]-x,home[2]-z)
    return {id,home,yaw:yaw+(random(n+5)-.5)*1.5,door,state:'waiting',walked:0,rest:0,
      length,towards,usual:[length,towards]}
  }
  /** A train at this platform: its doors open right beside the track. */
  function beside(p:Platform,x:number,z:number){
    const {x:u,z:v,tx,tz}=p.berth.at(0),r=((z-v)*tx-(x-u)*tz)*p.berth.side
    return r>0&&r<2.6&&Math.abs((x-u)*tx+(z-v)*tz)<260
  }
  /** Long-distance trains have few doors, each in its own place. Walk to the nearest one that is not too far. */
  function toDoor(w:Waiter,doors:readonly Pick<AtPlatform['doors'][number],'x'|'z'|'out'>[]){
    const [x,,z]=w.home,far=(d:typeof doors[number])=>Math.hypot(d.x-x,d.z-z)
    const door=doors.reduce((a,b)=>far(b)<far(a)?b:a)
    if(far(door)>22)return false
    // The way must be clear of benches, columns and stairs.
    for(let k=0;k<1;k+=.12){
      const hit=surface(x+(door.x+door.out[0]*.9-x)*k,z+(door.z+door.out[1]*.9-z)*k,w.home[1]+.5)
      if(hit.kind!=='platform'||hit.blocked)return false
    }
    w.length=far(door)
    w.towards=Math.atan2(x-door.x,z-door.z)
    return true
  }
  /** The doors of a train that has them in other places than those where these people wait. */
  function otherDoors({berth,units,stock}:Platform,train:Train){
    const stop=stopsAt(berth).find(o=>o.key===train.key),type=stockOf(berth,train)
    if(!stop||type===stock&&unitsOf(train)===units)return
    return doorsAt(berth,stop.route,stop.index,unitsOf(train),type).map(d=>{
      const pose=berth.at(d),[x,,z]=xyz(pose,berth.side*1.6)
      return {x,z,out:[-pose.tz*berth.side,pose.tx*berth.side] as const}
    })
  }
  function toUsual(w:Waiter){
    [w.length,w.towards]=w.usual
    return true
  }
  function place(p:Platform){
    const w=waiter(p,p.seed+p.next*17+p.visit*331,p.seed+p.next)
    p.next++
    if(w)p.crowd.push(w)
  }

  /** Somebody who has come to a platform joins the people who wait there. */
  function join(id:number,x:number,z:number,y:number){
    const near=platforms.flatMap(p=>{
      if(!p.loaded||p.units>1||p.guests.length>=GUESTS||Math.abs(p.centre[1]-y)>2)return []
      const {x:u,z:v,tx,tz}=p.berth.at(0),s=(x-u)*tx+(z-v)*tz,r=((z-v)*tx-(x-u)*tz)*p.berth.side
      return Math.abs(s)<60&&r>p.edge&&r<11?[p]:[]
    })
    if(!near.length)return false
    const p=near[Math.floor(random(id)*near.length)]
    // Try a few places, and take the first that can be reached in a straight line.
    for(let i=0;i<6;i++){
      const w=waiter(p,id*31+i*97,id)
      if(!w)continue
      const [u,,v]=w.home,n=Math.ceil(Math.hypot(u-x,v-z)/.5)
      const clear=Array.from({length:n},(_,k)=>{
        const hit=surface(x+(u-x)*k/n,z+(v-z)*k/n,y+.5)
        return hit.kind==='platform'&&!hit.blocked
      }).every(Boolean)
      if(!clear)continue
      p.guests.push({...w,state:'coming',from:[x,w.home[1],z]})
      return true
    }
    return false
  }

  function update({dt,clock,camera,trains,people,share,far=[],next}:Frame){
    const eye=camera.position
    frustumOf(frustum,matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),camera)
    const seen=([x,y,z]:Point)=>frustum.containsPoint(at.set(x,y+1,z))
    let looks=2
    const reach=DRAWN*(.4+.6*share)
    // After a jump in time the platforms start afresh.
    if(!(Math.abs(clock-last)<60))for(const p of platforms){p.wanted=NaN;p.guests=[];for(const w of p.crowd)Object.assign(w,{state:'waiting',walked:0})}
    last=clock
    for(const p of platforms){
      const {berth,crowd,centre}=p
      if(Math.hypot(centre[0]-eye.x,centre[2]-eye.z)>NEAR||Math.abs(centre[1]-eye.y)>40){
        if(p.loaded){p.crowd=[];p.guests=[];p.loaded=false;p.next=0;p.visit++}
        continue
      }
      if(!p.loaded){
        p.edge=edgeOf(p)
        // Wait until the station itself is there.
        if(!p.edge)continue
        p.loaded=true
        p.wanted=NaN
      }
      // Find a couple of places in each frame.
      while(looks>0&&p.next<PLACES*2&&crowd.length<PLACES){looks--;place(p)}
      const train=trains.find(t=>Object.hasOwn(berth.marks,t.key)&&Math.abs(t.s-berth.marks[t.key])<STOPPED)
      const guest=train?undefined:far.find(({doors:[d]})=>d&&Math.abs(d.y-centre[1])<3&&beside(p,d.x,d.z))
      const open=train?(train.doors??0)>.6:!!guest?.leaves&&guest.doors.some(d=>d.open>.6)
      if(p.units>1&&!(Math.abs(clock-p.asked)<20)){
        p.asked=clock
        const soon=stopsAt(berth).flatMap(({key,index})=>next?.(key,index)??[])
        p.expected=soon.length?halfTrain(berth,soon.reduce((a,b)=>b.departure<a.departure?b:a).run):0
      }
      const other=train&&otherDoors(p,train)
      const {wanted}=p,now=p.units>1&&p.expected<(p.units-.5)*unitLength(p.stock)/2?0:Math.round(PLACES*share*demand(clock)*(busy.has(berth.name)?1:.6))
      // Nobody appears or vanishes in plain sight as the hours pass.
      if(!(wanted===now)&&(Number.isNaN(wanted)||!crowd.slice(Math.min(wanted,now),Math.max(wanted,now)).some(w=>seen(w.home))))p.wanted=now
      p.guests=p.guests.filter(w=>w.state!=='aboard')
      // Guests always count. Of the others, only as many as the hour wants.
      for(const [i,w] of [...crowd,...p.guests].entries()){
        const joined=i>=crowd.length
        let speed=0
        if(w.state==='coming'&&w.from){
          const [x,y,z]=w.from,[u,,v]=w.home,length=Math.hypot(u-x,v-z)
          w.walked+=dt*PACE
          if(w.walked<length){
            const t=w.walked/length,a=x+(u-x)*t,b=z+(v-z)*t,d=(a-eye.x)**2+(b-eye.z)**2
            if(d<=reach**2&&seen([a,y,b]))people.push({id:w.id,x:a,y,z:b,yaw:Math.atan2(x-u,z-v),speed:PACE,pose:'walk',d})
            continue
          }
          w.state='waiting'
          w.walked=0
        }
        if(w.state==='aboard'){
          if(joined)continue
          if(train||guest)continue
          w.rest-=dt
          if(w.rest>0||seen(w.home))continue
          w.state='waiting';w.walked=0
        }
        if(w.state==='waiting'&&open&&!p.served&&(joined||i<p.wanted)&&(guest?toDoor(w,guest.doors):other?toDoor(w,other):toUsual(w))){
          w.state='boarding'
          w.rest=.4+random(w.id+Math.floor(clock))*3
        }
        if(w.state==='boarding'){
          if(w.rest>0)w.rest-=dt
          else{
            // Doors that close early send the last ones back.
            const step=dt*PACE*(open||w.walked>w.length-.5?1:-1)
            w.walked+=step
            speed=PACE*Math.sign(step)
            if(w.walked>=w.length){
              w.state='aboard'
              w.rest=20+random(w.id+3+Math.floor(clock))*160
              continue
            }
            if(w.walked<=0){w.walked=0;w.state='waiting';speed=0}
          }
        }
        if(!joined&&i>=p.wanted)continue
        const [x,y,z]=w.home,t=w.walked/w.length,u=x-Math.sin(w.towards)*w.walked,v=z-Math.cos(w.towards)*w.walked
        const d=(u-eye.x)**2+(v-eye.z)**2
        if(d>reach**2||!seen([u,y,v]))continue
        const yaw=t>0?w.towards+(speed<0?Math.PI:0):w.yaw
        people.push({id:w.id,x:u,y,z:v,yaw,speed:Math.abs(speed),pose:speed?'walk':'stand',d})
      }
      p.served=open
    }
  }
  return {update,join}
}
