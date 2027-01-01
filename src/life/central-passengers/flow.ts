import type {StreetPerson} from '../people/index.js'
import type {Position} from '../../vehicles/saloon/index.js'
import {curve,gateFor,gates,STAIRS,towards,wayIn,wayOut,wayThrough,yieldTo,type Curve,type Entry,type Spot} from './paths.js'
import {arrivals} from '../passages/arrivals.js'
import {seed} from '../people/kit.js'
import {floorHeight,furnished,hallFloor,lobby,rooms,roomToWalk,stalls} from '../../town/landmarks/asema/hall-plan.js'
import {eastTables,taken,westTables} from '../../town/landmarks/asema/dining-plan.js'
import {stockOf,unitsOf,type Coupled} from '../../vehicles/commuter/coupling.js'
import type {AtPlatform} from '../../vehicles/long-distance/spec.js'

export interface Planar {x:number; z:number}
export interface Station {
  surface(x:number,z:number):{kind?:string; blocked?:boolean}|null|undefined
  blocks?(x:number,z:number):boolean
}
interface Pad extends Planar {track:number; side:number}
export interface StationData {pads?:readonly Pad[]}
/** A train by a platform, with the places of its doors along the platform. */
export interface Stand {
  track:number
  doors:readonly Spot[]
  /** Whether trains leave from here, end here, or both. */
  leaves:boolean
  ends:boolean
  /** The routes of the timetable that stand here, with the place on each. Without them, a train always stands here. */
  marks?:Readonly<Record<string,number>>
  /** How many people come here, where 1 is a whole line. */
  part?:number
  /** The doors of this train. `doors` are those of the train that stands here now, or stood here last. */
  doorsOf?(train:Running):readonly Spot[]
  line?:string
  /** The long-distance train that stands here now, or stood here last. */
  far?:string
}
export interface Running {key:string;s:number;doors?:number;run?:Coupled|null}
export interface Moment {clock:number;hour:number;eye:Position;walker?:Planar|null;trains?:readonly Running[];own?:Running|null;far?:readonly AtPlatform[]}

export interface Traveller {
  id:number
  legs:readonly Curve[]
  leg:number
  /** Distance walked on this leg, and in all. */
  along:number
  distance:number
  speed:number
  /** What ends the wait after the first leg: the clock, or open doors. */
  until:number
  stand?:Stand
  face:number
  yaw:number
  /** How far a person steps aside for the player, and to which side. */
  aside:number
  way:number
  moving:boolean
  bag:boolean
  /** How much of a full step the legs take, from 0 to 1. */
  effort:number
}
/** Somebody who only waits, by a platform where no train comes or on a bench in the halls. */
export interface Loiterer extends Spot {id:number;yaw:number;rank:number;bag:boolean;shown:boolean;sits?:boolean;/** In a room of its own, so nobody sees them from afar. */near?:boolean}

const c=Math.cos(.052),s=Math.sin(.052)
const random=(id:number)=>seed(id)/4294967296
export const world=(u:number,v:number)=>({x:u*c+v*s-200,z:v*c-u*s-100})
export const local=(x:number,z:number):Spot=>({u:(x+200)*c-(z+100)*s,v:(x+200)*s+(z+100)*c})

/** Whether this place is under the roof of the halls or of the west wing, and not by the trains. */
export const indoors=(u:number,v:number)=>v>lobby.front||u<rooms.travel.u1&&v>rooms.end.v0

/** Whether a person can stand here, on a platform or in the halls. */
export function clear(station:Station,u:number,v:number){
  if(indoors(u,v))return roomToWalk(u,v)
  const {x,z}=world(u,v)
  const q=station.surface(x,z)
  return q?.kind==='platform'&&!q.blocked&&!station.blocks?.(x,z)
}

