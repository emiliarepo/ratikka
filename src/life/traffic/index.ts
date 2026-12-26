import type {Stock,SceneryStock} from '../../vehicles/stock.js'
import type {Routes} from '../../core/route.js'

type XYZ=readonly [number,number,number]
interface Planar {x:number;z:number}
interface Axis extends Planar {y:number;tx:number;tz:number}
interface Box extends Axis {h:number;w:number}
interface RoadSample extends Box {v:number;track?:boolean;transverse?:boolean}
interface Tram extends Axis {stock?:Stock|SceneryStock;uid?:string;claim?:number;speed?:number;doors?:number;key?:string;s?:number;flip?:boolean;parked?:boolean}
// A Session sends route chainage; camera/title callers can use a placed body.
type TimedTram=Pick<Tram,'stock'|'uid'|'claim'|'speed'|'flip'|'doors'|'parked'> & {key:string;s:number}
type TramInput=Tram|TimedTram
type Claimant=Pick<TimedTram,'uid'|'key'|'s'>
type Look='car'|'van'|'lorry'|'artic'|'bus'
interface VisibleRoadUser extends Planar {
  id:number;y:number;yaw:number;speed:number;braking?:boolean;d:number
}
type RoadUser=VisibleRoadUser & (
  {kind:'cycle';pose:'cycle';type?:undefined} |
  {kind:'car'|'bus';type:Look;pitch?:number;bend?:number;signal?:-1|0|1;pose?:undefined}
)
/** A car on a lane between the two layers, where it was last drawn. */
export interface Visitor {key:number;id:number;type:Look;half:number;s:number;v:number;wait?:number}
interface TrafficFrame {dt:number;clock?:number;focus:Planar;trams?:readonly TramInput[];limit?:number;range?:number}
// A vehicle of the region-wide flow layer. It keeps off tram streets, so this
// controller only has to queue behind it.
export interface Foreign extends Box {id?:number;speed:number}
interface Work {ticks:number;requests:number;pairs:number;conflicts:number;cached:number;cells:number;peakCells:number}
type Constraint='capacity'|'body'|'rail'|'opposing'|'exit'|'order'|'grant'
interface Inspection extends Planar {
  id:number;kind:Kind;way:number;wait:number;tx:number;tz:number;speed:number
  reason?:Constraint;committed:boolean;grant:number;blockedBy?:number|string;blockerTramUid?:string
}
interface RoadTraffic {
  profile():Work
  blocker(train:TimedTram,dir?:number):number|undefined
  inspect(focus:Planar,radius:number):Inspection[]
  begin():void
  room:((train:TimedTram,dir?:number)=>number)&{
    yielding(train:TimedTram,dir?:number):boolean
    claim(train:Claimant,dir:number):void
  }
  /** Without a clock the streets keep their daytime traffic. */
  advance(dt:number,trams:readonly TramInput[],focus?:Planar|null,clock?:number):void
  /** The vehicles of the other layer, which has caught up with these streets. `meet` runs once before
      anybody here moves on again, so that whoever changes layer then loses no time and gains none. */
  around(vehicles:readonly Foreign[],meet?:()=>void):void
  /** Opens a lane of the flow layer into this street, or out of it. Gives how far before
      its end cars have to stop to be out of the way, or undefined where no turn fits. */
  open(key:number,line:Lane,into:boolean):number|undefined
  close(key:number):void
  /** Takes over a car from that lane, `s` metres along it, once its whole turn is clear. */
  enter(key:number,car:Visitor):boolean
  /** Cars that have left this street by such a lane, rear and all. */
  leaving():Visitor[]
  /** Gives up a car that the other layer has taken over. */
  release(id:number):void
  /** Road users within `range` metres, nearest first. */
  update(frame:TrafficFrame):RoadUser[]
}
type Kind='car'|'bus'|'cycle'
interface Edge {p:readonly XYZ[];v:number;w:number;d?:number;next:readonly (readonly [number,readonly XYZ[]])[]}
interface TrafficData {version:number;modes:Partial<Record<Kind,readonly Edge[]>>}
interface Ground {
  surface(x:number,z:number,y:number):{y:number;blocked?:boolean;missing?:boolean;kind?:string}|null|undefined
}
interface Profile {points:Float64Array;start:number;end:number;length:number;v:number}
interface Ring {length:number}
interface Road extends Profile {ring?:Ring;w:number;demand:number;exits:Turn[];capacity:number;dest?:undefined;leaves?:Leave[];whole?:Road;door?:number;origin?:{road:Road;s:number}}
// A turn into a side road from partway along a street.
interface Leave {key:number;s:number;turn:Turn}
interface Turn extends Profile {dest:Road;weight:number;door?:undefined;veer?:-1|0|1}
interface RouteState {
  kind:Kind;h:number;w:number;s:number;path:(Road|Turn)[];recent:Road[];remaining:number;seed:number
}
interface Actor extends RouteState {
  look?:Look;visitor?:boolean
  /** The road just behind an articulated lorry, which its trailer is still on. */
  gone?:(Road|Turn)[]
  id:number;wait:number;factor:number;p:RoadSample;prev:RoadSample;speed:number;
  reason?:Constraint;grant?:number
  /** Metres to the stop they are committed to, and to the end of the road they looked at when they chose it. */
  stop?:number;view?:number
  course?:Course
  admission?:Ring
  exits?:WeakMap<RoadSample,Bounds>
  /** A vehicle of the other layer that they wait behind. */
  outside?:number
  braking?:boolean;steering?:boolean;crossing?:boolean;sleeping?:boolean;home?:boolean;lease:number;blockedBy?:Actor|Tram;gate?:string;departing?:boolean;forecast?:RoadSample[]
}
type Grid<T>=Map<number,T[]>
type Draining=Map<Tram,Set<Box>>
type Contact=(p:Box,margin:number)=>boolean
type Reservation=(p:Box,committed?:boolean)=>Contact|undefined
type Clearance=ReturnType<typeof createClearance<Actor,Routes[string]>>
const timed=(t:TramInput):t is TimedTram=>!!t.key&&Number.isFinite(t.s)
/** The way a driver signals: from thirty metres before a turn until its end. */
function signalled({path,s}:Actor):-1|0|1{
  const [now,next]=path,turn=now.dest?now:now.length-s<30&&next?.dest?next:undefined
  if(!turn)return 0
  if(turn.veer===undefined){
    const p=turn.points,a=turn.start,b=turn.end
    turn.veer=bends(p[a+4]-p[a],p[a+6]-p[a+2],p[b]-p[b-4],p[b+2]-p[b-2])
  }
  return turn.veer
}
function add<K,T>(grid:Map<K,T[]>,key:K,value:T){
  const row=grid.get(key)
  if(row)row.push(value)
  else grid.set(key,[value])
}
import {bends} from './flow/rolling.js'
import {arc,joint,type Lane} from './gates.js'
import {cover,FRONT,hitch,PIN,REAR} from './hitch.js'
import {trapsPair} from './turning.js'
import {receivingPrefix} from './receiving.js'
import {headOn,stranded,type Track as Ahead} from './order.js'
import {createClearance,sight,type Hold} from './clearance.js'
import {awake} from './flow/day.js'
import {complete,type Work as Job} from '../../core/works.js'
import {bodySections} from '../../travel/duties.js'
import {lengths} from '../../vehicles/saloon/layout.js'
// Persistent directed traffic. No Three.js, DOM, tile ownership or wall clock.
const step=.1, cell=40
const brakePerTick=.55
// Keep 3 m for the heading beyond the last sample of the 40 m route.
const lookahead=36
const furthest=4*lookahead // anybody looks, around a roundabout
// Seconds between a car that comes out of a side road and the next one along the street.
const headway=1.5
const bin=(x:number,z:number)=>Math.floor(x/cell)+65536*Math.floor(z/cell)
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t
const clamp=(x:number,lo:number,hi:number)=>Math.max(lo,Math.min(x,hi))
const kinds:readonly Kind[]=['bus','car','cycle']
const sizes:Record<Kind,readonly [number,number,number]>={car:[2.4,.97,140],bus:[6,1.28,1300],cycle:[1,.38,390]}
// From the middle to the furthest corner of a lorry with a trailer, also in a tight turn.
const longest=9.5

// A short circulation lane can fill from both ends of a tram crossing. So can
// a roundabout, which is often mapped as several ways, and a small one-way block.
function circulation(start:Road,longest:number){
  if(start.ring||start.exits.length<2)return
  interface Link {road:Road;length:number;prev?:Link}
  const pending:Link[]=[{road:start,length:start.length}]
  const seen=new Set<Road>()
  let length=longest,last:Link|undefined
  while(pending.length){
    let best=0
    for(let i=1;i<pending.length;i++)if(pending[i].length<pending[best].length)best=i
    const [link]=pending.splice(best,1)
    if(seen.has(link.road)||link.length>=length)continue
    seen.add(link.road)
    for(const turn of link.road.exits){
      const road=turn.dest,d=link.length+turn.length
      if(d>=length)continue
      if(road===start){
        last=link;length=d
      }else if(!road.ring&&!seen.has(road))pending.push({road,length:d+road.length,prev:link})
    }
  }
  const ring={length}
  for(let link=last;link;link=link.prev)link.road.ring=ring
}

function network(edges:readonly Edge[]){
  // Share one buffer per mode. Each point stores x, y, z and chainage.
  let count=0
  for(const edge of edges){
    count+=edge.p.length
    for(const [,p] of edge.next)count+=p.length
  }
  const points=new Float64Array(4*count)
  let cursor=0
  function profile(p:readonly XYZ[],v:number):Profile{
    const start=cursor
    let length=0
    for(let i=0;i<p.length;i++){
      const [x,y,z]=p[i]
      if(i)length+=Math.hypot(x-p[i-1][0],z-p[i-1][2])
      points[cursor++]=x
      points[cursor++]=y
      points[cursor++]=z
      points[cursor++]=length
    }
    return {points,start,end:cursor-4,length,v}
  }
  const roads:Road[]=edges.map(e=>({...profile(e.p,e.v),w:e.w,
    demand:Number.isFinite(e.d)?clamp(e.d as number,.2,2.2):1,exits:[],capacity:0}))
  edges.forEach(({next},i)=>{
    const road=roads[i]
    road.exits=next.map(([j,p])=>{
      const line=edges[i].p,a=line[line.length-2],b=line[line.length-1],c=edges[j].p[0],d=edges[j].p[1]
      const angle=Math.atan2(b[2]-a[2],b[0]-a[0])-Math.atan2(d[2]-c[2],d[0]-c[0])
      const straight=Math.cos(angle)>.84
      // Nobody signals where the street only bends.
      return {...profile(p,Math.min(road.v,roads[j].v,straight?12:4.2)),dest:roads[j],...(next.length<2&&{veer:0 as const}),
        weight:(straight?3:1)*roads[j].demand}
    })
  })
  // Short loops first. Otherwise a lane towards a roundabout claims half of it
  // for a longer loop, and nobody counts who is in the roundabout.
  for(const d of [2,2.5,3])for(const road of roads)circulation(road,d*lookahead)
  // Small recurrent street systems funnel most long journeys through
  // the same junctions. Scale initial demand to the available choices.
  for(const start of roads){
    if(start.capacity)continue
    const component=new Set([start])
    for(const road of component)for(const e of road.exits)component.add(e.dest)
    for(const road of component)road.capacity=clamp(component.size/370,.64,1)
  }
  return roads
}
function random(a:{seed:number}){
  a.seed=(Math.imul(a.seed,1664525)+1013904223)>>>0
  return a.seed/4294967296
}
// Part of a street up to a point, or from it.
function cut(road:Road,from:number,to:number):Road{
  const {points:p,start,end}=road,row:number[]=[]
  const at=(s:number)=>{
    let i=start
    while(i+4<end&&p[i+7]<s)i+=4
    const t=clamp((s-p[i+3])/(p[i+7]-p[i+3]||1),0,1)
    row.push(lerp(p[i],p[i+4],t),lerp(p[i+1],p[i+5],t),lerp(p[i+2],p[i+6],t),s-from)
  }
  at(from)
  for(let i=start;i<=end;i+=4)if(p[i+3]>from+.01&&p[i+3]<to-.01)row.push(p[i],p[i+1],p[i+2],p[i+3]-from)
  at(to)
  return {...road,points:Float64Array.from(row),start:0,end:row.length-4,length:to-from,leaves:undefined,whole:road}
}
function strip(rows:readonly XYZ[],v:number):Profile{
  const points=new Float64Array(4*rows.length)
  let length=0
  rows.forEach((p,i)=>{
    if(i)length+=Math.hypot(p[0]-rows[i-1][0],p[2]-rows[i-1][2])
    points.set([p[0],p[1],p[2],length],4*i)
  })
  return {points,start:0,end:points.length-4,length,v}
}
function plan(a:RouteState,distance=40,leave=0){
  if('look' in a&&a.look==='artic')distance+=8
  while(a.remaining<distance){
    const road=a.path[a.path.length-1]
    if(road.dest)throw Error('Traffic route must end on a road')
    let choice:Turn|undefined,score=-1
    for(const exit of road.exits){
      const value=random(a)*exit.weight*(a.recent.includes(exit.dest)?.005:1)
      if(value>score){choice=exit;score=value}
    }
    if(!choice)throw Error('Traffic road has no exit')
    const next=choice.dest,out=leave&&a.kind!=='cycle'&&next.leaves?.length&&random(a)<leave?
      next.leaves[Math.floor(random(a)*next.leaves.length)]:undefined
    a.recent.push(next)
    if(out){
      const head=cut(next,0,out.s)
      a.path.push({...choice,dest:head},head,out.turn,out.turn.dest)
      if(a.recent.length>40)a.recent.shift()
      a.remaining+=choice.length+head.length+out.turn.length+out.turn.dest.length
      continue
    }
    a.path.push(choice,next)
    if(a.recent.length>40)a.recent.shift()
    a.remaining+=choice.length+next.length
  }
}
function point(a:RouteState,offset:number):RoadSample{
  let s=a.s+offset,j=0
  while(s>a.path[j].length)s-=a.path[j++].length
  const {points:p,start,end,v}=a.path[j]
  let lo=start,hi=end
  while(hi-lo>4){
    const mid=lo+4*Math.floor((hi-lo)/8)
    if(p[mid+3]<s)lo=mid
    else hi=mid
  }
  const l=p[hi+3]-p[lo+3],t=(s-p[lo+3])/l
  return {x:lerp(p[lo],p[hi],t),y:lerp(p[lo+1],p[hi+1],t),z:lerp(p[lo+2],p[hi+2],t),
    tx:(p[hi]-p[lo])/l,tz:(p[hi+2]-p[lo+2])/l,v,h:a.h,w:a.w}
}

function sample(a:RouteState,offset:number){
  const p=point(a,offset),q=point(a,offset+(a.kind==='cycle'?.8:a.kind==='bus'?3:1.75))
  const d=Math.hypot(q.x-p.x,q.z-p.z)
  if(d>.1){p.tx=(q.x-p.x)/d;p.tz=(q.z-p.z)/d}
  return 'look' in a&&a.look==='artic'?cover(p,hitched(a as Actor,offset)):p
}

// A trailer reaches back over the roads its tractor has left.
function behind(a:Actor,offset:number){
  let s=a.s+offset
  if(s<0)for(const road of a.gone??[]){
    s+=road.length
    if(s>=0)return point({...a,path:[road],s},0)
  }
  return point(a,offset)
}

function hitched(a:Actor,offset:number){
  return hitch(behind(a,offset+FRONT),behind(a,offset+PIN),behind(a,offset+REAR))
}

