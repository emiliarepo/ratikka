// Prams and wheelchairs in the Metro. Drawing only: the timetable never waits for them.
// Every station has a lift down to its platforms, so wheels can reach all of them.
import {seed as hash} from '../people/kit.js'
import {owner} from '../people/aid.js'
import {cleared} from '../people/clear.js'
import {mix,smooth} from '../../core/route.js'
import {holdOf,rigid,Ride,type Stand,type Wheels} from '../walkers/wheels.js'
import {rigs} from '../metro-crowd/rig.js'
import type {Bodies} from '../metro-crowd/bodies.js'
import type {createMetroTrain} from '../../vehicles/m300/index.js'
import {M300_DOORS,M300_WIDTH,m300Side,type M300Pose} from '../../vehicles/m300/geometry.js'
import type {MetroStock} from '../../vehicles/metro-stock.js'
import {ITAKESKUS} from '../../stations/metro/itakeskus/layout.js'
import type {Obstacle,Point,Station} from '../../stations/parts/platforms/frame.js'
import {dropOffOnly,outOfService,type MetroFrame,type MetroService} from '../../travel/metro/service.js'

type Train=Pick<ReturnType<typeof createMetroTrain>,'door'>&{geometry:{stock:MetroStock}}
interface Car {direction:0|1;frame:MetroFrame;model:Train}
type End=1|-1
/** The middle of the car at a door. x is to the right and z to the back, as in the body of a car. */
interface Frame {x:number;y:number;z:number;tx:number;tz:number;climb:number}
/** Free floor between a door and the end of its car: where the load stands, seen from the door. */
interface Bay {x:number;z:number}

/** One door in the rear car and one in the front car. Their bays are on the way to the middle of the train. */
export const wheelDoors=[{door:2,end:-1},{door:9,end:1}] as const
/** An M300 has no seats at one side here. The older trains are free from wall to wall, with glass by the doors of the M200. */
export const bayOf=(stock:MetroStock,end:End):Bay=>stock==='M300'?{x:-end*1.02,z:end*1.46}:{x:-end*.5,z:end*1.75}
const sill=M300_WIDTH/2
/** Metres from the middle of the track to those who wait, and from the door along the platform. */
const deep=2.9,beside=1.7

export function parkedIn(aid:Wheels,bay:Bay):Stand{
  const load=rigid('chair',bay.x,bay.z,0,bay.z).load,inner=-Math.sign(bay.x)
  // The owner of a pram stands beside the handle and faces it.
  return {load,person:aid==='chair'?load:{x:bay.x+inner*.56,z:bay.z-Math.sign(bay.z)*.56,yaw:inner*Math.PI/2}}
}
/** In the middle of the car, clear of the glass beside the door. */
const turned=(aid:Wheels,bay:Bay)=>rigid(aid,0,Math.sign(bay.z)*.9,0,bay.z)
/** Beside the door, facing it. `lane` is the side of the door along the platform. */
export const homeOf=(aid:Wheels,side:number,lane:End)=>rigid(aid,side*deep,lane*beside,0,-lane)
export function boarding(aid:Wheels,bay:Bay,side:number,lane:End,home=homeOf(aid,side,lane)):Stand[]{
  return [home,rigid(aid,side*2.75,lane*.35,-side*.3,-lane),rigid(aid,side*2.45,0,-side,0),rigid(aid,0,0,-side,0),
    turned(aid,bay),parkedIn(aid,bay)]
}
export function leaving(aid:Wheels,bay:Bay,side:number,lane:End):Stand[]{
  // A pram goes backwards over the sill, as most people do it.
  if(aid==='pram')return boarding(aid,bay,side,lane).reverse()
  return [parkedIn(aid,bay),turned(aid,bay),rigid(aid,0,0,side,0),rigid(aid,side*2.45,0,side,0),
    rigid(aid,side*deep,lane*beside,0,lane),rigid(aid,side*deep,lane*beside,-side,0),homeOf(aid,side,lane)]
}
/** When the first part comes to the doorway and when the last part is through it, in seconds of the ride. */
function doorway(ride:Ride){
  let from=Infinity,to=0
  for(let at=0;at<=ride.length;at+=.05){
    const {person,load}=ride.stand(at)
    if([[person.x,.35],[load.x,.55]].every(([x,r])=>Math.abs(Math.abs(x)-sill)>r))continue
    from=Math.min(from,at);to=at
  }
  return {from,to}
}

