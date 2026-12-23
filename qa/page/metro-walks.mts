/** Finds its own way through a Metro station and walks it with the walking keys.
 * Everything goes through `MetroJourney.move`, so the floors, walls, belts and lifts are the player's own.
 * It holds no route and no coordinate, so it works with any city. Runs in the page and in Node. */
import type {MetroJourney,MetroWalker} from '../../web/travel/metro/journey.js'

export type Point=[number,number,number]
export interface Door {
  readonly entrance:string
  readonly label:string
  /** Places within a few metres of the threshold. */
  readonly at:readonly Point[]
  /** Whether this step leaves through the door. */
  leaves(from:Point,to:MetroWalker):boolean
}
export type Leg={kind:'walk';path:Point[]}|{kind:'lift';into:Point[];end:Point}
export interface Way {metres:number;lifts:number;legs:Leg[]}
/** `stairs` takes no lift. `lift` takes no stairs and no escalator. `any` takes everything. */
export type Mode='stairs'|'lift'|'any'

const grid=.35,parts=4,turnRate=2.35
const far=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[2]-b[2])
const pose=([x,y,z]:Point):MetroWalker=>({x,y,z,bearing:0,pitch:0})
const spot=(p:MetroWalker):Point=>[p.x,p.y,p.z]
const text=(p:Point)=>p.map(n=>n.toFixed(1)).join(', ')

const place=(p:Point)=>p.map(n=>n.toFixed(2)).join(' ')+' '

type Step={p:Point;edge?:number;door?:Door;belt?:{x:number;z:number}}|undefined
/** Steps already tried in this station. A step does not depend on how somebody got there. */
export type Steps=Map<string,Step>
interface Node {p:Point;back:number;cost:number;into?:Point[]}

/** One lift: where it was entered, and each floor it went to. `free` tells whether people can walk away there. */
export interface Lift {lobby:Point;floors:{at:Point;free:boolean}[]}

/** The cheapest way from one place to every door. With `inbound` the ways are walked from the door.
 * With `all` it does not stop at the last door, and tries every lift that can be reached. */
export function scout(j:MetroJourney,start:Point,doors:readonly Door[],mode:Mode,inbound=false,steps:Steps=new Map(),all=false){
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
    let door:Door|undefined
    for(let i=0;i<parts;i++){
      const before=spot(p)
      if(!j.move(p,dx/parts,dz/parts))return
      door??=watch.find(d=>d.leaves(before,p))
    }
    return {p:spot(p),door,belt:contact?.carry?.(spot(p))}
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
      if(label&&!label.startsWith('Call'))cells.push(p)
    }
    const mean=[0,2].map(k=>cells.reduce((sum,p)=>sum+p[k],0)/cells.length)
    const best=cells.reduce((a,b)=>Math.hypot(a[0]-mean[0],a[2]-mean[1])<=Math.hypot(b[0]-mean[0],b[2]-mean[1])?a:b,inside)
    const p=pose(inside),n=8
    for(let i=0;i<n;i++)if(!j.move(p,(best[0]-x)/n,(best[2]-z)/n))return inside
    return spot(p)
  }
  function ride(from:number,entry:Point[]){
    const lobby=nodes[from].p,car=middle(entry.at(-1)!),into=[...entry,car]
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

export interface Walk {seconds:number;metres:number}

/** Walk a way with the keys held as a player holds them. `reverse` goes from the door to the platform. */
export function follow(j:MetroJourney,way:Way,dt:number,reverse=false,seen?:(what:string)=>void):Walk{
  const from=j.clock
  let metres=0
  const legs=reverse?way.legs.toReversed():way.legs
  function advance(input:Parameters<MetroJourney['advance']>[1]){
    const {x,z}=j.person
    j.advance(dt,input)
    if(!j.walking)throw Error('stepped onto a train at '+text([x,j.person.y,z]))
    const moved=Math.hypot(j.person.x-x,j.person.z-z)
    if(moved>dt*4+.02)throw Error('jumped '+moved.toFixed(2)+' m at '+text([x,j.person.y,z]))
    metres+=moved
  }
  function clear(from:Point,to:Point){
    const p=pose(from),n=Math.ceil(far(from,to)/.12)
    for(let i=0;i<n;i++)if(!j.move(p,(to[0]-from[0])/n,(to[2]-from[2])/n))return false
    return Math.abs(p.y-to[1])<.15
  }
  function along(path:readonly Point[],reach=.45){
    let at=0,progress=j.clock,patience=5,shown=j.person.y,again:number|undefined,tries=0
    while(true){
      const p=j.person,here=spot(p)
      // Look ahead as far as the way is straight, never through a floor or past a corner that is still to come.
      while(again===undefined&&at<path.length-1&&Math.abs(path[at][1]-p.y)<.5&&(far(path[at],here)<.2||far(path[at+1],here)<1&&clear(here,path[at+1]))){
        at++;progress=j.clock;patience=5;tries=0
      }
      if(at===path.length-1&&far(path[at],here)<reach)return
      // Closed doors ahead belong to a lift that is somewhere else.
      if(j.clock-progress>.5&&j.lift()?.label.startsWith('Call')&&j.lift(true)?.handled)patience=120
      if(j.clock-progress>patience)throw Error((reverse?'back: ':'out: ')+'stuck at '+text(here)+' on the way to '+path.slice(Math.max(0,at-2),at+3).map(text).join(' > ')+(j.lift()?' ('+j.lift()!.label+')':''))
      // Caught on a corner: go back to the line and take the step from there, as a player would.
      if(again===undefined&&tries<3&&j.clock-progress>.8*(tries+1)+tries&&patience===5&&at)again=Math.max(0,at-1-tries++)
      if(again!==undefined&&(far(path[again],here)<.06||j.clock-progress>.8*tries+tries)){if(++again>=at)again=undefined}
      const [x,,z]=path[again??at],aim=Math.atan2(x-p.x,p.z-z)
      const error=Math.atan2(Math.sin(aim-p.bearing),Math.cos(aim-p.bearing))
      advance({turn:Math.max(-turnRate,Math.min(turnRate,error/dt)),forward:Math.abs(error)<.6?Math.min(1,again===undefined?1:far(path[again],here)/(dt*1.5)):0})
      if(Math.abs(p.y-shown)>4){shown=p.y;seen?.('level')}
    }
  }
  function lift(to:number){
    const wait=(seconds:number,done:()=>boolean,what:string)=>{
      for(const until=j.clock+seconds;!done();){
        if(j.clock>until)throw Error(what+' at '+text(spot(j.person)))
        advance({})
      }
    }
    for(let floor=0;floor<3&&Math.abs(j.person.y-to)>.2;floor++){
      const before=spot(j.person)
      wait(20,()=>!!j.lift(true)?.handled,'the lift does not answer')
      wait(120,()=>Math.abs(j.person.y-before[1])+far(spot(j.person),before)>1.2&&!!j.lift(),'the lift does not arrive')
    }
    if(Math.abs(j.person.y-to)>.2)throw Error('the lift does not reach the floor at '+to.toFixed(1)+' m')
    seen?.('lift')
  }
  for(const leg of legs){
    if(leg.kind==='walk')along(reverse?leg.path.toReversed():leg.path)
    else if(reverse){lift(leg.into[0][1]);along(leg.into.toReversed(),.2)}
    else{along(leg.into,.15);lift(leg.end[1])}
  }
  return {seconds:j.clock-from,metres}
}
