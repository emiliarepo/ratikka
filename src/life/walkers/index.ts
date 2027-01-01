import {initialLevel} from '../../render/levels.js'
import {smallCrowd} from '../people/budget.js'
import type {Midnight} from '../../core/midnight.js'
import {createSkywatch,gather,watchingTogether,type Gathering} from '../people/skywatch.js'
import {accompany,handInHand,act,campuses,errandOf,localPlaces,RUN,type Errand} from './routines.js'
import {SIZE,type Tile} from '../../town/ground/spatial.js'
import {readBarriers} from '../../town/streets/roads/record.js'
import {readEnclosures} from '../../town/streets/fences/record.js'
import type {Upright} from '../../town/ground/solids.js'
import {ageOf} from '../people/body/look.js'
import type {Layout,Sitting,WaitingPlace} from './exchange.js'
import type {Sill} from './pose.js'
import type {StreetPerson} from '../people/index.js'

interface Planar {x:number; z:number}
interface Point extends Planar {y:number}
interface Pose extends Point {yaw:number}
/** A body on a curve is forecast in pieces. Each holds from one moment to another, in seconds from now. */
interface Body extends Pose {u:number;v:number;speed:number;half:number;width:number;from:number;until:number}
interface Car extends Pose {kind:string;speed?:number}
export type Tram=Parameters<ReturnType<typeof createExchange>['vehicle']>[1] &
  {uid?:string;player?:boolean;at?:number;stock?:Stock|SceneryStock;run?:{start?:number;number?:number;trip?:{cars?:string;length?:number}}}
type LoopPoint=readonly [x:number,z:number,seed:number,aux?:number,cross?:number|boolean,lane?:number|boolean]
/** `busy` says from 0 to 1 how many people a place draws. Older cities only know `hot`. */
interface LoopSource {points:readonly LoopPoint[];hot?:boolean;busy?:number}
// Existing pairs use two negative IDs for each unsigned 32-bit seed.
// Keep their looks and gait when a third or fourth friend joins them.
const friendId=(id:number,n:number)=>-2*id-n-(n>=2?10_000_000_000:0)
function pointer(id:number,friends:number){
  for(let n=0;n<friends;n++){
    const friend=friendId(id,n)
    if(ageOf(friend)<13)return friend
  }
  return rand(id+671)<.6?id:friendId(id,0)
}

// Roadside rails are drawn from the packed lines, independently of
// the posts and seats that walkers already step around.
type RailTile=Pick<Tile,'x'|'z'>&{barriers?:unknown;enclosures?:unknown}
type Railing=Pick<ReturnType<typeof readBarriers>[number],'points'>
const railings=new WeakMap<RailTile,Railing[]>()
const clearance=.5
export function roomToStop(tiles:ReadonlyMap<string,RailTile>|undefined,p:Point,upright?:Frame['upright']){
  const {x,y,z}=p
  // Look back half a metre too, as the last post may be behind us.
  if(upright?.({x:x-clearance,y,z},1,0).some(q=>q.ahead-q.along<2*clearance&&q.ahead+q.along>0&&Math.abs(q.across)<q.wide+clearance))return false
  if(!tiles)return true
  for(let i=Math.floor((x-clearance)/SIZE);i<=Math.floor((x+clearance)/SIZE);i++){
    for(let k=Math.floor((z-clearance)/SIZE);k<=Math.floor((z+clearance)/SIZE);k++){
      const tile=tiles.get(i+'_'+k)
      if(!tile?.barriers&&!tile?.enclosures)continue
      let lines=railings.get(tile)
      if(!lines)railings.set(tile,lines=[...readBarriers(tile.barriers),
        ...readEnclosures(tile).map(({points}):Railing=>({points:points.map(([u,v])=>[u-tile.x,v-tile.z])}))])
      for(const {points} of lines)for(let j=1;j<points.length;j++){
        const [ax,az,ay]=points[j-1],[bx,bz,by]=points[j]
        if(ay!==undefined&&by!==undefined&&(y>Math.max(ay,by)+1.4||y<Math.min(ay,by)-1.4))continue
        if(apart(x-tile.x,z-tile.z,[ax,az,bx,bz])<clearance)return false
      }
    }
  }
  return true
}
const lampPosts=new WeakMap<Tile,Tile['props']>()
function nearbyPosts(tile:Tile|undefined){
  if(!tile)return
  let posts=lampPosts.get(tile)
  if(!posts){
    posts=tile.props.filter(([kind])=>kind==='light'||kind==='bollard'||kind==='signal'||kind==='sign')
    lampPosts.set(tile,posts)
  }
  return posts
}
interface LoopActor extends Manner {local?:boolean;sniffUntil?:number;sniffSide?:number;id:number;aid?:Aid;phase:number;speed:number;lag:number;stamp:number
  /** Where they are beside the path, with what stands in the way. */
  off?:Planar
  /** What they are out for, as long as somebody can see them. */
  errand?:Errand
  gathering?:Gathering
  pointer?:number
  /** Where they walk beside the path when nobody is in the way, and when they look for that again. */
  lane?:number;settled?:number
  /** Which of its places each companion has taken, until when it stays there if it can, and how it moves. */
  places?:({at:number;until:number;look:number;fits:boolean}&Company)[]
  /** Whether a house hides them, and when that was last looked at. */
  hidden?:boolean;looked?:number}
const crossing=1,offsetLane=2
interface Loop {xy:Float64Array;flags:Uint8Array;length:number;d:Float64Array;actors:LoopActor[];local(focus:Planar):readonly LoopActor[];rush():readonly LoopActor[]}
interface Frame {
  midnight?:Midnight
  waitForBirds?:(p:Point)=>boolean
  season?:string;weather?:string
  roads?:Roads
  clock:number;focus:Point;trams?:readonly Tram[];cars?:readonly Car[]
  aside?:(p:Planar,y:number,dx:number,dz:number)=>Planar
  /** What stands on the pavement in front of somebody who walks this way. */
  upright?:(p:Point,dx:number,dz:number)=>readonly Upright[]
  walker?:Point|null;limit?:number;forward?:Planar|null;walking?:boolean
  /** Places in front of shop windows nearby. */
  windows?:readonly Spot[]
  /** More people around the eye in busy places. */
  rush?:boolean
  /** Metres from the edge of the picture, from `besideOf`. Whoever is in the picture is drawn before those beside it. */
  beside?:(p:Point)=>number
}
type Visible=StreetPerson & {d:number;rank:number;leader?:number;family?:boolean}
import {sparakoffSections} from '../../vehicles/sparakoff/spec.js'
import {isTrain} from '../../vehicles/train-type.js'
import {isWork,type Stock,type SceneryStock} from '../../vehicles/stock.js'
import {workSections,workSpecs} from '../../vehicles/workcars/spec.js'
import {farSections,vehiclesOf} from '../../vehicles/long-distance/spec.js'
import {valmetSections} from '../../vehicles/valmet/spec.js'
import {x34Sections} from '../../vehicles/x34/spec.js'
import {aidOf,paceOf,type Aid} from '../people/aid.js'
import {noseOf} from '../people/dog.js'
import {apart,taken as looksIn,type Spot} from './windows.js'
import {JUMP,UNSEEN} from './fade.js'
import {keep,meets,past,type Company} from './company.js'
import {manner,step,type Manner,type Other} from './manners.js'
import {lane,pause,reads,tempo,word} from './whims.js'
import {withCase,createExchange,createExchangeSteps,x54,valmet,x34,type Rolling,type Roads} from './exchange.js'
import {bodySections} from '../../travel/duties.js'
import {angle,clamp,mod} from '../../core/route.js'
import {complete} from '../../core/works.js'