// Separating axes of two oriented footprints. Unlike centre distance this lets
// opposing lanes pass and accounts for the complete body of a turning bus.
export function overlaps(a:Box,b:Box,margin=0){
  const x=b.x-a.x,z=b.z-a.z
  if(Math.abs(a.y-b.y)>2.6||Math.abs(x)>a.h+b.h+margin+1||Math.abs(z)>a.h+b.h+margin+1)return false
  const c=Math.abs(a.tx*b.tx+a.tz*b.tz),s=Math.abs(a.tx*b.tz-a.tz*b.tx)
  return Math.abs(x*a.tx+z*a.tz)<a.h+b.h*c+b.w*s+margin&&
    Math.abs(x*a.tz-z*a.tx)<a.w+b.w*c+b.h*s+margin&&
    Math.abs(x*b.tx+z*b.tz)<b.h+a.h*c+a.w*s+margin&&
    Math.abs(x*b.tz-z*b.tx)<b.w+a.w*c+a.h*s+margin
}
// Path samples are at most a metre apart. Two that are far from touching
// rule out the next few along the same path, whatever their headings.
function reach(a:Box,b:Box,margin:number){
  // A lorry with a trailer takes up more room further round a bend.
  const size=(p:Box)=>p.h>sizes.bus[0]?longest+1.5:Math.hypot(p.h,p.w)
  return size(a)+size(b)+Math.SQRT2*margin+1e-6
}
function spare(a:Box,b:Box,range:number){
  const x=a.x-b.x,z=a.z-b.z,d=x*x+z*z
  return d>range*range?Math.floor(Math.sqrt(d)-range):-1
}
/** The first point of a path within the planning margin of a body, or -1. */
function meeting(path:readonly RoadSample[],p:RoadSample,from=0){
  const range=reach(path[0],p,.45)
  for(let d=from;d<path.length;d++){
    const clear=spare(path[d],p,range)
    if(clear>=0)d+=clear
    else if(overlaps(path[d],p,.45))return d
  }
  return -1
}
function tramBox(t:Tram,seconds:number){
  const d=(t.speed||0)*seconds
  return {...t,x:t.x+t.tx*d/2,z:t.z+t.tz*d/2,h:18+Math.abs(d)/2,w:1.75}
}
function insert(grid:Grid<Actor>,a:Actor){
  const key=bin(a.p.x,a.p.z)
  add(grid,key,a)
}
function neighbours(grid:Grid<Actor>,a:Actor,radius=lookahead){
  const near=[],key=bin(a.p.x,a.p.z)
  const reach=Math.ceil(radius/cell)
  for(let i=-reach;i<=reach;i++)for(let j=-reach;j<=reach;j++){
    const list=grid.get(key+i+65536*j)
    if(list)for(const b of list)if(b!==a&&
      (a.p.x-b.p.x)**2+(a.p.z-b.p.z)**2<radius**2)near.push(b)
  }
  return near
}
function intersectsTrain(p:Box,t:Tram,clearance:Clearance){
  // The longest car is 34 m. Avoid materialising articulated sections
  // and swept boxes across town when seeding or rejoining a road.
  if((p.x-t.x)**2+(p.z-t.z)**2>(54+Math.abs(t.speed||0))**2)return false
  if(timed(t)&&t.stock)return clearance.occupied(t,p)
  return overlaps(p,tramBox(t,1))||(timed(t)&&clearance.occupied(t,p))
}
// A replay describes positions along directed edges. Route planning,
// restrictions and footprint checks are shared with the ambient fleet.
export interface RoadStart {
  id:number;kind:Kind;edge:number;s:number;speed:number
}
// Only geometry and connectivity survive begin(). Drop each decoded mode
// once packed, without modifying the caller's bundle.
function roadNetwork(data:TrafficData){
  const pending={...data.modes},roads:Partial<Record<Kind,Road[]>>={}
  return (kind:Kind)=>{
    const result=roads[kind]??=network(pending[kind]??[])
    delete pending[kind]
    return result
  }
}
function replay(roads:ReturnType<typeof roadNetwork>,starts:readonly RoadStart[]):Actor[]{
  const actors:Actor[]=[]
  for(const {id,kind,edge,s,speed} of starts){
    const road=roads(kind)[edge]
    if(!road||!Number.isSafeInteger(id)||!(s>=0&&s<=road.length&&speed>=0&&speed<=road.v))throw Error('Invalid road start')
    const [h,w]=sizes[kind]
    const state={id,kind,h,w,s,path:[road],recent:[road],remaining:road.length-s,wait:0,seed:id,factor:1}
    plan(state)
    const p=sample(state,0)
    if(actors.some(a=>a.id===id||overlaps(a.p,p)))throw Error('Conflicting road start')
    actors.push(Object.assign(state,{p,prev:p,speed,lease:0}))
  }
  return actors.sort((a,b)=>a.id-b.id)
}

function spawn(roads:ReturnType<typeof roadNetwork>,routes:Routes,trams:readonly Tram[],clearance:Clearance,conflict:(a:Actor,b:Actor)=>boolean,cars:number){
  const actors:Actor[]=[],grid:Grid<Actor>=new Map(),rng={seed:121212}
  const rail=Object.values(routes||{}).flatMap(r=>(r.points||[]).filter((_,i)=>i%20===0))
  // Index the same 20 m samples once. The spacing and random stream must
  // be identical regardless of how many services share a street.
  const cells:Grid<XYZ>=new Map(),cellKey=(x:number,z:number)=>Math.floor(x/300)+65536*Math.floor(z/300)
  for(const p of rail){
    const at=cellKey(p[0],p[2])
    add(cells,at,p)
  }
  function nearLine(x:number,z:number){
    const at=cellKey(x,z)
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const points=cells.get(at+i+65536*j)
      if(points)for(const p of points)if((p[0]-x)**2+(p[2]-z)**2<300**2)return true
    }
    return false
  }
  let id=12000000
  for(const kind of kinds){
    const [h,w,spacing]=sizes[kind]
    let gap=random(rng)*spacing
    for(const road of roads(kind)){
      const x=road.points[road.start],z=road.points[road.start+2]
      const remote=rail.length&&!nearLine(x,z)
      const density=(remote?.19:kind==='car'?cars:1)*road.demand
      for(;gap<road.length*density;gap+=spacing*(.55+.9*random(rng))){
        const s=gap/density
        const seed={id:id++,kind,h,w,s,path:[road],recent:[road],remaining:road.length-s,
          wait:0,seed:Math.floor(random(rng)*2**32),factor:.8+.19*random(rng)}
        // Keep the seeding stream stable for other components and modes.
        if(kind==='car'&&rail.length&&seed.seed/2**32>road.capacity)continue
        plan(seed)
        const p=sample(seed,0)
        const a:Actor=Object.assign(seed,{p,prev:p,speed:0,lease:0})
        if(neighbours(grid,a).some(b=>conflict(a,b))||
          trams.some(t=>intersectsTrain(a.p,t,clearance)))continue
        a.speed=a.p.v*a.factor*.7
        actors.push(a)
        insert(grid,a)
      }
      gap-=road.length*density
    }
  }
  return actors
}

// Protect crossings before the next tram is even in sight. A queue on
// the far side must leave room for the entire vehicle to clear the rails.
const railIndex=(routes:Routes)=>complete(railIndexSteps(routes))
function* railIndexSteps(routes:Routes){
  interface Track extends Box {s:number;body:Box}
  interface Line {key:string;tracks:Track[]}
  // Store each survey point once. Expand the 5 × 5 neighbourhood only for
  // queried road cells, in the same route and chainage order as the survey.
  const samples:Grid<number>=new Map()
  const survey=Object.entries(routes||{})
  const stride=survey.reduce((n,[,r])=>Math.max(n,r.points?.length??0),1)
  const key=(x:number,z:number)=>Math.floor(x/12)+65536*Math.floor(z/12)
  for(const [index,[,route]] of survey.entries()){
    const line=route.points||[]
    let previous:XYZ|undefined
    for(let i=1;i<line.length-1;i++){
      if((i&4095)===0)yield
      const [x,,z]=line[i]
      const bend=Math.abs(route.curve?.(i)??0)>.034
      if(!bend&&previous&&(x-previous[0])**2+(z-previous[2])**2<4)continue
      previous=line[i]
      add(samples,key(x,z),index*stride+i)
    }
    yield
  }
  // Keep the survey permanent, but bound expanded geometry as the focus moves.
  // Eviction changes only which static poses need to be reconstructed.
  const poses=new Map<number,Track>(),grid:Grid<Line>=new Map()
  function remember<T>(cache:Map<number,T>,id:number,value:T,capacity:number){
    if(cache.size>=capacity)cache.delete(cache.keys().next().value??id)
    cache.set(id,value)
  }
  function nearbyLines(id:number){
    const cached=grid.get(id)
    if(cached)return cached.length?cached:undefined
    const points:number[]=[]
    for(let j=-2;j<=2;j++)for(let k=-2;k<=2;k++){
      const row=samples.get(id+j+k*65536)
      if(row)for(const sample of row)points.push(sample)
    }
    const lines:Line[]=[]
    for(const sample of points.sort((a,b)=>a-b)){
      const [routeKey,route]=survey[Math.floor(sample/stride)]
      let track=poses.get(sample)
      if(!track){
        const i=sample%stride,line=route.points
        const [x,y,z]=line[i],a=line[Math.max(0,i-2)],b=line[Math.min(line.length-1,i+2)]
        const dx=b[0]-a[0],dz=b[2]-a[2],d=Math.hypot(dx,dz)
        if(!d)continue
        const pitch=route.step??route.length/(line.length-1)
        const body={x,y,z,tx:dx/d,tz:dz/d,h:17.25,w:1.35}
        // Allow 47 cm of additional swing on tight bends.
        track={...body,s:i*pitch,body,h:18.5,w:Math.abs(route.curve?.(i)??0)>.034?2.45:1.98}
        remember(poses,sample,track,4096)
      }
      const last=lines[lines.length-1]
      if(last?.key===routeKey)last.tracks.push(track)
      else lines.push({key:routeKey,tracks:[track]})
    }
    remember(grid,id,lines,256)
    return lines.length?lines:undefined
  }
  // Stop-line forecasts revisit the same short stretches of street.
  // Subdivide the 12 m cells lazily. Include the furthest bus corner
  // and the half diagonal of the subcell before testing exact poses.
  // Services that share a street stack over a hundred nearly equal boxes
  // here. Enclose each run of parallel ones, so that a sample beside the
  // track can miss them all at once. The exact boxes still decide a hit.
  interface Block {box:Box;low:number;high:number;tracks:Track[]}
  const cells=new Map<number,Block[]>()
  const radius=longest+Math.hypot(2,2)
  function enclose(tracks:readonly Track[]){
    const blocks:Block[]=[]
    for(const q of tracks){
      let home:Block|undefined
      for(const block of blocks){
        const {box}=block
        if(Math.abs(q.tx*box.tz-q.tz*box.tx)<.02&&Math.abs((q.x-box.x)*box.tz-(q.z-box.z)*box.tx)<.5){home=block;break}
      }
      if(!home)blocks.push(home={box:{x:q.x,y:q.y,z:q.z,tx:q.tx,tz:q.tz,h:0,w:0},low:Infinity,high:-Infinity,tracks:[]})
      const {box}=home,x=q.x-box.x,z=q.z-box.z
      const c=Math.abs(q.tx*box.tx+q.tz*box.tz),d=Math.abs(q.tx*box.tz-q.tz*box.tx)
      // A hair of slack keeps rounding on the safe side.
      box.h=Math.max(box.h,Math.abs(x*box.tx+z*box.tz)+q.h*c+q.w*d+1e-6)
      box.w=Math.max(box.w,Math.abs(x*box.tz-z*box.tx)+q.w*c+q.h*d+1e-6)
      home.low=Math.min(home.low,q.y-2.7)
      home.high=Math.max(home.high,q.y+2.7)
      home.tracks.push(q)
    }
    return blocks
  }
  function candidates(p:Box){
    const i=Math.floor(p.x/4),j=Math.floor(p.z/4),id=i+65536*j
    let blocks=cells.get(id)
    if(!blocks){
      const lines=nearbyLines(key(p.x,p.z))
      if(!lines)return
      const nearby:Track[]=[]
      for(const {tracks} of lines)for(const q of tracks){
        const x=i*4+2-q.x,z=j*4+2-q.z
        if(Math.abs(x*q.tx+z*q.tz)<=q.h+radius&&Math.abs(x*q.tz-z*q.tx)<=q.w+radius)nearby.push(q)
      }
      remember(cells,id,blocks=enclose(nearby),1024)
    }
    return blocks
  }
  function touches(p:Box,{box:b,low,high}:Block,margin:number){
    if(p.y<low||p.y>high)return false
    const x=p.x-b.x,z=p.z-b.z,c=Math.abs(p.tx*b.tx+p.tz*b.tz),s=Math.abs(p.tx*b.tz-p.tz*b.tx)
    return Math.abs(x*b.tz-z*b.tx)<b.w+p.w*c+p.h*s+margin&&Math.abs(x*b.tx+z*b.tz)<b.h+p.h*c+p.w*s+margin&&
      Math.abs(x*p.tz-z*p.tx)<p.w+b.w*c+b.h*s+margin
  }
  function onTrack(p:RoadSample){
    const blocks=candidates(p)
    if(blocks)for(const block of blocks)if(touches(p,block,0)){
      const {tracks}=block
      for(let i=0;i<tracks.length;i++)if(overlaps(p,tracks[i])){
        // The next sample along the lane usually meets the same box.
        const hit=tracks[i]
        tracks[i]=tracks[0]
        tracks[0]=hit
        return true
      }
    }
    return false
  }
  // A road sample keeps its pose. A stopped pair can reuse the answer.
  const occupied=(p:RoadSample)=>p.track??=onTrack(p)
  // A parallel lane can stay on shared track for a whole block. Only
  // transverse traffic has to get its tail across the rail on entry.
  function crosses(p:RoadSample){
    return p.transverse??=(candidates(p)?.some(block=>touches(p,block,.13)&&
      block.tracks.some(q=>Math.abs(p.tx*q.tx+p.tz*q.tz)<.98&&overlaps(p,q.body,.13)))??false)
  }
  // A parallel lane beside a rail junction does not inherit permission
  // to obstruct a second alignment. Ignore parallel tracks and other decks.
  function junction(p:RoadSample){
    const lines=nearbyLines(key(p.x,p.z))
    if(!lines)return false
    let along=false,across=false
    for(const {tracks} of lines)for(const q of tracks){
      if(Math.abs(q.y-p.y)>1.6||(q.x-p.x)**2+(q.z-p.z)**2>24**2)continue
      const dot=Math.abs(q.tx*p.tx+q.tz*p.tz)
      if(dot>.98)along=true
      if(dot<.85)across=true
      if(along&&across)return true
    }
    return false
  }
  // A following service cannot claim a turn through a stopped tram.
  // Routes can share the same rails under different line numbers.
  function follows(t:TimedTram,dir:number,until:number,other:Tram){
    if(!timed(other)||other.speed)return false
    const between=(s:number)=>dir*(s-t.s)>0&&dir*(until-s)>0
    if(t.key===other.key)return between(other.s)
    const line=nearbyLines(key(other.x,other.z))?.find(row=>row.key===t.key)
    return line?.tracks.some(q=>between(q.s)&&q.tx*other.tx+q.tz*other.tz>.98&&
      (q.x-other.x)**2+(q.z-other.z)**2<4&&Math.abs(q.y-other.y)<1)
  }
  // Keep the entrance free if a road turns into an opposing lane.
  // Search by chainage so a bend cannot conceal the approaching tram.
  function opposed(a:Request,trams:readonly Tram[],clearance:Clearance,draining?:Draining){
    const {path,exit,actor:{p:actor,gate}}=a
    const far=path[16]??sample(a.actor,16)
    const end=exit||Math.min(3,path.length-1)
    const lines=nearbyLines(key(actor.x,actor.z))
    if(!lines)return
    for(const t of trams){
      if(!timed(t)||t.parked)continue
      // Check the opposing turn before granting entry. Waiting until the
      // driver is on the adjacent track can strand it across that track.
      const turning=!t.speed&&actor.tx*far.tx+actor.tz*far.tz<.84&&t.tx*far.tx+t.tz*far.tz<-.85
      const departing=t.doors||a.actor.departing&&gate===t.key
      if(!t.speed&&!turning&&(exit||!departing))continue
      const range=!t.speed&&!turning?26:Math.abs(t.speed??0)>1?sight:70
      if((t.x-actor.x)**2+(t.z-actor.z)**2>(range+35)**2)continue
      const line=lines.find(row=>row.key===t.key)
      if(!line)continue
      // An upstream refusal persists as the opposing tram approaches.
      // Protect the departing sweep while its doors are still open.
      // Otherwise let a turn already inside the near sweep drain.
      if(!exit&&!turning&&gate!==t.key&&!t.doors&&a.rails.some(r=>r.train===t))continue
      // A parallel car already beside a platform can pass with the
      // physical clearance used by protect(). The wider turn margin
      // still applies to an existing claim or a change of heading.
      const parallel=!t.speed&&!exit&&gate!==t.key&&
        actor.tx*t.tx+actor.tz*t.tz<-.98&&far.tx*t.tx+far.tz*t.tz<-.98
      const dir=(t.speed??0)<0?-1:1
      let entered=false,conflict:Track|undefined
      for(const q of line.tracks){
        if(dir*(q.s-t.s)<0||dir*(q.s-t.s)>range)continue
        const body=q.body
        if(overlaps(actor,body,.13)){entered=true;break}
        if(conflict)continue
        for(let d=1;d<=end;d+=2){
          const p=path[d]
          if(dir*(q.tx*p.tx+q.tz*p.tz)<-.6&&overlaps(p,body,parallel?.13:.25)){conflict=q;break}
        }
      }
      if(!conflict||entered)continue
      // Do not renew a departure claim through a vehicle already
      // blocking this tram. Its physical body still has priority.
      if(!t.speed&&(draining?.get(t)?.has(actor)||clearance.blocker(t)===a.actor&&clearance.room(t)<=.1))continue
      // Another stopped service can be waiting for this queue to drain.
      // An idle or stalled approach (room <= 0.1) cannot reserve its future
      // turn ahead of that exit. The current body and startup sweep are checked separately.
      if(!t.speed&&(!t.claim||clearance.room(t,t.claim)<=.1)&&!t.doors&&draining){
        let clears=false
        for(const queue of draining.values())if(queue.has(actor)){clears=true;break}
        if(clears)continue
      }
      if(!a.rails.some(r=>r.train!==t&&follows(t,dir,conflict.s,r.train)))return t
    }
  }
  return {occupied,crosses,junction,opposed}
}
interface Request {
  actor:Actor
  near:Actor[]
  path:RoadSample[]
  horizon:number
  rails:{test:Contact;train:Tram}[]
  exit:number
  span?:number
  turn?:Approach
  tracks?:Uint8Array
  tail?:Box[]
  onRail:(p:RoadSample)=>boolean
  limit:number
  independentLimit:number
  /** Leaves out what drivers do for each other. Only bodies, trams and rails count. */
  solidLimit:number
  pairExit?:Actor
  reason?:Constraint
  blocker?:Actor|Tram
}

