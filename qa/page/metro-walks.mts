import type {Pedestrian} from '../../web/travel/session.js'
/** Finds its own way through a Metro station and walks it with the walking keys.
 * Everything goes through `MetroJourney.move`, so the floors, walls, belts and lifts are the player's own.
 * It holds no route and no coordinate, so it works with any city. Runs in the page and in Node. */
import {m300DoorFrame,m300Side} from '../../web/vehicles/m300/geometry.js'
import {stockGeometry} from '../../web/vehicles/metro-stock.js'
import type {DirectionId,MetroJourney} from '../../web/travel/metro/journey.js'
import {callAt,type MetroService} from '../../web/travel/metro/service.js'
import type {StationContact,StationCue} from '../../web/stations/parts/access/walk-surface.js'

export type Point=[number,number,number]
export interface Door {
  readonly entrance:string
  readonly label:string
  /** Places within a few metres of the threshold. */
  readonly at:readonly Point[]
  /** The bearing that leads out of the door. */
  readonly outward?:number
  /** Whether this step leaves through the door. */
  leaves(from:Point,to:Pedestrian):boolean
}
export type Leg={kind:'walk';path:Point[]}|{kind:'lift';into:Point[];end:Point}
export interface Way {metres:number;lifts:number;legs:Leg[]}
/** `stairs` takes no lift. `lift` takes no stairs and no escalator. `any` takes everything. */
export type Mode='stairs'|'lift'|'any'

const grid=.35,parts=4,turnRate=2.35
const far=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[2]-b[2])
const pose=([x,y,z]:Point):Pedestrian=>({x,y,z,bearing:0,pitch:0})
const spot=(p:Pedestrian):Point=>[p.x,p.y,p.z]
const text=(p:Point)=>p.map(n=>n.toFixed(1)).join(', ')

const place=(p:Point)=>p.map(n=>n.toFixed(2)).join(' ')+' '

/** Somebody on foot: a `MetroJourney`, or the street game through `onStreet`. */
export interface OnFoot<Place=unknown> {
  readonly person:Pedestrian
  readonly clock:number
  readonly walking:boolean
  direction:DirectionId
  station:Place
  readonly mappedWalk?:{contact:StationContact}
  /** Vehicles may stand in the way or make somebody step aside. */
  readonly traffic?:boolean
  move(p:Pedestrian,dx:number,dz:number):boolean
  advance(dt:number,input:{turn?:number;forward?:number}):void
  lift(apply?:boolean):StationCue|undefined
}
interface StreetGame {
  walker:Pedestrian|null;clock:number;walking:boolean
  solids?:{free(p:Pedestrian):boolean}
  advance(dt:number,input:object):void
}
/** `after` runs after each step, for doors that take the walker inside. */
export function onStreet(game:StreetGame,ground:{move(p:Pedestrian,dx:number,dz:number):boolean},after=()=>{}):OnFoot<undefined>{
  return {
    get person(){
      if(!game.walker)throw Error('nobody on the street')
      return game.walker
    },
    get clock(){return game.clock},
    get walking(){return game.walking},
    direction:0,station:undefined,traffic:true,
    // The ground knows the walls. Session.stride also steers around posts, benches and trees.
    move:(p,dx,dz)=>ground.move(p,dx,dz)&&(game.solids?.free(p)??true),
    advance(dt,input){game.advance(dt,input);after()},
    lift:()=>undefined,
  }
}

type Step={p:Point;edge?:number;door?:Door;belt?:{x:number;z:number}}|undefined
/** Steps already tried in this station. A step does not depend on how somebody got there. */
export type Steps=Map<string,Step>
interface Node {p:Point;back:number;cost:number;into?:Point[]}

/** One lift: where it was entered, and each floor it went to. `free` tells whether people can walk away there. */
export interface Lift {lobby:Point;floors:{at:Point;free:boolean}[]}

/** The cheapest way from one place to every door. With `inbound` the ways are walked from the door.
 * With `all` it does not stop at the last door, and tries every lift that can be reached. */