export function demand(hour:number){
  const peak=Math.min(Math.abs(hour-8),Math.abs(hour-16.5))
  const day=Math.max(0,Math.min(1,(hour-4.5)/2.5,(24-hour)/4))
  return .055+day*(.41+.535*Math.max(0,1-peak/2.5))
}

/** From the middle of the track to where people walk, stand by a door and sit in the train. */
const LANE=3.86,EDGE=1.95,ABOARD=.5
/** People each second, at the busiest hour, to and from one train. */
const BOARD=.06,ALIGHT=.06,ARRIVING=25,WAITING=17
/** People each second, at the busiest hour, who look at the boards outside, read the one in the long hall, or meet somebody in the vaulted hall. */
const BROWSE=.025,READ=.12,MEET=.14
/** The same for a long-distance train, which stands longer and has more seats. */
const FAR_BOARD=.14,FAR_ARRIVING=48
// Trains stop well inside this distance of the mark.
const STOPPED=4

/** Pairs and lone people who wait where the game has no trains. */
export function loiterers(station:Station,data:StationData|null|undefined,stands:readonly Stand[]){
  const people:Loiterer[]=[],used=new Set(stands.map(p=>p.track))
  for(const {x,z,track,side} of data?.pads??[]){
    if(used.has(track))continue
    for(let i=0;i<3;i++){
      const id=track*1000+100+i*4,rank=random(id+500)
      const u=x+side*(5.2+.22*random(id)),v=z+50-i*28+random(id+1)*4
      const size=random(id+2)<.55?2:1
      for(let j=0;j<size;j++){
        const w=v+j*1.35
        if(people.some(p=>(p.u-u)**2+(p.v-w)**2<1.6))continue
        if(![0,.53,-.53].every(d=>clear(station,u+d,w)&&clear(station,u,w+d)))continue
        const yaw=size===2?(j?0:Math.PI)+side*(j?1:-1)*.36:side*1.57+random(id+8)-.5
        people.push({id:id+j,u,v:w,yaw,rank,bag:!j&&random(id+3)<.52,shown:false})
      }
    }
  }
  return people
}

/** Seats on the benches of the halls. In the vaulted hall people look towards its middle. */
export function sitters(){
  const people:Loiterer[]=[]
  for(const [i,{kind,u0,u1,v0,v1}] of stalls.entries()){
    const seat=(j:number,u:number,v:number,yaw:number)=>{const id=60_000+i*10+j;people.push({id,rank:random(id+500)*.9,bag:false,shown:false,sits:true,u,v,yaw})}
    // Two benches back to back, a round one that looks every way, and one along a wall.
    if(kind==='rows')for(let j=0;j<6;j++){const s=j%2?1:-1;seat(j,(u0+u1)/2+((j>>1)-1)*1.02,(v0+v1)/2+s*.55,s>0?Math.PI:0)}
    else if(kind==='ring')for(let j=0;j<6;j++){const a=j*Math.PI/3+.4;seat(j,(u0+u1)/2+.98*Math.sin(a),(v0+v1)/2+.98*Math.cos(a),a+Math.PI)}
    else if(kind==='wall'&&furnished)for(let j=0;j<3;j++)seat(j,(u0+u1)/2+(j-1)*(u1-u0)*.3,(v0+v1)/2+(v0<-45?.06:-.06),v0<-45?Math.PI:0)
    if(kind!=='bench')continue
    const u=(u0+u1)/2,v=(v0+v1)/2,long=v1-v0>u1-u0,half=Math.max(u1-u0,v1-v0)/2
    for(let j=0;j<5;j++){
      const id=60_000+i*10+j,d=(j-2)*(half-.45)/2,east=u<-47.5?1:-1,south=j%2?1:-1
      people.push({id,rank:random(id+500)*.9,bag:false,shown:false,sits:true,
        ...long?{u:u+east*.2,v:v+d,yaw:-east*Math.PI/2}:{u:u+d,v:v+south*.2,yaw:south>0?Math.PI:0}})
    }
  }
  return people
}