function reserve(a:Request,d:number,blocker:Actor|Tram,reason:Constraint,pairExit?:Actor){
  if(reason!=='exit'&&reason!=='order')a.independentLimit=Math.min(a.independentLimit,d)
  if(reason!=='exit'&&reason!=='order'&&reason!=='capacity')a.solidLimit=Math.min(a.solidLimit,d)
  if(d>a.limit)return
  if(a.actor.kind==='cycle')a.pairExit=pairExit
  // Courtesy at the same place does not hide what really holds them.
  if(d===a.limit&&d===a.solidLimit&&(reason==='exit'||reason==='order'))return
  a.limit=d
  a.reason=reason
  a.blocker=blocker
}

function brakingTravel(speed:number){
  const steps=Math.floor(speed/brakePerTick)
  return step*(steps*speed-brakePerTick*steps*(steps+1)/2)
}

function brakingRange(speed:number){return 3+speed*.65+speed*speed/7}

// A turn can cross several sets of tracks before it reaches a waiting
// place. The normal pair planner sees just one approach. Look up the
// rest of a long crossing in the spatial grid before allowing entry.
// A parallel shared street can continue beyond this junction.
function longCrossing(a:Request,grid:Grid<Actor>,rail:ReturnType<typeof railIndex>,clear:number){
  const actor=a.actor,range=lookahead*2
  if(!a.path.some(p=>rail.crosses(p)))return
  const queue=neighbours(grid,actor,range+actor.h+sizes.bus[0]+1)
  if(!queue.length)return
  plan(actor,range+4)
  for(let d=1;d<=range;d++){
    a.span=d
    const p=a.path[d]??(actor.forecast?(actor.forecast[d]??=sample(actor,d)):sample(actor,d))
    if(d>a.exit){
      clear=rail.occupied(p)?0:clear+1
      if(clear>=3)break
    }
    if(a.limit>0){
      const b=queue.find(b=>b.speed<.9&&overlaps(p,b.p,.45))
      if(b){
        reserve(a,0,b,'exit')
        if(!actor.admission)return
      }
    }
  }
}

// A stopped queue can occupy its lane. It cannot reserve beyond the
// last reachable point, or enter a crossing without a clear far side.
function request(actor:Actor,near:Actor[],trams:readonly Tram[],locks:readonly Reservation[],rail:ReturnType<typeof railIndex>,clearance:Clearance,grid:Grid<Actor>,draining?:Draining,placing=false){
  // Travelling alongside rail is not permission to enter the next
  // crossing. Keep broad occupancy for physical checks and request a
  // fresh exit when the road turns across the tracks.
  actor.crossing??=rail.occupied(actor.p)
  const parallel=actor.crossing&&actor.lease<=0&&!rail.crosses(actor.p)&&rail.junction(actor.p)
  const onRail=parallel?rail.crosses:rail.occupied
  const crossing=actor.crossing&&!parallel
  // Reuse positions only while the driver is motionless. The neighbours,
  // rail sweeps, reachable distances and grants are new on every tick.
  if(actor.speed===0&&actor.forecast?.[0]!==actor.p)actor.forecast=[actor.p]
  const forecast=actor.speed===0?actor.forecast:undefined
  // A road user joining the simulation on a crossing has no previous
  // grant. Check the same exit as when approaching the first rail.
  const a:Request={actor,near,onRail,rails:[],path:[actor.p],horizon:0,limit:Infinity,independentLimit:Infinity,solidLimit:Infinity,exit:placing?1:0}
  const horizon=brakingRange(actor.speed)
  for(let i=0;i<locks.length;i++){
    const test=locks[i](actor.p,actor.crossing&&actor.lease>0)
    if(test)a.rails.push({test,train:trams[i]})
  }
  const opposed=near.some(b=>actor.p.tx*b.p.tx+actor.p.tz*b.p.tz<-.4)
  let end=Math.max(opposed?29:near.length?16:0,Math.ceil(horizon))
  if(!crossing&&onRail(sample(actor,step*Math.min(actor.p.v*actor.factor,actor.speed+(actor.kind==='cycle'?.11:.19)))))a.exit=1
  let clear=0
  // Where the path can first touch each neighbour, as far as is known.
  const apart=near.map(()=>0)
  for(let d=1;d<=end;d++){
    const p=forecast?(forecast[d]??=sample(actor,d)):sample(actor,d)
    a.path.push(p)
    if(!crossing&&d<=2&&onRail(p))a.exit=d
    if(a.exit&&clear<3){
      clear=onRail(p)?0:clear+1
      a.exit=d
      if(clear<3&&d<27)end=Math.max(end,d+1)
    }
    for(let k=0;k<near.length;k++){
      if(d<apart[k])continue
      const b=near[k],free=spare(p,b.p,reach(p,b.p,.32))
      if(free>=0)apart[k]=d+free+1
      else if(overlaps(p,b.p,.32))reserve(a,d,b,'body')
    }
    if(d<horizon||d<=a.exit){
      for(const {test,train} of a.rails)if(test(p,.15))reserve(a,d,train,'rail')
    }
    // A tram can stop this request before the far side. Other
    // approaches still need the complete exit to keep it clear.
    if(!a.exit&&d>=a.limit&&d>=16)break
  }
  // The long body of a bus can swing into a nearby vehicle between
  // integer samples at a junction. See that contact while there is
  // still braking room instead of discovering it at the last tick.
  if(actor.kind==='bus'&&near.length){
    const ahead=sample(actor,10)
    if(actor.p.tx*ahead.tx+actor.p.tz*ahead.tz<.97||actor.path[0].length-actor.s<12){
      const finish=Math.min(16,Math.ceil(horizon))
      for(let d=.25;d<=finish&&d<a.limit;d+=.25){
        const p=sample(actor,d)
        for(const b of near)if(overlaps(p,b.p,.32))reserve(a,Math.floor(d),b,'body')
      }
    }
  }
  if(a.exit&&clear<3&&(a.limit>a.exit||actor.admission))longCrossing(a,grid,rail,clear)
  if(a.exit||actor.crossing){
    const t=rail.opposed(a,trams,clearance,draining)
    actor.gate=t?.key
    actor.departing=!!t&&!t.speed
    if(t)reserve(a,0,t,'opposing')
  }else actor.gate=undefined
  if(a.exit){
    const accel=actor.kind==='cycle'?1.1:1.9
    const time=2*a.exit/(actor.speed+Math.sqrt(actor.speed**2+2*accel*a.exit))
    for(const t of trams){
      const x=actor.p.x-t.x,z=actor.p.z-t.z
      if((!t.speed&&timed(t))||Math.abs(t.y-actor.p.y)>=2.6||
          x*x+z*z>=(22+Math.abs(t.speed||0)*Math.max(3.2,time+.6))**2||
          (x*t.tx+z*t.tz)*((t.speed??0)<0?-1:1)<=-20)continue
      // A cab held by this queue can creep without having room to move.
      // Let the known queue drain under its exact articulated sweep;
      // the general proximity rule would reserve the same exit again.
      if(timed(t)&&t.claim&&draining?.get(t)?.has(actor.p)&&clearance.room(t,t.claim)<=.1)continue
      reserve(a,0,t,'rail')
    }
    if(a.limit<=a.exit)a.limit=0
  }
  a.horizon=a.path.length-1
  return a
}

// Look through bends even when today's tangents are parallel, and past
// temporary stops.
function corridor(a:Request){
  const path=a.path
  const forecast=a.actor.forecast
  while(path.length<=lookahead){
    const d=path.length
    path.push(forecast?(forecast[d]??=sample(a.actor,d)):sample(a.actor,d))
  }
}

type Approach=Pick<Request,'path'|'tracks'|'onRail'>

// A route folding back towards its own approach can reach the queue
// behind it just beyond the grid edge. Include the next crossing in
// the reachability test without lengthening any movement grant.
function inQueue(a:Request,b:RoadSample){
  return a.path.some(p=>p.tx*b.tx+p.tz*b.tz>=.7&&overlaps(p,b,.45))
}

function turnPath(a:Request,b:Request):Approach{
  const p=a.path[0],q=a.path[lookahead]
  if((p.x-q.x)**2+(p.z-q.z)**2>(lookahead/2)**2)return a
  if(!inQueue(a,b.actor.p)&&!inQueue(b,p))return a
  if(a.turn)return a.turn
  // Finish only the crossing that reaches the boundary.
  let clear=0
  while(clear<3&&!a.onRail(a.path[lookahead-clear]))clear++
  const path=a.path.slice(),forecast=a.actor.forecast
  const end=lookahead+27
  if(clear<3)plan(a.actor,end+4)
  for(let d=path.length;clear<3&&d<=end;d++){
    const sampleAt=forecast?(forecast[d]??=sample(a.actor,d)):sample(a.actor,d)
    path.push(sampleAt)
    clear=a.onRail(sampleAt)?0:clear+1
  }
  return a.turn={path,onRail:a.onRail}
}

// Even at walking speed the controller stops two metres short of a
// contact. A projected step needs the same space. At a stop line the
// step also needs a clear path through the crossing.
function stopLines(a:Approach){
  if(a.tracks)return a.tracks
  const last=a.path.length-1
  const lines=a.tracks=new Uint8Array(last+1)
  let entry=Infinity,end=0
  for(let d=last;d>=0;d--){
    lines[d]=Math.min(last,d+2)
    if(a.onRail(a.path[d])){
      if(entry-d>3)end=Math.min(last,d+3)
      entry=d
    }else if(entry-d<=2){
      // A returning path must clear the far side before it meets the
      // queue again, even if the crossing spans more than one request.
      lines[d]=last>lookahead?end:Math.min(d+27,end)
    }
  }
  return lines
}

/**
 * Most pairs are two drivers in a queue. The one in front never comes near a
 * place where the other could stand behind them, so the grid below would only
 * say how far the second one can go. Returns that and the first place where the
 * one in front is clear of the whole path, or nothing if the paths meet earlier.
 */
function follows(path:readonly RoadSample[],ahead:readonly RoadSample[]){
  const touch=meeting(path,ahead[0]),end=touch<0?lookahead+1:Math.min(touch,lookahead+1)
  if(!end)return
  for(let i=0;i<end;i++)if(meeting(ahead,path[i])>=0)return
  let gap=0
  for(;gap<=lookahead;gap++){
    const d=meeting(path,ahead[gap],end)
    if(d<0||d>lookahead)break
  }
  return {stop:end>lookahead?Infinity:end,gap:gap>lookahead?Infinity:gap}
}

// In (distance along A, distance along B), a clear cell has an exit if
// either driver can reach another cell with an exit. Scan backwards with
// a rolling row. Track the next contact in each direction so the driver
// can check a whole crossing in one lookup. The axes give the furthest
// each can go alone without closing the other driver's only way out.
interface Bounds {trapped:boolean;stopA:number;stopB:number;gapA:number;gapB:number}
const unbounded:Bounds={trapped:false,stopA:Infinity,stopB:Infinity,gapA:0,gapB:0}
function exits(a:Approach,b:Approach,work:Work):Bounds{
  const left=a.path,right=b.path
  if(meeting(left,right[0])<0&&meeting(right,left[0])<0)return unbounded
  work.conflicts++
  const behindB=follows(left,right),behindA=behindB?undefined:follows(right,left)
  if(behindB)return {trapped:false,stopA:behindB.stop,stopB:Infinity,gapA:0,gapB:behindB.gap}
  if(behindA)return {trapped:false,stopA:Infinity,stopB:behindA.stop,gapA:behindA.gap,gapB:0}
  const n=lookahead,m=lookahead
  work.cells+=(n+1)*(m+1)
  const open=new Uint8Array(m+1)
  const gateA=stopLines(a),gateB=stopLines(b)
  // Only a crossing gate can need clearance beyond the grid. Seed
  // its next contact from the tail without adding any reachable cells.
  function tail(path:RoadSample[],p:RoadSample){
    const d=meeting(path,p,lookahead+1)
    return d<0?path.length:d
  }
  const nextA=new Uint8Array(m+1).fill(n+1)
  if(left.length>n+1)for(let j=0;j<=m;j++)nextA[j]=tail(left,right[j])
  let stopA=Infinity,stopB=Infinity,gapA=Infinity,gapB=Infinity
  const range=reach(left[0],right[0],.45)
  for(let i=n;i>=0;i--){
    let nextB=tail(right,left[i]),apart=m+1
    for(let j=m;j>=0;j--){
      let hit=false
      if(j<apart){
        const clear=spare(left[i],right[j],range)
        if(clear<0)hit=overlaps(left[i],right[j],.45)
        else apart=j-clear
      }
      if(hit){nextA[j]=i;nextB=j}
      const free=!hit&&(i===n||j===m||open[j]&&nextA[j]>gateA[i]||open[j+1]&&nextB>gateB[j])
      open[j]=free?1:0
      if(!free){
        if(!j&&i)stopA=i
        if(!i&&j)stopB=j
      }
    }
    // A row without contact is a place A can stand while B passes
    // through the whole junction. Columns give the same option to B.
    if(nextB>m)gapA=i
  }
  for(let j=m;j>=0;j--)if(nextA[j]>n)gapB=j
  // No forward solution at this resolution (for example two parallel
  // bodies already inside the planning margin). Keep all physical stops.
  return {trapped:!open[0],stopA:open[0]?stopA:Infinity,stopB:open[0]?stopB:Infinity,gapA,gapB}
}