function rand(n:number){
  n=Math.imul(n^(n>>>16),0x7feb352d)
  n=Math.imul(n^(n>>>15),0x846ca68b)
  return ((n^(n>>>16))>>>0)/4294967296
}
/** Nobody comes into the picture closer than NEAR metres, unless a house hides them, and nobody is drawn beyond FAR. */
const NEAR=88,FAR=126
/** How many people an update looks for behind houses, and for how many seconds the answer holds. */
const LOOKS=3,HOLDS=1.2
/** So many set out on their own feet that there are as many people as if nobody had company. */
const COMPANY=.7
/** Where the first and the second companion walk, metres ahead of the other and to the right: side by side, a little behind,
 * or in single file where a wall or somebody else leaves no room. Many children walk behind, and a sled is pulled. */
type Slots=readonly (readonly [ahead:number,right:number])[]
const FAMILY:Slots=[[-.055,.61],[-.91,.19],[-1.3,0]]
const RIGHT:Slots=[[-.16,.87],[-.95,.22],[-1.9,0]],LEFT:Slots=[[-.12,-.84],[-1.02,-.31],[-1.1,0]],FLOCK:Slots=[[-.97,-.29],[-1.7,.1]],SLED:Slots=[[-1.14,0]]
const BEHIND_RIGHT:Slots=[[-1.18,.63],[-2.85,0]],BEHIND_LEFT:Slots=[[-1.24,-.62],[-3.8,0]]
/** Metres from the middle of a body to a wall that it does not touch. */
const SHOULDER=.42
/** On the way a body faces at most so far from the path, in radians, and turns at most so fast. */
const SWERVE=.4,SPIN=2.4
/** Within this many metres people mind each other. */
const MINDFUL=48
const companionPath=new Set(['pavement','asphalt pavement','setts','granite','gravel','meadow','ground','garden','soil','quay','sand'])
/** A place is busy where this many lines call within so many metres. Each extra person there has this much path, or more where the city already sends many. */
const LINES=4,CALL=200,EXTRA=24
/** Metres of path for each person, where nothing draws people and in the busiest places. Older cities have one hot box. */
const QUIET=105,BUSY=54,HOT=36
const bin=(x:number,z:number)=>Math.floor(x/128)+4096*Math.floor(z/128)
const dist=(a:Planar,b:Planar)=>(a.x-b.x)**2+(a.z-b.z)**2
const facing=(dx:number,dz:number)=>Math.atan2(-dx,-dz)


// Resolve the moving body in its local frame. Both the pedestrian and the
// obstacle move during the forecast. Slab intersection catches fast vehicles
// even when neither sampled endpoint would be inside the body.
function body(p:Pose,speed:number,half:number,width:number,from=0,until=Infinity):Body{
  const u=-Math.sin(p.yaw),v=-Math.cos(p.yaw)
  // Where it would be now, had it always gone the way it goes in the middle of this piece.
  const back=speed*(until<Infinity?(from+until)/2:0)
  return {x:p.x-u*back,y:p.y,z:p.z-v*back,yaw:p.yaw,u,v,speed,half,width,from,until}
}
/** How far ahead people look before they cross, in seconds, and the piece of a curve that counts as straight. */
const AHEAD=3.7,PIECE=.75
/** Where the parts of a tram go. On a curve that is not straight ahead. */
function* sweep(at:(ahead:number)=>readonly Pose[],speed:number,forward:number,lengths:readonly number[],near:boolean){
  const parts=at(0),later=near&&speed>.5?at(speed*AHEAD):parts
  const straight=(i:number)=>Math.cos(later[i].yaw-parts[i].yaw)>.9995
  for(const [i,p] of parts.entries())if(straight(i))yield body(p,forward*speed,lengths[i]/2+.55,1.66)
  if(parts.some((_,i)=>!straight(i)))for(let from=0;from<AHEAD;from+=PIECE)
    for(const [i,p] of at(speed*(from+PIECE/2)).entries())
      if(!straight(i))yield body(p,forward*speed,lengths[i]/2+.55,1.66,from,from+PIECE)
}
function conflict(p:Point,dx:number,dz:number,bodies:readonly Body[],seconds:number,movingOnly=false){
  for(const b of bodies){
    if(Math.abs(p.y-b.y)>2.35||seconds>0&&!b.speed&&movingOnly)continue
    const until=Math.min(seconds,b.until)
    if(until<b.from)continue
    // Most are nowhere near each other in the middle of this piece.
    const x=p.x-b.x,z=p.z-b.z,mid=(b.from+until)/2,px=dx-b.u*b.speed,pz=dz-b.v*b.speed
    const far=b.half+b.width+(Math.abs(px)+Math.abs(pz))*(until-b.from)/2
    if(Math.abs(x+px*mid)>far||Math.abs(z+pz*mid)>far)continue
    const a=x*b.u+z*b.v,c=x*b.v-z*b.u
    const da=dx*b.u+dz*b.v-b.speed||1e-8,dc=dx*b.v-dz*b.u||1e-8
    const lo=(-b.half-a)/da,hi=(b.half-a)/da,l=(-b.width-c)/dc,h=(b.width-c)/dc
    if(Math.max(b.from,Math.min(lo,hi),Math.min(l,h))<=Math.min(until,Math.max(lo,hi),Math.max(l,h)))return true
  }
  return false
}
// Pass a stationary vehicle on the nearer side of its body. A crossing
// perpendicular to the vehicle leads around the bonnet or rear instead.
// Ease out over the last two metres, then follow the side until clear.
function aroundStopped(p:Planar,y:number,dx:number,dz:number,bodies:readonly Body[]){
  let at=p
  for(const b of bodies){
    if(b.speed>0||Math.abs(b.y-y)>2.35)continue
    const x=at.x-b.x,z=at.z-b.z
    if(Math.abs(x)>b.half+4||Math.abs(z)>b.half+4)continue
    const along=Math.abs(dx*b.u+dz*b.v)>.707
    const u=along?b.v:b.u,v=along?-b.u:b.v
    const side=x*u+z*v,end=Math.abs(x*v-z*u)-(along?b.half:b.width)
    const room=(along?b.width:b.half)+.1
    if(end>=2||Math.abs(side)>=room)continue
    const direction=(p.x-b.x)*dz-(p.z-b.z)*dx
    const sign=Math.sign(direction*(u*dz-v*dx))||Math.sign(side)||1
    const move=(sign*room-side)*(1-Math.max(0,end)/2)
    at={x:at.x+move*u,z:at.z+move*v}
  }
  return at
}
interface Sample {x:number;z:number;cross:number}
function sampleInto(loop:Loop,s:number,dir:number,out:Sample){
  const {xy,flags,d,length}=loop
  s=mod(s,length)
  let lo=0,hi=flags.length
  while(lo+1<hi){
    const mid=(lo+hi)>>1
    if(d[mid]<=s)lo=mid
    else hi=mid
  }
  const a=2*lo,b=2*(hi%flags.length),t=(s-d[lo])/(d[hi]-d[lo])
  const r=flags[lo]&offsetLane?dir*.42*Math.min(1,(s-d[lo])/2,(d[hi]-s)/2)/(d[hi]-d[lo]):0
  const dx=xy[b]-xy[a],dz=xy[b+1]-xy[a+1]
  out.x=xy[a]+dx*t-dz*r
  out.z=xy[a+1]+dz*t+dx*r
  out.cross=flags[lo]&crossing
  return out
}
interface WalkBatch {coords:Float64Array<ArrayBuffer>;bits:Uint8Array<ArrayBuffer>;first:number}
type PackedBatch=WalkBatch|{coords:Int16Array<ArrayBuffer>;bits:Uint8Array<ArrayBuffer>;first:number;starts:Int32Array<ArrayBuffer>}

export interface PackedWalkers {
  batches: readonly PackedBatch[]
  spanBatch: Int32Array<ArrayBuffer>
  spanStart: Int32Array<ArrayBuffer>
  spanEnd: Int32Array<ArrayBuffer>
  spanSeed: Int32Array<ArrayBuffer>
  spanHot: Uint8Array<ArrayBuffer>
  spanBusy: Float32Array<ArrayBuffer>
  cellKeys: Int32Array<ArrayBuffer>
  cellOffsets: Int32Array<ArrayBuffer>
  cellSpans: Int32Array<ArrayBuffer>
}

