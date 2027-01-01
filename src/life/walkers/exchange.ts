import {x34Sections,floorHeight as shortFloor} from '../../vehicles/x34/spec.js'
import {x34 as short} from '../../vehicles/x34/interior.js'
import {standX,shoulder,ramp,type Sill} from './pose.js'
import {angle,clamp,mix,smooth,type Routes,type Section} from '../../core/route.js'
import {complete,type Work} from '../../core/works.js'
import {ageOf,lookOf} from '../people/body/look.js'
import {centres,doors,lengths,seats,occupied,type Door} from '../../vehicles/saloon/layout.js'
import type {Ground,Platform} from '../../town/ground/spatial.js'
import {clearOfStop,isIsland,passesStop,shelterBack,shelterFront,shelterEnd,sheltered} from '../../town/stops/footprint.js'
import {valmetSpec,valmetSections,floorHeight} from '../../vehicles/valmet/spec.js'
import {centres as offsets,foldedUp} from '../../vehicles/valmet/interior.js'
import {owner} from '../people/aid.js'
import {performers} from '../encounters/index.js'
import {holdOf,parked,reachOf,Ride,waitingAt,wayIn,wayOut,type Spot,type Stand,type WheelBay,type Wheels} from './wheels.js'

export interface Layout {
  lengths:readonly number[]
  centres:readonly number[]
  doors:readonly Door[]
  /** Where a pram or a wheelchair stands. */
  bay?:WheelBay
  /** Whether a car has room there. Without this every car has. */
  room?:(number:number)=>boolean
}
export const x34:Layout={lengths:short.lengths,centres:short.centres,doors:short.doors,bay:{section:1,wall:.6,chair:-.15,pram:0}}
export const x54:Layout={lengths,centres,doors,bay:{section:2,wall:.74,chair:-.25,pram:.03}}
export const valmet:Layout={
  lengths:valmetSpec.lengths,centres:offsets,
  doors:valmetSpec.doors.map(d=>({...d,z:offsets[d.section]+d.z+d.entryOffset})),
  // In front of the folding seats, while they are up.
  bay:{section:1,wall:.48,chair:0,pram:0,turn:.28},room:foldedUp
}
type Point={x:number,y:number,z:number}
export type WaitingPlace=Point & {covered?:boolean;shelter?:{gap:number;yaw:number}}
type Foot={x:number,z:number}
type Person={id:number,yaw:number,speed:number,hand:number,grip:number,wheels?:Wheels}
/** `at` is where they are now. A tram that has stopped calls them to its door, and `face` is how they stand at home. */
type Waiting=Person & {home:WaitingPlace,at:Point,face:number,claimed:boolean,ride?:Ride,door?:Point,called?:number,late?:Door}
export interface Roads {revision:number;waitingRoom(center:Foot,radius:number):(p:Point)=>boolean}
type Bay={revision?:number;free?:(p:Point)=>boolean;queue:Waiting[],left:PersonAt[],acts?:readonly Foot[],platform:Platform,center:Point,watch:Point,loaded:boolean,visit:number}
type PersonAt=Person & {point:Point,look:number,room?:Point}
export type Sitting={down:number;side:number}
type SeatTrip={index:number;stop:number;elapsed:number;leaving:boolean;start:Foot;feet:Foot;way:number}
type Rider=Person & {door:Door,from?:Bay,trip?:SeatTrip}
type Saloon={selected:number;reserved:Set<number>;season:string;walker?:Foot|null}
type Motion={
  actor:Person
  path:Foot[]
  leg:number
  exit:boolean
  bay:Bay
  waiting?:Waiting
  previous?:Rider
  frame:Section
  door:Door
  pos:Foot
  committed:boolean
  back:boolean
  ride?:Ride
}
type Lane={rider?:Rider,motion?:Motion,delay:number,served?:Bay}
type Car={lanes:Lane[],layout:Layout,last:number}
type Train={saloon?:Saloon,s:number,key:string,doors:number,doorSide:number,speed:number,flip?:boolean,until?:number,open?:boolean,number?:number,run?:{number?:number}}
type Submit=(id:number,p:WaitingPlace,yaw:number,speed:number,aboard:boolean,hand:number,grip:number,sill?:Sill,wheels?:Rolling,watch?:Point,covered?:boolean,settle?:Sitting)=>void
/** A pram or a wheelchair, where it is seen from its person, and how much it tilts. */
export interface Rolling {aid:Wheels;hold?:Spot&{y:number};climb?:number}
// A free strip beside each door, where people getting off stop, and how far
// from the door a waiting person still answers it, in metres.
const doorRoom=.35,reach=2.9
export const landing={x:2.35,z:1.67}
// Performers step aside for whoever comes closer than this. Nobody may wait there.
const stage=1.15
// Neighbours stand at different depths, from the edge line to the back.
const rows=[.1,.85,.4,1,.6]
const gap=(p:Foot,q:Foot)=>Math.sqrt((p.x-q.x)**2+(p.z-q.z)**2)
const face=(a:Foot,b:Foot)=>Math.atan2(a.x-b.x,a.z-b.z)
const person=(id:number,yaw:number):Person=>({id,yaw,speed:0,hand:0,grip:0})

