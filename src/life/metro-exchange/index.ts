import {InstancedMesh} from 'three'
import {seed as hash} from '../people/kit.js'
import {smooth as ramp} from '../../core/route.js'
import type {Person} from '../metro-crowd/cast.js'
import type {Bodies} from '../metro-crowd/bodies.js'
import {rigs} from '../metro-crowd/rig.js'
import {M300_DOORS,M300_WIDTH,type createMetroTrain,type M300Pose,type M300Side} from '../../vehicles/m300/index.js'
import {doorSeconds,dropOffOnly,outOfService,type MetroFrame,type MetroService} from '../../travel/metro/service.js'

interface Car {
  direction:0|1
  frame:MetroFrame
  model:Pick<ReturnType<typeof createMetroTrain>,'door'>
}
interface Rider extends Person {
  id:number
  lane:number
  arrived:number
}
function rider(key:number,lane:number):Rider{
  const style=hash(key)%65536
  return {id:hash(key^0x3d0e1e),x:0,inset:0,role:{kind:'wait',turn:0},style,phase:style%90,
    scale:.91+(style%9)*.01,lane,arrived:-Infinity}
}

// One centre doorway per car. The paths diverge only beyond the jambs.
// Positive distance is onto the platform, positive offset is towards the cab.
const doors=[1,4,7,10]
const stride=1.41,standingOffset=.57
const inside=M300_WIDTH/2-standingOffset
export function crossing(u:number,lane:number,boarding:boolean,scale:number){
  // Ease the first and last steps without slowing down on the sill.
  const end=Math.min(u,1-u)
  const eased=end<.12?end*end/.24:end-.06
  const reach=2*stride*((u<.5?eased:.88-eased)/.88-.5)
  const distance=reach+(stride-inside)*ramp(-reach/stride)
  const bend=ramp((distance-.38)/1.07)
  const offset=lane*1.03*bend
  const walking=ramp(u*8)*ramp((1-u)*8)
  const turn=(boarding?Math.PI:0)-lane*.91*ramp((distance-.26)/.71)
  const step=(boarding?-1:1)*(distance+.45*Math.abs(offset))*4.85/scale
  return {distance,offset,turn,step,walking,gesture:0,x:0}
}

interface Bay {
  side:M300Side
  sill:M300Pose
  waiting:Rider[]
}
interface Seat {
  aboard?:Rider
  call?:Call
}
interface Call {
  bay:Bay
  outgoing?:Rider
  incoming?:Rider
  start:number
  time:number
  retreat?:number
}
const duration=2.65
const boardAt=3.12

function visit(seat:Seat,bay:Bay,clock:number,doors:number,dropOff:boolean){
  const outgoing=bay.waiting.length<2?seat.aboard:undefined
  if(outgoing)outgoing.lane=-(bay.waiting[0]?.lane??1)
  const incoming=!dropOff&&(outgoing||!seat.aboard)?bay.waiting[0]:undefined
  const delay=((outgoing??incoming)?.style??0)%73/100
  // Recover the opening instant between samples, including 4x simulation.
  const start=clock-(doors-.9)*doorSeconds+delay
  return {bay,outgoing,incoming,start,time:0}
}

function advance(call:Call,seat:Seat,clock:number,dt:number,doors:number){
  const {outgoing,incoming,bay}=call
  // On an early close finish the current step on the nearer side. Never
  // initiate another crossing until the leaves have opened again.
  if(doors<.9&&call.retreat===undefined){
    call.retreat=call.time<duration/2?0:call.time<boardAt+duration/2?duration:boardAt+duration
  }
  if(call.retreat!==undefined){
    const step=1.2*dt
    call.time+=Math.max(-step,Math.min(step,call.retreat-call.time))
    if(doors>=.99&&call.time===call.retreat){
      call.start=clock-call.time
      call.retreat=undefined
    }
  }else call.time=Math.max(0,clock-call.start)
  if(outgoing&&seat.aboard===outgoing&&call.time>=duration){
    seat.aboard=undefined
    outgoing.arrived=clock-(call.time-duration)
    bay.waiting.push(outgoing)
  }
  if(incoming&&!seat.aboard&&call.time>=boardAt+duration){
    seat.aboard=incoming
    incoming.arrived=clock-(call.time-boardAt-duration)
    bay.waiting.shift()
  }
}