export function scout<Place>(j:OnFoot<Place>,start:Point,doors:readonly Door[],mode:Mode,inbound=false,steps:Steps=new Map(),all=false){
  const contact=j.mappedWalk?.contact,{direction,station}=j
  const nodes:Node[]=[],best=new Map<string,number>(),heap:number[]=[],keys:number[]=[]
  const calls:number[]=[],cars:number[]=[],ways=new Map<string,Way>(),used:Point[]=[],lifts:Lift[]=[]
  const [ox,floor,oz]=start
  const key=([x,y,z]:Point)=>Math.round((x-ox)/grid)+' '+Math.round((z-oz)/grid)+' '+Math.round(y/.9)
  const restore=()=>{j.direction=direction;j.station=station}
  // Look towards the doors first. Beside a lift that has just opened look at once, before it leaves again.
  let open:Point|undefined
  function order({p,cost}:Node){
    let ahead=Infinity
    for(const d of doors)if(!ways.has(d.entrance))for(const at of d.at)ahead=Math.min(ahead,far(at,p))
    return cost+(ahead<Infinity?1.5*ahead:0)-(open&&far(open,p)<3.5&&Math.abs(open[1]-p[1])<1?1e6:0)
  }
  function push(node:Node){
    const id=key(node.p),old=best.get(id)
    if(old!==undefined&&nodes[old].cost<=node.cost+1e-9)return
    best.set(id,nodes.push(node)-1)
    const rank=order(node)
    let i=heap.push(nodes.length-1)-1
    keys.push(rank)
    while(i){
      const up=(i-1)>>1
      if(keys[up]<=keys[i])break
      ;[keys[up],keys[i]]=[keys[i],keys[up]];[heap[up],heap[i]]=[heap[i],heap[up]]
      i=up
    }
  }
  function pop(){
    const top=heap[0],last=heap.pop()!,rank=keys.pop()!
    if(heap.length){
      heap[0]=last;keys[0]=rank
      for(let i=0;;){
        let k=2*i+1
        if(k>=heap.length)break
        if(k+1<heap.length&&keys[k+1]<keys[k])k++
        if(keys[k]>=keys[i])break
        ;[keys[k],keys[i]]=[keys[i],keys[k]];[heap[k],heap[i]]=[heap[i],heap[k]]
        i=k
      }
    }
    return top
  }
  function step(from:Point,dx:number,dz:number,watch:readonly Door[]=[]):Step{
    const p=pose(from)
    for(let i=0;i<parts;i++){
      const before=spot(p)
      if(!j.move(p,dx/parts,dz/parts))return
      // Beyond the door the street decides where people can walk.
      const door=watch.find(d=>d.leaves(before,p))
      if(door)return {p:spot(p),door}
    }
    return {p:spot(p),belt:contact?.carry?.(spot(p))}
  }
  function trace(index:number,end?:Point){
    const legs:Leg[]=[]
    let path:Point[]=end?[end]:[],metres=0,lifts=0
    for(let i=index;i>=0;i=nodes[i].back){
      const {p,into,back}=nodes[i]
      if(path.length)metres+=far(p,path.at(-1)!)
      path.push(p)
      if(into){
        legs.push({kind:'walk',path:path.reverse()},{kind:'lift',into,end:p})
        lifts++
        path=[]
      }
      if(back<0)break
    }
    legs.push({kind:'walk',path:path.reverse()})
    return {metres,lifts,legs:legs.reverse()}
  }
  const settled=new Set<string>()
  const taken=(index:number)=>used.some(u=>far(u,nodes[index].p)<1.7&&Math.abs(u[1]-nodes[index].p[1])<.5)
  /** Whether a lift has been found that nobody has tried. */
  function waiting(){
    while(cars.length&&taken(cars[0]))cars.shift()
    while(calls.length&&taken(calls[0]))calls.shift()
    return cars.length+calls.length>0
  }
  function spread(){
    while(heap.length&&(all||ways.size<doors.length)&&(!waiting()||keys[0]< -1e5)){
      const index=pop(),{p,cost}=nodes[index],id=key(p)
      if(best.get(id)!==index)continue
      settled.add(id)
      restore()
      Object.assign(j.person,pose(p))
      const cue=mode==='stairs'?undefined:contact?.interaction?.(p)?.label
      if(cue)(cue.startsWith('Call')?calls:cars).push(index)
      const near=doors.filter(d=>d.at.some(at=>far(at,p)<4&&Math.abs(at[1]-p[1])<1))
      const out:{p:Point;length:number}[]=[]
      // The same square can be reached at either side of a thin wall, so remember steps by the exact place.
      const under=contact?.carry?.(p),here=place(p)
      for(let n=0;n<8;n++){
        const a=n*Math.PI/4,length=n%2?grid*Math.SQRT2:grid
        const name=here+n
        if(!steps.has(name))steps.set(name,step(p,length*Math.sin(a),length*Math.cos(a),near))
        const next=steps.get(name)
        if(!next)continue
        if(next.door){
          const {entrance}=next.door,way=trace(index,next.p)
          if(!ways.has(entrance)||way.metres<ways.get(entrance)!.metres)ways.set(entrance,way)
          continue
        }
        // Some doors and stair ends let people through in one direction only.
        if(inbound||mode==='lift'){
          const [x,,z]=next.p,name=place(next.p)+(n+4)%8
          if(!steps.has(name))steps.set(name,step(next.p,p[0]-x,p[2]-z,near))
          const home=steps.get(name)
          if(!home||Math.abs(home.p[1]-p[1])>.15)continue
        }
        const {belt}=next,climb=Math.abs(next.p[1]-p[1])/length
        // Nobody climbs onto a flight from its side.
        if(climb>.8)continue
        if(mode==='lift'&&(belt||climb>.3))continue
        // Take the belt that goes the same way, as people do.
        const along=belt?(belt.x*Math.sin(a)+belt.z*Math.cos(a))*(inbound?-1:1):0
        // Get on and off at the ends. A belt carries people past a corner at its side.
        const flow=belt??under,side=flow&&Math.abs(flow.x*Math.sin(a)+flow.z*Math.cos(a))<.8*Math.hypot(flow.x,flow.z)
        out.push({p:next.p,length:length*(along<-.05?9:1)*(side?5:1)})
      }
      // Keep some room to the walls. On the platform keep away from the doors of the trains as well.
      const name=here+'edge'
      if(Math.abs(p[1]-floor)<.2&&!steps.has(name))
        steps.set(name,{p,edge:[0,1,2,3].filter(n=>!step(p,3*grid*Math.sin(n*Math.PI/2),3*grid*Math.cos(n*Math.PI/2))).length})
      const tight=1+(8-out.length)*.8+(steps.get(name)?.edge??0)
      for(const {p:q,length} of out)if(!settled.has(key(q)))push({p:q,back:index,cost:cost+length*tight})
    }
  }
  /** The way into an open car that is a few steps from here. */
  function carBeside(from:Point){
    const seen=new Set([key(from)]),queue=[{p:from,back:-1}]
    for(let i=0;i<queue.length&&i<260;i++){
      const label=contact?.interaction?.(queue[i].p)?.label
      if(label&&!label.startsWith('Call')){
        const path:Point[]=[]
        for(let k=i;k>=0;k=queue[k].back)path.push(queue[k].p)
        return path.reverse()
      }
      for(let n=0;n<8;n++){
        const next=step(queue[i].p,grid*Math.sin(n*Math.PI/4),grid*Math.cos(n*Math.PI/4))
        if(!next||far(next.p,from)>4.2||Math.abs(next.p[1]-from[1])>.3||seen.has(key(next.p)))continue
        seen.add(key(next.p))
        queue.push({p:next.p,back:i})
      }
    }
  }
  function pass(seconds:number,done:()=>boolean){
    for(let t=0;t<seconds;t+=1/15){
      if(done())return true
      j.advance(1/15,{})
    }
    return done()
  }
  /** Whether there is floor to walk on some way from the car that stands here. */
  function leads(car:Point){
    const seen=new Set([key(car)]),queue=[car]
    for(let i=0;i<queue.length&&i<400;i++)for(let n=0;n<8;n++){
      const next=step(queue[i],grid*Math.sin(n*Math.PI/4),grid*Math.cos(n*Math.PI/4))
      if(!next||seen.has(key(next.p)))continue
      if(next.door||far(next.p,car)>2.6)return true
      seen.add(key(next.p))
      queue.push(next.p)
    }
    return false
  }
  /** The middle of a car, seen from somewhere inside it. */
  function middle(inside:Point){
    const [x,y,z]=inside,cells:Point[]=[]
    for(let u=-2;u<=2;u+=.25)for(let v=-2;v<=2;v+=.25){
      const p:Point=[x+u,y,z+v],label=contact?.interaction?.(p)?.label
      // Another open car across a partition must not pull the centre towards its jamb.
      if(label&&!label.startsWith('Call')&&straight(inside,p))cells.push(p)
    }
    if(!cells.length)return inside
    const mean=[0,2].map(k=>cells.reduce((sum,p)=>sum+p[k],0)/cells.length)
    const off=(p:Point)=>Math.hypot(p[0]-mean[0],p[2]-mean[1])
    return cells.reduce((best,p)=>off(p)<off(best)?p:best)
  }
  /** Whether somebody can walk straight there and straight back. */
  function straight(a:Point,b:Point){
    const go=(from:Point,to:Point)=>{
      const p=pose(from),n=Math.max(1,Math.ceil(far(from,to)/.05))
      for(let i=0;i<n;i++)if(!j.move(p,(to[0]-from[0])/n,(to[2]-from[2])/n))return false
      return Math.abs(p.y-to[1])<.15
    }
    return go(a,b)&&go(b,a)
  }
  /** The place in front of the open lift door, straight ahead from the middle of the car. */
  function porch(car:Point):Point|undefined{
    // The shortest way out is square to the door.
    const rays=72,out=Array.from({length:rays},(_,n)=>{
      const a=n*2*Math.PI/rays,p=pose(car)
      let edge=0
      for(let r=.05;r<2.8;r+=.05){
        if(!j.move(p,.05*Math.sin(a),.05*Math.cos(a)))return
        const label=contact?.interaction?.(spot(p))?.label
        if(label&&!label.startsWith('Call'))edge=r
        else if(r>edge+.7)return straight(car,spot(p))?{edge,at:spot(p)}:undefined
      }
    })
    const nearest=Math.min(...out.map(o=>o?.edge??Infinity)),first=out.findIndex(o=>o?.edge===nearest)
    if(first<0)return
    // Then aim for the middle of that opening, so that a small error does not touch the frame.
    let left=0,right=0
    while(left<rays/4&&out[(first-left-1+rays)%rays])left++
    while(right<rays/4&&out[(first+right+1)%rays])right++
    return out[(first+(right-left>>1)+rays)%rays]?.at
  }
  /** The way from the lobby to the middle of the car, square through its door. */
  function enter(entry:Point[],car:Point){
    const [lobby]=entry
    if(entry.length<2)return straight(lobby,car)?[lobby,car]:[lobby]
    const front=porch(car)
    if(!front)return [...entry,car]
    const seen=new Set([key(lobby)]),queue=[{p:lobby,back:-1}]
    for(let i=0;i<queue.length&&i<400;i++){
      const {p}=queue[i]
      if(far(p,front)<.6&&straight(p,front)){
        const path:Point[]=[]
        for(let k=i;k>=0;k=queue[k].back)path.push(queue[k].p)
        return [...path.reverse(),front,car]
      }
      for(let n=0;n<8;n++){
        const next=step(p,grid*Math.sin(n*Math.PI/4),grid*Math.cos(n*Math.PI/4))
        if(!next||seen.has(key(next.p))||Math.abs(next.p[1]-lobby[1])>.3)continue
        seen.add(key(next.p))
        queue.push({p:next.p,back:i})
      }
    }
    return [...entry,car]
  }
  function ride(from:number,entry:Point[]){
    const lobby=nodes[from].p,into=enter(entry,middle(entry.at(-1)!)),car=into.at(-1)!
    const lift:Lift={lobby,floors:[]}
    lifts.push(lift)
    Object.assign(j.person,pose(car))
    for(let floor=0;floor<2;floor++){
      const before=spot(j.person)
      if(!pass(20,()=>!!j.lift(true)?.handled))return
      if(!pass(90,()=>Math.abs(j.person.y-before[1])+far(spot(j.person),before)>1.2&&!!j.lift()))return
      const end=spot(j.person)
      used.push(end)
      lift.floors.push({at:end,free:!all||leads(end)})
      open=end
      push({p:end,back:from,cost:nodes[from].cost+25+floor*15,into})
      const front=porch(end)
      if(front)push({p:front,back:nodes.length-1,cost:nodes[from].cost+25+floor*15})
      // Look around while the car stands here, then see whether it goes on to a third floor.
      spread()
      open=undefined
      restore()
      Object.assign(j.person,pose(end))
      if(floor&&Math.abs(end[1]-lobby[1])<.5)return
    }
  }

  push({p:start,back:-1,cost:0})
  spread()
  for(let round=0;round<60&&(all||ways.size<doors.length)&&waiting();round++){
    const inside=cars.length>0,index=(inside?cars:calls).shift()!,at=nodes[index].p
    used.push(at)
    restore()
    Object.assign(j.person,pose(at))
    if(inside)ride(index,[at])
    else if(j.lift(true)?.handled){
      let car:Point[]|undefined,ticks=0
      pass(90,()=>ticks++%8===0&&!!(car=carBeside(at)))
      if(car)ride(index,car)
      else lifts.push({lobby:at,floors:[]})
    }else lifts.push({lobby:at,floors:[]})
    spread()
  }
  restore()
  return {ways,places:best.size,lifts}
}