// Same YXZ chord transform as Fleet. Keep feet at the actual saloon deck,
// including the vertical change between opposite ends of a sloping section.
function world(part:Section,p:Foot,height=.36):Point {
  const c=Math.cos(part.yaw),s=Math.sin(part.yaw)
  const h=Math.cos(part.pitch),v=Math.sin(part.pitch),z=p.z*h+height*v
  return {x:part.x+c*p.x+s*z,z:part.z-s*p.x+c*z,y:part.y+height*h-p.z*v}
}
function local(part:Section,p:Point):Foot {
  const c=Math.cos(part.yaw),s=Math.sin(part.yaw),x=p.x-part.x,z=p.z-part.z
  return {x:c*x-s*z,z:(s*x+c*z-.36*Math.sin(part.pitch))/Math.cos(part.pitch)}
}
function deckHeight(layout:Layout,d:Door,p:Foot){
  if(layout===x34)return shortFloor(d.section,p.x,p.z)
  return layout===valmet?floorHeight(d.section,p.x,p.z):.36
}
function opening(layout:Layout,d:Door){
  return d.z-layout.centres[d.section]
}
export function berth(layout:Layout,d:Door){
  if(layout===x34)return {x:short.aisle(d.z,0,0,.32).x,z:opening(layout,d),hand:0}
  if(layout===valmet)return {x:.17,z:opening(layout,d),hand:0}
  // Face the window with one shoulder in line with a stanchion. On end
  // sections favour the articulation over the adjacent bank of seats.
  const sign=d.section===0?1:d.section===layout.lengths.length-1?-1:d.side
  return {x:standX*d.side,z:opening(layout,d)+sign*(d.width/2+.065-shoulder),hand:sign*d.side}
}
function turn(a:Person,yaw:number,dt:number){
  a.yaw+=clamp(angle(a.yaw,yaw),-4.1*dt,4.1*dt)
}
/** The same traveller keeps a small case from platform to platform. */
export function withCase(id:number){
  return id>=510000&&id<600000&&id%23===8&&ageOf(id)>=20&&ageOf(id)<66
}

// Only the first aisle seat facing a vestibule has a clear path from the door.
// Its lane belongs to this rider until they have stepped back to the door.
function takeSeat(r:Rider,room:Saloon,number:number,stop:number){
  const d=r.door
  const index=seats.findIndex((s,i)=>s.section===d.section&&Math.abs(s.x)<.6&&s.x*d.side<0&&
    (s.z-d.z)*s.facing>.85&&(s.z-d.z)*s.facing<1.2&&i!==room.selected&&!occupied(number,i)&&!room.reserved.has(i))
  if(index<0||withCase(r.id)||room.walker&&Math.abs(room.walker.z-d.z)<1.6)return
  const look=lookOf(r.id,room.season,{proportions:true})
  if(look.bag!=='none'||look.age<16||look.age>=72)return
  const seat=seats[index],start=berth(x54,d)
  const feet={x:seat.x*.62,z:seat.z-centres[d.section]-.44*seat.facing}
  room.reserved.add(index)
  r.trip={index,stop,elapsed:0,leaving:false,start,feet,way:face(start,feet)}
}

function besideSeat(r:Rider,trip:SeatTrip,t:Train,part:Section,dt:number,submit:Submit){
  const {index,stop,start,feet,way}=trip,seat=seats[index]
  if(stop-t.s<=Math.max(12,Math.abs(t.speed)*3.3))trip.leaving=true
  // Walk across, pivot in front of the cushion, then lower the hips behind
  // planted shoes. Retrace the steps before the doors open at the next stop.
  const walk=1.05,turnAt=1.67,duration=turnAt+.9
  const before=trip.elapsed
  const walker=t.saloon?.walker
  const blocked=walker&&(before<=turnAt||before===duration)&&Math.abs(walker.z-r.door.z)<1.55&&Math.abs(walker.x)<.68
  if(!blocked)trip.elapsed=clamp(before+(trip.leaving?-dt:dt),0,duration)
  const across=smooth(trip.elapsed/walk),down=smooth((trip.elapsed-turnAt)/.9)
  const x=mix(start.x,feet.x,across)+Math.sign(seat.x)*.14*down
  const z=mix(start.z,feet.z,across)+.44*seat.facing*down
  const yaw=seat.facing===1?0:Math.PI
  turn(r,part.yaw+(trip.elapsed>.8?yaw:trip.leaving?way+Math.PI:way),dt)
  if(dt)r.speed=Math.abs(across-smooth(before/walk))*gap(start,feet)/dt
  const settle={down,side:Math.sign(seat.x)*seat.facing}
  submit(r.id,world(part,{x,z},.36+.02*down),r.yaw,r.speed,true,0,0,undefined,undefined,undefined,undefined,settle)
  if(trip.leaving&&trip.elapsed===0)r.trip=undefined
  else t.saloon?.reserved.add(index)
}

