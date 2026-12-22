import type {StreetPerson} from '../people/index.js'

export interface Planar {x:number; z:number}
export interface Station {
  surface(x:number,z:number):{kind?:string; blocked?:boolean}|null|undefined
  blocks?(x:number,z:number):boolean
  stock?:readonly {pad:{track:number}}[]
}
export interface StationData {pads?:readonly (Planar & {track:number; side:number})[]}
interface LocalPoint {u:number;v:number}
type Circuit=ReturnType<typeof circuit>
interface TravellerState {id:number;speed:number;rank:number;close?:boolean}
export type Traveller=TravellerState & (
  {path:Circuit;offset:number;bag?:undefined} |
  (LocalPoint & {yaw:number;path?:undefined;bag:boolean})
)

import {seed} from '../people/kit.js'

const c=Math.cos(.052),s=Math.sin(.052)
const random=(id:number)=>seed(id)/4294967296

function world(u:number,v:number){
  return {x:u*c+v*s-200,z:v*c-u*s-100}
}

function clear(station:Station,u:number,v:number){
  const {x,z}=world(u,v)
  const q=station.surface(x,z)
  return q?.kind==='platform'&&!q.blocked&&!station.blocks?.(x,z)
}

export function demand(hour:number){
  const peak=Math.min(Math.abs(hour-8),Math.abs(hour-16.5))
  const day=Math.max(0,Math.min(1,(hour-4.5)/2.5,(24-hour)/4))
  return .055+day*(.41+.535*Math.max(0,1-peak/2.5))
}

// An oval in platform coordinates. The two semicircles turn the walker
// continuously without teleporting between the concourse and train.
function circuit(u:number,start:number,end:number,side:number,cross:boolean){
  const radius=.46,length=start-end,bend=Math.PI*radius,period=2*(length+bend)
  function point(d:number){
    const returning=d>=length+bend
    if(returning)d-=length+bend
    const sign=returning?-1:1
    const a=Math.max(0,d-length)/radius
    const lateral=u-side*sign*radius*Math.cos(a)
    const along=(returning?end:start)-sign*(Math.min(length,d)+radius*Math.sin(a))
    const yaw=-side*a+(returning?Math.PI:0)
    return cross?{u:along,v:-lateral,yaw:yaw+Math.PI/2}:{u:lateral,v:along,yaw}
  }
  return {period,point}
}

export function plan(station:Station,data:StationData|null|undefined){
  const people:Traveller[]=[],waiting:LocalPoint[]=[]
  const occupied=new Set(station.stock?.map(({pad})=>pad.track))
  function stream(path:Circuit,key:number,count:number){
    for(let d=0;d<path.period;d+=.42){
      const {u,v}=path.point(d)
      if(!clear(station,u,v))return
    }
    const speed=1.09+.51*random(key+84)
    for(let i=0;i<count;i++){
      const id=key+i
      // A few close-following pairs leave wider gaps in the stream.
      const companion=i%3===1&&random(id+111)<.54
      const previous=people.at(-1)
      const offset=companion&&previous?.path?previous.offset+1.65:path.period*(i+.64*random(id+201))/count
      const rank=companion&&previous?previous.rank:random(id+381)
      people.push({id,path,offset,speed,rank})
    }
  }
  if(!data?.pads?.length)return people
  for(const pad of data.pads){
    const {x,z,track,side}=pad,key=track*1000,busy=occupied.has(track)
    const start=track<=3?-257:track>=12?-200:-64
    const end=z-29-random(key)*11
    stream(circuit(x+side*3.86,start,end,side,false),key,busy?24:11)
    // Keep companions together as demand varies. Both sides of an island
    // share the same reservation list around its central row of columns.
    for(let i=0;i<(busy?9:4);i++){
      const id=key+100+i*4,rank=random(id+500)
      const u=x+side*(5.2+.22*random(id)),v=z+50-i*(busy?10:21)+random(id+1)*4
      const size=random(id+2)<.55?2:1
      for(let j=0;j<size;j++){
        const w=v+j*1.35
        if(waiting.some(p=>(p.u-u)**2+(p.v-w)**2<1.6))continue
        if(![0,.53,-.53].every(d=>clear(station,u+d,w)&&clear(station,u,w+d)))continue
        waiting.push({u,v:w})
        const yaw=size===2?(j?0:Math.PI)+side*(j?1:-1)*.36:side*1.57+random(id+8)-.5
        people.push({id:id+j,u,v:w,yaw,speed:0,rank,bag:!j&&random(id+3)<.52})
      }
    }
  }
  stream(circuit(60.4,-15,-80,1,true),22000,22)
  return people
}

export function sample(person:Traveller,time:number):StreetPerson & {distance:number}{
  const distance=person.speed*time
  const p=person.path?person.path.point((distance+person.offset)%person.path.period):person
  return {...world(p.u,p.v),y:4.1,yaw:p.yaw+.052,id:person.id,speed:person.speed,
    pose:person.speed?'walk':'wait',distance}
}

export function giveWay(actor:Planar & {yaw:number},player:Planar|null|undefined,station:Station){
  if(!player)return true
  const dx=actor.x-player.x,dz=actor.z-player.z
  if(dx*dx+dz*dz>4)return true
  const c=Math.cos(actor.yaw),s=Math.sin(actor.yaw)
  const lateral=dx*c-dz*s,along=dx*s+dz*c
  const shift=Math.max(0,1-Math.abs(lateral))*Math.max(0,1-along*along/3)
  if(!shift)return true
  for(const sign of [lateral<0?-1:1,lateral<0?1:-1]){
    const d=sign*shift,x=actor.x+c*d,z=actor.z-s*d
    if((x-player.x)**2+(z-player.z)**2<.81)continue
    const edge=station.surface(x+sign*c*.55,z-sign*s*.55)
    if(!edge||edge.blocked)continue
    const q=station.surface(x,z)
    if(q?.kind==='platform'&&!q.blocked&&!station.blocks?.(x,z)){
      actor.x=x;actor.z=z
      return true
    }
  }
  return false
}