function movementOrder({actor:a}:Request,{actor:b}:Request){
  return Number(b.lease>0)-Number(a.lease>0)||b.wait-a.wait||
    Number(b.crossing)-Number(a.crossing)||b.speed-a.speed||a.id-b.id
}

// Where both solo prefixes end inside the braking buffer, distinguish
// an unreachable cell from an occupied one. A clear first metre with an
// exit is usable if the second metre is also physically clear. Give just
// one driver that step. Keep every body, tram and crossing constraint.
function firstStep(a:Request,b:Request,stop:number){
  return stop===2&&!a.exit&&a.limit>2&&step*a.actor.speed<=1&&!overlaps(a.path[2],b.actor.p,.45)
}

// Test the approach at the two-metre stopping buffer. Only a crossing
// extends a stop line beyond the ordinary two metres of clear road.
function crossingExit(turn:Request,approach:Request){
  const next=approach.path[2]
  const contact=meeting(turn.path,next)
  if(contact<0)return
  const lines=stopLines(turn)
  for(let i=0;i<contact-2;i++){
    if(lines[i]<contact)continue
    // A tram beyond braking range can already occupy the contested turn.
    for(const {test} of turn.rails){
      for(let d=1;d<=contact;d++)if(test(turn.path[d],.15))return 'held'
    }
    return 'clear'
  }
}

function planPair(a:Request,b:Request,work:Work){
  work.pairs++
  // Positions and paths are immutable until the next movement. Cache only
  // geometry. A stopped pair must still respond to a changing third party.
  corridor(a)
  corridor(b)
  const cache=!a.actor.speed&&!b.actor.speed?(a.actor.exits??=new WeakMap<RoadSample,Bounds>()):undefined
  let bounds=cache?.get(b.actor.p)
  if(bounds)work.cached++
  else{
    bounds=exits(turnPath(a,b),turnPath(b,a),work)
    cache?.set(b.actor.p,bounds)
  }
  let {stopA,stopB}=bounds
  // Both bodies can be clear now but close both exits in the same tick.
  // Prefer a clear turn, then speed and finally the lower ID.
  if(bounds===unbounded&&!a.actor.crossing&&!b.actor.crossing){
    const left=crossingExit(a,b),right=left&&crossingExit(b,a)
    if(left&&right){
      if(left===right?a.actor.speed>=b.actor.speed:left==='clear')stopB=1
      else stopA=1
    }
  }
  // On a tight bend both paths can clip the planning margin, yet one
  // still clears the other body. Keep that passage open while the
  // driver waits for traffic ahead. All movement limits still apply.
  if(bounds.trapped){
    const clearA=!a.path.some(p=>overlaps(p,b.actor.p,.32))
    const clearB=!b.path.some(p=>overlaps(p,a.actor.p,.32))
    if(clearA&&!clearB&&!b.actor.speed)stopB=1
    if(clearB&&!clearA&&!a.actor.speed)stopA=1
  }
  if(stopA<=Math.max(2,a.exit)&&stopB<=Math.max(2,b.exit)){
    const left=firstStep(a,b,stopA),right=firstStep(b,a,stopB)
    if(left&&(!right||movementOrder(a,b)<0))stopA=3
    else if(right)stopB=3
  }
  // If each approach blocks the other's path, keep the off-track
  // driver back while a driver on the rails can reach a passing gap.
  // Reconsider once that path opens or the driver cannot advance.
  const {gapA,gapB}=bounds
  if(gapA>0&&gapB>0&&a.actor.crossing!==b.actor.crossing){
    if(a.actor.crossing&&gapA<a.limit&&a.limit>2&&stopA>2)stopB=1
    if(b.actor.crossing&&gapB<b.limit&&b.limit>2&&stopB>2)stopA=1
  }
  if(stopA<Infinity)reserve(a,stopA<=a.exit?0:stopA,b.actor,'exit',b.actor)
  if(stopB<Infinity)reserve(b,stopB<=b.exit?0:stopB,a.actor,'exit',a.actor)
}

// Keep the gate upstream of the widest circulating turn. A driver
// between this gate and the loop already uses space on the loop.
function approach(actor:Actor){
  let d=-actor.s
  for(const segment of actor.path){
    const ring=(segment.dest??segment).ring
    if(ring)return {ring,distance:d-actor.h-sizes.bus[0]-.45}
    d+=segment.length
    if(d>lookahead)break
  }
}
function footprint(a:Actor){return 2*a.h+2.45}
function occupiedArc(ring:Ring,request:Request){
  if(!request.span)return 0
  const {actor}=request
  let length=-actor.s
  for(const segment of actor.path){
    if((segment.dest??segment).ring!==ring)break
    length+=segment.length
    if(length>=request.span)return request.span
  }
  // The tail still occupies the circle after the centre turns off.
  return Math.min(request.span,length+actor.h+.45)
}
interface Occupancy {used:number;clear:number;head?:Actor}
function fits(ring:Ring,queue:Occupancy,actor:Actor){
  // Keep a receiving slot in the longer loops. Counting only
  // stopped bodies and the local forecast can fill the returning approach
  // before the head has enough space to move around the next bend.
  const receiving=ring.length>2*lookahead?footprint(actor):0
  return !queue.head||queue.used+footprint(actor)+queue.clear+receiving<=ring.length
}
function count(queue:Occupancy,a:Actor){
  queue.head??=a
  queue.used+=footprint(a)
}

// Two small loops can share a crossing. Waiting at the next entrance
// must not strand a driver across the previous exit. Keep the physical
// queue limits and look for a usable stop beyond the last rail.
function refuge(a:Request,exits:Request[],ring:Ring){
  if(!a.actor.crossing||a.limit<=3)return false
  corridor(a)
  let clear=0
  for(let d=1;d<a.limit&&d<a.path.length;d++){
    clear=a.onRail(a.path[d])?0:clear+1
    if(clear<3)continue
    // A car waiting in the next loop must not close the only exit of
    // one of its occupants. Include the unseen tail of a long crossing.
    const stop=a.path[d-1]
    let blocked=false
    for(const lead of exits){
      for(let j=1;j<=(lead.span??lead.exit);j++){
        const q=lead.path[j]??lead.actor.forecast?.[j]??sample(lead.actor,j)
        if(overlaps(q,stop,.45)){blocked=true;break}
      }
      if(blocked)break
    }
    if(blocked)continue
    // An oversubscribed loop has no spare stop line. A gap before
    // another crossing on the same circle only defers the queue.
    let end=-a.actor.s,entered=false
    for(const segment of a.actor.path){
      if((segment.dest??segment).ring===ring)entered=true
      else if(entered)break
      end+=segment.length
    }
    for(let i=d+1;i<=end&&i<a.path.length;i++)if(a.onRail(a.path[i]))return false
    return true
  }
  return false
}

// A driver waking up inside a short loop cannot queue at its entry
// gate. Reserve its space before inserting it in the active fleet.
function placements(here:Actor[]){
  const queues=new Map<Ring,Occupancy>()
  function queue(ring:Ring){
    let q=queues.get(ring)
    if(!q)queues.set(ring,q={used:0,clear:lookahead})
    return q
  }
  for(const a of here){
    const gate=approach(a)
    if(gate&&(gate.distance<=0||gate.ring===a.admission))count(queue(gate.ring),a)
  }
  return (a:Actor)=>{
    const gate=approach(a)
    if(!gate||gate.distance>0)return true
    const q=queue(gate.ring)
    if(!fits(gate.ring,q,a))return false
    count(q,a)
    return true
  }
}

// Reserve a crossing's entire exit, including a bend beyond the normal
// pair forecast. Only entrants compete for the remaining length.
function admit(requests:Request[],approaches:Map<Actor,Request>){
  const denied:{ring:Ring;entrant:Request;occupant:Actor}[]=[]
  interface Queue extends Occupancy {entries:{a:Request;distance:number}[];exits:Request[];arc:number}
  const queues=new Map<Ring,Queue>()
  for(const a of requests){
    const actor=a.actor,previous=actor.admission
    actor.admission=undefined
    const gate=approach(actor)
    if(!gate)continue
    const {ring,distance}=gate
    let queue=queues.get(ring)
    if(!queue)queues.set(ring,queue={used:0,clear:lookahead,entries:[],exits:[],arc:0})
    // Retain an admitted driver's slot while its body still occupies the
    // crossing. A temporary stop must not hand its downstream exit to
    // another approach and cause both approaches to queue across the rails.
    if(distance<=0||previous===ring&&(actor.crossing||actor.speed>0&&a.limit>2)){
      actor.admission=ring
      count(queue,actor)
      if(a.exit)queue.exits.push(a)
      queue.arc=Math.max(queue.arc,occupiedArc(ring,a))
      queue.clear=Math.max(queue.clear,queue.arc)
    }else if(distance<=Math.max(a.exit,brakingRange(actor.speed))){
      queue.entries.push({a,distance})
    }
  }
  for(const [ring,queue] of queues){
    for(const {a,distance} of queue.entries){
      const occupied=queue.arc+queue.used+footprint(a.actor)
      if(queue.head&&!fits(ring,queue,a.actor)&&(occupied>ring.length||!refuge(a,queue.exits,ring))){
        const stop=Math.max(0,Math.floor(distance))
        reserve(a,stop<=a.exit?0:stop,queue.head,'capacity')
        if(a.actor.kind==='cycle'&&queue.head.kind==='cycle'&&queue.head!==a.actor&&
            !(a.actor.speed||a.actor.crossing)&&!a.onRail(a.actor.p)&&a.limit<=2&&a.reason==='capacity')
          denied.push({ring,entrant:a,occupant:queue.head})
      }else if(a.limit>2&&a.limit>distance){
        a.actor.admission=ring
        count(queue,a.actor)
      }
    }
  }
  // Pair forecasts assumed both cyclists could move. Once admission
  // has denied one, give its occupant only the checked receiving
  // prefix needed to clear the ring, without revising entry priority.
  for(const {ring,entrant,occupant} of denied){
    const occupantRequest=approaches.get(occupant)
    if(!occupantRequest||occupantRequest.limit>2||occupantRequest.exit||occupant.crossing||occupantRequest.onRail(occupant.p)||
        (occupant.path[0].dest??occupant.path[0]).ring!==ring||occupantRequest.pairExit!==entrant.actor||
        occupantRequest.near.length!==1||occupantRequest.near[0]!==entrant.actor)continue
    let end=-occupant.s
    for(const segment of occupant.path){
      if((segment.dest??segment).ring!==ring)break
      end+=segment.length
    }
    const limit=receivingPrefix({
      entrant:entrant.actor.id,occupant:occupant.id,
      deniedBy:entrant.blocker&&'id' in entrant.blocker?entrant.blocker.id:undefined,
      exitForecastFrom:occupantRequest.pairExit?.id,neighbors:occupantRequest.near.map(a=>a.id),
      distanceToTailClear:end+occupant.h+.45,horizon:Math.min(lookahead,occupantRequest.horizon),
      independentLimit:occupantRequest.independentLimit,
      sameLevel:Math.abs(entrant.actor.p.y-occupant.p.y)<1.6,
      clearAt(d){
        const p=sample(occupant,d)
        return !occupantRequest.onRail(p)&&!overlaps(p,entrant.actor.p,.45)&&
          !occupantRequest.rails.some(({test})=>test(p,.15))
      }
    })
    if(limit===undefined)continue
    occupantRequest.limit=limit
    occupantRequest.blocker=undefined
    occupantRequest.reason=undefined
  }
}

// Follow stationary bodies back from each stop line. A nearer temporary
// obstruction can mask the tail of this queue in the grant order.
function queueExits(requests:Request[],approaches:Map<Actor,Request>){
  const heads=new Map<Actor,Request>()
  for(const a of requests)if(a.exit&&!a.actor.speed)heads.set(a.actor,a)
  for(const [leader,head] of heads){
    for(const b of approaches.get(leader)!.near){
      if(b.speed||heads.has(b))continue
      const {path}=approaches.get(b)!
      if(overlaps(path[1],leader.p,.45)||overlaps(path[2],leader.p,.45))heads.set(b,head)
    }
  }
  for(const a of requests){
    if(a.limit<=2||!a.actor.crossing)continue
    for(const tail of a.near){
      const head=heads.get(tail)
      if(!head||head.actor===tail||heads.get(a.actor)===head)continue
      const contact=a.path.findIndex(p=>overlaps(p,tail.p,.45))
      if(contact<=2)continue
      const blocks=(p:Box)=>head.path.some((q,i)=>i<=head.exit&&overlaps(p,q,.45))
      if(!blocks(a.path[contact-2])||blocks(a.actor.p))continue
      const gate=a.path.findIndex(blocks)
      reserve(a,gate,head.actor,'exit')
    }
  }
}

// The stop line can be a metre ahead. If moving up to it clears a
// neighbour's whole exit, request only that first metre. A request
// without an exit cannot enter the track, even between samples.
function approachStop(a:Request,approaches:Map<Actor,Request>){
  if(!a.exit||a.limit||a.reason!=='body'||a.onRail(a.path[1]))return
  for(const b of a.near)if(overlaps(a.path[1],b.p,.45)||overlaps(a.path[2],b.p,.45))return
  for(const {test} of a.rails)if(test(a.path[1],.15)||test(a.path[2],.15))return
  for(const b of a.near){
    const other=approaches.get(b)!
    if(b.speed||!other.exit||other.blocker!==a.actor)continue
    if(other.path.some((p,i)=>i<=other.exit&&overlaps(p,a.path[1],.45)))continue
    a.exit=0
    a.limit=3
    return
  }
}

/** Where a driver would stand, `d` metres ahead. */
interface Stop {
  d:number;p:RoadSample
  /**
   * How far they look for others. Whatever comes into view later counts from
   * the next stop they choose, because one that was safe has to stay so.
   */
  end:number
}
/** The road ahead at fixed points, a metre apart. The first is `at` metres ahead, or was just passed. */
interface Course {at:number;points:RoadSample[]}
/**
 * Whether a driver touches a body somewhere between two places. A corner or the
 * tail of a bus can swing past and touch it for a few centimetres only, so this
 * halves the way until nothing that `slim` leaves room for can hide in it.
 * `swing` is how far the ends turn sideways for each metre.
 */
function grazes(a:Actor,p:RoadSample,margin:number,from:number,to:number,swing:number):boolean{
  const middle=(from+to)/2,moves=(to-from)/2*(1+swing)
  if(moves<.008)return false
  const q=sample(a,middle)
  return overlaps(q,p,margin)||overlaps(q,p,margin+moves)&&
    (grazes(a,p,margin,from,middle,swing)||grazes(a,p,margin,middle,to,swing))
}
/** Whether a driver touches a body at one of their points or before the next, `from` to `end` metres ahead. */
function brushes(a:Actor,{at,points}:Course,i:number,p:RoadSample,margin:number,from:number,end:number){
  const d=at+i,q=points[i],next=points[i+1]
  if(d>=from&&overlaps(q,p,margin))return true
  const swing=next?2*a.h*Math.hypot(next.tx-q.tx,next.tz-q.tz):0
  return grazes(a,p,margin,Math.max(d,from),Math.min(d+1,end),swing)
}
/** Whether a body at `p` stands in the way of a driver who goes on from their stop. */
function inWay(a:Actor,course:Course,{d:from,p:own,end}:Stop,p:RoadSample,margin:number){
  const {at,points}=course,range=reach(own,p,margin)
  // Whoever stands behind is not in the way.
  if((p.x-own.x)*own.tx+(p.z-own.z)*own.tz>0&&overlaps(own,p,margin))return true
  for(let i=Math.max(0,Math.floor(from-at));i<points.length&&at+i<=end;i++){
    // The points in between reach almost a metre past the last one ruled out.
    const clear=spare(points[i],p,range)
    if(clear>0)i+=clear-1
    else if(brushes(a,course,i,p,margin,from,end))return true
  }
  return false
}
interface Way {
  course:Course
  /** How far to look from the next stop on. */
  length:number
}
/** The closest anybody may plan to pass. The last check in `request` uses points in between, where a long vehicle swings a little further. */
const slim=(a:Box)=>.32+.004*a.h
/** Whether a body is out of reach for a driver who goes on by some metres. A little more than the half lengths is always enough. */
const far=(a:RoadSample,b:RoadSample,end:number)=>(a.x-b.x)**2+(a.z-b.z)**2>(end+a.h+b.h+2)**2
/**
 * Who is in a driver's way if all stand at their stops. Only one driver tries
 * another stop at a time, so the answers for all other pairs are kept.
 */
