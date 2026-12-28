import {shopping as carryShopping} from '../people/errands.js'
import {activity,campuses,localPlaces} from './routines.js'
import type {Tile} from '../../town/ground/spatial.js'
import {ageOf} from '../people/body/look.js'
import type {Layout} from './exchange.js'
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
const lampPosts=new WeakMap<Tile,Tile['props']>()
function nearbyPosts(tile:Tile|undefined){
  if(!tile)return
  let posts=lampPosts.get(tile)
  if(!posts){
    posts=tile.props.filter(([kind])=>kind==='light'||kind==='bollard')
    lampPosts.set(tile,posts)
  }
  return posts
}
interface LoopActor {local?:boolean;sniffUntil?:number;sniffSide?:number;id:number;aid?:Aid;phase:number;speed:number;lag:number;stamp:number}
const crossing=1,offsetLane=2
interface Loop {xy:Float64Array;flags:Uint8Array;length:number;d:Float64Array;actors:LoopActor[];local(focus:Planar):readonly LoopActor[];rush():readonly LoopActor[]}
interface Frame {
  waitForBirds?:(p:Point)=>boolean
  season?:string;weather?:string
  roads?:Roads
  clock:number;focus:Point;trams?:readonly Tram[];cars?:readonly Car[]
  aside?:(p:Planar,y:number,dx:number,dz:number)=>Planar;walker?:Point|null;limit?:number;forward?:Planar|null;walking?:boolean
  /** Places in front of shop windows nearby. */
  windows?:readonly Spot[]
  /** At rush hour, more people around the eye in busy places and fewer far away. */
  rush?:boolean
  /** Metres from the edge of the picture, from `besideOf`. Whoever is in the picture is drawn before those beside it. */
  beside?:(p:Point)=>number
}
type Visible=StreetPerson & {d:number;rank:number;leader?:number}
import {sparakoffSections} from '../../vehicles/sparakoff/spec.js'
import {isTrain} from '../../vehicles/train-type.js'
import {isWork,type Stock,type SceneryStock} from '../../vehicles/stock.js'
import {workSections,workSpecs} from '../../vehicles/workcars/spec.js'
import {farSections,vehiclesOf} from '../../vehicles/long-distance/spec.js'
import {valmetSections} from '../../vehicles/valmet/spec.js'
import {x34Sections} from '../../vehicles/x34/spec.js'
import {aidOf,paceOf,type Aid} from '../people/aid.js'
import {taken,type Spot} from './windows.js'
import {UNSEEN} from './fade.js'
import {createExchange,createExchangeSteps,x54,valmet,x34,type Rolling,type Roads} from './exchange.js'
import {bodySections} from '../../travel/duties.js'
import {mod} from '../../core/route.js'
import {complete} from '../../core/works.js'