interface Rider {id:number;aid:Wheels;way:number;speed:number}
interface Waiting {rider:Rider;lane:End;at:Frame;stand:Stand;claimed:boolean}
interface Place {station:string;direction:number;at:Frame;side:number;waiting:Waiting[];checked:boolean;closed:Set<End>}
interface Move {rider:Rider;ride:Ride;place:Place;lane:End;out:boolean;at:Frame;door:{from:number;to:number};back:boolean;closing:boolean;waiting?:Waiting}
interface Seat {aboard?:Rider;move?:Move;open:number;served?:Place}

/** Where these wheels go on the platform, as circles in the world. */
export type Room=(station:string,direction:number,room:readonly {x:number;z:number;r:number}[])=>boolean|undefined

const frameOf=({x,y,z,tx,tz}:M300Pose,right:number,climb=0):Frame=>({x:x+tz*right,y,z:z-tx*right,tx,tz,climb})
/** The middle of a car at one of its doors, with its slope from the next door of the car. */
function carFrame(train:Train,door:number,end:End):Frame{
  const p=train.door(door,'right'),q=train.door(door+end,'right')
  return frameOf(p,sill,end*(q.y-p.y)/Math.hypot(q.x-p.x,q.z-p.z))
}
const placed=(f:Frame,{x,z}:{x:number;z:number})=>({x:f.x-f.tz*x-f.tx*z,z:f.z+f.tx*x-f.tz*z})
const heading=(f:Frame)=>Math.atan2(-f.tx,-f.tz)
/** A stand in one frame, seen from another. */
function seen(stand:Stand,from:Frame,to:Frame):Stand{
  const turn=heading(from)-heading(to)
  const spot=({x,z,yaw}:Stand['load'])=>{
    const p=placed(from,{x,z}),dx=p.x-to.x,dz=p.z-to.z
    return {x:-dx*to.tz+dz*to.tx,z:-dx*to.tx-dz*to.tz,yaw:yaw+turn}
  }
  return {person:spot(stand.person),load:spot(stand.load)}
}

/** The floor of a station without its furniture, scenes and the feet of its stairs. Not known until the station is built. */
export function freeFloor(stations:readonly Station[],fixtures:readonly Obstacle[],
    deferred:ReadonlyMap<string,{fixtures?:readonly Obstacle[]}>,places:readonly {station:string;at:Point;direction?:0|1}[]):Room{
  return (id,direction,room)=>{
    // People walk right behind the edge of this narrow platform.
    if(id===ITAKESKUS&&direction===0)return false
    const own=deferred.get(id)
    if(own&&!own.fixtures)return
    const taken=[...fixtures,...own?.fixtures??[]].filter(o=>o.stationId===id)
    for(const {station,at:[x,,z],direction} of places)if(station===id&&direction!==undefined)taken.push({stationId:id,x,z,radius:.81})
    for(const e of stations.find(s=>s.id===id)?.entrances??[])for(const at of e.landings??[e.landing])
      if(at)taken.push({stationId:id,x:at[0],z:at[2],radius:1})
    return room.every(p=>taken.every(o=>Math.hypot(o.x-p.x,o.z-p.z)>o.radius+p.r))
  }
}