/** A vehicle made the walker step aside, so the way has to start again from here. */
export class Displaced extends Error {}

/** The same way with its last step made longer, to be sure of crossing the door. */
export function through(way:Way):Way{
  const last=way.legs.at(-1)!
  if(last.kind!=='walk'||last.path.length<2)return way
  const [[a,,b],[x,y,z]]=last.path.slice(-2),k=.5/Math.max(.01,Math.hypot(x-a,z-b))
  return {...way,legs:[...way.legs.slice(0,-1),{kind:'walk',path:[...last.path,[x+k*(x-a),y,z+k*(z-b)]]}]}
}

export interface Walk {seconds:number;metres:number}

/** Walk a way with the keys held as a player holds them. `reverse` goes from the door to the platform.
 * It ends early once `until` holds, or else within `reach` of the last place. */
export function follow(j:OnFoot,way:Way,dt:number,reverse=false,until:()=>boolean=()=>false,reach=.45):Walk{
  const from=j.clock
  let metres=0
  const legs=reverse?way.legs.toReversed():way.legs
  function advance(input:Parameters<OnFoot['advance']>[1]){
    const {x,z}=j.person
    j.advance(dt,input)
    if(until())return
    if(!j.walking)throw Error('stepped onto a train at '+text([x,j.person.y,z]))
    const moved=Math.hypot(j.person.x-x,j.person.z-z)
    if(moved>dt*4+.02&&j.traffic&&moved<8)throw new Displaced('stepped aside')
    if(moved>dt*4+.02)throw Error('jumped '+moved.toFixed(2)+' m at '+text([x,j.person.y,z]))
    metres+=moved
  }
  function clear(from:Point,to:Point){
    const p=pose(from),n=Math.ceil(far(from,to)/.12)
    for(let i=0;i<n;i++)if(!j.move(p,(to[0]-from[0])/n,(to[2]-from[2])/n))return false
    return Math.abs(p.y-to[1])<.15
  }
  function along(path:readonly Point[],near=.45){
    // The long steps lead straight through the doors of lifts. Line up for them.
    const exact=(at:number)=>far(path[at],path[Math.min(at+1,path.length-1)])>.6
    const calm=j.traffic?90:5
    let at=0,progress=j.clock,patience=calm,again:number|undefined,tries=0,closest=Infinity
    while(true){
      if(until())return
      const p=j.person,here=spot(p)
      // Look ahead as far as the way is straight, never through a floor or past a corner that is still to come.
      while(again===undefined&&at<path.length-1&&Math.abs(path[at][1]-p.y)<.5&&(far(path[at],here)<(exact(at)?.05:.2)||
        far(path[at+1],here)<(exact(at)?2.2:1)&&clear(here,path[at+1]))){
        at++;progress=j.clock;patience=calm;tries=0;closest=Infinity
      }
      if(at===path.length-1&&far(path[at],here)<near)return
      // A long step takes a while. Getting nearer than ever is progress.
      if(again===undefined&&far(path[at],here)<closest-.05){
        closest=far(path[at],here)
        progress=j.clock-(tries?.8*tries+tries:0)
      }
      // Closed doors ahead belong to a lift that is somewhere else.
      if(j.clock-progress>.5&&j.lift()?.label.startsWith('Call')&&j.lift(true)?.handled)patience=120
      if(j.clock-progress>patience)throw Error((reverse?'back: ':'out: ')+'stuck at '+text(here)+' on the way to '+path.slice(Math.max(0,at-2),at+3).map(text).join(' > ')+(j.lift()?' ('+j.lift()!.label+')':''))
      // Caught on a corner: go back to the line and take the step from there, as a player would.
      if(again===undefined&&tries<3&&j.clock-progress>.8*(tries+1)+tries&&patience===calm&&at)again=Math.max(0,at-1-tries++)
      if(again!==undefined&&(far(path[again],here)<.06||j.clock-progress>.8*tries+tries)){if(++again>=at)again=undefined}
      const [x,,z]=path[again??at],aim=Math.atan2(x-p.x,p.z-z)
      const error=Math.atan2(Math.sin(aim-p.bearing),Math.cos(aim-p.bearing))
      // Turning round is no standstill.
      if(Math.abs(error)>=.6)progress+=dt
      advance({turn:Math.max(-turnRate,Math.min(turnRate,error/dt)),forward:Math.abs(error)<.6?Math.min(1,again===undefined&&!exact(at)&&(near>.3||at<path.length-1)?1:Math.max(.15,far(path[again??at],here)/(dt*1.5))):0})
    }
  }
  function lift(to:number){
    const wait=(seconds:number,done:()=>boolean,what:string)=>{
      for(const end=j.clock+seconds;!done();){
        if(j.clock>end)throw Error(what+' at '+text(spot(j.person)))
        advance({})
      }
    }
    for(let floor=0;floor<3&&Math.abs(j.person.y-to)>.2;floor++){
      const before=spot(j.person)
      wait(20,()=>!!j.lift(true)?.handled,'the lift does not answer')
      wait(120,()=>Math.abs(j.person.y-before[1])+far(spot(j.person),before)>1.2&&!!j.lift(),'the lift does not arrive')
    }
    if(Math.abs(j.person.y-to)>.2)throw Error('the lift does not reach the floor at '+to.toFixed(1)+' m')
  }
  for(const leg of legs){
    if(until())break
    if(leg.kind==='walk')along(reverse?leg.path.toReversed():leg.path,leg===legs.at(-1)?reach:.45)
    else if(reverse){lift(leg.into[0][1]);along(leg.into.toReversed(),.2)}
    else{along(leg.into,.15);lift(leg.end[1])}
  }
  return {seconds:j.clock-from,metres}
}