export function packWalkBatch(batch:WalkBatch,spans:readonly {start:number;end:number}[],end=spans.length):PackedBatch{
  const {coords,bits,first}=batch
  const buffer=new ArrayBuffer(8*(end-first)+2*coords.length)
  const starts=new Int32Array(buffer,0,2*(end-first)),steps=new Int16Array(buffer,starts.byteLength)
  for(let n=first;n<end;n++){
    const from=2*spans[n].start,to=2*spans[n].end
    for(let i=from;i<to;i++){
      const whole=Math.round(coords[i]*100)
      if(whole/100!==coords[i])return batch
      if(i<from+2){
        const at=2*(n-first)+i-from
        starts[at]=whole
        if(starts[at]!==whole)return batch
      }else{
        const step=whole-Math.round(coords[i-2]*100)
        steps[i]=step
        if(steps[i]!==step)return batch
      }
    }
  }
  return {coords:steps,bits,first,starts}
}

function corners(batch:PackedBatch,n:number,from:number,to:number){
  if(!('starts' in batch))return batch.coords.slice(from,to)
  const {coords,first,starts}=batch,at=2*(n-first),out=new Float64Array(to-from)
  let x=starts[at],z=starts[at+1]
  for(let i=0;i<out.length;i+=2){
    out[i]=(x+=coords[from+i])/100
    out[i+1]=(z+=coords[from+i+1])/100
  }
  return out
}

export function pedestrianIndex(){
  interface Span {coords:Float64Array;bits:Uint8Array;start:number;end:number;seed:number;hot?:boolean;busy?:number}
  const cells=new Map<number,Span[]>()
  const batches:WalkBatch[]=[]
  const spans:(Span&{batch:number})[]=[]
  function append(loops:readonly LoopSource[]){
    const size=loops.reduce((n,l)=>n+l.points.length,0)
    const coords=new Float64Array(size*2),bits=new Uint8Array(size)
    const batch=batches.length
    batches.push({coords,bits,first:spans.length})
    let end=0
    for(const {points,hot,busy} of loops){
      const start=end,keys=new Set<number>()
      let seed=2166136261
      for(let i=0;i<points.length;i++){
        const a=points[i],b=points[(i+1)%points.length]
        coords[2*end]=a[0];coords[2*end+1]=a[1]
        bits[end++]=(a[4]?crossing:0)|(a[5]?offsetLane:0)
        seed=Math.imul(seed^a[2],16777619)
        for(let j=0;j<=4;j++)keys.add(bin(a[0]+(b[0]-a[0])*j/4,a[1]+(b[1]-a[1])*j/4))
      }
      const span={coords,bits,start,end,seed,hot,busy,batch}
      spans.push(span)
      for(const key of keys){
        const group=cells.get(key)
        if(group)group.push(span)
        else cells.set(key,[span])
      }
    }
  }
  function pack():{packed:PackedWalkers;transfer:ArrayBuffer[]}{
    const count=spans.length,ids=new Map<Span,number>()
    const spanBatch=new Int32Array(count),spanStart=new Int32Array(count),spanEnd=new Int32Array(count)
    const spanSeed=new Int32Array(count),spanHot=new Uint8Array(count),spanBusy=new Float32Array(count)
    for(let i=0;i<count;i++){
      const s=spans[i]
      ids.set(s,i)
      spanBatch[i]=s.batch
      spanStart[i]=s.start
      spanEnd[i]=s.end
      spanSeed[i]=s.seed
      spanHot[i]=s.hot===undefined?0:s.hot?2:1
      spanBusy[i]=s.busy===undefined?NaN:s.busy
    }
    let total=0
    for(const group of cells.values())total+=group.length
    const cellKeys=new Int32Array(cells.size),cellOffsets=new Int32Array(cells.size+1),cellSpans=new Int32Array(total)
    let c=0,at=0
    // In order, so that a cell can be looked up in the lists themselves.
    for(const [key,group] of [...cells].sort((a,b)=>a[0]-b[0])){
      cellKeys[c]=key
      cellOffsets[c++]=at
      for(let i=0;i<group.length;i++)cellSpans[at++]=ids.get(group[i])!
    }
    cellOffsets[c]=at
    const packed:PackedWalkers={batches:batches.map((b,i)=>packWalkBatch(b,spans,batches[i+1]?.first)),
      spanBatch,spanStart,spanEnd,spanSeed,spanHot,spanBusy,cellKeys,cellOffsets,cellSpans}
    const transfer:ArrayBuffer[]=[spanBatch.buffer,spanStart.buffer,spanEnd.buffer,spanSeed.buffer,spanHot.buffer,
      spanBusy.buffer,cellKeys.buffer,cellOffsets.buffer,cellSpans.buffer]
    for(const b of packed.batches)transfer.push(b.coords.buffer,b.bits.buffer)
    return {packed,transfer}
  }
  // A whole city has a hundred thousand loops, so they stay in the lists they came in until somebody is near.
  let whole:PackedWalkers|undefined
  const spanOf=(i:number,{batches,spanBatch,spanHot,spanBusy,spanStart,spanEnd,spanSeed}:PackedWalkers):Span=>{
    const h=spanHot[i],b=spanBusy[i],batch=batches[spanBatch[i]],from=spanStart[i],to=spanEnd[i]
    return {coords:corners(batch,i,2*from,2*to),bits:batch.bits.subarray(from,to),start:0,end:to-from,seed:spanSeed[i],
      ...h?{hot:h===2}:{},...Number.isNaN(b)?{}:{busy:b}}
  }
  function restore(packed:PackedWalkers){whole=packed}
  /** The loops of the nine cells around one, each once, by a name that stays the same. */
  function around(key:number){
    const found=new Map<Span|number,()=>Span>()
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const cell=key+i+j*4096
      for(const span of cells.get(cell)??[])found.set(span,()=>span)
      if(!whole)continue
      const packed=whole,{cellKeys,cellOffsets,cellSpans}=packed
      let lo=0,hi=cellKeys.length
      while(lo<hi){
        const mid=(lo+hi)>>1
        if(cellKeys[mid]<cell)lo=mid+1
        else hi=mid
      }
      if(cellKeys[lo]===cell)for(let n=cellOffsets[lo];n<cellOffsets[lo+1];n++){
        const id=cellSpans[n]
        found.set(id,()=>spanOf(id,packed))
      }
    }
    return found
  }
  const empty:LoopActor[]=[]
  function activate({coords,bits,start,end,seed,hot,busy}:Span):Loop{
    const xy=coords.subarray(2*start,2*end),flags=bits.subarray(start,end)
    const d=new Float64Array(flags.length+1)
    for(let i=0;i<flags.length;i++){
      const a=2*i,b=2*((i+1)%flags.length)
      d[i+1]=d[i]+Math.hypot(xy[a]-xy[b],xy[a+1]-xy[b+1])
    }
    const length=d[d.length-1],count=Math.ceil(length/(busy===undefined&&hot?HOT:QUIET*(BUSY/QUIET)**(busy??0)))
    function people(count:number,salt:number){
      return Array.from({length:count},(_,i):LoopActor=>{
        const id=1000000+(((seed^salt)+Math.imul(i,3811))>>>0)
        const aid=aidOf(id,true)
        return {id,aid,...manner(),phase:(i+rand(id)*.6)*length/count,
          speed:(rand(id+1)*.65+1.02)*paceOf(id)*(aid==='chair'||aid==='pram'?.92:1)*(rand(id+2)<.5?-1:1),lag:0,stamp:-1}
      })
    }
    let extra:LoopActor[]|undefined,local:LoopActor[]|undefined
    let west=Infinity,east=-Infinity,north=Infinity,south=-Infinity
    for(let i=0;i<xy.length;i+=2){
      west=Math.min(west,xy[i]);east=Math.max(east,xy[i])
      north=Math.min(north,xy[i+1]);south=Math.max(south,xy[i+1])
    }
    return {xy,flags,length,d,actors:people(count,0),
      // A family or shopper roughly every fourteen metres on the busiest part of this path.
      local({x,z}){
        if(x<west-FAR||x>east+FAR||z<north-FAR||z>south+FAR)return empty
        if(!local){
          local=people(Math.ceil(length/14),0x6b44d21b)
          for(const a of local)a.local=true
        }
        return local
      },
      rush:()=>extra??=people(Math.ceil(length/EXTRA*(1-(busy??0)**2)),0x5bd1e995)}
  }
  // Missing one frame resets lag. Keep only loops in the current neighbourhood.
  let active=new Map<Span|number,Loop>(),previous=NaN
  function nearby(focus:Planar){
    const key=bin(focus.x,focus.z)
    if(key!==previous){
      const next=new Map<Span|number,Loop>()
      for(const [id,span] of around(key))next.set(id,active.get(id)??activate(span()))
      active=next
      previous=key
    }
    return active.values()
  }
  /** Segments near a point. Leaves the active neighbourhood alone. */
  function ways(x:number,z:number,reach:number){
    const found:[number,number,number,number][]=[]
    for(const span of around(bin(x,z)).values()){
      const {coords,start,end}=span()
      for(let i=start;i<end;i++){
        const a=2*i,b=2*(i+1<end?i+1:start)
        const ax=coords[a],az=coords[a+1],bx=coords[b],bz=coords[b+1]
        if(Math.max(ax,bx)>x-reach&&Math.min(ax,bx)<x+reach&&Math.max(az,bz)>z-reach&&Math.min(az,bz)<z+reach)found.push([ax,az,bx,bz])
      }
    }
    return found
  }
  return {append,nearby,ways,pack,restore}
}