/** Guests of the two restaurants. Whoever comes together sits at one table. */
export function guests(){
  return [westTables,eastTables].flatMap(({tables},room)=>tables.flatMap((table,i)=>{
    const {chairs,places}=table
    if(!taken(table))return []
    const id=62_000+room*2000+i*10,full=random(id+5),rank=random(id+500)*.72
    return [...places,...chairs].flatMap(({u,v,yaw},j):Loiterer[]=>j&&random(id+j+60)>.35+full*.6?[]:
      [{id:id+j,u,v,yaw:yaw+(random(id+j+20)-.5)*.3,rank,bag:false,shown:false,sits:true,near:true}])
  }))
}
/** A queue: where its first one stands, the step to the next, the way they look, and how many there are at the busiest hour. */
const queues:readonly (readonly [u:number,v:number,du:number,dv:number,yaw:number,most:number])[]=[
  [-97.3,-40.75,.22,-.82,Math.PI,5],[-3.6,-42.35,.3,-.8,Math.PI,4],[-52.75,-34.6,.12,.84,1.4,4],[-42.15,-33.6,-.1,.86,-1.4,3],
  [-60.4,-43.6,.86,-.06,Math.PI,3],[-21.8,-43.7,-.84,-.1,Math.PI,3]]
/** Those who serve, behind the counters. */
const staff:readonly (readonly [u:number,v:number,yaw:number])[]=[[-99.4,-38.75,0],[-5,-40.2,0],[-76.2,-34.75,Math.PI],[-72.3,-34.7,Math.PI],[-24.1,-34.75,Math.PI],[-20.9,-34.7,Math.PI],[-98.2,-96.75,Math.PI],[-98.4,-150.15,Math.PI]]
/** Under the clock, where people meet, at the ticket machines, and whoever washes the floor. */
const about:readonly (readonly [u:number,v:number,yaw:number])[]=!furnished?[]:[[-55.72,-48.47,1.9],[-56.4,-48.4,-1.4],[-57.15,-48.46,.4],
  [-30.05,-42.95,Math.PI],[-28.95,-42.9,Math.PI],[-65.9,-41.75,.1],[-25.35,-44.4,Math.PI/2]]
/** People who stand in the halls all day: queues, staff, and those who look up at the board from the side of the way. */
export function standers(){
  const people:Loiterer[]=[]
  for(const [i,[u,v,du,dv,yaw,most]] of queues.entries())for(let j=0;j<most;j++){
    const id=66_000+i*10+j
    people.push({id,u:u+du*j+(random(id)-.5)*.16,v:v+dv*j+(random(id+1)-.5)*.1,yaw:(j?Math.atan2(du,dv):yaw)+(random(id+2)-.5)*.5,rank:(j+random(id+3))/most*.9,bag:j>0&&random(id+4)<.4,shown:false})
  }
  for(const [i,[u,v,yaw]] of staff.entries())people.push({id:66_200+i,u,v,yaw:yaw+(random(66_200+i)-.5)*.4,rank:0,bag:false,shown:false,near:true})
  for(const [i,[u,v,yaw]] of about.entries())people.push({id:66_400+i,u,v,yaw:yaw+(random(66_400+i)-.5)*.3,rank:i<5?random(66_420+i)*.6:0,bag:i<5&&i!==3&&random(66_440+i)<.6,shown:false,...i<5?{}:{near:true}})
  // The stream leaves two pockets with a view of the board, on both sides of the arch.
  for(let i=0;i<18;i++){
    const id=66_300+i,west=i%2===0,k=i>>1,u=(west?-55.7:-42.4)+k%3*1.45+random(id)*.45,v=-43.75+Math.floor(k/3)*1.15+random(id+1)*.4
    people.push({id,u,v,yaw:Math.atan2(u+47.8,v+52)+(random(id+2)-.5)*.3,rank:random(id+3)*.8,bag:random(id+4)<.55,shown:false})
  }
  return people
}