function rand(n:number){
  n=Math.imul(n^(n>>>16),0x7feb352d)
  n=Math.imul(n^(n>>>15),0x846ca68b)
  return ((n^(n>>>16))>>>0)/4294967296
}
/** At rush hour nobody first appears closer than this in view, and everybody within it is there. */
const NEAR=62,FAR=126
const companionPath=new Set(['pavement','asphalt pavement','setts','granite','gravel','meadow','ground','garden','soil','quay','sand'])
/** A place is busy where this many lines call within so many metres. Each extra person there has this much path, or more where the city already sends many. */
const LINES=4,CALL=200,EXTRA=24
/** Metres of path for each person, where nothing draws people and in the busiest places. Older cities have one hot box. */
const QUIET=105,BUSY=54,HOT=36
/** How far away a person can first be seen at rush hour. Most only near, a few all the way. */
const reach=(id:number)=>NEAR+(FAR-NEAR)*rand(id+9)**2.5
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
export interface PackedWalkers {
  batches: readonly {coords: Float64Array<ArrayBuffer>; bits: Uint8Array<ArrayBuffer>}[]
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

/** The corners in whole centimetres, as steps from one to the next. That takes a quarter of the memory. */
class Short {
  private readonly starts:Int32Array
  private readonly steps:readonly (Int16Array|undefined)[]
  private readonly wide:readonly (Float64Array|undefined)[]
  constructor(private readonly packed:Pick<PackedWalkers,'spanBatch'|'spanStart'|'spanEnd'>,batches:PackedWalkers['batches']){
    const {spanBatch,spanStart,spanEnd}=packed,steps:(Int16Array|undefined)[]=batches.map(({coords})=>new Int16Array(coords.length))
    this.starts=new Int32Array(spanBatch.length*2)
    for(let n=0;n<spanBatch.length;n++){
      const batch=spanBatch[n],{coords}=batches[batch],out=steps[batch]
      if(out)for(let i=2*spanStart[n];i<2*spanEnd[n];i++){
        const whole=Math.round(coords[i]*100),k=i-2*spanStart[n]
        if(k<2)this.starts[2*n+k]=whole
        out[i]=k<2?0:whole-Math.round(coords[i-2]*100)
        // What does not come out the same stays as it was.
        if(whole/100!==coords[i]||(k<2?this.starts[2*n+k]!==whole:out[i]!==whole-Math.round(coords[i-2]*100))){
          steps[batch]=undefined
          break
        }
      }
    }
    this.steps=steps
    this.wide=batches.map(({coords},n)=>steps[n]?undefined:coords)
  }
  read(n:number){
    const {spanBatch,spanStart,spanEnd}=this.packed,from=2*spanStart[n],to=2*spanEnd[n]
    const steps=this.steps[spanBatch[n]],out=new Float64Array(to-from)
    if(!steps){
      out.set(this.wide[spanBatch[n]]!.subarray(from,to))
      return out
    }
    let x=this.starts[2*n],z=this.starts[2*n+1]
    for(let i=0;i<out.length;i+=2){
      out[i]=(x+=steps[from+i])/100
      out[i+1]=(z+=steps[from+i+1])/100
    }
    return out
  }
}

export function pedestrianIndex(){
  interface Span {coords:Float64Array;bits:Uint8Array;start:number;end:number;seed:number;hot?:boolean;busy?:number}
  const cells=new Map<number,Span[]>()
  const batches:{coords:Float64Array<ArrayBuffer>;bits:Uint8Array<ArrayBuffer>}[]=[]
  const spans:(Span&{batch:number})[]=[]
  function append(loops:readonly LoopSource[]){
    const size=loops.reduce((n,l)=>n+l.points.length,0)
    const coords=new Float64Array(size*2),bits=new Uint8Array(size)
    const batch=batches.length
    batches.push({coords,bits})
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
    const packed:PackedWalkers={batches,spanBatch,spanStart,spanEnd,spanSeed,spanHot,spanBusy,cellKeys,cellOffsets,cellSpans}
    const transfer:ArrayBuffer[]=[spanBatch.buffer,spanStart.buffer,spanEnd.buffer,spanSeed.buffer,spanHot.buffer,
      spanBusy.buffer,cellKeys.buffer,cellOffsets.buffer,cellSpans.buffer]
    for(const b of batches)transfer.push(b.coords.buffer,b.bits.buffer)
    return {packed,transfer}
  }
  // A whole city has a hundred thousand loops, so they stay in the lists they came in until somebody is near.
  let whole:Omit<PackedWalkers,'batches'>&{short:Short;bits:readonly Uint8Array[]}|undefined
  const spanOf=(i:number,{short,bits,spanBatch,spanHot,spanBusy,spanStart,spanEnd,spanSeed}:NonNullable<typeof whole>):Span=>{
    const h=spanHot[i],b=spanBusy[i]
    return {coords:short.read(i),bits:bits[spanBatch[i]].subarray(spanStart[i],spanEnd[i]),start:0,end:spanEnd[i]-spanStart[i],seed:spanSeed[i],
      ...h?{hot:h===2}:{},...Number.isNaN(b)?{}:{busy:b}}
  }
  function restore({batches,...rest}:PackedWalkers){whole={...rest,short:new Short(rest,batches),bits:batches.map(b=>b.bits)}}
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
        return {id,aid,phase:(i+rand(id)*.6)*length/count,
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
        if(x<west-52||x>east+52||z<north-52||z>south+52)return empty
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
  let previous=NaN,hadWalker=false,crowded=false,frame=0
  let left=new Set<number>(),outBuf=new Set<number>()
  let last=new Map<number,Visible>(),nextBuf=new Map<number,Visible>()
  // Reusable frame scratch buffers (never exposed outside update).
  const bodies:Body[]=[],rails:Body[]=[],people:Visible[]=[]
  const occupied=new Map<number,Visible[]>(),bucketPool:Visible[][]=[]
  interface Candidate {loop:Loop;a:LoopActor;s:number;sign:number;origin:Sample;rank:number}
  const chosen:Candidate[]=[],chosenPool:Candidate[]=[]
  const aheadSample:Sample={x:0,z:0,cross:0},behindSample:Sample={x:0,z:0,cross:0},stepSample:Sample={x:0,z:0,cross:0},originProbe:Sample={x:0,z:0,cross:0}
  // Whoever is in view stays. Nobody comes or goes while somebody can see it.
  const lookers=new Map<number,boolean>()
  const places=localPlaces(ground,index.ways)
  function update({season,weather,clock,focus,waitForBirds,roads,trams=[],cars=[],walker,limit=56,forward,walking,aside,windows=[],rush=false,beside}:Frame){
    // Session clock already accounts for pause, time scale and fixed ticks.
    const delta=clock-previous,reset=!(delta>=0&&delta<=1)
    const dt=reset?0:delta
    if(reset){frame++;last.clear();left.clear();lookers.clear();exchange.reset()}
    frame++;previous=clock
    const hour=mod(clock/3600,24),winter=season==='winter'
    const schools=season&&(hour>=7&&hour<9||hour>=13&&hour<16)?campuses(ground,focus):[]
    const schoolRun=schools.some(p=>dist(p,focus)<132**2)
    const shopping=season&&hour>=16&&hour<19&&windows.some(p=>dist(p,focus)<56**2)
    const dogShare=hour>=6&&hour<9||hour>=17&&hour<23?.19:.075
    const density=hour>1&&hour<5?.07:hour<6?.29:hour>7&&hour<9||hour>15&&hour<18?1:
      hour>19?Math.max(.29,(winter?.72:.83)-(hour-19)*.16):winter?.72:.83
    bodies.length=rails.length=people.length=chosen.length=0
    const player=trams.find(t=>t.player)
    const queueCar=player??trams.find(t=>t.stock==='x34'&&routes[t.key]&&
      !routes[t.key].beyond(t.s,focus.x,focus.z,100)&&dist(routes[t.key].pose(t.s),focus)<100**2)
    function onward(p:Planar){return forward?(p.x-focus.x)*forward.x+(p.z-focus.z)*forward.z:0}
    function inView(p:Planar,d:number){return d<=126**2&&onward(p)>=-.16*Math.sqrt(d)-8}
    /** Metres outside the picture. The height of a path is not known here, and seldom matters. */
    const off=(p:Planar)=>beside!({x:p.x,y:focus.y,z:p.z})
    /** The picture and a strip beside it, so that people are there before the eye turns to them. */
    const framed=(p:Planar,d:number)=>beside?off(p)<4+.3*Math.sqrt(d):!!forward&&onward(p)>.65*Math.sqrt(d)
    /** Who is drawn first: the nearest, those ahead, those waiting at a stop and those already in view. */
    function rank(id:number,p:Planar,d:number){
      const known=last.has(id)
      // People come in from the sides or from far away, rather than appear in the middle of the picture.
      const first=!beside?.47:!known&&!reset&&d<100**2&&off(p)<UNSEEN?1:.2
      return d*(framed(p,d)?first:1)*(id>=510000&&id<1000000?.31:1)*(known?.42:1)
    }
    exchange.begin(focus,density,queueCar?layoutFor(queueCar):x54,roads)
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
    function submit(id:number,p:Point,yaw:number,speed:number,riding=false,hand=0,grip=0,sill?:Sill,rolling?:Rolling){
      const aid=rolling?.aid??(grip?undefined:aidOf(id,false))
      const d=dist(focus,p)
      if(d<(riding?.24:.72))return
      // An avatar can run right through a crowd. Suppress spawning inside
      // the player, but never blink an existing person out on contact.
      if(walker&&dist(walker,p)<.77**2&&Math.abs(walker.y-p.y)<2&&(!last.has(id)||!hadWalker))return
      if(!inView(p,d))return
      people.push({id,x:p.x,y:p.y,z:p.z,yaw,speed,d,pose:aid==='chair'?'sit':Math.abs(speed)>.04?'walk':'stand',aid,hold:rolling?.hold,climb:rolling?.climb,
        aboard:riding,hand,grip,sill,rank:rank(id,p,d)})
    }
    exchange.platform(submit,dt)
    // Reserve last frame's space while taking short steps. A following
    // walker can pause behind a slower one without losing their identity.
    for(const group of occupied.values()){group.length=0;bucketPool.push(group)}
    occupied.clear()
    const bucket=(p:Planar)=>Math.floor(p.x/2)+16384*Math.floor(p.z/2)
    for(const p of last.values()){
      const key=bucket(p)
      let group=occupied.get(key)
      if(!group){
        group=bucketPool.pop()??[]
        occupied.set(key,group)
      }
      group.push(p)
    }
    function following(id:number,p:Point,dx:number,dz:number,gap:number){
      const k=bucket(p)
      for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
        const group=occupied.get(k+i+j*16384)
        if(group)for(const q of group){
          if(id===q.id||dist(q,p)>gap**2||Math.abs(q.y-p.y)>2)continue
          if((q.x-p.x)*dx+(q.z-p.z)*dz>0&&dx*Math.sin(q.yaw)+dz*Math.cos(q.yaw)<-.6)return true
        }
      }
      return false
    }
    const busy=rush&&density===1&&busyAt(focus),thick=busy||crowded
    // Whoever is in view when the rush ends walks on until they are out of sight.
    let extras=0
    const out=outBuf
    out.clear()
    /** Whoever finds no room in the picture does not turn up close by later. Beside the picture nobody would see it. */
    const turnAway=(id:number,p:Planar)=>{if(!beside||framed(p,dist(focus,p)))out.add(id)}
    const opening=busy&&!crowded&&!reset
    const consider=(loop:Loop,actors:readonly LoopActor[],extra:boolean)=>{
      for(let i=0;i<actors.length;i++){
        const a=actors[i],{id,speed}=a,known=last.has(id)
        if(known&&extra)extras++
        if(!known&&(extra&&!busy||rand(id+6)>density))continue
        if(a.stamp!==frame-1)a.lag=0
        const s=a.phase+speed*(clock-a.lag-dt)
        const sign=Math.sign(speed)
        sampleInto(loop,s,sign,originProbe)
        const away=dist(originProbe,focus)
        if(a.local&&!known){
          if(!schoolRun&&id%2===0)continue
          if(away>36**2||!framed(originProbe,away))continue
          if(!(schoolRun&&schools.some(p=>dist(p,originProbe)<105**2)||shopping&&windows.some(p=>dist(p,originProbe)<42**2)))continue
        }
        if(away>145**2||busy&&extra&&!known&&away>reach(id)**2)continue
        // Who rides into a busy place meets the crowd ahead. It does not appear around them.
        if(opening&&extra&&!known&&away<NEAR**2)left.add(id)
        a.stamp=frame
        // Far enough out of view that no step or detour brings them into it. They need no ground and give way to nobody.
        if(onward(originProbe)<-.16*Math.sqrt(away)-11)continue
        const slot=chosen.length
        let entry=chosenPool[slot]
        if(!entry){
          entry=chosenPool[slot]={loop,a,s,sign,origin:{x:originProbe.x,z:originProbe.z,cross:originProbe.cross},rank:0}
        }else{
          entry.loop=loop;entry.a=a;entry.s=s;entry.sign=sign
          entry.origin.x=originProbe.x;entry.origin.z=originProbe.z;entry.origin.cross=originProbe.cross
        }
        entry.rank=rank(id,entry.origin,away)
        chosen.push(entry)
      }
    }
    if(nearby)for(const loop of nearby(focus)){
      consider(loop,loop.actors,false)
      if(thick)consider(loop,loop.rush(),true)
      if(schoolRun||shopping)consider(loop,loop.local(focus),false)
    }
    // The ground and the furniture around each person cost the most, so only those with a chance of being drawn get them.
    let take=chosen.length
    // Nearby companions share their leader's route. Stop probing distant paths once
    // there are enough leaders to fill the existing draw budget.
    const probes=schoolRun||shopping?Math.min(limit,36):2*limit
    if(take>probes){
      chosen.sort((p,q)=>p.rank-q.rank||p.a.id-q.a.id)
      for(let i=probes;i<take;i++)turnAway(chosen[i].a.id,chosen[i].origin)
      take=probes
    }
    let locals=0
    for(let idx=0;idx<take;idx++){
      const {loop,a,s,sign,origin}=chosen[idx]
      // Keep returning groups together and use the remaining places for passers-by.
      if(a.local&&++locals>7&&!last.has(a.id))continue
      const {id,speed}=a
      const ahead=sampleInto(loop,s+sign*.82,sign,aheadSample),behind=sampleInto(loop,s-sign*.42,sign,behindSample)
      const yaw=facing(ahead.x-behind.x,ahead.z-behind.z)
      const dx=-Math.sin(yaw),dz=-Math.cos(yaw)
      const base=ground.surface(origin.x,origin.z)
      if(base.blocked||base.kind==='platform')continue
      // Stop before the swept path. Once committed, keep clearing it
      // if standing still would put this person under the approaching body.
      // A tram cannot steer clear or stop at once, so look out for it everywhere and not only on a crossing.
      const pace=Math.abs(speed),vx=dx*pace,vz=dz*pace
      const hazard=conflict(base,vx,vz,rails,AHEAD)||conflict(base,vx,vz,bodies,origin.cross||ahead.cross?AHEAD:1.6,true)
      const dogOwner=!a.local&&!a.aid&&rand(id+57)<dogShare&&dist(base,focus)<55**2&&ageOf(id)>=16
      if(dogOwner&&!origin.cross&&!ahead.cross&&(!a.sniffUntil||clock>a.sniffUntil+18||reset)){
        const posts=nearbyPosts(ground.tiles?.get(base.tile))
        if(posts)for(const [,x,,z] of posts){
          const offset=(z-base.z)*dx-(x-base.x)*dz
          const along=(x-base.x)*dx+(z-base.z)*dz
          const reach=id%4===0?1.27:id%4===1?1.48:1.67
          if(Math.abs(offset)>.55||along<reach||along>reach+.16)continue
          a.sniffUntil=clock+2.3
          a.sniffSide=offset
          break
        }
      }
      const sniff=dogOwner&&a.sniffUntil!==undefined&&clock<a.sniffUntil&&clock+2.3>=a.sniffUntil&&!origin.cross&&!ahead.cross&&
        !conflict(base,0,0,rails,AHEAD)&&!conflict(base,0,0,bodies,AHEAD)
      const flock=waitForBirds?.({x:ahead.x,y:base.y,z:ahead.z})
      if(waitForBirds?.(base)&&!last.has(id))continue
      const halt=flock||sniff||following(id,base,dx,dz,a.aid==='pram'?1.9:a.aid==='chair'?1.4:1.05)||hazard&&!conflict(base,0,0,rails,AHEAD)&&!conflict(base,0,0,bodies,AHEAD)||
        walker&&Math.abs(walker.y-base.y)<2&&dist(walker,ahead)<1.05**2
      if(halt)a.lag+=dt
      const p=halt?origin:sampleInto(loop,s+speed*dt,sign,stepSample)
      const clear=aroundStopped(p,base.y,dx,dz,bodies)
      const round=aside?.(clear,base.y,dx,dz)??clear
      // Nobody out of view is drawn, so they need no ground to stand on.
      if(!inView(p,dist(focus,p))&&(round===p||!inView(round,dist(focus,round))))continue
      // Reuse `base` when the walker stayed at `origin` with no lateral detour.
      let groundPoint=round===origin?base:ground.surface(round.x,round.z)
      // Keep to the path where a wall leaves no room beside it.
      if(round!==p&&(groundPoint.blocked||groundPoint.kind==='platform'||Math.abs(groundPoint.y-base.y)>.4))
        groundPoint=p===origin?base:ground.surface(p.x,p.z)
      if(groundPoint.blocked||groundPoint.kind==='platform'||conflict(groundPoint,0,0,bodies,0))continue
      // Whoever cannot get clear of a tram any more is gone before it comes.
      if(conflict(groundPoint,halt?0:vx,halt?0:vz,rails,1.2))continue
      // Nobody first appears where a tram is about to pass, such as at the start of a journey.
      if(!last.has(id)&&conflict(groundPoint,0,0,rails,AHEAD))continue
      // The wheels of a pram are about a metre ahead.
      let climb:number|undefined
      if(a.aid==='pram'){
        const front=ground.surface(p.x-Math.sin(yaw),p.z-Math.cos(yaw)),rise=front.y-groundPoint.y
        if(!front.blocked&&Math.abs(rise)<.3)climb=Math.atan(rise)
      }
      const count=people.length
      submit(id,groundPoint,yaw,halt?0:Math.abs(speed),false,0,0,undefined,a.aid==='pram'||a.aid==='chair'?{aid:a.aid,climb}:undefined)
      if(people.length>count&&dogOwner){
        const person=people[count]
        for(const side of sniff?[a.sniffSide??.38]:[.38,0,-.38]){
          const x=person.x+dx*.78-dz*side,z=person.z+dz*.78+dx*side
          const foot=ground.surface(x,z)
          if(foot.blocked||foot.missing||foot.kind==='water'||foot.kind==='tracks'||foot.kind==='track'||foot.kind==='ballast'||foot.kind==='platform'||
            Math.abs(foot.y-person.y)>.24||conflict(foot,0,0,rails,1.2)||conflict(foot,0,0,bodies,0)||walker&&dist(walker,foot)<.65**2)continue
          person.dog={side,rise:foot.y-person.y,sniff}
          person.hands={right:[.29,1,-.23]}
          break
        }
      }
      if(people.length>count&&(origin.cross||ahead.cross))people[count].crossing=true
      if(season&&people.length>count&&people[count].d<58**2){
        const person=people[count]
        activity(person,ground,hour,winter,windows,schools,a,a.local)
        const sled=person.routine==='pulkka'
        const group=person.routine==='school'&&person.stage==='child'
        const training=(person.routine==='run'||person.routine==='poles')&&(id%3!==0||hour>=16&&hour<19)
        const errands=person.routine==='shopping'&&id%2===0
        if(group||sled||training||errands){
          const friends=group?1+((id>>>5)&1):1
          for(let n=0;n<friends;n++){
            const along=sled?-1.14:n?-.97:-.16,side=sled?0:n?-.29:.87
            const x=person.x+dx*along-dz*side,z=person.z+dz*along+dx*side
            const foot=ground.surface(x,z)
            if(foot.blocked||foot.missing||Math.abs(foot.y-person.y)>.16||!companionPath.has(foot.kind)||
              conflict(foot,vx,vz,bodies,1.6)||conflict(foot,vx,vz,rails,AHEAD)||walker&&dist(walker,foot)<1.15**2){
              if(sled){person.routine=undefined;person.hands=undefined}
              continue
            }
            const friend=-2*id-n
            const before=people.length
            submit(friend,foot,yaw,person.speed,false)
            const companion=people[before]
            if(!companion)continue
            companion.leader=id
            if(!training&&!errands)companion.stage='child'
            companion.aid=undefined
            companion.rank=person.rank+.01
            if(errands){
              carryShopping(companion)
            }else if(training){
              companion.routine=person.routine
              companion.dress={kind:'kit',top:id%2?0xf96823:0x3886d5,bottom:0x1b2c47}
              companion.footing=person.footing
              companion.hands=person.hands
              if(person.routine==='run')companion.speed*=1.65
            }else if(sled){
              companion.pose='sit'
              companion.seat=.15
              companion.look=[.12,.15]
            }else{
              companion.routine='school'
              companion.look=[n?-.2:.3,0]
            }
          }
        }
        if(person.routine==='run'&&person.speed){
          a.lag-=dt*.65
          person.speed*=1.65
        }
      }
    }
    if(season&&hour>=7&&hour<20)places(focus,site=>{
      if(dist(site,focus)>58**2||!inView(site,dist(site,focus))||(site.bench?season!=='summer'||weather==='rain':hour>(winter?15:11)))return
      if(conflict(site,0,0,rails,AHEAD)||conflict(site,0,0,bodies,AHEAD))return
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
      const {id,yaw,look}=spot
      if(!inView(spot,dist(focus,spot))){lookers.delete(id);continue}
      if(!lookers.has(id))lookers.set(id,taken(spot,clock))
      const count=people.length
      if(lookers.get(id))submit(id,spot,yaw,0)
      if(people.length>count)people[count].look=look
    }
    people.sort((a,b)=>a.rank-b.rank||a.id-b.id)
    const visible:Visible[]=[],next=nextBuf
    next.clear()
    for(const p of people){
      if(p.leader!==undefined&&!next.has(p.leader))continue
      // Whoever found no room far away does not turn up close by either.
      if(thick&&(visible.length>=limit||left.has(p.id)&&p.d<NEAR**2)){turnAway(p.id,p);continue}
      if(visible.length>=limit)break
      // In a crowd two people brush past each other. Neither blinks out for it.
      if(!(thick&&last.has(p.id))&&visible.some(q=>dist(p,q)<.72**2&&Math.abs(p.y-q.y)<2)){out.add(p.id);continue}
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
    outBuf=left
    left=out
    // After the rush, whoever found no room still does not turn up close by.
    crowded=busy||extras>0||crowded&&out.size>0
    return visible
  }
  return {update,ways:index.ways,dispose(){nearby=undefined;last.clear();nextBuf.clear();left.clear();outBuf.clear();occupied.clear();bucketPool.length=0;chosen.length=0;chosenPool.length=0;people.length=0;bodies.length=0;rails.length=0;exchange.reset()}}
}