function boardPath(layout:Layout,d:Door,end:Foot):Foot[]{
  const z=opening(layout,d)
  return [berth(layout,d),{x:d.side*.51,z},{x:d.side*1.86,z},end]
}
function departPath(layout:Layout,from:Door,to:Door,end:Foot){
  const path=boardPath(layout,to,end)
  if(from.side!==to.side){
    path.shift()
    path.unshift(berth(layout,from),{x:0,z:opening(layout,from)},{x:0,z:opening(layout,to)})
  }
  return path
}

export function createExchange(routes:Routes,platforms:Platform[],ground:Ground,random:(id:number)=>number){
  return complete(createExchangeSteps(routes,platforms,ground,random))
}
export function* createExchangeSteps(routes:Routes,platforms:Platform[],ground:Ground,random:(id:number)=>number){
  const bays:Bay[]=[],cars=new Map<string,Car>()
  for(let i=0;i<platforms.length;i++){
    if(i>0&&(i&15)===0)yield
    const platform=platforms[i]
    const route=routes[platform.track],stop=route?.stops.find(s=>s.code===platform.code)
    if(!stop||!platform.code)continue
    const from=route.pose(Math.max(0,stop.s-70))
    bays.push({platform,center:route.pose(stop.s),watch:{x:from.x,y:from.y+2,z:from.z},loaded:false,visit:0,queue:[],left:[]})
  }
  let frame=0,serial=0
  function reset(){
    for(const bay of bays){bay.queue.length=0;bay.left.length=0;bay.loaded=false;bay.visit=0}
    cars.clear();serial=0
  }
  function begin(focus:Point,density:number,preferred:Layout=x54,roads?:Roads,rain=false,hurry=false){
    frame++
    for(const [key,car] of cars)if(frame-car.last>1)cars.delete(key)
    for(let i=0;i<bays.length;i++){
      const bay=bays[i],{platform:p,queue,left}=bay
      if(gap(bay.center,focus)>155){
        if(bay.loaded){
          queue.length=left.length=0
          bay.loaded=false
          bay.visit++
        }
        continue
      }
      // Streets may finish loading after the queue. Recheck the places
      // before a driver encounters somebody who is waiting for this tram.
      if(roads&&(!bay.loaded||bay.revision!==roads.revision)){
        bay.revision=roads.revision
        bay.free=roads.waitingRoom(bay.center,p.end-p.start+p.width+2)
        if(bay.loaded)for(let j=queue.length-1;j>=0;j--){
          const a=queue[j]
          if(!a.claimed&&!bay.free(a.home)){queue.splice(j,1);bay.loaded=false}
        }
      }
      if(bay.loaded)continue
      bay.loaded=true
      bay.acts??=performers(p,ground)
      const route=routes[p.track],stop=route.stops.find(s=>s.code===p.code)
      if(!stop)continue
      const singleEnded=p.side===1&&route.line!=='12'
      const queueLayout=singleEnded&&preferred===x34?x34:
        p.end-p.start<34||singleEnded&&preferred===valmet?valmet:x54
      const parts=queueLayout===x34?x34Sections(route,stop.s):queueLayout===valmet?valmetSections(route,stop.s):route.sections(stop.s,queueLayout.lengths)
      const accessible=queueLayout.doors.find(d=>d.side===p.side&&d.section===queueLayout.bay?.section)
      const lot=random(i*31+bay.visit%20*7+3511)
      const keep=accessible&&!queue.some(a=>a.wheels)&&lot<.2?wheelsWaiting(bay,queueLayout,parts,accessible,lot<.14?'pram':'chair',700000+i*200+bay.visit%20*9):[]
      const way=accessible?wayAway(bay,queueLayout,parts,accessible):[]
      for(const [j,d] of queueLayout.doors.filter(d=>d.side===p.side).entries()){
        // One person gets on at each door in a visit.
        if(d===accessible&&keep.length)continue
        const id=510000+i*100+j+bay.visit%20*5
        if(queue.some(a=>a.id===id))continue
        if(random(id+983)>density&&!(density>.5&&(j===1||j===3)))continue
        // Some passengers have only reached the end of the platform. Keep
        // their ordinary place if the whole path to a single door is not clear.
        const late=hurry&&queueLayout===x54&&d.width<1&&random(id+79)<.24&&!withCase(id)&&
          ageOf(id)>=16&&ageOf(id)<55&&!queue.some(q=>q.late)?approach(bay,parts[d.section],d):undefined
        const home=late??waitingSpot(bay,queueLayout,parts,d,id,j+i,keep,way,rain&&sheltered(p.width))
        const face=parts[d.section].yaw+(late?(d.section===0?Math.PI:0):d.side*(.8+.6*random(id+7)))
        if(home)queue.push({...person(id,face),home,at:home,face,claimed:false,late:late?d:undefined})
      }
    }
  }
  /** The platform at this point when nothing of the stop itself is in the way. */
  function passage(part:Section,o:{x:number;z:number;r:number},bay:Bay){
    const at=platformPoint(part,o,bay),p=bay.platform
    return at&&!bay.acts?.some(q=>gap(q,at)<stage)&&(p.s===undefined||passesStop(p.width,p.code,Math.abs(at.lateral??0)-1.35,(at.s??0)+p.start-p.s,o.r-.05))?at:undefined
  }
  function approach(bay:Bay,part:Section,d:Door,traveller?:Waiting){
    const from=traveller?local(part,traveller.at):{x:d.side*2.52,z:opening(x54,d)+(d.section===0?-4.6:4.6)}
    const z=opening(x54,d)
    if(Math.abs(from.z-z)>5)return
    let home:Point|undefined
    for(let i=0;i<=12;i++){
      const p=passage(part,{x:mix(from.x,d.side*1.86,i/12),z:mix(from.z,z,i/12),r:.31},bay)
      if(!p||bay.free&&!bay.free(p)||bay.left.some(a=>gap(a.point,p)<.78)||
        bay.queue.some(q=>q!==traveller&&!q.claimed&&gap(q.at,p)<.78))return
      home??=p
    }
    return home
  }
  /** Somebody with a pram or a wheelchair, when there is room for their whole way to the door. */
  function wheelsWaiting(bay:Bay,layout:Layout,parts:Section[],d:Door,aid:Wheels,from:number):Point[]{
    const part=parts[d.section],z=opening(layout,d)
    for(const deep of [2.6,2.9,2.4])for(const along of [1.9,2.3,2.8,3.3]){
      const stand=waitingAt(aid,d.side,z,along,deep),ride=new Ride(wayIn(aid,layout.bay!,d.side,z,stand))
      const room=[...ride.room(d.side)].map(o=>passage(part,o,bay))
      const home=platformPoint(part,stand.person,bay)
      if(!home||room.some(at=>!at||bay.free&&!bay.free(at)))continue
      const face=part.yaw+stand.person.yaw
      bay.queue.push({...person(owner(aid,from),face),wheels:aid,home,at:home,face,claimed:false,ride})
      return room.filter(at=>at!==undefined)
    }
    return []
  }
  /** Where prams and wheelchairs go when they leave the tram. */
  function wayAway(bay:Bay,layout:Layout,parts:Section[],d:Door):Point[]{
    const part=parts[d.section],z=opening(layout,d)
    return (['pram','chair'] as const).flatMap(aid=>[...new Ride(wayOut(aid,layout.bay!,d.side,z)).room(d.side)])
      .flatMap(o=>platformPoint(part,o,bay)??[])
  }
  /** Nobody stands in the way of these wheels outside the tram. */
  function clear(ride:Ride,part:Section,side:number,bay:Bay,self?:Waiting){
    for(const o of ride.room(side)){
      const at=world(part,o),near=(p:Point,r:number)=>gap(p,at)<o.r+r
      if(!passage(part,o,bay)||bay.queue.some(q=>q!==self&&!q.claimed&&near(q.at,.3))||
        bay.left.some(l=>near(l.point,.3)||l.room&&near(l.room,.5)))return false
    }
    return true
  }
  /** Draw somebody with wheels, wherever they are between the platform and their place in the tram. */
  function roll(a:Person,stand:Stand,part:Section,layout:Layout,d:Door,bay:Bay|undefined,submit:Submit){
    const {wheels:aid}=a,{person:own,load}=stand,side=d.side
    if(!aid)return
    const edge=bay&&platformPoint(part,{x:side*1.72,z:own.z},bay)
    const height=(p:Foot)=>{
      const out=p.x*side,floor=world(part,p,deckHeight(layout,d,p)).y
      if(out<1.17||!edge)return floor
      const deck=out>1.405?platformPoint(part,p,bay):undefined
      return deck?deck.y:floor+(edge.y-floor)*ramp(out)
    }
    const at=world(part,own),dx=-Math.sin(load.yaw),dz=-Math.cos(load.yaw),out=own.x*side
    at.y=height(own)
    a.yaw=part.yaw+own.yaw
    let hold=holdOf(stand),climb:number|undefined,sill:Sill|undefined
    let rolling:Rolling={aid}
    if(aid==='pram'){
      // Both axles stand on the floor. The rear one is .26 m behind the middle and the front one .25 m ahead.
      const rear=height({x:load.x-dx*.26,z:load.z-dz*.26}),front=height({x:load.x+dx*.25,z:load.z+dz*.25})
      climb=Math.atan((front-rear)/.51)
      hold??={x:0,z:0,yaw:0}
      rolling={aid,climb,hold:{...hold,y:rear-.74*Math.tan(climb)-at.y}}
      if(edge&&out>.74&&out<1.86)sill={out,drop:edge.y-world(part,own,deckHeight(layout,d,own)).y,dx:side*Math.cos(own.yaw),dz:side*Math.sin(own.yaw)}
    }
    submit(a.id,at,a.yaw,a.speed,out<1.405,0,0,sill,rolling)
  }
  // People use the whole depth of the platform beside their door. They leave
  // every doorway, the way out of it and the furniture of the stop clear.
  function waitingSpot(bay:Bay,layout:Layout,parts:Section[],d:Door,id:number,turn:number,keep:readonly Point[],way:readonly Point[],seekRoof:boolean){
    const {platform:p,queue}=bay,part=parts[d.section],z=opening(layout,d),side=d.side
    const near=2.05,far=Math.max(near,Math.min(1.05+p.width,3.7)),beside=d.width/2+doorRoom
    const depth=mix(near,far,clamp(rows[turn%rows.length]+.2*random(id)-.1,0,1)),away=beside+.9*random(id+1)
    const edge=platformPoint(part,{x:side*1.77,z},bay)
    const spots:{x:number;z:number;cost:number}[]=[]
    for(let a=0;a<6;a++)for(let b=0;b<8;b++)for(const sign of [side,-side]){
      const x=mix(near,far,a/5),along=beside+b*.25
      // The people getting off turn towards the other side of the door.
      spots.push({x:side*x,z:z+sign*along,cost:Math.abs(x-depth)+.5*Math.abs(along-away)+(sign===side?0:.6)})
    }
    // Leave the way of a pram that gets off free where there is another place.
    if(way.length)for(const spot of spots){
      const at=world(part,spot)
      if(way.some(q=>gap(q,at)<.85))spot.cost+=5
    }
    spots.sort((a,b)=>a.cost-b.cost)
    const others=layout.doors.filter(o=>o.side===side)
    const island=isIsland(p.code),end=island?5.95:3.55
    const roof=seekRoof&&p.s!==undefined&&edge&&Math.abs((edge.s??0)+p.start-p.s)<end+reach
    let outside:Point|undefined
    for(const spot of spots){
      // Never trade a clear exit for a place out of the rain.
      if(outside&&spot.cost>=5)break
      const deck=platformPoint(part,spot,bay)
      if(!deck||bay.free&&!bay.free(deck)||edge&&(Math.abs(deck.y-edge.y)>.1||gap(deck,edge)>=reach))continue
      if(queue.some(q=>gap(q.home,deck)<1.1)||keep.some(q=>gap(q,deck)<.85)||bay.acts?.some(q=>gap(q,deck)<stage))continue
      const deep=Math.abs(deck.lateral??0)-1.35,along=(deck.s??0)+p.start-(p.s??0)
      const covered=p.s!==undefined&&!clearOfStop(p.width,p.code,deep,along)
      if(covered){
        if(!roof||Math.abs(along)>end||deep<shelterFront(p.width,island)+.08||
          deep>shelterBack(p.width)-.55||!passesStop(p.width,p.code,deep,along,.32))continue
        if(island&&Math.abs(Math.abs(along)-3.3)<.4)continue
      }else if(outside)continue
      if(others.every(o=>{
        const at=local(parts[o.section],deck),oz=opening(layout,o)
        return Math.abs(at.z-oz)>=o.width/2+doorRoom-.02&&Math.hypot(at.x-side*landing.x,at.z-oz+side*landing.z)>=.9
      })){
        if(covered)return {...deck,covered:true}
        const panel=p.s===undefined?undefined:shelterEnd(p.width,p.code,deep,along,side)
        const place=panel?{...deck,shelter:{gap:panel,yaw:part.yaw+side*Math.PI/2}}:deck
        if(!roof)return place
        outside=place
      }
    }
    return outside
  }
  function platformPoint(part:Section,p:Foot,bay:Bay){
    const point=world(part,p),deck=ground.surface(point.x,point.z,point.y)
    return deck.object===bay.platform&&!deck.blocked?deck:undefined
  }
  function step(m:Motion,part:Section,layout:Layout,dt:number,open:boolean,submit:Submit):{done?:boolean;rider?:Rider}{
    const {actor:a,door:d,pos,path,bay,ride}=m
    if(ride&&a.wheels){
      if(!open&&!m.committed)m.back=true
      if(m.exit?m.committed:m.back)part=m.frame
      a.speed=ride.step(dt,m.back)
      const stand=ride.stand(),reach=reachOf(stand,d.side,m.exit)
      if(!m.back&&(m.exit?reach>1.2:reach<1.26))m.committed=true
      const done=m.back?ride.at<=0:ride.at>=ride.length
      a.yaw=part.yaw+stand.person.yaw
      if(done)a.speed=0
      const home=m.exit===m.back
      // `platform` draws whoever ends up there.
      if(!done||home)roll(a,stand,part,layout,d,bay,submit)
      if(!done)return {}
      if(home)return {done,rider:{...person(a.id,a.yaw),wheels:a.wheels,door:d,from:m.back?m.previous?.from:bay}}
      if(m.exit){
        const at=(p:Foot)=>platformPoint(part,p,bay)??world(part,p)
        bay.left.push({...a,point:at(stand.person),look:a.yaw,...(a.wheels==='pram'?{room:at(stand.load)}:{})})
      }else if(m.waiting){m.waiting.claimed=false;m.waiting.speed=0}
      return {done}
    }
    // A closing request can arrive mid-step. Only finish a committed step
    // over the sill. Anyone still on the approach returns to their own side.
    if(!open&&!m.committed&&!m.back){
      m.back=true
      m.leg--
    }
    if(m.exit?m.committed:m.back)part=m.frame
    const final=m.back?0:path.length-1
    // Slow into a walk before turning across the sill.
    const run=m.waiting?.late&&!m.back&&m.leg===1?smooth((gap(pos,path[1])-.32)/1.15):0
    const pace=1.2+.22*random(a.id+41)+1.55*run
    const stopping=m.leg===final?Math.max(.24,Math.sqrt(5*gap(pos,path[final]))):pace
    let remaining=dt*Math.min(pace,stopping,a.speed+4.8*dt),travel=0
    while(remaining>0&&path[m.leg]){
      const target=path[m.leg],distance=gap(pos,target),move=Math.min(distance,remaining)
      if(distance>.001)turn(a,part.yaw+face(pos,target),move/1.3)
      const t=distance?move/distance:1
      pos.x=mix(pos.x,target.x,t);pos.z=mix(pos.z,target.z,t)
      remaining-=move;travel+=move
      if(distance<=move)m.leg+=m.back?-1:1
      if(!m.back&&(m.exit?pos.x*d.side>=1.26:pos.x*d.side<=1.26))m.committed=true
    }
    const height=deckHeight(layout,d,pos)
    const p=world(part,pos,height),out=pos.x*d.side,deck=out>1.17?platformPoint(part,pos,bay):undefined
    let sill:Sill|undefined
    if(out>.74&&out<1.86){
      const edge=deck??platformPoint(part,{x:d.side*1.72,z:pos.z},bay)
      if(edge){
        const delta=a.yaw-part.yaw
        sill={out,drop:edge.y-p.y,dx:d.side*Math.cos(delta),dz:d.side*Math.sin(delta)}
        p.y+=sill.drop*ramp(out)
      }
    }else if(deck)p.y=deck.y
    if(layout===valmet&&d.section!==1&&out<1.32){
      const delta=a.yaw-part.yaw
      sill??={out,drop:0,dx:Math.cos(delta),dz:Math.sin(delta)}
      sill.steps={section:d.section,z:pos.z}
    }
    if(dt)a.speed=travel/dt
    if(dt)a.grip=Math.max(0,a.grip-dt*6)
    if(path[m.leg]){
      submit(a.id,p,a.yaw,a.speed,!deck||out<1.405,a.hand,a.grip,sill)
      return {}
    }
    if(m.exit&&!m.back){
      const look=a.yaw+d.side*(.54+.7*random(a.id+33))
      bay.left.push({...a,speed:0,point:p,look})
    }
    else if(m.waiting&&m.back){m.waiting.claimed=false;m.waiting.speed=0}
    else {
      submit(a.id,p,a.yaw,a.speed,true,a.hand,a.grip)
      const {id,yaw}=a
      return {done:true,rider:{...person(id,yaw),door:m.back&&m.previous?m.previous.door:d,
        from:m.back?m.previous?.from:bay}}
    }
    return {done:true}
  }
  function vehicle(uid:string,t:Train,parts:Section[],layout:Layout,dt:number,submit:Submit){
    const station=Math.abs(t.speed)<.01&&routes[t.key].stops.find(s=>Math.abs(t.s-s.s)<4.5)
    const doorSide=station&&t.doors===0?station.side:t.doorSide
    if(doorSide!==1&&doorSide!==-1)return
    const side=t.flip?-doorSide:doorSide
    const entries=layout.doors.filter(d=>d.side===side)
    if(!entries.length)return
    const number=t.number??t.run?.number
    const wheelBay=layout.room&&(number===undefined||!layout.room(number))?undefined:layout.bay
    let car=cars.get(uid)
    if(!car||car.layout!==layout){
      const lanes=entries.map((door,i):Lane=>{
        const id=600000+serial++,part=parts[door.section]
        const rider=layout!==valmet&&door.width>1&&door.section!==Math.floor(layout.lengths.length/2)?{...person(id,part.yaw-side*Math.PI/2),door,grip:layout===x34?0:1,hand:berth(layout,door).hand}:undefined
        const lot=random(id+7717),aid=wheelBay?.section===door.section&&lot<.2?lot<.14?'pram':'chair':undefined
        if(aid)return {rider:{...person(owner(aid,800000+id%997*90),part.yaw),wheels:aid,door},delay:0}
        return {rider,delay:0}
      })
      car={lanes,last:frame,layout}
      cars.set(uid,car)
    }
    car.last=frame
    const bay=station&&station.side===t.doorSide?bays.find(b=>b.platform.code===station.code):undefined
    const open=!!bay&&t.doors>=.93&&t.open!==false
    // Do not invite a queue forward until all the alighters clear the sill.
    const yielding=car.lanes.some(l=>l.motion?.exit&&!l.motion.committed||
      l.rider&&l.rider.from!==bay&&l.delay<1.25)
    if(bay&&t.open!==false)call(bay,layout,parts,entries,car.lanes)
    for(const [i,d] of entries.entries()){
      const lane=car.lanes[i],part=parts[d.section]
      if(!lane)continue
      if(!bay)lane.served=undefined
      if(open&&!lane.motion)lane.delay+=dt
      else lane.delay=0
      const rider=lane.rider,z=opening(layout,d)
      if(rider?.trip){
        besideSeat(rider,rider.trip,t,part,dt,submit)
        continue
      }
      if(open&&bay&&!lane.motion&&lane.served!==bay&&rider?.from!==bay&&lane.delay>.19+random(i+92)*.55&&
        (t.until===undefined||t.until>4.95)){
        const place=wheelBay?.section===d.section?wheelBay:undefined
        const rolls=place&&!rider?bay.queue.find(a=>a.wheels&&!a.claimed):undefined
        // Wheels take a little longer than feet.
        const time=t.until===undefined||t.until>8
        if(place&&rider?.wheels){
          const {wheels}=rider
          // Away along the platform on the side with room, and not far when others wait there.
          const from={side:rider.door.side,z:opening(layout,rider.door)}
          const ride=time?[-1,1].flatMap(way=>[2.4,1.8].map(far=>new Ride(wayOut(wheels,place,side,z,way,far,from))))
            .find(ride=>clear(ride,part,side,bay)):undefined
          if(ride){
            lane.motion={frame:part,actor:rider,previous:rider,exit:true,path:[],bay,door:d,pos:{x:0,z},leg:0,committed:false,back:false,ride}
            lane.rider=undefined
          }else lane.served=bay
        }else if(place&&rolls&&!yielding&&time){
          const stand=homeStand(rolls,part),ride=new Ride(wayIn(rolls.wheels!,place,side,z,stand))
          if(clear(ride,part,side,bay,rolls)){
            rolls.claimed=true
            lane.motion={frame:part,actor:rolls,waiting:rolls,exit:false,path:[],bay,door:d,pos:{x:0,z},leg:0,committed:false,back:false,ride}
          }
        }
        const end={x:side*landing.x,z:z-side*landing.z}
        const foot=platformPoint(part,end,bay)
        const edge=platformPoint(part,{x:side*1.77,z},bay)
        if(lane.motion||rider?.wheels){
          // Somebody with wheels has the door, or stays on the tram.
        }else if(rider&&foot&&edge&&
           !bay.left.some(a=>gap(a.point,foot)<.82)&&
           !bay.queue.some(a=>!a.claimed&&(gap(a.at,foot)<.85||gap(a.at,edge)<.88))){
          const path=departPath(layout,rider.door,d,end)
          lane.motion={frame:part,actor:rider,previous:rider,exit:true,path,bay,door:d,pos:{...path[0]},leg:1,committed:false,back:false}
          lane.rider=undefined
        }else if(!rider&&edge&&!yielding){
          const waiting=bay.queue.filter(a=>!a.claimed&&!a.wheels&&(a.late?
            a.late===d&&(t.until===undefined||t.until>6)&&approach(bay,part,d,a):gap(a.at,edge)<reach))
            .sort((a,b)=>gap(a.at,edge)-gap(b.at,edge))[0]
          if(!waiting)lane.served=bay
          if(waiting){
            waiting.claimed=true
            const path=boardPath(layout,d,local(part,waiting.at)).reverse()
            lane.motion={frame:part,actor:waiting,waiting,exit:false,path,bay,door:d,pos:{...path[0]},leg:1,committed:false,back:false}
          }
        }
      }
      const m=lane.motion
      if(m){
        const result=step(m,part,layout,dt,open&&m.bay===bay,submit)
        if(result.done){
          lane.motion=undefined
          lane.rider=result.rider
          if(result.rider&&!m.exit){
            lane.served=bay
            if(layout===x54&&t.saloon&&number!==undefined&&!result.rider.wheels){
              const next=routes[t.key].stops.find(stop=>stop.s>t.s+5)
              if(next&&next.s-t.s>60)takeSeat(result.rider,t.saloon,number,next.s)
            }
          }
        }
      }else if(rider?.wheels&&wheelBay){
        const {door}=rider
        rider.speed=0
        roll(rider,parked(rider.wheels,wheelBay,door.side,opening(layout,door)),part,layout,door,undefined,submit)
      }else if(rider){
        const spot=berth(layout,rider.door),yaw=part.yaw-rider.door.side*Math.PI/2
        rider.speed=0
        rider.hand=spot.hand
        turn(rider,yaw,dt)
        rider.grip=layout===valmet||layout===x34?0:clamp(rider.grip+(Math.abs(angle(rider.yaw,yaw))<.32?3:-4)*dt,0,1)
        const height=deckHeight(layout,d,spot)
        submit(rider.id,world(part,spot,height),rider.yaw,0,true,spot.hand,rider.grip)
      }
    }
  }
  /** Whoever waits comes to the door of a tram that has stopped, and stands beside it until the others are out. */
  function call(bay:Bay,layout:Layout,parts:Section[],entries:readonly Door[],lanes:readonly Lane[]){
    for(const a of bay.queue){
      if(a.claimed||a.wheels||a.late)continue
      if(a.called!==frame-1){
        a.door=undefined
        let near=reach
        for(const [i,d] of entries.entries()){
          const part=parts[d.section],z=opening(layout,d),off=gap(world(part,{x:d.side*1.77,z}),a.home)
          if(off>=near||lanes[i]?.served===bay)continue
          near=off
          // The people getting off turn to the other side.
          a.door=[1.95,2.6].map(x=>platformPoint(part,{x:d.side*x,z:z+d.side*(d.width/2+.5)},bay))
            .find(p=>p&&(!bay.free||bay.free(p))&&!bay.queue.some(b=>b!==a&&!b.claimed&&(gap(b.at,p)<.7||b.door&&b.called===frame&&gap(b.door,p)<.7)))
        }
      }
      a.called=frame
    }
  }
  /** Where somebody waits with their wheels, seen from the tram that stopped. */
  function homeStand(a:Waiting,part:Section):Stand{
    const p=local(part,a.home),yaw=a.yaw-part.yaw,back=a.wheels==='pram'?1:0
    return {person:{...p,yaw},load:{x:p.x-Math.sin(yaw)*back,z:p.z-Math.cos(yaw)*back,yaw}}
  }
  function platform(submit:Submit,dt:number){
    for(const bay of bays){
      for(const a of bay.queue)if(!a.claimed){
        const to=a.called===frame&&a.door||a.home,far=gap(a.at,to)
        a.speed=0
        if(far>.02&&dt){
          const go=Math.min(far,dt*Math.min(1.15,Math.sqrt(3*far)))
          a.at={x:mix(a.at.x,to.x,go/far),y:mix(a.at.y,to.y,go/far),z:mix(a.at.z,to.z,go/far)}
          a.speed=go/dt
        }
        turn(a,far>.3?face(a.at,to):a.face,dt*.55)
        submit(a.id,a.at,a.yaw,a.speed,false,0,0,undefined,a.wheels&&{aid:a.wheels},bay.watch,a.home.covered)
      }
      for(const a of bay.left){
        turn(a,a.look,dt*.35)
        submit(a.id,a.point,a.yaw,0,false,0,0,undefined,a.wheels&&{aid:a.wheels})
      }
    }
  }
  return {reset,begin,vehicle,platform}
}