function inTheWay(actors:readonly Actor[],way:(b:Actor)=>Way,stop:(b:Actor)=>Stop){
  const known=new Map<Actor,Map<Actor,{from:Stop;to:Stop;hit:boolean}>>()
  return (a:Actor)=>{
    const from=stop(a)
    let pairs=known.get(a)
    if(!pairs)known.set(a,pairs=new Map())
    const {course}=way(a),out:Actor[]=[]
    for(const b of actors){
      if(b===a)continue
      const to=stop(b)
      let pair=pairs.get(b)
      if(pair?.from!==from||pair.to!==to){
        pair={from,to,hit:!far(a.p,to.p,from.end)&&inWay(a,course,from,to.p,slim(a.p))}
        pairs.set(b,pair)
      }
      if(pair.hit)out.push(b)
    }
    return out
  }
}
/** The tracks that trams are about to use, for one tick. */
interface Tracks {
  occupied(p:RoadSample):boolean
  lines:readonly {tram:Tram;touch(p:Box,crossing:boolean):number;met:Map<Actor,{points:number;at:[number,number][]}>}[]
}
function tracksAhead(trams:readonly Tram[],rail:ReturnType<typeof railIndex>,clearance:Clearance):Tracks{
  const lines=[]
  for(const t of trams){
    const touch=timed(t)&&!t.parked&&clearance.touches(t)
    if(touch)lines.push({tram:t,touch,met:new Map<Actor,{points:number;at:[number,number][]}>()})
  }
  return {occupied:rail.occupied,lines}
}
/** How far a tram can go before it stops 3 m short of a driver who stands there, and the metre that is kept free beyond. */
function standsAt(line:Tracks['lines'][number],tracks:Tracks,p:RoadSample){
  return tracks.occupied(p)?Math.max(.25,line.touch(p,false)-2):Infinity
}
/** Where somebody's way meets a track, and how far the tram drives until it touches them there. */
function contacts(line:Tracks['lines'][number],tracks:Tracks,b:Actor,{at,points}:Course){
  let met=line.met.get(b)
  if(!met)line.met.set(b,met={points:Math.max(0,Math.ceil(-at)),at:[]})
  for(;met.points<points.length;met.points++){
    const p=points[met.points]
    if(!tracks.occupied(p))continue
    const d=line.touch(p,true)
    if(d<Infinity)met.at.push([at+met.points,d])
  }
  return met.at
}
/** Who stands on each track, and where the others meet it on their way out. */
function occupancy(actors:readonly Actor[],tracks:Tracks,way:(b:Actor)=>Way,stop:(b:Actor)=>Stop){
  return tracks.lines.map(line=>{
    const stands=new Map<Actor,number>()
    for(const b of actors){
      const d=standsAt(line,tracks,stop(b).p)
      if(d<Infinity)stands.set(b,d)
    }
    // On the way out from their stop, or on the way there.
    const least=(b:Actor,there:boolean)=>{
      const {d:from,end}=stop(b)
      return contacts(line,tracks,b,way(b).course).reduce((least,[i,d])=>i<=end&&i<from===there?Math.min(least,d):least,Infinity)
    }
    return {line,stands,meets:(b:Actor)=>least(b,false),takes:(b:Actor)=>least(b,true),
      reach:()=>Math.min(Infinity,...stands.values())}
  })
}
/** The first stretch of somebody's way that lies on a track, all the way to its end. */
function stretch(line:Tracks['lines'][number],tracks:Tracks,b:Actor,{course,length}:Way){
  for(let far=length;;far+=20){
    courseOf(b,far)
    const met=contacts(line,tracks,b,course),end=met.findIndex(([at],i)=>i>0&&at>met[i-1][0]+3)
    if(end>0)return met.slice(0,end)
    if(!met.length||met[met.length-1][0]<course.at+course.points.length-4||far>160)return met
  }
}
// A driver and a tram can meet head-on where a lane lies on the oncoming track.
// Nobody drives onto it if the tram could no longer stop before their way off.
// Otherwise the tram stops there, and waits until they are gone.
function yieldHeadOn(requests:readonly Request[],tracks:Tracks,way:(b:Actor)=>Way,clearance:Clearance){
  const holds=new Map<string,Hold<Actor>>()
  for(const line of tracks.lines){
    const {tram}=line,speed=Math.abs(tram.speed??0),room=speed*speed/1.8+2*speed+1
    let first:{actor:Actor;at:number}|undefined
    for(const a of requests){
      const {actor}=a,{p}=actor,at=standsAt(line,tracks,p)
      if(at<Infinity){
        if(!first||at<first.at)first={actor,at}
        continue
      }
      const own=way(actor)
      // The body of a tram reaches some 20 m from its middle.
      if((tram.x-p.x)**2+(tram.z-p.z)**2>(room+own.length+p.h+25)**2)continue
      const met=stretch(line,tracks,actor,own),near=headOn(met.map(([,d])=>d))
      if(near===undefined||near>=room)continue
      const d=Math.max(0,Math.floor(met[0][0]))
      reserve(a,d<=a.exit?0:d,tram,'rail')
    }
    if(!first||!timed(tram))continue
    const {actor}=first,near=headOn(stretch(line,tracks,actor,way(actor)).map(([,d])=>d))
    if(near===undefined)continue
    // Trams slow down by 1 m/s², and distances to a track count from the nearest
    // half metre. Keep 10 m free, or less if that would take harder braking.
    const dir=tram.claim??((tram.speed??0)<0?-1:1),from=dir*Math.round(tram.s*2)/2
    const gap=[10,1].find(gap=>from+near-gap-dir*tram.s>=speed*speed/2-.25)
    if(gap)holds.set(tram.uid??tram.key,{dir,limit:from+near-gap,actor})
  }
  clearance.hold(holds)
}
/**
 * How far the way out goes. Whoever drives into a roundabout looks as far past
 * the way out of it as others look ahead.
 */
function wayOut(a:Actor){
  const ring=approach(a)?.ring
  if(!ring)return {length:lookahead}
  plan(a,furthest+4)
  let end=-a.s,entered=false
  for(const segment of a.path){
    if((segment.dest??segment).ring===ring)entered=true
    else if(entered)break
    end+=segment.length
  }
  return {ring,length:clamp(end+lookahead,lookahead,furthest)}
}
// The points stay where they are while the driver moves. Points that moved along
// would see a near miss on one tick and a touch on the next.
function courseOf(a:Actor,length:number){
  const course=a.course??={at:0,points:[]}
  if(course.at+course.points.length<=length)plan(a,length+4)
  while(course.at+course.points.length<=length)course.points.push(sample(a,course.at+course.points.length))
  return course
}
function ways(){
  const known=new Map<Actor,Way>()
  return (b:Actor):Way=>{
    let own=known.get(b)
    if(!own){
      const {length}=wayOut(b),end=Math.max(length,b.view??0)
      known.set(b,own={course:courseOf(b,end),length})
    }
    return own
  }
}
// Everybody has a stop that they are committed to, just beyond the point where
// they could still brake after this tick. As long as all could leave from those
// stops one after the other, nobody can wait in a circle. So a driver commits
// to another stop only where that stays true, whatever the number of drivers.
// A new circle always includes the driver whose stop changed, so it is enough
// to look at them. The stop is a fixed point on the road. Rounding it up on
// every tick would let a creeping driver past it.
//
// Courtesy can hold a driver only while they can still brake at a stop that
// keeps the order. After that they go on to the one they are committed to,
// before anybody else. Returns those drivers.
function keepOrder(requests:Request[],approaches:Map<Actor,Request>,tracks:Tracks,changed=requests,trapped=false){
  if(!changed.length)return []
  const stops=new Map<Actor,Stop>(),wanted=(a:Request)=>Math.max(0,Math.min(a.limit-2,lookahead)),first:Request[]=[],actors=requests.map(a=>a.actor),way=ways()
  // A stop they already have keeps the view it was chosen with.
  // From a new one they look as far as from where they are now.
  const stand=(a:Request,d:number,end=Math.max(way(a.actor).length,d+lookahead)):Stop=>{
    courseOf(a.actor,end)
    return {d,p:d?a.path[d]??sample(a.actor,d):a.actor.p,end}
  }
  const present=(a:Request)=>{
    const {speed,stop=0,view}=a.actor
    return stand(a,Math.max(brakingTravel(speed),stop),view)
  }
  for(const a of requests)stops.set(a.actor,present(a))
  const standing=(b:Actor)=>stops.get(b)!
  const rails=occupancy(actors,tracks,way,standing)
  const blockers=inTheWay(actors,way,standing)
  const move=(b:Actor,to:Stop)=>{
    stops.set(b,to)
    for(const {line,stands} of rails){
      const d=standsAt(line,tracks,to.p)
      if(d<Infinity)stands.set(b,d)
      else stands.delete(b)
    }
  }
  drivers:for(const a of changed){
    const {actor}=a,least=brakingTravel(actor.speed),to=Math.max(least,wanted(a))
    // Far enough that the next tick can still end there at any speed.
    const speed=actor.speed+.19,ahead=speed*step+brakingTravel(speed),at=actor.stop
    // A stop that stays where it was cannot break the order.
    if(at!==undefined&&at<=to&&at>=Math.min(ahead,to))continue
    let taken:Actor|undefined,stuck:ReadonlySet<Actor>|undefined
    const old=standing(actor),shields=rails.flatMap(t=>t.stands.has(actor)?[{t,from:t.stands.get(actor)!,reach:t.reach()}]:[])
    const cornered=(b:Actor)=>stranded(b,blockers,rails)
    // A tram follows as soon as the driver in front of it moves up. That must
    // not cut off somebody who is already on their way across, nor shut in
    // somebody who would still cross the track beyond them.
    const cutOff=()=>{
      const to=standing(actor)
      for(const {t,from,reach} of shields)for(const {actor:b} of requests){
        if(b===actor)continue
        // Whoever drives ahead of the tram already keeps it behind them.
        if(t.reach()>reach&&t.takes(b)<Math.min(t.reach(),standsAt(t.line,tracks,b.p)))return new Set([b])
        const d=t.meets(b),those=d<from||d===Infinity?undefined:cornered(b)
        if(!those)continue
        move(actor,old)
        const before=cornered(b)
        move(actor,to)
        if(!before)return those
      }
    }
    const keeps=(d:number,end=d===at?actor.view:undefined)=>{
      const to=stand(a,d,end)
      move(actor,to)
      const those=cornered(actor)??cutOff()
      stuck??=those
      return !those
    }
    // The road up to somebody else's stop is theirs until they have been there.
    const {course}=way(actor)
    let free=to
    const clearRoad=(until:number)=>{
      free=until
      taken=undefined
      for(const b of actors){
        const theirs=standing(b)
        if(b===actor||far(actor.p,b.p,free+theirs.d))continue
        const other=way(b).course,range=reach(actor.p,b.p,.45)
        const room=slim(actor.p),bodies=(theirs.d>0?[theirs.p,b.p]:[b.p]).filter(q=>!overlaps(actor.p,q,room))
        for(let i=Math.max(0,Math.floor((at??0)-course.at));course.at+i<=free;i++){
          const p=course.points[i]
          let hit=bodies.some(q=>spare(p,q,range)<1&&brushes(actor,course,i,q,room,at??0,free))
          if(theirs.d>0&&course.at+i>=(at??0))for(let j=Math.max(0,Math.ceil(-other.at));other.at+j<=theirs.d&&!hit;j++){
            const clear=spare(p,other.points[j],range)
            if(clear>=0)j+=clear
            else hit=overlaps(p,other.points[j],.45)
          }
          if(hit){
            taken=b
            free=course.at+i-1
          }
        }
      }
    }
    // Never stop on a tram crossing.
    const need=Math.max(a.exit-1,Math.ceil(ahead))
    const held=()=>{
      // The stop they already have kept the order so far, so it comes first.
      if(at!==undefined&&at>=least&&at<=to&&keeps(at))return at
      for(let stop=Math.max(least,Math.min(free,need));stop>least;stop--)if(stop>=a.exit-1&&keeps(stop))return stop
      if(keeps(least))return least
      if(at!==undefined&&at>to&&at<a.solidLimit-1&&keeps(at))return at
    }
    clearRoad(to)
    for(let d=need;d<=free;d++)if(keeps(d))continue drivers
    // Whoever has nobody in front of them may have to drive all the way out.
    if(a.limit===Infinity&&!taken){
      clearRoad(way(actor).length)
      for(let d=lookahead;d<=free;d++)if(keeps(d))continue drivers
    }
    // The way out that they looked at before is still theirs to drive, also
    // when somebody waits just beyond it. Behind that they may be stuck, so
    // this is only for those who would otherwise wait for good, and only if they
    // already stand in the way of one of them or of a tram. Whoever just wants
    // to join would take the last room that the others have left to move up.
    const leaves=()=>{
      move(actor,old)
      if(!shields.length&&![...stuck??[]].some(b=>b!==actor&&blockers(b).includes(actor)))return false
      if(actor.view!==undefined)for(let d=need;d<=Math.min(free,actor.view);d++)if(keeps(d,actor.view))return true
      return false
    }
    // With only the tram in front of them left, they go, because it waits.
    const facing=()=>{
      const among=stuck
      if(!among)return false
      move(actor,stand(a,Math.min(free,to)))
      const front=rails.filter(({stands,meets})=>meets(actor)<Math.min(...[...stands].map(([b,d])=>among.has(b)?d:Infinity)))
      return front.length>0&&front.every(t=>t.stands.get(actor)===t.reach())&&!blockers(actor).some(b=>among.has(b))
    }
    if(trapped&&leaves())continue
    const stop=held()
    // Somebody drives across first. The others still leave this driver the road to their stop.
    if(stop===undefined&&at!==undefined&&at>to&&(a.reason==='grant'||a.reason==='rail')&&a.blocker?.speed&&keeps(at))continue
    if(stop===undefined)move(actor,stand(a,Math.min(to,need))) // Nothing keeps the order, so holding them does not help.
    else if(stop>to){
      // The others count on them being there, so the usual distance to the
      // next body does not hold them back.
      a.limit=stop+2
      a.reason=undefined
      a.blocker=undefined
      first.push(a)
    }else if(stop<to){
      // Wait for somebody who can leave before this driver moves up. If that
      // is the driver, then whoever holds them already still does.
      const next=taken??[...stuck??[]].find(b=>!blockers(b).some(c=>stuck!.has(c))&&
        !rails.some(({meets,stands})=>meets(b)<Math.min(...[...stands].map(([c,d])=>stuck!.has(c)?d:Infinity))))
      // Nobody can go first, so waiting would not help either.
      if(!next&&leaves())continue
      if(!next||next===actor){
        if(facing())continue
        move(actor,stand(a,stop,stop===at?actor.view:undefined))
      }
      const limit=stop+2<=a.exit?0:stop+2
      if(next&&next!==actor)reserve(a,limit,next,'order')
      else a.limit=limit
    }
  }
  for(const [a,{d,end}] of stops){
    a.stop=d
    a.view=end
  }
  return first
}
// Somebody who joins must be able to leave as well.
function wakesIntoCircle(a:Actor,awake:readonly Actor[],tracks:Tracks){
  const all=[...awake,a],way=ways()
  const stops=new Map<Actor,Stop>(all.map(b=>{
    const d=Math.max(b.stop??0,brakingTravel(b.speed))
    return [b,{d,p:d?sample(b,d):b.p,end:b.view??way(b).length}]
  })),stop=(b:Actor)=>stops.get(b)!
  return !!stranded(a,inTheWay(all,way,stop),occupancy(all,tracks,way,stop))
}
/** Every circle of drivers who wait for each other's next metres. */
function* waitCircles(requests:readonly Request[],approaches:Map<Actor,Request>){
  const state=new Map<Request,number>() // 1 = visiting, 2 = done
  for(const start of requests){
    if(state.get(start)===2)continue
    const chain:Request[]=[]
    let cur:Request|undefined=start
    while(cur&&cur.limit<=2&&cur.blocker&&'id' in cur.blocker){
      const st=state.get(cur)
      if(st===2)break
      if(st===1){
        yield chain.slice(chain.indexOf(cur))
        break
      }
      state.set(cur,1)
      chain.push(cur)
      cur=approaches.get(cur.blocker)
    }
    for(const r of chain)state.set(r,2)
  }
}
// Break wait-for cycles (pure `'exit'` or mixed `'body'/'capacity' + 'exit'`)
// by releasing the highest-priority cycle member held solely by a courtesy
// `'exit'` reservation that has a physically, rail-, and capacity-clear path
// past its own crossing exit. `grantMove()` still enforces mutual exclusion.
function breakExitCycles(requests:Request[],approaches:Map<Actor,Request>){
  for(const cycle of waitCircles(requests,approaches)){
    const winner=requests.find(r=>r.reason==='exit'&&r.independentLimit>Math.max(2,r.exit)&&cycle.includes(r))
    if(!winner)continue
    winner.limit=winner.independentLimit
    winner.reason=undefined
    winner.blocker=undefined
  }
}
// Keeping the order can hold a driver for somebody who waits for them out of
// courtesy, so that neither would ever go. The one who is only held by
// courtesy goes, if the order allows it. So does somebody outside the circle
// who lets one of them go first, because that one cannot go.
function breakOrderCycles(requests:Request[],approaches:Map<Actor,Request>,tracks:Tracks){
  for(const cycle of waitCircles(requests,approaches)){
    const members=requests.filter(a=>cycle.includes(a)),polite=members.filter(a=>a.reason==='exit')
    if(polite.some(a=>frees(a)))continue
    const behind=requests.filter(a=>a.reason==='exit'&&a.limit<=2&&!cycle.includes(a)&&cycle.some(b=>b.actor===a.blocker))
    if(behind.some(a=>frees(a)))continue
    // With only the order left, somebody sees a driver just beyond their way out.
    members.some(a=>frees(a,true))
  }
  function frees(a:Request,trapped=false){
    const {limit,reason,blocker}=a,least=Math.max(2,a.exit),enters=a.independentLimit<=least
    a.limit=enters?a.solidLimit:a.independentLimit
    if(a.limit>least){
      a.reason=undefined
      a.blocker=undefined
      keepOrder(requests,approaches,tracks,[a],trapped)
      if(a.limit>2){
        // Keep the place in the roundabout until they have left it.
        if(enters)a.actor.admission=approach(a.actor)?.ring
        return true
      }
    }
    a.limit=limit
    a.reason=reason
    a.blocker=blocker
    return false
  }
}