/** Everybody who walks between the station hall and the trains. */
export function createFlow(station:Station,data:StationData|null|undefined,stands:readonly Stand[],share=1){
  const pads=new Map((data?.pads??[]).map(p=>[p.track,p])),people:Traveller[]=[]
  const placeOf=(stand:Stand)=>({stand,units:1,type:stockOf(stand),open:false,board:0,alight:0,spots:undefined as Spot[]|undefined})
  const places=stands.filter(p=>pads.has(p.track)&&p.doors.length).map(placeOf)
  let serial=0,last=NaN,browse=0,below=false
  /** Nobody appears at the foot of the stairs while the player is there. */
  const entryOf=(id:number):Entry=>!below&&random(id+41)<.78?'metro':'passage'

  function person(legs:Curve[],id:number,extra:Partial<Traveller>):Traveller{
    const {yaw}=legs[0].at(0)
    const p:Traveller={id,legs,leg:0,along:0,distance:0,speed:1.09+.51*random(id+84),until:0,face:yaw,yaw,aside:0,way:0,moving:true,effort:1,
      bag:random(id+3)<.12,...extra}
    people.push(p)
    return p
  }
  // The same few thousand people come back, so that clothes and gait stay cheap.
  const next=()=>30_000_000+serial++%4096
  const spread=(id:number)=>{
    let k=0
    return (half:number)=>(random(id+7919*++k)*2-1)*half
  }
  const laneOf=({track}:Stand,out:boolean,wide:(half:number)=>number)=>{
    const {x,side}=pads.get(track)!
    return x+side*(LANE+(out?.42:-.42)+wide(.2))
  }
  /** Places to wait, by the doors and clear of columns and benches. */
  function spotsOf(stand:Stand,most:number){
    const {x,side}=pads.get(stand.track)!,found:Spot[]=[]
    for(let i=0;i<most*3&&found.length<most;i++){
      const n=stand.track*1000+i*7,door=stand.doors[Math.floor(random(n)*stand.doors.length)]
      const spot={u:x+side*(2.75+1.9*random(n+1)),v:door.v+(random(n+2)<.5?-1:1)*(1.1+2.6*random(n+3))}
      if(found.some(o=>Math.hypot(o.u-spot.u,o.v-spot.v)<.7))continue
      if([0,.35,-.35].every(d=>clear(station,spot.u+d,spot.v)&&clear(station,spot.u,spot.v+d)))found.push(spot)
    }
    return found
  }
  /** A model that always stands at its platform with open doors. */
  const always=(stand:Stand)=>!stand.marks&&!stand.far
  const doorNear=({doors}:Stand,v:number)=>doors.reduce((a,b)=>Math.abs(b.v-v)<Math.abs(a.v-v)?b:a)
  function into(stand:Stand,from:Spot,door:Spot){
    const {side,x}=pads.get(stand.track)!
    return curve([from,{u:x+side*(EDGE+.75),v:door.v},{u:x+side*ABOARD,v:door.v}],.5)
  }
  function boarder(place:typeof places[number]){
    const {stand}=place,id=next(),wide=spread(id)
    const lane=laneOf(stand,true,wide),way=wayOut(stand.track,lane,gateFor(stand.track,random(id+11)),true,wide,entryOf(id))
    // Trains that always stand here take people straight in.
    if(always(stand)){
      const door=stand.doors[Math.floor(random(id+12)*stand.doors.length)],turn={u:lane,v:door.v+1.2}
      const {side,x}=pads.get(stand.track)!
      return person([curve([...way,turn,{u:x+side*(EDGE+.9),v:door.v},{u:x+side*ABOARD,v:door.v}])],id,{})
    }
    const spots=place.spots??=spotsOf(stand,WAITING*place.units),taken=new Set(people.filter(p=>p.stand===stand).map(p=>p.legs[1]))
    const free=spots.filter(spot=>![...taken].some(leg=>{const q=leg.at(0);return Math.hypot(q.u-spot.u,q.v-spot.v)<.1}))
    if(!free.length)return
    const spot=free[Math.floor(random(id+13)*free.length)],{side}=pads.get(stand.track)!
    return person([curve([...way,{u:lane,v:spot.v+1.5},spot]),into(stand,spot,doorNear(stand,spot.v))],id,
      {stand,until:random(id+14)*7,face:side*1.57+wide(.6),bag:random(id+3)<.3})
  }
  function alighter({track,doors}:Stand){
    const id=next(),wide=spread(id),{x,side}=pads.get(track)!,door=doors[Math.floor(random(id+12)*doors.length)]
    const lane=laneOf({track} as Stand,false,wide),way=wayOut(track,lane,gateFor(track,random(id+11)),false,wide,entryOf(id))
    return person([curve([{u:x+side*ABOARD,v:door.v},{u:x+side*(EDGE+.9),v:door.v},{u:lane,v:door.v+1.2},...way.reverse()])],id,{})
  }
  /** Read the board in the hall, and walk on to the trains' own signs or away. */
  function reader(){
    const id=next(),wide=spread(id),spot={u:-47.8+wide(6.5),v:-46+wide(1.8)}
    const stay={until:20+random(id+23)*90,face:wide(.35),bag:random(id+3)<.4}
    // Walk along the hall first and turn to the board there, clear of the benches.
    const by=(points:Spot[])=>[...points,{u:spot.u,v:points[points.length-1].v}]
    return person([curve([...by(wayIn(entryOf(id),true,wide)),spot]),curve([spot,...by(wayIn(entryOf(id+7),false,wide)).reverse()])],id,stay)
  }
  /** Wait for somebody at the side of the vaulted hall, and go on another way. */
  function meeting(){
    const id=next(),wide=spread(id),side=random(id+20)<.5?-1:1
    const spot={u:-47.5+side*(5.3+wide(.75)),v:-21.5+wide(5.4)}
    const way=(entry:Entry,out:boolean)=>{
      const points=wayIn(entry,out,wide)
      if(entry==='metro')return points.slice(0,-1)
      const u=-47.5+(out?1.6:-1.6)+wide(1.2)
      return [...points,{u,v:points[points.length-1].v},{u,v:-34}]
    }
    const from=entryOf(id)
    return person([curve([...way(from,true),spot]),curve([spot,...way(from==='metro'?'passage':entryOf(id+7),false).reverse()])],id,
      {until:40+random(id+23)*150,face:side*Math.PI/2+wide(1.4),bag:random(id+3)<.35})
  }
  /** Come out of the hall, read the boards, and go back in through other doors. */
  function browser(){
    const id=next(),wide=spread(id),spot={u:-72+random(id+20)*50,v:-64.4+wide(.5)}
    if(![0,.5,-.5].every(d=>clear(station,spot.u+d,spot.v)&&clear(station,spot.u,spot.v+d)))return
    const from=Math.floor(random(id+21)*gates),to=(from+1+Math.floor(random(id+22)*(gates-1)))%gates
    const enter=wayIn(entryOf(id),true,wide),leave=wayIn(entryOf(id+7),false,wide)
    enter.push(...wayThrough(enter[enter.length-1],from,true,wide))
    leave.push(...wayThrough(leave[leave.length-1],to,false,wide))
    return person([curve([...enter,spot]),curve([spot,...leave.reverse()])],id,{until:9+random(id+23)*50,face:wide(.5)})
  }
  /** Those who come for no train, with the seconds that they stay on average. */
  const idle=[{make:browser,rate:BROWSE,stay:34},{make:reader,rate:READ,stay:65},{make:meeting,rate:MEET,stay:115}]
  const idling=BROWSE+READ+MEET
  function skip(p:Traveller|undefined,part:number){
    if(!p)return
    const total=p.legs[0].length
    p.along=p.distance=total*part
    p.yaw=part<1?p.legs[0].at(p.along).yaw:p.face
    if(part===1){p.moving=false;p.effort=0}
  }

  /** Those whom the last train left halfway to its door walk on to a door of this one. */
  function moved(place:typeof places[number]){
    const {stand}=place
    place.spots=undefined
    for(const p of people)if(p.stand===stand&&p.leg===1){
      const from=p.legs[1].at(p.along)
      p.legs=[p.legs[0],into(stand,from,doorNear(stand,from.v))]
      p.along=0
    }
  }
  /** Long-distance trains stand anywhere on the outer tracks, each with doors of its own. */
  function meet(far:readonly AtPlatform[]=[]){
    for(const {uid,track,leaves,ends,doors} of far){
      const pad=pads.get(track)
      if(!pad||!doors.length||places.some(p=>p.stand.far===uid))continue
      const spots=doors.map(({x,z})=>local(x,z))
      // Pasila has tracks with the same numbers.
      if(Math.abs(spots[0].u-pad.x)>6||spots[0].v>0||spots[0].v< -700)continue
      const stand:Stand={track,leaves,ends,doors:spots,far:uid},known=places.find(p=>p.stand.far&&p.stand.track===track)
      if(known){
        Object.assign(known.stand,stand)
        moved(known)
      }
      else places.push(placeOf(stand))
    }
  }
  const openAt=(place:typeof places[number],{trains=[],own,far:standing=[]}:Moment)=>{
    const {stand}=place,{marks,far,doorsOf}=stand
    if(far)return standing.some(t=>t.uid===far&&t.doors.some(d=>d.open>.6))
    if(!marks)return true
    const here=(t:Running)=>t.key in marks&&Math.abs(t.s-marks[t.key])<STOPPED&&(t.doors??0)>.6
    const train=own&&here(own)?own:trains.find(here)
    if(!train)return false
    const units=unitsOf(train),type=stockOf(stand,train)
    if(doorsOf&&(units!==place.units||type!==place.type)){
      place.units=units
      place.type=type
      stand.doors=doorsOf(train)
      moved(place)
    }
    return true
  }
  /** Fill the station as if it had been in use for a while. */
  function fill(level:number,now:Moment){
    people.length=0
    meet(now.far)
    const some=(rate:number,make:()=>Traveller|undefined)=>{
      const first=make()
      if(!first)return
      const n=rate*level*share*first.legs[0].length/first.speed
      skip(first,random(first.id+31))
      if(n<1&&random(first.id+32)>n)people.pop()
      for(let i=1;i<n;i++){const p=make();skip(p,random((p?.id??0)+31))}
    }
    for(const place of places){
      const {stand}=place
      place.open=openAt(place,now)
      if(stand.leaves&&(!stand.far||place.open)){
        some(stand.far?FAR_BOARD:BOARD*(stand.part??1)*place.units,()=>boarder(place))
        if(stand.marks)for(let i=0;i<WAITING*.7*level*share*(stand.part??1)*place.units;i++)skip(boarder(place),1)
      }
      if(stand.ends&&always(stand))some(ALIGHT,()=>alighter(stand))
    }
    for(const {make,rate,stay} of idle){
      some(rate,make)
      for(let i=0;i<rate*stay*level*share;i++)skip(make(),1)
    }
  }

  const fits=(u:number,v:number)=>clear(station,u,v)
  function update(now:Moment){
    const {clock}=now,dt=clock-last,level=demand(now.hour)
    last=clock
    const player=now.walker?local(now.walker.x,now.walker.z):null
    below=!!player&&Math.hypot(player.u+47.5,player.v-STAIRS.foot)<(player.v>STAIRS.foot?75:15)
    if(!(dt>=0&&dt<60)){
      fill(level,now)
      return
    }
    const due=(rate:number)=>rate*level*share*dt
    meet(now.far)
    for(const place of places){
      const {stand}=place,open=openAt(place,now)
      if(stand.leaves&&(!stand.far||open)&&(place.board+=due(stand.far?FAR_BOARD:BOARD*(stand.part??1)*place.units))>=1){place.board--;boarder(place)}
      if(stand.ends){
        if(always(stand))place.alight+=due(ALIGHT)
        else if(open&&!place.open)place.alight=Math.round((stand.far?FAR_ARRIVING:ARRIVING*place.units)*level*share)
        else if(!open)place.alight=0
        // A full train empties through its doors in about half a minute.
        if(place.alight>=1&&(always(stand)||random(Math.floor(clock*2)+stand.track)<.5)){place.alight--;alighter(stand)}
      }
      place.open=open
    }
    if((browse+=due(idling))>=1){
      browse--
      let pick=random(serial+17)*idling
      idle.find(({rate})=>(pick-=rate)<0)?.make()
    }
    for(let i=people.length-1;i>=0;i--){
      const p=people[i];p.effort+=(Number(p.moving)-p.effort)*-Math.expm1(-9*dt)
      const path=p.legs[p.leg],place=p.stand&&places.find(q=>q.stand===p.stand)
      if(p.along>=path.length){
        // Wait at the end of the first leg.
        p.moving=false
        p.yaw=towards(p.yaw,p.face,Math.min(1,dt*3))
        if(!place||place.open)p.until-=dt
        if(p.until>0||place&&!place.open)continue
        // Another train may have come than the one they came for.
        if(place&&(place.stand.far||place.stand.doorsOf)){const from=path.at(path.length);p.legs=[path,into(place.stand,from,doorNear(place.stand,from.v))]}
        if(!p.legs[++p.leg]){people.splice(i,1);continue}
        p.along=0
        continue
      }
      const at=path.at(p.along),near=player&&Math.hypot(at.u-player.u,at.v-player.v)<5?player:null
      const stop=near||p.aside?yieldTo(p,at,near,dt,fits):false
      // Doors that close early keep the last ones on the platform.
      const shut=!!place&&p.leg===1&&!place.open&&path.length-p.along>1.6
      p.moving=!stop&&!shut
      if(p.moving){
        const step=Math.min(p.speed*dt,path.length-p.along)
        p.along+=step
        p.distance+=step
        if(p.along>=path.length&&p.leg===p.legs.length-1){
          // Down the stairs, the passage takes over.
          const {x,y,z}=sample(p)
          if(path.at(p.along).v>STAIRS.end-.1)arrivals.add(p.id,[x,y,z])
          people.splice(i,1)
          continue
        }
      }
      p.yaw=towards(p.yaw,path.at(p.along).yaw,Math.min(1,dt*8))
    }
  }
  return {people,update}
}

const PLATFORM=4.1,DEPTH=3.9
/** Height of the floor under a traveller, who may be on the stairs to the Metro. */
export function under(u:number,v:number){
  if(!indoors(u,v))return PLATFORM
  const down=(v-STAIRS.head)/(STAIRS.foot-STAIRS.head)
  return down>0?hallFloor-DEPTH*Math.min(1,down):floorHeight(u,v)
}
/** Where a traveller is now, in the world. */
export function sample(p:Traveller):StreetPerson & {distance:number}{
  const at=p.legs[Math.min(p.leg,p.legs.length-1)].at(p.along)
  const u=at.u+Math.cos(at.yaw)*p.aside,v=at.v-Math.sin(at.yaw)*p.aside,{x,z}=world(u,v)
  return {x,z,y:under(u,v),yaw:p.yaw+.052,id:p.id,speed:p.moving?p.speed:0,
    pose:p.effort>.01?'walk':'wait',footing:{effort:p.effort},distance:p.distance}
}