export function createExchange(service:MetroService,quality:'light'|'high',seed:number,bodies:Bodies){
  const routes=service.corridors.flat()
  const platforms=routes.map(route=>route.stops.map(({s,side},i)=>{
    const station=route.stations[i]
    const platform=station.platforms?.[route.id]??station.platform
    const lateral=side==='right'?-M300_WIDTH/2:M300_WIDTH/2
    const centre=route.pose(s)
    const bays=doors.map(door=>{
      const p=route.pose(s+M300_DOORS[door])
      const sill={...p,x:p.x+p.tz*lateral,z:p.z-p.tx*lateral,y:platform[0][1]}
      const key=seed+route.id*128+i*16+door
      return {side,sill,waiting:[rider(key,hash(key+351)%2?1:-1)]}
    })
    return {centre,bays}
  }))
  // At most one near train on each track. Include both waiting places
  // in the capacity in case a driver closes before boarding.
  const batch=rigs(doors.length*(service.stations.length*4+2),quality==='high',[0,0,0],[0,0,0],bodies)
  const group=batch.group
  group.name='Metro exchange'
  for(const mesh of group.children)mesh.frustumCulled=false
  const trains=new Map<string,Seat[]>()
  let previous=-Infinity
  function update(clock:number,eye:{x:number;y:number;z:number},cars:readonly Car[],season?:string){
    const dt=Math.max(0,clock-previous)
    previous=clock
    batch.begin()
    const liningUp=new Map<M300Pose,number>()
    function atDoor(bay:Bay,door:M300Pose){
      const p=bay.sill,dx=door.x-p.x,dz=door.z-p.z
      const gap=Math.hypot(dx,dz),step=1.35*dt
      if(gap>step+.001){
        p.x+=dx*step/gap
        p.z+=dz*step/gap
        liningUp.set(p,Math.atan2(dx,dz))
        return false
      }
      Object.assign(p,door)
      return true
    }
    function draw(p:Rider,sill:M300Pose,side:M300Side,u:number,boarding:boolean,doors=1){
      const m=crossing(u,p.lane,boarding,p.scale)
      const sign=side==='right'?-1:1
      // Return to the same aisle position and heading as the doors close.
      const pivot=side==='right'?ramp(1-doors/.9)*ramp(-m.distance/inside):0
      const distance=sign*(m.distance-2*pivot*standingOffset),offset=m.offset
      const {x,y,z,tx,tz}=sill
      const position=[x+tz*distance+tx*offset,y,z-tx*distance+tz*offset]
      // Turn back towards the door after arriving, lifting alternate feet in place.
      const turn=ramp((clock-p.arrived-.35)/1.65)
      m.turn+=p.lane*Math.PI*(1-turn)
      if(turn>0&&turn<1){
        m.walking=.43*Math.sin(Math.PI*turn)
        m.step=turn*4*Math.PI
      }
      const along=liningUp.get(sill)
      if(along!==undefined){
        m.walking=1
        m.step=clock*6.2
      }
      batch.draw(p,m,clock,along??(Math.atan2(sign*tz,-sign*tx)+sign*m.turn+pivot*Math.PI),position,eye,undefined,season)
    }
    const active=new Set<string>()
    const boarding=new Map<Rider,{u:number;sill:M300Pose;doors:number}>()
    for(const {model,direction,frame:f} of cars){
      if(outOfService(f))continue
      const dropOff=dropOffOnly(f.run,f.stop)
      const shared=f.stop!==undefined&&routes[direction].stops[f.stop].station===routes[direction+2]?.stops[f.stop].station
      const track=shared?direction:routes.findIndex(r=>r.id===direction&&r.runs[f.run.order]===f.run)
      const key=direction+'/'+f.run.id+'/'+f.offset
      active.add(key)
      let seats=trains.get(key)
      if(!seats){
        const id=hash(f.run.calls[0].depart+direction+seed)
        const empty=f.run.trip.tapiolaCall==='pick-up only'&&f.stop===0
        seats=doors.map(door=>empty?{}:{aboard:rider(id+door,1)})
        trains.set(key,seats)
      }
      for(const [j,seat] of seats.entries()){
        const bay=f.stop===undefined?undefined:platforms[track][f.stop].bays[j]
        if(seat.call?.bay!==bay)seat.call=undefined
        if(bay&&!seat.call&&atDoor(bay,model.door(doors[j],bay.side))&&f.doors>=.9)
          seat.call=visit(seat,bay,clock,f.doors,dropOff)
        const call=seat.call
        if(call){
          advance(call,seat,clock,dt,f.doors)
          if(call.incoming&&call.time>boardAt&&seat.aboard!==call.incoming){
            boarding.set(call.incoming,{u:1-(call.time-boardAt)/duration,sill:model.door(doors[j],call.bay.side),doors:f.doors})
          }
        }
        if(seat.aboard){
          const u=call?.outgoing===seat.aboard?call.time/duration:0
          const side=bay?.side??'left'
          draw(seat.aboard,model.door(doors[j],side),side,u,false,f.doors)
        }
      }
    }
    for(const key of trains.keys())if(!active.has(key))trains.delete(key)
    for(const [k,route] of platforms.entries())for(const [i,{centre,bays}] of route.entries()){
      if(k>=2&&routes[k].stops[i].station===routes[k-2].stops[i].station)continue
      if(Math.abs(eye.y-centre.y)>14||Math.hypot(eye.x-centre.x,eye.z-centre.z)>245)continue
      for(const {waiting,sill,side} of bays)for(const p of waiting){
        const move=boarding.get(p)
        draw(p,move?.sill??sill,side,move?.u??1,true,move?.doors)
      }
    }
    batch.finish()
    // There is room for a crowd at every door in town. Send only those who are here.
    for(const mesh of group.children)if(mesh instanceof InstancedMesh){
      mesh.visible=mesh.count>0
      for(const a of [mesh.instanceMatrix,mesh.instanceColor])if(a){
        a.clearUpdateRanges()
        a.addUpdateRange(0,mesh.count*a.itemSize)
      }
    }
  }
  function dispose(){
    group.removeFromParent()
    group.clear()
    trains.clear()
    batch.dispose()
  }
  return {group,update,dispose}
}