export function createWheels(service:MetroService,seed:number,bodies:Bodies,room?:Room){
  const routes=service.corridors.flat()
  const random=(key:number)=>hash(key^0x51ab3)%997/997
  function somebody(key:number,share:number):Rider|undefined{
    const lot=random(key)
    if(lot<share)return {id:owner(lot<share*.7?'pram':'chair',hash(key)%1e6*100),aid:lot<share*.7?'pram':'chair',way:0,speed:0}
  }
  const platforms=routes.map(route=>route.stops.map(({s,side},i)=>{
    const station=route.stations[i],level=(station.platforms?.[route.id]??station.platform)[0][1]
    return wheelDoors.map(({door}):Place=>{
      const key=seed+route.id*128+i*16+door+90001,rider=somebody(key,.24),out=m300Side(side)
      const at={...frameOf(route.pose(s+M300_DOORS[door]),0),y:level},lane:End=hash(key)%2?1:-1
      return {station:station.id,direction:route.id%2,at,side:out,checked:false,closed:new Set(),
        waiting:rider?[{rider,lane,at,stand:homeOf(rider.aid,out,lane),claimed:false}]:[]}
    })
  }))
  const count=40,batch=rigs(count,false,[0,0,0],[0,0,0],bodies),{group}=batch
  group.name='Metro wheels'
  for(const mesh of group.children)mesh.frustumCulled=false
  const trains=new Map<string,Seat[]>()
  let previous=-Infinity,shadows=0

  function draw({id,aid,way,speed}:Rider,stand:Stand,f:Frame,deck:number|undefined,clock:number,eye:{x:number;y:number;z:number},season?:string){
    const {person,load}=stand,turn=heading(f)
    // The car follows its slope. On the platform the floor is level.
    const height=({x,z}:{x:number;z:number})=>{
      const floor=f.y-f.climb*z
      return deck===undefined?floor:mix(floor,deck,smooth((Math.abs(x)-sill+.05)/.3))
    }
    const at=placed(f,person),y=height(person)
    if(cleared(at.x,y,at.z)||eye.y>y&&eye.y<y+2&&Math.hypot(eye.x-at.x,eye.z-at.z)<.4)return
    let hold:{x:number;y:number;z:number;yaw:number}|undefined,climb:number|undefined
    if(aid==='pram'){
      const dx=-Math.sin(load.yaw),dz=-Math.cos(load.yaw)
      const rear=height({x:load.x-dx*.26,z:load.z-dz*.26}),front=height({x:load.x+dx*.25,z:load.z+dz*.25})
      climb=Math.atan((front-rear)/.51)
      hold={...holdOf(stand)??{x:0,z:0,yaw:0},y:rear-.74*Math.tan(climb)-y}
    }
    const yaw=turn+person.yaw
    bodies.draw({id,x:at.x,y,z:at.z,yaw,speed,pose:aid==='chair'?'sit':Math.abs(speed)>.04?'walk':'stand',aid,hold,climb},clock,season??'autumn',way,eye)
    for(const [spot,w,d] of aid==='pram'?[[person,.3,.24],[load,.33,.56]] as const:[[load,.4,.52]] as const)if(shadows<count){
      const p=placed(f,spot)
      shadows++
      batch.stand([p.x,height(spot),p.z],turn+spot.yaw)
      batch.shadow(0,0,w,d)
    }
  }
  /** Nobody waits where a pillar, a bench or the foot of a stair is in the way. */
  function check(place:Place){
    if(place.checked||!room){place.checked=true;return}
    for(const lane of [1,-1] as const){
      const ways=(['pram','chair'] as const).flatMap(aid=>[...new Ride(boarding(aid,bayOf('M300',1),place.side,lane)).room(place.side)])
      const free=room(place.station,place.direction,ways.map(p=>({...placed(place.at,p),r:p.r})))
      if(free===undefined)return
      if(!free)place.closed.add(lane)
    }
    place.checked=true
    place.waiting=place.waiting.filter(w=>!place.closed.has(w.lane))
  }
  const laneIn=(place:Place)=>([1,-1] as const).find(lane=>!place.closed.has(lane)&&!place.waiting.some(w=>w.lane===lane))
  function start(seat:Seat,place:Place,at:Frame,bay:Bay,forced:boolean,last:boolean,lot:number){
    const {aboard}=seat,{side}=place
    const lane=aboard&&(forced||lot<.55)?laneIn(place):undefined
    if(aboard&&lane){
      const ride=new Ride(leaving(aboard.aid,bay,side,lane))
      seat.move={rider:aboard,ride,place,lane,out:true,at,door:doorway(ride),back:false,closing:false}
      seat.aboard=undefined
    }else if(!aboard&&!last){
      const waiting=place.waiting.find(w=>!w.claimed)
      if(!waiting)return
      const {rider,lane}=waiting,ride=new Ride(boarding(rider.aid,bay,side,lane,seen(waiting.stand,waiting.at,at)))
      waiting.claimed=true
      seat.move={rider,ride,place,lane,out:false,at,door:doorway(ride),back:false,closing:false,waiting}
    }
  }
  /** Leave everybody where they were going, also when nobody sees the train any more. */
  function settle(seat:Seat,{rider,ride,place,lane,out,at,back,waiting}:Move){
    seat.move=undefined
    rider.speed=0
    if(out===back)seat.aboard=rider
    if(!waiting){
      if(!back)place.waiting.push({rider,lane,at,stand:ride.stand(ride.length),claimed:false})
    }else if(back)waiting.claimed=false
    else place.waiting.splice(place.waiting.indexOf(waiting),1)
  }
  function advance(seat:Seat,move:Move,dt:number,doors:number){
    const {ride,door,rider}=move
    if(doors<.9&&!move.closing){
      // On an early close they go to the nearer side.
      move.closing=true
      move.back=ride.at<door.to&&ride.at-door.from<door.to-ride.at
    }
    const between=ride.at>door.from&&ride.at<door.to
    rider.speed=ride.step(dt*(move.closing&&between?2:1),move.back)
    rider.way+=rider.speed*dt
    if(move.back?ride.at<=0:ride.at>=ride.length)settle(seat,move)
  }

  function update(clock:number,eye:{x:number;y:number;z:number},cars:readonly Car[],season?:string){
    let dt=Math.max(0,clock-previous)
    previous=clock
    // After a jump in time everybody is where they were going, and nothing starts from it.
    if(dt>3){
      for(const seats of trains.values())for(const seat of seats)if(seat.move)settle(seat,seat.move)
      dt=0
    }
    batch.begin()
    shadows=0
    const active=new Set<string>()
    for(const {model,direction,frame:f} of cars){
      if(outOfService(f))continue
      const shared=f.stop!==undefined&&routes[direction].stops[f.stop].station===routes[direction+2]?.stops[f.stop].station
      const track=shared?direction:routes.findIndex(r=>r.id===direction&&r.runs[f.run.order]===f.run)
      const key=direction+'/'+f.run.id+'/'+f.offset,id=hash(f.run.calls[0].depart+direction*7+seed+4001)
      active.add(key)
      let seats=trains.get(key)
      if(!seats){
        const empty=f.run.trip.tapiolaCall==='pick-up only'&&f.stop===0
        seats=wheelDoors.map(({door})=>({aboard:empty?undefined:somebody(id+door,.32),open:0}))
        trains.set(key,seats)
      }
      for(const [j,seat] of seats.entries()){
        const {door,end}=wheelDoors[j],at=carFrame(model,door,end),bay=bayOf(model.geometry.stock,end)
        const place=f.stop===undefined?undefined:platforms[track]?.[f.stop]?.[j]
        if(place)check(place)
        else seat.served=undefined
        seat.open=place&&f.doors>=.9?seat.open+dt:0
        if(place?.checked&&seat.served!==place&&!seat.move&&seat.open>.3+random(id+j+91)*.8){
          seat.served=place
          const last=f.stop===f.run.last
          start(seat,place,at,bay,last||dropOffOnly(f.run,f.stop),last,random(id+j*31+(f.stop??0)*7))
        }
        const {move}=seat
        if(move){
          advance(seat,move,dt,f.doors)
          // Who ends up in the train moves with it, everybody else stays with the platform.
          const aboard=move.out===move.back
          if(seat.move||aboard)draw(move.rider,move.ride.stand(),aboard?at:move.at,move.place.at.y,clock,eye,season)
        }else if(seat.aboard)draw(seat.aboard,parkedIn(seat.aboard.aid,bay),at,undefined,clock,eye,season)
      }
    }
    for(const [key,seats] of trains)if(!active.has(key)){
      for(const seat of seats)if(seat.move)settle(seat,seat.move)
      trains.delete(key)
    }
    for(const [k,route] of platforms.entries())for(const [i,places] of route.entries()){
      if(k>=2&&routes[k].stops[i].station===routes[k-2].stops[i].station)continue
      for(const place of places){
        const {at}=place
        if(Math.abs(eye.y-at.y)>14||Math.hypot(eye.x-at.x,eye.z-at.z)>245)continue
        check(place)
        if(place.checked)for(const w of place.waiting)if(!w.claimed)draw(w.rider,w.stand,w.at,place.at.y,clock,eye,season)
      }
    }
    batch.finish()
  }
  function dispose(){
    group.removeFromParent()
    trains.clear()
    batch.dispose()
  }
  return {group,update,dispose}
}