function arbitrate(requests:Request[],work:Work,tracks:Tracks,clearance:Clearance){
  const approaches=new Map(requests.map(a=>[a.actor,a])),way=ways()
  yieldHeadOn(requests,tracks,way,clearance)
  for(const a of requests)approachStop(a,approaches)
  const before=work.cells
  for(const a of requests)for(const b of a.near){
    if(a.actor.id<b.id)planPair(a,approaches.get(b)!,work)
  }
  work.peakCells=Math.max(work.peakCells,work.cells-before)
  queueExits(requests,approaches)
  // Leave the side street open if the end of our stopped queue would
  // put us across it. Never shorten a grant across the rails here.
  for(const a of requests){
    const leader=a.blocker
    if(a.limit<=2||a.exit||a.actor.crossing)continue
    // A driver already on shared track can be held by an opposing tram
    // before requesting the next turn. Keep its path across the rails open.
    if(leader&&'id' in leader&&leader.crossing&&!leader.speed){
      const turn=approaches.get(leader)!
      if(turn.reason==='opposing'){
        const first=a.path.findIndex(p=>turn.path.some(q=>overlaps(p,q,.45)&&turn.onRail(q)))
        if(first>0)reserve(a,first,leader,'exit')
      }
    }
    // A leader braking for a turn can still be rolling when its
    // follower reaches the far side of that same turn.
    const queued=leader&&'id' in leader&&(!leader.speed||leader.braking)?leader:undefined
    const stop=queued&&a.path[a.limit-2]
    const following=stop&&stop.tx*queued.p.tx+stop.tz*queued.p.tz>=.7
    let gate:number|undefined
    for(const b of a.near){
      if(b===leader)continue
      const behind=queued&&(!queued.speed||queued.blockedBy===b)
      const {path:side,exit}=approaches.get(b)!
      if(!exit&&!(behind&&following))continue
      // An approaching track is another possible stop. Never queue
      // there across the exit of a driver already at a stop line.
      if(exit)gate??=a.path.findIndex(a.onRail)
      const line=gate&&gate>2?a.path[gate-2]:undefined
      const blocksExit=exit&&line&&side.some((p,i)=>i<=exit&&overlaps(p,line,.45))
      const blocksSide=behind&&stop&&side.some((p,i)=>
        (i<=exit||following&&Math.abs(p.tx*stop.tx+p.tz*stop.tz)<.5)&&overlaps(p,stop,.45))
      if(!blocksExit&&!blocksSide)continue
      if(side.some(p=>overlaps(p,a.actor.p,.45)))continue
      for(let d=1;d<a.limit&&d<a.path.length;d++){
        if(!side.some(p=>overlaps(p,a.path[d],.45)))continue
        reserve(a,d,behind?queued:b,'exit')
        break
      }
    }
  }
  requests.sort(movementOrder)
  admit(requests,approaches)
  breakExitCycles(requests,approaches)
  const first=keepOrder(requests,approaches,tracks)
  breakOrderCycles(requests,approaches,tracks)
  const grants=new Map<Actor,Request>()
  // A grant can block a driver several places ahead in its own queue.
  // Visit each dependency first, starting with the highest priority
  // request. Mark on the way in to bound the walk even on a closed loop.
  const ordered=new Set<Request>()
  const queue:Request[]=[]
  for(const a of first){
    ordered.add(a)
    grantMove(a)
  }
  for(const start of requests){
    let a:Request|undefined=start
    while(a&&!ordered.has(a)){
      ordered.add(a)
      queue.push(a)
      const next:Request|undefined=a.blocker&&'id' in a.blocker?approaches.get(a.blocker):undefined
      // Following both links reverses the lease holder on every tick.
      // Keep movement order when two cyclists can both approach the bend.
      if(next?.blocker===a.actor&&a.actor.kind==='cycle'&&next.actor.kind==='cycle'&&
          a.reason==='body'&&next.reason==='body'&&a.limit>2&&next.limit>2&&
          !a.exit&&!next.exit&&!a.actor.crossing&&!next.actor.crossing&&a.near.length===1&&next.near.length===1)break
      a=next
    }
    while(queue.length)grantMove(queue.pop()!)
  }
  keepOrder(requests,approaches,tracks,requests.filter(a=>a.reason==='grant'))
  function grantMove(a:Request){
    for(const b of a.near){
      // Somebody whose turn has not come yet keeps the road up to the stop
      // they are committed to. Only what lies past our own stop can wait.
      const granted=grants.get(b),grant=granted??approaches.get(b)!
      if(!granted&&!b.stop)continue
      const end=granted?Math.min(grant.limit,grant.horizon+1):Math.min(b.stop!+1,grant.path.length),range=reach(a.actor.p,b.p,.45),room=granted?.45:slim(a.actor.p)
      for(let d=granted?1:Math.floor(a.actor.stop??0)+1;d<=a.horizon&&d<a.limit;d++){
        let last=0
        for(let j=Math.ceil(end)-1;j>0;j--){
          const clear=spare(a.path[d],grant.path[j],range)
          if(clear>=0)j-=clear
          else if(overlaps(a.path[d],grant.path[j],room)){last=j;break}
        }
        if(!last&&granted?.tail?.some(p=>overlaps(p,a.path[d],.45)))last=end-1
        if(!last)continue
        // Nobody gives up an accepted stop because it is a metre from here.
        const {solidLimit}=a,limit=!granted&&d===(a.actor.stop??0)+1?d+1:d
        reserve(a,d<=a.exit?0:limit,b,'grant')
        a.solidLimit=Math.min(solidLimit,limit)
        if(granted)b.lease=Math.max(b.lease,last)
        break
      }
    }
    if(a.limit>2){
      grants.set(a.actor,a)
      // A bend can sweep the rear across another approach after the
      // centre reaches the end of the grant. Keep only the part behind
      // that distance. The queue ahead must remain free to move.
      for(let j=Math.ceil(a.limit);j<a.limit+a.actor.h&&j<=a.horizon;j++){
        const p=a.path[j],h=(p.h-(j-a.limit))/2
        const shift=p.h-h
        a.tail??=[]
        a.tail.push({...p,h,x:p.x-p.tx*shift,z:p.z-p.tz*shift})
      }
    }
  }
}

// Looking ahead around a tight turn can swing the rear into a car
// that is already stopped behind us. At walking speed steer towards
// the current lane tangent instead, then unwind at the same rate.
// The centre still follows the very same edge. Both clearance checks
// below use the proposed heading before any movement is committed.
function steer(a:Actor,p:RoadSample,near:Actor[],ds:number){
  if(!ds||a.kind!=='car')return false
  const rear=ds<=.2&&near.some(b=>(p.x-b.p.x)*p.tx+(p.z-b.p.z)*p.tz>0&&overlaps(p,b.p,.2))
  if(!rear&&!a.steering)return false
  const lane=rear?point(a,ds):p
  const angle=Math.atan2(a.p.tx*lane.tz-a.p.tz*lane.tx,a.p.tx*lane.tx+a.p.tz*lane.tz)
  // Limit the steering correction to a four-metre turning radius.
  const limit=ds/4
  if(!rear&&Math.abs(angle)<=limit)return false
  const heading=Math.atan2(a.p.tz,a.p.tx)+clamp(angle,-limit,limit)
  p.tx=Math.cos(heading)
  p.tz=Math.sin(heading)
  return true
}

function reservations(trams:readonly Tram[],clearance:Clearance,draining?:Draining){
  return trams.map((t):Reservation=>{
    if(timed(t)){
      const protect=clearance.protect(t)
      const queue=draining?.get(t)
      return queue?(p,leaving)=>protect(p,leaving||queue.has(p)):protect
    }
    const box=tramBox(t,2.4)
    return p=>{
      if(!overlaps(p,box,.1)&&Math.abs(box.x-p.x)<box.h+32&&Math.abs(box.z-p.z)<box.h+32)
        return (q,margin)=>overlaps(q,box,margin)
    }
  })
}

// Hold short of flow vehicles on the path. Oncoming ones keep to their own
// side, and two drivers waiting for each other across a junction give way in turn.
function besides(p:RoadSample,b:Foreign,wait:number){
  const dot=p.tx*b.tx+p.tz*b.tz
  return Math.abs(p.y-b.y)<2.6&&dot>-.7&&(dot>.7||wait<20)
}
function yieldTo(a:Request,others:readonly Foreign[]){
  const {p,wait}=a.actor,last=a.path.length-1
  a.actor.outside=undefined
  for(const b of others){
    if((b.x-p.x)**2+(b.z-p.z)**2>(last+p.h+b.h+2)**2||!besides(p,b,wait))continue
    for(let d=1;d<=last&&d<a.limit;d++)if(overlaps(a.path[d],b,.35)){
      a.limit=d<=a.exit?0:d
      a.actor.outside=b.id
      break
    }
  }
}

// A steady stream would keep a side road closed for good. After a while whoever can still
// stop for a car that waits there lets it out, unless they are in its way already.
interface Guest {sweep:readonly RoadSample[];hosts:Set<Actor>;ticks:number}
function letOut(requests:readonly Request[],{sweep,hosts}:Guest){
  const [mouth]=sweep,near=requests.filter(({actor:{p}})=>(p.x-mouth.x)**2+(p.z-mouth.z)**2<80**2)
  // Someone who stands in the way has to get out of it first, so leave room for that too.
  const ways=[...sweep,...near.filter(a=>sweep.some(q=>overlaps(a.actor.p,q,.35))).flatMap(a=>a.path.slice(0,16))]
  for(const a of near){
    const {p,speed}=a.actor
    if(ways.some(q=>overlaps(p,q,.35))){hosts.delete(a.actor);continue}
    const d=a.path.findIndex((q,i)=>i>0&&ways.some(s=>overlaps(q,s,.35)))
    if(d<0||speed&&!hosts.has(a.actor)&&d<=brakingRange(speed))continue
    hosts.add(a.actor)
    if(d<a.limit)a.limit=d<=a.exit?0:d
  }
}

function tick(actors:readonly Actor[],trams:readonly Tram[],rail:ReturnType<typeof railIndex>,clearance:Clearance,work:Work,others:readonly Foreign[],leave=0,guests:Iterable<Guest>=[]){
  const grid:Grid<Actor>=new Map()
  // A tram cannot take the exit of the vehicle it is waiting for.
  // Propagate that right through the queue towards its head. Other
  // approaches still wait outside the articulated sweep.
  const draining:Draining=new Map(),ahead=new Map<Tram,Tram>()
  for(const t of trams)if(timed(t)&&t.claim){
    let a=clearance.blocker(t,t.claim)
    if(!a)continue
    const queue=new Set<Box>()
    draining.set(t,queue)
    while(a&&!queue.has(a.p)){
      queue.add(a.p)
      const next:Actor|Tram|undefined=a.blockedBy
      a=undefined
      if(!next)break
      if('id' in next)a=next
      else if(!t.speed){
        const other=trams.find(u=>u!==t&&!u.speed&&(u.uid??u.key)===(next.uid??next.key))
        if(other)ahead.set(t,other)
      }
    }
  }
  // Standing trams can wait for each other's queues in a circle. None of them
  // can use the track past its own queue, so all these queues may cross it.
  for(const t of ahead.keys()){
    const circle:Tram[]=[]
    let u:Tram|undefined=t
    do{
      circle.push(u)
      u=ahead.get(u)
    }while(u&&!circle.includes(u))
    if(u!==t)continue
    const everybody=new Set(circle.flatMap(v=>[...draining.get(v)??[]]))
    for(const v of circle)draining.set(v,everybody)
  }
  const locks=reservations(trams,clearance,draining)
  for(const a of actors)insert(grid,a)
  const requests=actors.map(a=>request(a,neighbours(grid,a),trams,locks,rail,clearance,grid,draining))
  work.requests+=requests.length
  work.ticks++
  arbitrate(requests,work,tracksAhead(trams,rail,clearance),clearance)
  for(const a of requests)yieldTo(a,others)
  for(const guest of guests)letOut(requests,guest)
  for(const {actor:a,near,path,rails,limit,blocker,exit,reason,horizon} of requests){
    let target=Math.min(a.p.v*a.factor,Math.sqrt(6*Math.max(0,limit-2-a.speed*.42)))
    for(let d=1;d<=horizon;d++)target=Math.min(target,Math.sqrt((path[d].v*a.factor)**2+5*d))
    let speed=clamp(target,a.speed-brakePerTick,a.speed+(a.kind==='cycle'?.11:.19))
    // Rolling a centimetre past the stop can put a corner in the way of somebody who counts on it.
    if(a.stop!==undefined&&a.speed<=brakePerTick)speed=Math.min(speed,a.stop/step)
    const ds=speed*step,p=sample(a,ds)
    const steering=steer(a,p,near,ds)
    a.prev=a.p
    a.blockedBy=blocker
    a.reason=reason
    a.grant=Math.min(horizon,Math.max(0,limit-2))
    const enters=ds>0?rail.occupied(p):a.crossing
    if(ds>0){
      if(ds+1>=limit||(!a.crossing&&enters&&!exit))speed=0
      for(const b of near)if(overlaps(p,b.p,.2)){
        a.blockedBy=b
        a.reason='body'
        a.grant=0
        speed=0
      }
      for(const b of others)if((b.x-p.x)**2+(b.z-p.z)**2<18**2&&besides(p,b,a.wait)&&overlaps(p,b,.15)&&!overlaps(a.p,b,.15))speed=0
      for(const {test,train} of rails)if(test(p,.1)&&
        (!test(a.p,.1)||timed(train)&&train.stock&&clearance.contactAtRest(train,p))){
        a.blockedBy=train
        a.reason='rail'
        a.grant=0
        speed=0
      }
    }
    a.braking=speed<a.speed-.04
    a.speed=speed
    if(speed>0){
      a.steering=steering
      a.forecast=undefined
      a.exits=undefined
      a.s+=ds
      a.remaining-=ds
      if(a.stop)a.stop=Math.max(0,a.stop-ds)
      if(a.view)a.view-=ds
      if(a.course){
        a.course.at-=ds
        while(a.course.at<=-1&&a.course.points.length){
          a.course.points.shift()
          a.course.at++
        }
        if(!a.course.points.length)a.course=undefined
      }
      while(a.s>a.path[0].length){
        a.s-=a.path[0].length
        const [road]=a.path.splice(0,1)
        if(a.look==='artic')a.gone=[road,...a.gone??[]].slice(0,4)
      }
      // Choose here whether to leave the street, before the order looks this far ahead.
      plan(a,furthest+4,leave)
      a.p=p
      if(!a.crossing&&enters)a.lease=Math.max(a.lease,exit)
      a.crossing=enters
      a.lease=Math.max(0,a.lease-ds)
    }else if(limit<=2)a.lease=0
    a.wait=a.speed<.9?a.wait+step:0
  }
}