/** Wait for the next train of this track, walk to its nearest open door and in through it with the keys. */
export function board(j:MetroJourney,direction:DirectionId,dt:number,wanted:(run:string)=>boolean=()=>true,missed=0):Walk&{run:string}{
  for(let tries=0;;tries++){
    if(tries>20||!j.wait(direction))throw Error('no train towards the '+(direction?'west':'east'))
    const next=j.next(direction)
    if(next&&wanted(next.run.id))break
    for(let t=0;t<40;t+=1/15)j.advance(1/15,{})
  }
  for(let t=0;t<30&&!j.frames(direction).some(f=>f.stop!==undefined&&f.doors>=.95&&j.routeFor(direction,f.run).stops[f.stop].station===j.station.id);t+=dt)j.advance(dt,{})
  const y=j.station.platform[0][1],spots=j.frames(direction).flatMap(f=>{
    const route=j.routeFor(direction,f.run),{stop}=f,geometry=stockGeometry(j.stockFor(f))
    if(stop===undefined||f.doors<.9||route.stops[stop].station!==j.station.id)return []
    return geometry.doors.flatMap((_,k)=>{
      const frame=m300DoorFrame(f.path??route,f.s,k,route.stops[stop].side,f.doors,geometry)
      if(!frame)return []
      const p=frame.sill.clone().addScaledVector(frame.out,1.12)
      return [{at:[p.x,y,p.z] as Point,inward:Math.atan2(-frame.out.x,frame.out.z)}]
    })
  })
  if(!spots.length)throw Error('no open door')
  const goal:Door={entrance:'train',label:'train',at:spots.map(s=>s.at),leaves:(_,to)=>spots.some(s=>far(s.at,spot(to))<.2)}
  // The search tries places with the person itself, so put them back where they stand.
  const stands={...j.person},way=scout(j,spot(j.person),[goal],'any').ways.get('train')
  Object.assign(j.person,stands)
  if(!way)throw Error('no way to the train from '+text(spot(j.person)))
  const walk=follow(j,way,dt,false,()=>false,.1),near=spots.reduce((a,b)=>far(a.at,spot(j.person))<far(b.at,spot(j.person))?a:b)
  for(let t=0;t<20&&j.walking;t+=dt){
    const turn=Math.atan2(Math.sin(near.inward-j.person.bearing),Math.cos(near.inward-j.person.bearing))
    j.advance(dt,{turn:Math.max(-turnRate,Math.min(turnRate,turn/dt)),forward:Math.abs(turn)<.3?1:0})
  }
  for(let t=0;t<5&&j.crossing;t+=dt)j.advance(dt,{})
  if(j.walking||!j.train){
    // The train left on the way there. The next one can have its doors in other places.
    if(missed>=2)throw Error('cannot step on at '+text(spot(j.person)))
    const next=board(j,direction,dt,wanted,missed+1)
    return {...next,seconds:next.seconds+walk.seconds,metres:next.metres+walk.metres}
  }
  return {...walk,run:j.train.run.id}
}