export function pedestrianIndexFromPacked(packed:PackedWalkers){
  const index=pedestrianIndex()
  index.restore(packed)
  return index
}

export interface WalkerBundle {version:number;loops:readonly LoopSource[]}
export function createWalkers(bundle:WalkerBundle|ReturnType<typeof pedestrianIndex>,
  ground:Parameters<typeof createExchange>[2],routes:Parameters<typeof createExchange>[0],
  paths:{platforms:Parameters<typeof createExchange>[1]},layoutFor:(t:Tram)=>Layout=t=>t.stock==='x34'?x34:t.stock==='valmet'?valmet:x54){
  return complete(createWalkersSteps(bundle,ground,routes,paths,layoutFor))
}
export function* createWalkersSteps(bundle:WalkerBundle|ReturnType<typeof pedestrianIndex>,
  ground:Parameters<typeof createExchange>[2],routes:Parameters<typeof createExchange>[0],
  paths:{platforms:Parameters<typeof createExchange>[1]},layoutFor:(t:Tram)=>Layout=t=>t.stock==='x34'?x34:t.stock==='valmet'?valmet:x54){
  const index='nearby' in bundle?bundle:pedestrianIndex()
  if('loops' in bundle){
    if(bundle.version!==1)throw Error('Unsupported walkers bundle')
    index.append(bundle.loops)
  }
  let nearby:typeof index.nearby|undefined=index.nearby
  const calls:{line:string,x:number,z:number}[]=[]
  const entries=Object.entries(routes)
  for(let i=0;i<entries.length;i++){
    if(i>0)yield
    const [key,route]=entries[i]
    for(const stop of route.stops??[]){
      const {x,z}=route.pose(stop.s)
      // 6T is still line 6.
      calls.push({line:key.split('-')[0].replace(/(\d)[A-Z]$/,'$1'),x,z})
    }
  }
  let asked='',served=false
  /** Whether many lines call near a place. */
  function busyAt({x,z}:Planar){
    const here=Math.round(x/16)+'_'+Math.round(z/16)
    if(here!==asked){
      asked=here
      served=new Set(calls.filter(c=>dist(c,{x,z})<CALL**2).map(c=>c.line)).size>=LINES
    }
    return served
  }
  const exchange=yield* createExchangeSteps(routes,paths.platforms,ground,rand)
  let worn:string|undefined,previous=NaN,hadWalker=false,crowded=false,locals=0,frame=0
  const before={x:NaN,z:NaN},stood={x:0,z:0}
  let last=new Map<number,Visible>(),nextBuf=new Map<number,Visible>()
  // Reusable frame scratch buffers (never exposed outside update).
  const bodies:Body[]=[],rails:Body[]=[],people:Visible[]=[]
  interface Candidate {loop:Loop;a:LoopActor;s:number;sign:number;origin:Sample;rank:number}
  const chosen:Candidate[]=[],chosenPool:Candidate[]=[]
  const nearSample:Sample={x:0,z:0,cross:0},aheadSample:Sample={x:0,z:0,cross:0},behindSample:Sample={x:0,z:0,cross:0},stepSample:Sample={x:0,z:0,cross:0},originProbe:Sample={x:0,z:0,cross:0}
  // Whoever is in view stays. Nobody comes or goes while somebody can see it.
  // Test a new sight once for the group, close to the eye first. Even
  // a narrow facade blocks a view at arm's length. Further out the
  // line of sight can already be above the neighbouring roofs.
  function openSky(p:Point,target:Point){
    const dx=target.x-p.x,dz=target.z-p.z,far=Math.hypot(dx,dz)
    for(let d=.55;d<Math.min(24,far);d=d*1.45+.42){
      const t=d/far,y=p.y+1.55+(target.y-p.y-1.55)*t
      const q=ground.surface(p.x+dx*t,p.z+dz*t)
      if(q.blocked&&!q.missing&&q.kind!=='water'&&y<q.y+14)return false
    }
    return true
  }
  const skywatch=createSkywatch(openSky)
  const lookers=new Map<number,boolean>()
  const places=localPlaces(ground,index.ways)
  /** Whether a house stands between the eye and a place. Two probes in a row, so that a wall or a pillar is not one. */
  function hides(eye:Point,p:Planar){
    const far=Math.sqrt(dist(eye,p)),steps=Math.floor(far/2.4)
    let run=0
    for(let i=1;i<steps;i++){
      const t=i/steps,q=ground.surface(eye.x+(p.x-eye.x)*t,eye.z+(p.z-eye.z)*t)
      run=q.blocked&&q.kind!=='water'&&!q.missing&&eye.y-q.y<7?run+1:0
      if(run>1)return true
    }
    return false
  }
  function update({season,weather,clock,midnight,focus,waitForBirds,roads,trams=[],cars=[],walker,limit=56,forward,walking,aside,upright,windows=[],rush=false,beside}:Frame){
    function room(p:Point){
      return roomToStop(ground.tiles,p,upright)&&!ground.surface(p.x-clearance,p.z).blocked&&!ground.surface(p.x+clearance,p.z).blocked&&
        !ground.surface(p.x,p.z-clearance).blocked&&!ground.surface(p.x,p.z+clearance).blocked
    }
    const watching=skywatch.begin(midnight,clock),party=midnight?.party
    // Session clock already accounts for pause, time scale and fixed ticks.
    const delta=clock-previous,reset=!(delta>=0&&delta<=1)||season!==worn
    const dt=reset?0:delta
    if(reset){last.clear();lookers.clear();exchange.reset()}
    // After a jump everybody is simply there.
    const cut=reset||!(dist(focus,before)<JUMP**2)
    before.x=focus.x;before.z=focus.z
    frame+=reset?2:1;previous=clock;worn=season
    const hour=mod(clock/3600,24),winter=season==='winter'
    const schools=season&&(hour>=7&&hour<9||hour>=13&&hour<16)?campuses(ground,focus):[]
    const schoolRun=schools.some(p=>dist(p,focus)<132**2)
    const shopping=season&&hour>=16&&hour<19&&windows.some(p=>dist(p,focus)<56**2)
    const dogShare=hour>=6&&hour<9||hour>=17&&hour<23?.19:.075
    const density=hour>1&&hour<5?.07:hour<6?.29:hour>7&&hour<9||hour>15&&hour<18?1:
      hour>19?Math.max(.29,(winter?.72:.83)-(hour-19)*.16):winter?.72:.83
    const alone=season?COMPANY*density:density
    bodies.length=rails.length=people.length=chosen.length=0
    const player=trams.find(t=>t.player)
    const queueCar=player??trams.find(t=>t.stock==='x34'&&routes[t.key]&&
      !routes[t.key].beyond(t.s,focus.x,focus.z,100)&&dist(routes[t.key].pose(t.s),focus)<100**2)
    function onward(p:Planar){return forward?(p.x-focus.x)*forward.x+(p.z-focus.z)*forward.z:0}
    function inView(p:Planar,d:number){return d<=FAR**2&&onward(p)>=-.16*Math.sqrt(d)-8}
    /** Metres outside the picture. The height of a path is not known here, and seldom matters. */
    const off=(p:Planar)=>beside!({x:p.x,y:focus.y,z:p.z})
    /** The picture and a strip beside it, so that people are there before the eye turns to them. */
    const framed=(p:Planar,d:number,o?:number)=>beside?(o??off(p))<4+.3*Math.sqrt(d):!!forward&&onward(p)>.65*Math.sqrt(d)
    /** Whether the player would see somebody turn up or leave here, up to a metre beside the path. */
    const plain=(p:Planar,d:number,o?:number)=>d<NEAR**2&&(beside?(o??off(p))<UNSEEN:!forward||onward(p)>-1)
    /** Who is drawn first: those already in the picture, then the nearest, those ahead and those waiting at a stop. */
    function rank(id:number,p:Planar,d:number,hidden=false,o?:number){
      if(!hidden&&last.has(id)&&plain(p,d,o))return d*.02
      return (hidden?4:1)*d*(framed(p,d,o)?beside?.2:.47:1)*(id>=510000&&id<1000000?.31:1)*(last.has(id)?.42:1)
    }
    const detailed=initialLevel.deep&&!smallCrowd()
    exchange.begin(focus,density,queueCar?layoutFor(queueCar):x54,roads,weather==='rain'&&detailed,detailed&&density>.5)
    for(const car of cars){
      const large=car.kind==='bus'||car.kind==='truck'
      const cycle=car.kind==='cycle'
      bodies.push(body(car,car.speed||0,cycle?1.35:large?6.6:car.kind==='van'?3.2:2.7,cycle?.65:large?1.67:1.35))
    }
    for(const t of trams){
      const route=routes[t.key]
      if(!route)continue
      if(route.beyond(t.s,focus.x,focus.z,260))continue
      const distance=dist(route.pose(t.s),focus)
      if(distance>260**2)continue
      if(t.stock==='sparakoff'){
        rails.push(body(sparakoffSections(route,t.s)[0],t.speed||0,7.3,1.66))
        continue
      }
      if(isWork(t.stock)){
        const {lengths}=workSpecs[t.stock]
        for(const [i,part] of workSections(route,t.s,t.stock,t.flip).entries())
          rails.push(body(part,(t.flip?-1:1)*(t.speed||0),lengths[i]/2+.4,1.66))
        continue
      }
      if(t.stock==='kauko'){
        const vehicles=vehiclesOf(t.run?.trip?.cars)
        for(const [i,part] of farSections(route,t.s,t.run).entries())
          if(dist(part,focus)<130**2)rails.push(body(part,t.speed||0,vehicles[i].length/2+.4,1.66))
        continue
      }
      const layout=layoutFor(t),{lengths}=layout
      const at=(ahead:number)=>layout===x34?x34Sections(route,t.s+ahead):layout===valmet?valmetSections(route,t.s+ahead):bodySections(route,t.s+ahead,lengths,t.flip)
      const parts=at(0)
      const uid=t.uid??t.key
      rails.push(...sweep(at,t.speed||0,t.flip?-1:1,lengths,distance<90**2))
      // Fleet only animates leaves on the player and close walk-mode cars.
      // Commuter trains have people of their own, in train-wheels.ts and stations/rail/waiting.ts.
      if(isTrain(t.stock))continue
      if(t.player||walking===undefined||walking&&distance<100**2)exchange.vehicle(uid,t,parts,layout,dt,submit)
    }
    function submit(id:number,p:WaitingPlace,yaw:number,speed:number,riding=false,hand=0,grip=0,sill?:Sill,rolling?:Rolling,watch?:Point,covered?:boolean,settle?:Sitting){
      const aid=rolling?.aid??(grip?undefined:aidOf(id,false))
      const d=dist(focus,p)
      // Nobody turns up inside the eye or the player. Whoever is there already stays.
      if(!last.has(id)&&d<(riding?.24:.72))return
      if(walker&&dist(walker,p)<.77**2&&Math.abs(walker.y-p.y)<2&&(!last.has(id)||!hadWalker))return
      if(!inView(p,d))return
      const person:Visible={id,x:p.x,y:p.y,z:p.z,yaw,speed,d,pose:aid==='chair'?'sit':Math.abs(speed)>.04?'walk':'stand',
        aid,hold:rolling?.hold,climb:rolling?.climb,aboard:riding,hand,grip,sill,rank:rank(id,p,d)}
      if(watch){person.watch=watch;person.covered=covered}
      if(detailed){
        if(p.shelter&&!aid&&watch){person.shelter=p.shelter.gap;person.yaw=p.shelter.yaw}
        if(!aid&&withCase(id)){
          person.routine='suitcase'
          person.hands={right:[.31,.86,.06]}
        }
        if(speed>1.65&&id>=510000&&id<600000)person.footing={effort:1,run:clamp(speed-1.65,0,1)}
        if(settle){person.settle=settle.down;person.windowSide=settle.side;person.seat=.48}
      }
      people.push(person)
    }
    exchange.platform(submit,dt)
    /** The way and the speed of the last step, so that no foot slides over the ground. A step aside turns nobody away
     * from the path, and whoever stands turns to `rest`. */
    function moved(id:number,p:Planar,path:number,speed:number,rest?:number){
      const was=last.get(id)
      if(!was||!dt)return {yaw:was?.yaw??path,speed:was?.speed??speed}
      const x=(p.x-was.x)/dt,z=(p.z-was.z)/dt,now=Math.min(3.4,Math.hypot(x,z))
      const stands=now<=.2,goal=stands?rest??was.yaw:path+clamp(angle(path,facing(x,z)),-SWERVE,SWERVE)
      return {yaw:was.yaw+clamp(angle(was.yaw,goal)*-Math.expm1((stands?-2.6:-9)*dt),-SPIN*dt,SPIN*dt),speed:was.speed+(now-was.speed)*-Math.expm1(-14*dt)}
    }
    const stranger:Other|undefined=walker?{id:NaN,x:walker.x,y:walker.y,z:walker.z,yaw:0,speed:0}:undefined
    if(stranger&&walker&&hadWalker&&dt){
      const x=(walker.x-stood.x)/dt,z=(walker.z-stood.z)/dt
      stranger.speed=Math.min(4,Math.hypot(x,z));stranger.yaw=facing(x,z)
    }
    if(walker){stood.x=walker.x;stood.z=walker.z}
    const roams={x:-Math.sin(stranger?.yaw??0)*(stranger?.speed??0),z:-Math.cos(stranger?.yaw??0)*(stranger?.speed??0)}
    const share=rush&&busyAt(focus)?hour>=7&&hour<9||hour>=15&&hour<18?1:hour>=9&&hour<21?.6:hour>=21||hour>=6&&hour<7?.25:0:0
    // Whoever is in view when the rush ends walks on until they are out of sight.
    let extras=0,looks=LOOKS
    const consider=(loop:Loop,actors:readonly LoopActor[],extra:boolean)=>{
      for(let i=0;i<actors.length;i++){
        const a=actors[i]
        // Newcomers can wait for a moment. A quarter of them is looked at in each update.
        if(!cut&&(i+frame)%4&&a.stamp!==frame-1)continue
        const {id,speed}=a,known=last.has(id)
        if(known&&extra)extras++
        if(!known&&(!cut&&(i+frame)%4||extra&&rand(id+9)>=share||rand(id+6)>alone))continue
        if(a.stamp!==frame-1){
          a.side=a.aim=a.drift=a.held=a.lag=0;a.pace=1
          a.off=a.errand=a.gathering=a.pointer=a.places=a.lane=a.settled=undefined
        }
        const s=a.phase+speed*(clock-a.lag-dt)
        const sign=Math.sign(speed)
        sampleInto(loop,s,sign,originProbe)
        const away=dist(originProbe,focus)
        if(a.local&&!known){
          if(!schoolRun&&id%2===0)continue
          if(away>FAR**2||!framed(originProbe,away))continue
          if(!(schoolRun&&schools.some(p=>dist(p,originProbe)<105**2)||shopping&&windows.some(p=>dist(p,originProbe)<42**2)))continue
        }
        if(away>145**2)continue
        // Far enough out of view that no step or detour brings them into it. They need no ground and give way to nobody.
        if(onward(originProbe)<-.16*Math.sqrt(away)-11){a.stamp=frame;continue}
        const o=beside&&off(originProbe),seen=o===undefined||o<UNSEEN
        if(seen&&(looks>0||cut)&&!(clock-(a.looked??-Infinity)<HOLDS)){looks--;a.looked=clock;a.hidden=hides(focus,originProbe)}
        const hidden=seen&&!!a.hidden&&clock-(a.looked??-Infinity)<2*HOLDS
        if(!known&&!cut&&!hidden&&plain(originProbe,away,o))continue
        a.stamp=frame
        const slot=chosen.length
        let entry=chosenPool[slot]
        if(!entry){
          entry=chosenPool[slot]={loop,a,s,sign,origin:{x:originProbe.x,z:originProbe.z,cross:originProbe.cross},rank:0}
        }else{
          entry.loop=loop;entry.a=a;entry.s=s;entry.sign=sign
          entry.origin.x=originProbe.x;entry.origin.z=originProbe.z;entry.origin.cross=originProbe.cross
        }
        // Whoever stands behind a house leaves their place to people in sight.
        entry.rank=rank(id,entry.origin,away,hidden,o)
        chosen.push(entry)
      }
    }
    if(nearby)for(const loop of nearby(focus)){
      consider(loop,loop.actors,false)
      if(share||crowded)consider(loop,loop.rush(),true)
      if(schoolRun||shopping||locals)consider(loop,loop.local(focus),false)
    }
    crowded=extras>0
    // The ground and the furniture around each person cost the most, so only those with a chance of being drawn get them.
    let take=chosen.length
    // Nearby companions share their leader's route. Stop probing distant paths once
    // there are enough leaders to fill the existing draw budget.
    const probes=schoolRun||shopping?Math.min(limit,36):season?Math.ceil(2*COMPANY*limit):2*limit
    if(take>probes){
      chosen.sort((p,q)=>p.rank-q.rank||p.a.id-q.a.id)
      take=probes
    }
    locals=0
    for(let idx=0;idx<take;idx++){
      const {loop,a,s,sign,origin}=chosen[idx]
      const {id,speed}=a,known=last.has(id)
      // Keep returning groups together and use the remaining places for passers-by.
      if(a.local&&++locals>5&&!known)continue
      const ahead=sampleInto(loop,s+sign*.6,sign,aheadSample),behind=sampleInto(loop,s-sign*.6,sign,behindSample)
      const path=facing(ahead.x-behind.x,ahead.z-behind.z),dx=-Math.sin(path),dz=-Math.cos(path)
      const base=ground.surface(origin.x,origin.z)
      if(base.blocked||base.kind==='platform')continue
      // Stop before the swept path. Once committed, keep clearing it
      // if standing still would put this person under the approaching body.
      // A tram cannot steer clear or stop at once, so look out for it everywhere and not only on a crossing.
      const quick=a.errand?.routine==='run'?RUN:1,pace=Math.abs(speed)*quick,vx=dx*pace,vz=dz*pace,away=dist(origin,focus)
      const hazard=conflict(base,vx,vz,rails,AHEAD)||conflict(base,vx,vz,bodies,origin.cross||ahead.cross?AHEAD:1.6,true)
      const dogOwner=!a.local&&!a.aid&&rand(id+57)<dogShare&&ageOf(id)>=16
      if(dogOwner&&away<55**2&&!origin.cross&&!ahead.cross&&(!a.sniffUntil||clock>a.sniffUntil+18||reset)){
        const posts=nearbyPosts(ground.tiles?.get(base.tile)),reach=noseOf(id)
        if(posts)for(const [,x,,z] of posts){
          const offset=(z-base.z)*dx-(x-base.x)*dz
          const along=(x-base.x)*dx+(z-base.z)*dz
          if(Math.abs(offset)>.55||along<reach||along>reach+.16)continue
          a.sniffUntil=clock+2.3
          a.sniffSide=offset
          break
        }
      }
      const sniff=dogOwner&&a.sniffUntil!==undefined&&clock<a.sniffUntil&&clock+2.3>=a.sniffUntil&&!origin.cross&&!ahead.cross&&
        !conflict(base,0,0,rails,AHEAD)&&!conflict(base,0,0,bodies,AHEAD)
      if(!known&&waitForBirds?.(base))continue
      // Whoever is in the way of a tram already gets out of it, quickly.
      const caught=hazard&&(conflict(base,0,0,rails,AHEAD)||conflict(base,0,0,bodies,AHEAD))
      const halt=waitForBirds?.({x:ahead.x,y:base.y,z:ahead.z})||sniff||hazard&&!caught
      // The path without its corners, on which people cut them.
      const middle={x:(ahead.x+2*origin.x+behind.x)/4,z:(ahead.z+2*origin.z+behind.z)/4}
      const beside=(side:number)=>ground.surface(middle.x-dz*side+dx*.6,middle.z+dx*side+dz*.6)
      // Shoulders need room too, and shop fronts stand out from the wall. `tight` is for whoever has no other way.
      const open=(side:number,tight=false)=>{
        const p=beside(side),room=tight?.6*SHOULDER:SHOULDER
        return !p.blocked&&!p.missing&&Math.abs(p.y-base.y)<.11&&(p.kind===base.kind||companionPath.has(p.kind)||!!origin.cross)&&
          !beside(side-room).blocked&&!beside(side+room).blocked
      }
      // A few steps on: they slow down before a kerb, look both ways, and do not cut the corner of a wall.
      const on=sampleInto(loop,s+sign*2.4,sign,nearSample),far=Math.hypot(on.x-origin.x,on.z-origin.z)||1
      const kerb=!origin.cross&&!!on.cross,straight=((on.x-origin.x)*dx+(on.z-origin.z)*dz)/far>.97
      const still=quick>1||a.aid==='chair'||origin.cross||on.cross?0:pause(id,clock)
      // Leave space for people coming out of the doors, including the
      // companion a step behind and the one at the edge of the pavement.
      const near=away<MINDFUL**2
      const safe=(watching&&near||party&&(near||!a.errand))&&!halt&&!hazard&&!origin.cross&&!ahead.cross&&!behind.cross&&!on.cross&&
        !a.aid&&!dogOwner&&!a.errand?.routine&&companionPath.has(base.kind)&&
        !rails.some(b=>Math.abs(b.y-base.y)<2.35&&Math.hypot(base.x-b.x,base.z-b.z)<b.half+4)
      if(safe&&party){
        const group=a.gathering??={check:clock,changed:clock}
        gather(group,party,id,last.get(id)??base,path,clock,openSky)
      }else if(a.gathering&&!a.gathering.departed)a.gathering=undefined
      const group=a.gathering?.current?a.gathering:undefined
      let glance=group&&near?watchingTogether(group,clock):
        safe&&near&&watching&&!still&&!a.gathering?.departed?skywatch.watch(id,last.get(id)??base,path):undefined
      // Choose a place for everyone. If somebody is still walking
      // alongside a rail the group goes on until the last one clears it.
      if(glance){
        const prior=last.get(id)
        if((!prior?.sky||prior.speed>.01)&&!room(prior??base))glance=undefined
        for(let n=0;glance&&n<(a.errand?.friends??0);n++){
          const was=last.get(friendId(id,n))
          if(was&&(!was.sky||was.speed>.01)&&!room(was))glance=undefined
        }
      }
      const usual=glance?0:tempo(id,clock)*(kerb?.66:1)*(1-still)
      if(cut||!(clock<(a.settled??0))){
        a.settled=clock+.9+id%8*.05
        const wish=glance&&group?a.side:straight&&!origin.cross&&!on.cross?lane(id,clock)+(still?.35:0):0
        // Away from the wall, and further where somebody walks beside them.
        const mates=a.errand?.routine==='pulkka'?0:a.errand?.friends??0,near=[wish,wish/2,0,.4,-.4,.8,-.8]
        const abreast=(side:number)=>open(side)&&open(side+.87)&&(mates<2||open(side-.84))
        a.lane=(mates?near.find(abreast):undefined)??near.find(side=>open(side))??0
        if(!known)a.side=a.lane
      }
      const posts=away<MINDFUL**2?upright?.({x:middle.x-dz*a.side,y:base.y,z:middle.z+dx*a.side},dx,dz)??[]:[]
      if(away<MINDFUL**2)step(a,{id,x:middle.x-dz*a.side,y:base.y,z:middle.z+dx*a.side,dx,dz,speed:pace,room:a.aid==='pram'||a.aid==='chair'?.2:0,hurry:caught&&quick===1&&!a.aid,
        lane:a.lane,pace:usual},last.values(),stranger,posts,open,!!halt,dt)
      else{a.pace=halt?0:usual;a.side+=((a.lane??0)-a.side)*-Math.expm1(-dt)}
      a.lag+=dt*(1-a.pace*quick)
      const next=sampleInto(loop,s+speed*dt*a.pace*quick,sign,stepSample),nx=next.x-origin.x,nz=next.z-origin.z
      const p={x:middle.x+nx-dz*a.side,z:middle.z+nz+dx*a.side}
      const clear=aroundStopped(p,base.y,dx,dz,bodies)
      const round=aside?.(clear,base.y,dx,dz)??clear
      // Nobody jumps to the side. The way round a post or a bonnet takes its time.
      const off=a.off??={x:round.x-p.x,z:round.z-p.z},ox=round.x-p.x-off.x,oz=round.z-p.z-off.z
      const ease=Math.min(-Math.expm1(-12*dt),dt*.5/(Math.hypot(ox,oz)||1))
      off.x+=ox*ease;off.z+=oz*ease
      const spot={x:p.x+off.x,z:p.z+off.z}
      // Nobody out of view is drawn, so they need no ground to stand on.
      if(!inView(spot,dist(focus,spot)))continue
      // Keep to the path where a wall leaves no room beside it.
      let groundPoint=ground.surface(spot.x,spot.z)
      if(groundPoint.blocked||groundPoint.kind==='platform'||Math.abs(groundPoint.y-base.y)>.4)groundPoint=ground.surface(next.x,next.z)
      if(groundPoint.blocked||groundPoint.kind==='platform'||!known&&conflict(groundPoint,0,0,bodies,0))continue
      // Whoever cannot get clear of a tram any more is gone before it comes.
      if(conflict(groundPoint,halt?0:vx,halt?0:vz,rails,1.2))continue
      // Nobody first appears where a tram is about to pass, such as at the start of a journey.
      if(!known&&conflict(groundPoint,0,0,rails,AHEAD))continue
      // Two who stop turn to each other, and one alone turns a little out of the way.
      const towards=glance?angle(path,facing(glance.target.x-groundPoint.x,glance.target.z-groundPoint.z)):0
      const rest=glance?path+(group?.76*towards:clamp(towards*.55,-.75,.75)):
        still>.5?path-(a.errand?.friends?.8:.35*(id%3-1)):undefined
      const {yaw,speed:walked}=moved(id,groundPoint,path,pace,rest)
      // The wheels of a pram are about a metre ahead.
      let climb:number|undefined
      if(a.aid==='pram'){
        const front=ground.surface(groundPoint.x-Math.sin(yaw),groundPoint.z-Math.cos(yaw)),rise=front.y-groundPoint.y
        if(!front.blocked&&Math.abs(rise)<.3)climb=Math.atan(rise)
      }
      const count=people.length
      submit(id,groundPoint,yaw,walked,false,0,0,undefined,a.aid==='pram'||a.aid==='chair'?{aid:a.aid,climb}:undefined)
      const person=people[count]
      if(!person)continue
      person.rank=chosen[idx].rank
      if(dogOwner)for(const side of sniff?[a.sniffSide??.38]:[.38,0,-.38]){
        const x=person.x+dx*.78-dz*side,z=person.z+dz*.78+dx*side
        const foot=ground.surface(x,z)
        if(foot.blocked||foot.missing||foot.kind==='water'||foot.kind==='tracks'||foot.kind==='track'||foot.kind==='ballast'||foot.kind==='platform'||
          Math.abs(foot.y-person.y)>.24||conflict(foot,0,0,rails,1.2)||conflict(foot,0,0,bodies,0)||walker&&dist(walker,foot)<.65**2)continue
        person.dog={side,rise:foot.y-person.y,sniff}
        person.hands={right:[.29,1,-.23]}
        break
      }
      if(origin.cross||ahead.cross)person.crossing=true
      if(kerb)person.kerb=true
      if(glance)person.sky=glance
      if(still&&reads(id)&&!a.errand?.friends)person.reads=true
      if(!season)continue
      if(!a.errand){
        a.errand=errandOf(person,ground,hour,winter,windows,schools,!!a.local)
        // Bring a few more friends from the same neighbourhood. Choose
        // once on arrival so nobody materialises next to a person in view.
        if(group&&!a.errand.routine&&ageOf(id)>=17){
          const roll=rand(id+73)
          a.errand.friends=Math.max(a.errand.friends,roll<.08?4:roll<.22?3:roll<.37?2:roll<.55?1:0)
        }
        if(detailed&&!a.errand.routine&&!group&&!person.dog&&!person.aid&&
          hour>=7&&hour<21&&rand(id+824)<.095&&ageOf(id)>=26&&ageOf(id)<49)a.errand={family:true,friends:1}
        if(a.errand.routine==='run')person.speed*=RUN
      }
      const {errand}=a
      // Pick once for the whole stop, before the staggered looks begin.
      // A child points first. No other arm rises during this stop.
      if(glance&&errand.friends){
        a.pointer??=pointer(id,errand.friends)
        if(a.pointer===id)person.pointing=true
      }
      act(person,errand)
      for(let n=0;n<errand.friends;n++){
        const sled=errand.routine==='pulkka'
        const slots=errand.family?FAMILY:sled?SLED:n===0?RIGHT:errand.stage?FLOCK:n===1?LEFT:n===2?BEHIND_RIGHT:BEHIND_LEFT
        const place=(along:number,side:number)=>ground.surface(person.x+dx*along-dz*side,person.z+dz*along+dx*side)
        const fits=([along,side]:readonly [number,number],reach=0)=>{
          const foot=place(along+reach,side)
          return (!glance||room(foot))&&!foot.blocked&&!foot.missing&&Math.abs(foot.y-person.y)<=.16&&companionPath.has(foot.kind)&&!place(along+reach,side+Math.sign(side)*SHOULDER).blocked&&
            !conflict(foot,vx,vz,bodies,1.6)&&!conflict(foot,vx,vz,rails,AHEAD)&&
            // They fall in behind the other in good time before a post, or before they meet the player.
            !posts.some(q=>q.ahead-q.along<3.4&&q.ahead+q.along>along-.2&&Math.abs(q.across-side)<q.wide+.3)&&
            !(walker&&Math.abs(walker.y-foot.y)<2&&meets(foot,{x:dx*walked,z:dz*walked},walker,roams,1.05,2.6))
        }
        const taken=(a.places??=[])[n]??={at:0,until:0,look:0,fits:false,on:walked,over:0}
        const friend=friendId(id,n),fellow=people.length,was=last.get(friend)
        // The ground beside somebody changes slowly, so companions look for room a few times a second.
        if(cut||!(clock<taken.look)){
          taken.look=clock+.24
          taken.fits=fits(slots[taken.at])
          if(!taken.fits||taken.at&&clock>taken.until){
            const free=slots.findIndex(slot=>fits(slot)&&(sled||fits(slot,1.4))),at=free<0&&was?slots.length-1:free
            if(at>=0&&at!==taken.at)Object.assign(taken,{at,until:clock+3,fits:true})
          }
        }
        // Nobody keeps an exact distance, and children least of all.
        const own=friend*1.7,drift=errand.family?.045:sled?0:errand.stage?.32:.17
        // A pair keeping abreast match one another's pace, with separate
        // footfalls. Let them close the gap normally after passing a post.
        const abreast=detailed&&errand.friends===1&&!errand.routine&&taken.at===0
        const along=slots[taken.at][0]+(abreast?0:drift*Math.sin(clock*.31+own))
        const side=slots[taken.at][1]*(1+.6*drift*Math.sin(clock*.23+own*1.3))
        let foot:ReturnType<typeof place>
        if(was&&dt&&!sled){
          const direction={x:dx,z:dz},shy=upright?.(was,dx,dz)??[]
          const follow=(ahead:number,right:number)=>{
            const to=past({x:person.x+dx*ahead-dz*right,z:person.z+dz*ahead+dx*right},was,direction,shy),p=keep(taken,was,to,direction,walked,dt)
            return ground.surface(p.x,p.z)
          }
          const good=(p:typeof foot)=>!p.blocked&&!p.missing&&Math.abs(p.y-was.y)<.3
          // A pair watching the sky need not shuffle back into formation.
          // Let the companion brake where they are, if that place is clear.
          const pause=glance&&walked<.25&&taken.fits&&dist(was,person)>.62**2&&dist(was,person)<1.8**2&&
            companionPath.has(ground.surface(was.x,was.z).kind)&&
            !conflict(was,0,0,bodies,1.6)&&!conflict(was,0,0,rails,AHEAD)
          if(pause){
            const p=keep(taken,was,was,direction,0,dt)
            foot=ground.surface(p.x,p.z)
          }else if(abreast&&!shy.length&&known&&taken.fits&&walked>.35){
            const x=was.x+dx*walked*dt,z=was.z+dz*walked*dt
            const gap=Math.hypot(x-(person.x+dx*along-dz*side),z-(person.z+dz*along+dx*side))
            if(gap<.095){
              foot=ground.surface(x,z)
              taken.on=walked;taken.over=0
            }else foot=follow(along,side)
          }else foot=follow(along,side)
          // Where a wall is in the way they fall in behind the other.
          if(!good(foot)){
            Object.assign(taken,{at:slots.length-1,until:clock+3})
            foot=follow(n>=2?slots[slots.length-1][0]:-.95,0)
          }
          if(!good(foot)){
            taken.on=0
            foot={...foot,x:was.x,y:was.y,z:was.z}
          }
        }else{
          Object.assign(taken,{on:walked,over:0})
          foot=place(along,side)
          if(!was&&(!taken.fits||known&&!cut&&plain(foot,dist(focus,foot)))){
            if(sled){person.routine=undefined;person.hands=undefined}
            continue
          }
        }
        const look=glance&&group?watchingTogether(group,clock,.16+n*.14+.1*rand(friend)):
          glance&&clock>glance.from+.32+n*.18?glance:undefined
        const way=sled?{yaw:path,speed:walked}:moved(friend,foot,path,walked,look?rest:still>.5?facing(person.x-foot.x,person.z-foot.z):undefined)
        submit(friend,foot,way.yaw,way.speed)
        const companion=people[fellow]
        if(!companion)continue
        if(look){
          companion.sky=look
          if(a.pointer===friend)companion.pointing=true
        }
        companion.leader=id
        companion.aid=undefined
        companion.rank=person.rank+.01
        accompany(companion,person,errand)
        if(errand.family)companion.family=true
        if(sled)continue
        companion.mate={x:person.x,y:person.y,z:person.z}
        if(!n||!person.mate)person.mate={x:foot.x,y:foot.y,z:foot.z}
        if(!errand.stage&&!n&&!glance){
          const talk=word(id,clock)
          person.talks=Math.max(0,talk);companion.talks=Math.max(0,-talk)
        }
      }
    }
    if(season&&hour>=7&&hour<20)places(focus,site=>{
      const d=dist(site,focus)
      if(d>FAR**2||!inView(site,d)||(site.bench?season!=='summer'||weather==='rain':hour>(winter?15:11)))return
      if(!last.has(site.id)&&!cut&&plain(site,d)||conflict(site,0,0,rails,AHEAD)||conflict(site,0,0,bodies,AHEAD))return
      const count=people.length
      submit(site.id,site,site.yaw,0)
      const person=people[count]
      if(!person)return
      person.aid=undefined
      if(site.bench){person.pose='sit';person.seat=.44}
      else{
        person.routine=winter?'shovel':'sweep'
        const z=-.63+.19*Math.sin(clock*3)
        person.hands={left:[0,.8,z+.23],right:[0,1.18,z+.33]}
        person.bow=.22
      }
    })
    for(const spot of windows){
      const {id,yaw,look}=spot,d=dist(focus,spot)
      if(!inView(spot,d)){lookers.delete(id);continue}
      if(!lookers.has(id))lookers.set(id,looksIn(spot,clock))
      if(!last.has(id)&&!cut&&plain(spot,d))continue
      const count=people.length
      if(lookers.get(id))submit(id,spot,yaw,0)
      if(people.length>count)people[count].look=look
    }
    people.sort((a,b)=>a.rank-b.rank||a.id-b.id)
    const visible:Visible[]=[],next=nextBuf
    next.clear()
    for(const p of people){
      if(visible.length>=limit)break
      const leader=p.leader===undefined?undefined:next.get(p.leader)
      if(p.leader!==undefined&&!leader)continue
      // Newcomers take no place that is taken. Whoever is here already steps aside instead.
      if(!last.has(p.id)&&visible.some(q=>dist(p,q)<(p.family&&q===leader?.45:.72)**2&&Math.abs(p.y-q.y)<2))continue
      if(p.family&&leader)handInHand(leader,p)
      if(p.sill)p.passage=last.get(p.id)?.passage??{}
      visible.push(p);next.set(p.id,p)
    }
    // A child needs a place in the same frame as the adult pulling the sled.
    for(const person of visible)if(person.routine==='pulkka'&&!next.has(-2*person.id)){
      person.routine=undefined
      person.hands=undefined
    }
    hadWalker=!!walker
    nextBuf=last
    last=next
    return visible
  }
  return {update,ways:index.ways,dispose(){nearby=undefined;last.clear();nextBuf.clear();chosen.length=0;chosenPool.length=0;people.length=0;bodies.length=0;rails.length=0;exchange.reset()}}
}