// Cars on the streets that trams use, against the surveyed density. Trams lose
// no time at this strength, but at 2 a tick on Mannerheimintie costs twice as
// much. Phones and the Light setting use 1.
export const cityCars=1.5
export const createTraffic=(data:TrafficData,ground:Ground,routes:Routes,starts?:readonly RoadStart[],cars=1):RoadTraffic=>
  complete(createTrafficSteps(data,ground,routes,starts,cars))
export function* createTrafficSteps(data:TrafficData,ground:Ground,routes:Routes,starts?:readonly RoadStart[],cars=1):Job<RoadTraffic>{
  if(data.version!==1)throw Error('Unsupported traffic network')
  const counters=()=>({ticks:0,requests:0,pairs:0,conflicts:0,cached:0,cells:0,peakCells:0})
  let work=counters()
  const roads=roadNetwork(data),rail=yield* railIndexSteps(routes)
  const clearance=createClearance<Actor,Routes[string]>(routes,lengths,bodySections,overlaps,sample)
  let actors:Actor[]|undefined,active:Actor[]|undefined,centre:Planar|null|undefined,elapsed=0,phase=0
  let meeting:(()=>void)|undefined
  let others:readonly Foreign[]=[],part=1
  function conflict(a:Actor,b:Actor,rejoining=false){
    if(overlaps(a.p,b.p,.45)||trapsPair(a,b,sample,overlaps))return true
    const dot=a.p.tx*b.p.tx+a.p.tz*b.p.tz
    // A moving car approaching the same merge may not have a lease yet.
    // Test whether its braking approach would strand both cars at a
    // prospective wake. Leave the active car moving and retry the wake
    // later; keep the usual body and rail clearance margins unchanged.
    if(rejoining&&b.lease<=0&&b.speed>.9&&dot>=-.4&&dot<.8&&
      Math.abs(a.p.y-b.p.y)<1.6&&(a.p.x-b.p.x)**2+(a.p.z-b.p.z)**2<12**2){
      const outgoing=(driver:Actor)=>driver.path[0].dest??driver.path[1]?.dest
      const receiver=outgoing(a)
      if(receiver&&receiver===outgoing(b)){
        const finish=Math.min(3,brakingTravel(b.speed)+step*b.speed)
        const a1=sample(a,1),a2=sample(a,2)
        for(let d=Math.min(.25,finish);;d=Math.min(d+.25,finish)){
          const future=sample(b,d)
          if((overlaps(a1,future,.32)||overlaps(a2,future,.32))&&
            (overlaps(sample(b,d+1),a.p,.32)||overlaps(sample(b,d+2),a.p,.32)))return true
          if(d===finish)break
        }
      }
    }

    // A dormant driver does not own road space. Keep the remaining
    // swept exit of an active crossing clear when that driver rejoins,
    // including turning lanes whose current headings are not opposing.
    if(rejoining&&b.lease>0&&dot<.8){
      for(let d=.25;d<=Math.min(lookahead,Math.ceil(b.lease));d+=.25){
        if(overlaps(a.p,sample(b,d),.45))return true
      }
    }
    // A short car turn can cut across a cycleway even when the current
    // headings are not opposing. Only inspect nearby mixed approaches;
    // a same-direction follower can still queue behind a rider.
    const mixed=rejoining&&((a.kind==='cycle')!==(b.kind==='cycle'))
    if(dot>=-.4&&(!rejoining||(a.p.x-b.p.x)**2+(a.p.z-b.p.z)**2>18**2))return false
    // A bend can leave room to start but no way to pass, and so can a bus
    // that turns across the end of a road. Check the same forward paths
    // before placing either driver beside the other, at any angle.
    function projection(actor:Actor,ahead=0){
      const path=[ahead?sample(actor,ahead):actor.p]
      for(let d=1;d<=lookahead;d++)path.push(sample(actor,ahead+d))
      return {path,onRail:rail.occupied}
    }
    const left=projection(a),right=projection(b)
    if(mixed&&dot<.8){
      // A returning actor must not materialize inside the reachable
      // crossing of an active rider, or in a spot where its own body
      // cannot clear that crossing before it needs to brake.
      const prefix=(path:RoadSample[],p:RoadSample)=>path.slice(0,Math.ceil(p.h+4)).some(q=>overlaps(q,p,.45))
      if(prefix(right.path,a.p)||prefix(left.path,b.p))return true
    }
    const passage=exits(left,right,work)
    if(passage.trapped)return true
    if(!rejoining)return false
    if(!mixed){
      // Whoever has to wait where they wake up must still leave a way past
      // once the other has rolled on a metre.
      if(passage.stopA<=2)for(let d=.25;d<=1;d+=.25)if(exits(left,projection(b,d),work).trapped)return true
      return false
    }
    // Coasting assigns a nonzero speed before a vehicle rejoins. Do not
    // admit it if braking would carry its body past the last stop that
    // preserves a route through the crossing. Existing cars keep their
    // position; the incoming actor can wait outside the visible ring.
    return passage.stopA<=2+brakingTravel(a.speed)
  }
  // Lanes between this street and the side roads of the flow layer. A car belongs to
  // that layer up to the stop line and from the moment its rear has left the
  // junction, and to this one in between. A move is one call, before either draws.
  // The flow layer counts metres on a lane as if its pieces were all as long as each other.
  interface Scale {length:number;at:number[]}
  interface Entry {scale:Scale;joints:{road:Road;turn:Turn}[]}
  const entries=new Map<number,Entry>(),leaves=new Map<number,{scale:Scale;roads:Road[]}>()
  const cells:Partial<Record<Kind,Grid<Road>>>={}
  let visitors=0,fresh=13000000
  let drawn=1 // how far into the last step everybody was drawn, which is where cars change layer
  let lately:readonly Tram[]=[]
  const guests=new Map<number,Guest>()
  // The more visitors there are on the streets, the more cars turn off them.
  const turnoff=()=>leaves.size?clamp(.3+.05*visitors,.02,.8):0
  function streets(x:number,z:number,kind:'car'|'bus'='car'){
    let grid=cells[kind]
    if(!grid){
      grid=cells[kind]=new Map()
      for(const road of roads(kind)){
        const seen=new Set<number>(),{points:p,start,end}=road
        for(let i=start;i<=end;i+=4)seen.add(bin(p[i],p[i+2]))
        for(const k of seen)add(grid,k,road)
      }
    }
    const found=new Set<Road>(),k=bin(x,z)
    for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)for(const road of grid.get(k+i+65536*j)??[])found.add(road)
    return found
  }
  function scaled({x,z,length}:Lane):Scale{
    const at=[0]
    for(let i=1;i<x.length;i++)at.push(at[i-1]+Math.hypot(x[i]-x[i-1],z[i]-z[i-1]))
    return {length,at}
  }
  const metres=({length,at}:Scale,s:number)=>{
    const f=s/length*(at.length-1),i=clamp(Math.floor(f),0,at.length-2)
    return at[i]+(at[i+1]-at[i])*(f-i)
  }
  const nominal=({length,at}:Scale,s:number)=>{
    let i=0
    while(i<at.length-2&&at[i+1]<s)i++
    return (i+(s-at[i])/(at[i+1]-at[i]))*length/(at.length-1)
  }
  // The ground under somebody on the road, or nothing where they are not drawn.
  // Near the end of a bridge a lane can lie a metre below the deck it belongs to.
  function shown({x,y,z}:Planar & {y:number}){
    const s=ground.surface(x,z,y)
    return s&&!s.missing&&Number.isFinite(s.y)&&Math.abs(y-s.y)<=2&&s.kind!=='platform'?s:undefined
  }
  // Lays a path on the ground. False where a car on it would hit something.
  function lay(rows:readonly [number,number,number][]){
    let seen=true
    for(const p of rows){
      const s=ground.surface(p[0],p[2],p[1])
      if(!s||!Number.isFinite(s.y)||Math.abs(s.y-p[1])>1.6)continue
      if(s.blocked||s.kind==='platform')seen=false
      p[1]=s.y
    }
    return seen
  }
  function open(key:number,lane:Lane,into:boolean){
    close(key)
    const {x,y,z,length}=lane,scale=scaled(lane)
    const n=x.length-1,line=Array.from({length:n+1},(_,i):[number,number,number]=>[x[i],y[i],z[i]]),i=into?n:0,j=into?n-1:1
    const d=Math.hypot(x[i]-x[j],z[i]-z[j])||1,p=line[i]
    // Both ways out of the side road's end, seen from there.
    const ux=(x[i]-x[j])/d,uz=(z[i]-z[j])/d,joints:{road:Road;turn:Turn;s:number;score:number}[]=[]
    if(!(length>9)||!Number.isFinite(p[1]))return
    lay(line)
    let clear=0
    for(const road of streets(p[0],p[2])){
      const {points:q,start,end}=road
      let best:{score:number;s:number;q:XYZ;vx:number;vz:number}|undefined
      for(let k=start;k<end;k+=4){
        const dx=q[k+4]-q[k],dz=q[k+6]-q[k+2],l=Math.hypot(dx,dz)
        if(!l)continue
        for(let s=0;s<l;s+=1){
          const at:XYZ=[q[k]+dx*s/l,q[k+1]+(q[k+5]-q[k+1])*s/l,q[k+2]+dz*s/l],sign=into?1:-1
          // Cars pass here, so nobody may wait with their nose in the lane.
          const across=Math.abs((at[0]-p[0])*uz-(at[2]-p[2])*ux),along=(at[0]-p[0])*ux+(at[2]-p[2])*uz
          if(into&&across<2.6&&along<2&&along>-14&&Math.abs(at[1]-p[1])<1.6&&Math.abs(dx*ux+dz*uz)<.8*l)clear=Math.max(clear,2-along)
          if(Math.abs(at[1]-p[1])>1.6||q[k+3]+s<3||q[k+3]+s>road.length-3)continue
          const score=joint(p[0],p[2],ux,uz,at[0],at[2],sign*dx/l,sign*dz/l)
          if(score<(best?.score??Infinity))best={score,s:q[k+3]+s,q:at,vx:dx/l,vz:dz/l}
        }
      }
      if(!best)continue
      const curve=into?arc(p,ux,uz,best.q,best.vx,best.vz):arc(best.q,best.vx,best.vz,p,-ux,-uz)
      if(!lay(curve))continue
      const turn=Math.abs(ux*best.vx+uz*best.vz)>.84?9:4.2
      joints.push({road,s:best.s,score:best.score,turn:{...strip(curve,Math.min(road.v,turn)),weight:road.demand,dest:road}})
    }
    // A bus that comes at a slant would stop behind that car, which waits for the bus, and neither would go.
    // Only from nearly straight behind does the car drive off first.
    if(into)for(const road of streets(p[0],p[2],'bus'))for(const {points:q,start,end} of [road,...road.exits])for(let k=start;k<end;k+=4){
      const dx=q[k+4]-q[k],dz=q[k+6]-q[k+2],l=Math.hypot(dx,dz),dot=(dx*ux+dz*uz)/(l||1)
      if(!l||dot<-.8||dot>.94)continue
      for(let s=0;s<l;s+=1){
        const x=q[k]+dx*s/l-p[0],z=q[k+2]+dz*s/l-p[2],along=x*ux+z*uz
        if(Math.abs(x*uz-z*ux)<2.6&&along<2&&along>-14&&Math.abs(q[k+1]+(q[k+5]-q[k+1])*s/l-p[1])<1.6)clear=Math.max(clear,2-along)
      }
    }
    if(!joints.length||clear>length-8)return
    if(into){
      // The turn starts on the last metres of the side road, where the car is.
      const back:XYZ[]=line.slice(0,-1)
      entries.set(key,{scale,joints:joints.map(({road,s,turn})=>{
        const curve:XYZ[]=[]
        for(let k=turn.start;k<=turn.end;k+=4)curve.push([turn.points[k],turn.points[k+1],turn.points[k+2]])
        return {road,turn:{...strip([...back,...curve],turn.v),weight:turn.weight,dest:cut(road,s,road.length)}}
      })})
      return clear
    }
    // The lane goes on for as long as a car might have to wait for a place on it.
    const last=line[n],prev=line[n-1],e=Math.hypot(last[0]-prev[0],last[2]-prev[2])||1
    const far:XYZ=[last[0]+(last[0]-prev[0])/e*400,last[1],last[2]+(last[2]-prev[2])/e*400]
    const side:Road={...strip([...line,far],8),w:joints[0].road.w,demand:1,exits:[],capacity:1,door:key}
    side.exits.push({...strip([far,line[0]],8),weight:1,dest:side})
    leaves.set(key,{scale,roads:joints.map(({road,s,turn})=>{
      (road.leaves??=[]).push({key,s,turn:{...turn,dest:side}})
      return road
    })})
    return 0
  }
  function close(key:number){
    entries.delete(key)
    guests.delete(key)
    for(const road of leaves.get(key)?.roads??[])road.leaves=road.leaves?.filter(l=>l.key!==key)
    leaves.delete(key)
  }
  // A driver out of sight who was about to turn off stays on the street instead.
  function stay(a:Actor){
    const i=a.path.findIndex(road=>road.door!==undefined)
    if(i<0)return
    const head=a.path.slice(0,i-1).reverse().find((road):road is Road=>!road.dest),road=head?.whole??a.recent.at(-1)
    if(!road)return
    a.path=[road];a.s=Math.min(head&&a.path.includes(head)?a.s:road.length/2,road.length);a.remaining=road.length-a.s
    plan(a)
    a.p=a.prev=sample(a,0)
  }
  function enter(key:number,car:Visitor){
    const entry=entries.get(key)
    if(!entry||!actors||!active)return false
    const {joints}=entry,{turn,road}=joints[car.id%joints.length]
    const kind=car.half>4?'bus':'car',s=metres(entry.scale,car.s)+(1-drawn)*car.v*step
    const a:Actor={id:car.id,kind,look:car.type,visitor:true,h:car.half,w:kind==='bus'?1.28:car.type==='van'?1.02:.97,s,path:[turn,turn.dest],recent:[road],
      remaining:turn.length+turn.dest.length-s,seed:Math.imul(car.id,0x9e3779b1)>>>0,wait:0,factor:.9,speed:car.v,lease:0,
      p:undefined as unknown as RoadSample,prev:undefined as unknown as RoadSample}
    if(s>turn.length-1)return false
    // The whole turn is looked at below, and on a wide junction it is longer than the usual
    // 40 m. It can also arrive faster than anyone drives along these streets.
    const span=turn.length-s+a.h+1
    plan(a,Math.max(40,span+4,brakingRange(car.v)+4))
    a.p=sample(a,0)
    a.prev=sample(a,-Math.min(s,car.v*step))
    // On ground that has not loaded yet, the car would not be drawn any more.
    if(!shown(a.p))return false
    // Whoever queues behind on the same road follows, and does not hold the turn up.
    const {p:own}=a,behind=(b:Actor)=>b.p.tx*own.tx+b.p.tz*own.tz>.8&&(b.p.x-own.x)*own.tx+(b.p.z-own.z)*own.tz<-1&&
      Math.abs((b.p.x-own.x)*own.tz-(b.p.z-own.z)*own.tx)<2
    const about=active.filter(b=>(b.p.x-own.x)**2+(b.p.z-own.z)**2<60**2),hosts=guests.get(key)?.hosts
    // Nobody gets past somebody who has stopped to let this car out.
    const stopped=about.filter(b=>b.speed<1&&hosts?.has(b)),ends=new Map<Actor,number>()
    const near=about.filter(b=>!behind(b)&&!stopped.includes(b))
    if(stopped.length)for(const b of near)for(let d=1;d<38;d+=2)if(stopped.some(c=>overlaps(sample(b,d),c.p))){ends.set(b,d);break}
    if(about.some(b=>overlaps(a.p,b.p,.3))||lately.some(t=>intersectsTrain(a.p,t,clearance)))return false
    // Somebody moving now may keep their speed, set off or stop. The whole turn has to be clear of all three.
    // Ask for twenty seconds at a time, and never in front of a tram.
    if((car.wait??0)%40>20&&!lately.some(t=>(t.x-own.x)**2+(t.z-own.z)**2<120**2)){
      const sweep=Array.from({length:Math.ceil(span)},(_,d)=>sample(a,d))
      guests.set(key,{sweep,hosts:hosts??new Set(),ticks:10})
    }else guests.delete(key)
    for(let time=0,d=0,v=car.v;d<span;time+=.25){
      const p=sample(a,d)
      for(const b of near){
        const speeds=b.speed>2?[b.speed,Math.min(b.p.v,b.speed+1.5*time)]:[0,Math.min(b.p.v*.8,1.5*time)]
        for(const w of speeds){
          const along=w*time*(w===b.speed?1:.6)
          // Nor may anyone get here so soon after it that it has to give way halfway across.
          for(const at of [along,along+w*headway])if(at<(ends.get(b)??Math.min(60,b.remaining-4))&&overlaps(p,sample(b,at),.5))return false
        }
      }
      v=Math.min(turn.v,v+1.6*.25);d+=v*.25
    }
    const grid:Grid<Actor>=new Map()
    for(const b of active)insert(grid,b)
    const close=neighbours(grid,a).filter(b=>!behind(b)),wish=request(a,close,lately,reservations(lately,clearance),rail,clearance,grid,undefined,false)
    if(wish.limit<=Math.min(span,wish.horizon)||close.some(b=>trapsPair(a,b,sample,overlaps))||!placements(active)(a)||
      wakesIntoCircle(a,active,tracksAhead(lately,rail,clearance)))return false
    guests.delete(key)
    // It would stop for the place where the other layer still has it.
    others=others.filter(b=>b.id!==car.id)
    a.forecast=undefined
    actors.push(a)
    region=undefined
    active=[...active===actors?actors:[...active,a]].sort((b,c)=>b.id-c.id)
    visitors++
    clearance.refresh(active)
    return true
  }
  function leaving(){
    const out:Visitor[]=[]
    if(leaves.size||visitors)for(const a of active??[]){
      const key=a.path[0].door
      const scale=key!==undefined&&a.s>a.h+1?leaves.get(key)?.scale:undefined
      if(key!==undefined&&scale)out.push({key,id:a.id,type:a.look??(a.kind==='bus'?'bus':'car'),half:a.h,s:nominal(scale,a.s-(1-drawn)*a.speed*step),v:a.speed})
    }
    return out
  }
  function release(id:number){
    const i=actors?.findIndex(a=>a.id===id)??-1
    if(!actors||i<0)return
    const [a]=actors.splice(i,1)
    region=undefined
    active=active?.filter(b=>b!==a)
    visitors--
    // Somebody else, out of sight, sets out in place of one of our own.
    if(!a.visitor){
      const like=actors.filter(b=>b.sleeping&&b.kind===a.kind)
      const b=like[a.seed%like.length]
      if(b)actors.push({...b,id:fresh++,path:[...b.path],recent:[...b.recent],seed:(b.seed^a.seed)>>>0,look:undefined})
    }
    clearance.refresh(active??[])
  }
  // Feed the perimeter without running distant steering, collisions or
  // crossing forecasts. Stagger one second of route travel over ten ticks.
  function coast(a:Actor){
    const ds=a.p.v*a.factor*.7
    a.s+=ds
    a.remaining-=ds
    while(a.s>a.path[0].length){
        a.s-=a.path[0].length
        a.path.shift()
      }
    plan(a)
    a.p=sample(a,0)
    a.speed=ds
    a.wait=0
  }
  // A passenger can accelerate the clock eightfold. Keep the same 10 Hz
  // physics on their approaches, and suspend road-only movement well past
  // the 215 m view. Never tie traffic to camera direction, zoom or frame rate.
  // Leave cars in the pool with their route, lane, seed and ID intact.
  // Whoever is farther off than this sleeps and stays where they are. Go
  // through the whole city only after the view has moved a good way.
  let region:{x:number;z:number;actors:Actor[]}|undefined
  function reachable(actors:Actor[],{x,z}:Planar){
    if(!region||(x-region.x)**2+(z-region.z)**2>250**2){
      region={x,z,actors:actors.filter(a=>{
        if((x-a.p.x)**2+(z-a.p.z)**2<1300**2)return true
        a.sleeping=true
        return false
      })}
    }
    return region.actors
  }
  function nearby(actors:Actor[],focus:Planar|null|undefined,trains:readonly Tram[],moving=false){
    centre=focus
    // Small fleets skip distance culling, but still need admission when
    // first placed or waiting for their crossing to clear.
    const local=actors.length>=320?focus:undefined
    if(!local&&active?.length===actors.length)return actors
    if(moving)phase=(phase+1)%10
    // Leave out the same drivers at the same hour, evenly along each street.
    // Those of a small fleet have nowhere out of sight to go.
    const out=local?part:1
    const spared=(a:Actor)=>out<1&&(Math.imul(a.id,0x9e3779b1)>>>0)/2**32>=out
    const here:Actor[]=[],waiting:Actor[]=[],gone:Actor[]=[]
    for(const a of local?reachable(actors,local):actors){
      const d=local?(local.x-a.p.x)**2+(local.z-a.p.z)**2:0
      // Whoever found no room at the edge of the view may not appear inside it.
      // They drive on unseen and come back at the other side.
      const unseen=moving&&a.sleeping&&!!local&&d<320**2
      if(unseen||d>(a.sleeping?335:390)**2){
        // Out of sight a visitor is gone, and nobody is still on the way out.
        if(a.visitor&&actors.length>=320){gone.push(a);continue}
        if(!a.sleeping&&a.path.some(road=>road.door!==undefined))stay(a)
        a.home=spared(a)
        if(moving&&a.sleeping&&!a.home&&d<1050**2&&a.id%10===phase)coast(a)
        a.sleeping=true
        continue
      }
      if(!active&&!starts&&(rail.occupied(a.p)||(approach(a)?.distance??Infinity)<=0||spared(a)))a.sleeping=true
      if(!a.sleeping)here.push(a)
      // Drivers leave for the night, and return in the morning, out of sight.
      else if(!(a.home||=spared(a)))waiting.push(a)
    }
    for(const a of gone){actors.splice(actors.indexOf(a),1);visitors--;region=undefined}
    if(!waiting.length)return here
    // Rejoin at the edge of the view, or anywhere after a cut, once neither a moving vehicle nor
    // the current tram envelope occupies the waiting driver's slot.
    const grid:Grid<Actor>=new Map()
    for(const a of here)insert(grid,a)
    const admitPlacement=placements(here)
    let locks:Reservation[]|undefined,tracks:Tracks|undefined
    for(const a of waiting){
      const near=neighbours(grid,a)
      if(near.some(b=>conflict(a,b,true))||others.some(b=>(b.x-a.p.x)**2+(b.z-a.p.z)**2<20**2&&overlaps(a.p,b,2))||
        trains.some(t=>intersectsTrain(a.p,t,clearance)))continue
      a.prev=a.p
      a.lease=0
      a.admission=undefined
      a.steering=false
      a.gate=undefined
      a.departing=false
      a.blockedBy=undefined
      a.crossing=undefined
      a.forecast=undefined
      a.exits=undefined
      a.reason=undefined
      a.grant=undefined
      // Coasting is not a crossing grant. A driver placed on a
      // shared street must be able to leave the conflict on arrival.
      if(rail.occupied(a.p)&&trains.length){
        locks??=reservations(trains,clearance)
        if(request(a,near,trains,locks,rail,clearance,grid,undefined,rail.crosses(a.p)).limit<=2)continue
      }
      a.stop=undefined
      a.view=undefined
      a.course=undefined
      tracks??=tracksAhead(trains,rail,clearance)
      if(wakesIntoCircle(a,here,tracks)||!admitPlacement(a))continue
      a.sleeping=false
      here.push(a)
      insert(grid,a)
    }
    return here.sort((a,b)=>a.id-b.id)
  }
  // Separation supplies demand only while the driver or timetable
  // requests motion with the doors shut and clear track ahead.
  // Keep the restart protected until the tail has travelled past
  // the original nose by a metre. Stop, reversal, doors and handoff
  // end the claim unless separation requests it again.
  const length=lengths.reduce((sum,n)=>sum+n,0)+1
  interface Claim {key:string;dir:number;start:number}
  const claims=new Map<string,Claim>()
  let departing=new Map<string,Claim>()
  function claim(t:Claimant,dir:number){
    claims.set(t.uid??t.key,{key:t.key,dir,start:t.s})
  }
  function priority(t:TimedTram,moving:Map<string,Claim>){
    if(t.parked||t.doors)return
    const id=t.uid??t.key
    const requested=claims.get(id)
    const hold=requested??departing.get(id)
    if(!hold||hold.key!==t.key)return
    const travelled=(t.s-hold.start)*hold.dir
    if(!requested&&((t.speed??0)*hold.dir<=0||travelled<0||travelled>=length))return
    moving.set(id,hold)
    return hold.dir
  }
  function advance(dt:number,trams:readonly TramInput[],focus?:Planar|null,clock?:number){
    if(!Number.isFinite(dt)||dt<0)throw RangeError('Expected finite nonnegative traffic dt')
    elapsed+=dt
    if(clock!==undefined)part=awake(clock)
    const jumped=focus&&centre&&(centre.x-focus.x)**2+(centre.z-focus.z)**2>85**2
    if(actors&&elapsed+1e-9<step&&!jumped){claims.clear();return}
    const moving:typeof departing=new Map()
    const trains=trams.map(t=>{
      if(!timed(t))return t
      const {x,y,z,tx,tz}=routes[t.key].pose(t.s)
      return {x,y,z,tx,tz,uid:t.uid,key:t.key,s:t.s,speed:t.speed,flip:t.flip,doors:t.doors,parked:t.parked,stock:t.stock,claim:priority(t,moving)}
    })
    claims.clear()
    departing=moving
    lately=trains
    if(!actors){
      actors=starts?replay(roads,starts):spawn(roads,routes,trains,clearance,conflict,cars)
    }
    if(!active||jumped){
      active=nearby(actors,focus,trains)
      clearance.refresh(active)
    }
    if(elapsed+1e-9>=step){
      meeting?.()
      meeting=undefined
    }
    while(elapsed+1e-9>=step){
      active=nearby(actors,focus,trains,true)
      const close=active===actors||!focus?trains:trains.filter(t=>
        (focus.x-t.x)**2+(focus.z-t.z)**2<820**2)
      tick(active,close,rail,clearance,work,others,turnoff(),guests.values())
      for(const [key,guest] of guests)if(!--guest.ticks)guests.delete(key)
      clearance.refresh(active)
      elapsed-=step
    }
  }
  // A queue following a moving tram or waiting at open doors still has
  // a rail dependency. Treat loops and unserved blocks as road faults.
  function yielding(t:TimedTram,dir=1){
    let other=clearance.blocker(t,dir)?.blockedBy
    for(let i=0;other&&active&&i<active.length;i++){
      if(!('id' in other))return timed(other)&&!other.parked&&(other.key!==t.key||Math.abs(other.s-t.s)>2)&&
        (Math.abs(other.speed??0)>.08||(other.doors??0)>0)
      other=other.blockedBy
    }
    return false
  }
  return {
    profile:()=>({...work}),
    // A title-screen flyover runs its own clock and has no passenger
    // service. The new journey must start with its actual berths reserved.
    begin(){work=counters();meeting=undefined;guests.clear();claims.clear();departing.clear();actors=active=centre=region=undefined;elapsed=phase=visitors=0;part=drawn=1;clearance.refresh([]);clearance.hold(new Map())},
    room:Object.assign(clearance.room,{yielding,claim}),advance,
    around(vehicles,meet){others=vehicles;meeting=meet},
    open,close,enter,leaving,release,
    blocker:(train,dir)=>clearance.blocker(train,dir)?.id,
    inspect(focus,radius){
      return (active??[]).filter(({p})=>(p.x-focus.x)**2+(p.z-focus.z)**2<=radius**2)
        .map(({id,kind,path,p,wait,blockedBy,outside,reason,speed,lease,grant})=>({
          id,kind,way:(path[0].dest??path[0]).w,x:p.x,z:p.z,tx:p.tx,tz:p.tz,
          speed,wait,reason,committed:lease>0,grant:grant??0,
          blockedBy:outside??(blockedBy&&('id' in blockedBy?blockedBy.id:blockedBy.key??'tram')),
          blockerTramUid:blockedBy&&!('id' in blockedBy)?blockedBy.uid:undefined}))
    },
    update({dt,clock,focus,trams=[],limit=32,range=215}:TrafficFrame){
      if(!actors||dt)advance(dt,trams,focus,clock)
      const u=Math.max(0,elapsed/step),visible:RoadUser[]=[]
      drawn=Math.min(u,1)
      for(const a of active??[]){
        const {id,kind,look,prev,p,speed,braking}=a,x=lerp(prev.x,p.x,u),z=lerp(prev.z,p.z,u)
        const d=(focus.x-x)**2+(focus.z-z)**2
        if(d>range**2)continue
        const s=shown({x,y:lerp(prev.y,p.y,u),z})
        if(!s)continue
        const yaw=Math.atan2(-lerp(prev.tx,p.tx,u),-lerp(prev.tz,p.tz,u))
        const signal=d<70**2?signalled(a):0
        if(look==='artic'){
          const bent=hitched(a,-(1-u)*speed*step)
          visible.push({id,kind:'bus',type:look,...bent,y:bent.y+s.y-lerp(prev.y,p.y,u),speed,braking,signal,d})
          continue
        }
        const visibleRow={x,y:s.y,z,yaw,speed,braking,d}
        visible.push(kind==='cycle'?{id,kind,...visibleRow,pose:'cycle'}:{id,kind,...visibleRow,signal,type:look??kind})
      }
      return visible.sort((a,b)=>a.d-b.d||a.id-b.id).slice(0,limit)
    }
  }
}