/** Ride in from the stop before and get off at the middle door. Returns where the passenger stands. */
export function getOff(j:MetroJourney,service:MetroService,station:string,direction:DirectionId,line?:string):Point{
  const branch=line==='M1'?1:service.corridors.findIndex(pair=>pair[direction].stops.some(s=>s.station===station))
  const route=service.corridors[branch][direction],index=route.stops.findIndex(s=>s.station===station),first=index===0
  // A journey keeps the line it rode last, so always name one.
  const name=service.corridors.length>1?branch?'M1':'M2':undefined
  const from=first?0:index-1,run=route.runs.find(r=>(!name||r.trip.line===name)&&r.first<=from&&r.last>=Math.max(index,1)&&callAt(r,from).depart>43200)!
  j.start({mode:'ride',direction,index:from,line:name,time:callAt(run,from).depart-9})
  if(!first)j.advance(callAt(run,index).arrive+5-callAt(run,from).depart+8,{})
  const {doors}=stockGeometry(run.stock)
  j.rider={x:m300Side(route.stops[index].side)*.9,z:-doors[Math.floor(doors.length/2)],bearing:0,pitch:0}
  const foot=j.doorFoot
  if(!foot)throw Error('cannot get off')
  j.leaveTrain(foot)
  return [foot.x,foot.y,foot.z]
}
