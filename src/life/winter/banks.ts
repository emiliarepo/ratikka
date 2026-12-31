import * as T from 'three'
import type {Node} from 'three/webgpu'
import {Fn,attribute,cameraPosition,cameraViewMatrix,cos,dot,float,length,min,mix,normalGeometry,normalLocal,normalViewGeometry,
  normalWorldGeometry,normalize,positionGeometry,positionLocal,positionView,sin,select,smoothstep,texture,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import {LitMaterial} from '../../render/gpu/lit.js'
import {SNOW} from '../../render/materials.js'
import {thawed} from '../../render/winter-day.js'
import {initialLevel} from '../../render/levels.js'
import {addLamplight} from '../../render/lamplight.js'
import {pair,steady} from '../../render/gpu/nodes.js'
import {CLEAN,ROOT,SKIRT,crustMaterial,heaped as broken,type Winter} from './crust.js'
import {CUT_OFF,KERB,crestAt,ledge,ledgeMaterial,simpler,upon} from './ledge.js'
import {cleared,laidBy} from '../../render/winter-day.js'
import {localSurface,SIZE,type Tile} from '../../town/ground/spatial.js'
import type {Removed} from '../../town/flora/blades.js'
import {DECK,streetsOf,type Street} from '../../town/streets/roads/record.js'
import {Points,type Lines} from '../../core/route.js'
import {packed,type Sealed} from '../../core/cells.js'
import {drift} from '../../core/random.js'
import {waysOf} from '../../town/yards/approach.js'

type Uniforms=Record<string,T.IUniform<unknown>>
/** What lies over the ground at a point within a step of height y: a stop platform, a ramp or a deck. Without a height, any of them. */
export type Raised=(x:number,z:number,y:number)=>{y:number;id?:number|string;kind?:string;blocked?:boolean}|null|undefined
/** A door in a wall and the way out of it. People clear the snow before it. */
export interface Doorway {x:number;z:number;nx:number;nz:number}
/** A point on the crest of a bank: `yaw` faces away from the plough, `next` is where the ridge runs on. */
export interface Heap {x:number;y:number;z:number;yaw:number;wide:number;high:number;next?:Heap;
  /** On a lawn, where no wheel throws grit. */
  clean?:boolean}

const CELL=24
/** Over how many heaps a bank on High runs out. */
const RUN=4
/** The longest step along a ridge. */
const STEP=2.7
const road=new Set([7,22,25]),soft=new Set([0,1,2,3,14,15]),paved=new Set([6,10,11,12,19,23])
const ways=Array.from({length:8},(_,i)=>[Math.cos(i*Math.PI/4),Math.sin(i*Math.PI/4)] as const)
const TRAM=2.45,TRAIN=2.95

const squareOf=(i:number,k:number)=>i+65536*k
interface Span {points:Points;first:number;end:number;keep:number}
type Rails=Pick<Spans,'get'>
/** The spans of each square. They rest as four numbers each, since a city has many thousands. */
class Spans {
  private readonly lines:Points[]=[]
  private readonly growing=new Map<number,number[]>()
  private squares?:Sealed
  add(key:number,{points,first,end,keep}:Span){
    let line=this.lines.lastIndexOf(points)
    if(line<0)line=this.lines.push(points)-1
    const row=this.growing.get(key)
    if(row)row.push(line,first,end,keep)
    else this.growing.set(key,[line,first,end,keep])
  }
  /** Variants and duties of a line run over the same survey. One span speaks for all of them. */
  has(key:number,{points,first,end,keep}:Span){
    const row=this.growing.get(key)
    if(row)for(let i=0;i<row.length;i+=4)
      if(row[i+3]===keep&&row[i+2]-row[i+1]===end-first&&points.shares(first,end-first+1,this.lines[row[i]],row[i+1]))return true
    return false
  }
  seal(){
    this.squares=packed(this.growing)
    this.growing.clear()
    return this
  }
  get(i:number,k:number):readonly Span[]|undefined{
    const row=this.squares?.get(squareOf(i,k)),spans:Span[]=[]
    if(!row)return
    for(let i=0;i<row.length;i+=4)spans.push({points:this.lines[row[i]],first:row[i+1],end:row[i+2],keep:row[i+3]})
    return spans
  }
}

/** Index consecutive segments by the square of their starting point. Snow
 * and street furniture share the route survey instead of copying both ends. */
export function railMap(routes:Lines):Rails{
  const map=new Spans
  for(const {points:survey,vehicle} of Object.values(routes)){
    const points=Points.of(survey),keep=vehicle==='sm5'?TRAIN:TRAM
    for(let first=0;first+1<points.length;){
      const x=Math.floor(points.x(first)/CELL),z=Math.floor(points.z(first)/CELL)
      let end=first+1
      while(end+1<points.length&&Math.floor(points.x(end)/CELL)===x&&Math.floor(points.z(end)/CELL)===z)end++
      const key=squareOf(x,z),span={points,first,end,keep}
      if(!map.has(key,span))map.add(key,span)
      first=end
    }
  }
  return map.seal()
}

/** Things by the square they lie in, to find what is close by. */
class Squares<V>{
  private rows=new Map<number,V[]>()
  constructor(private size:number){}
  private key(i:number,k:number){return (i+32768)*65536+k+32768}
  at(x:number,z:number){return this.rows.get(this.key(Math.floor(x/this.size),Math.floor(z/this.size)))}
  add(value:V,x:number,z:number,u=x,w=z){
    for(let i=Math.floor(x/this.size);i<=Math.floor(u/this.size);i++)for(let k=Math.floor(z/this.size);k<=Math.floor(w/this.size);k++){
      const key=this.key(i,k),row=this.rows.get(key)
      if(row)row.push(value)
      else this.rows.set(key,[value])
    }
  }
  /** All in the square of this point and in those around it. */
  *around(x:number,z:number){
    const i=Math.floor(x/this.size),k=Math.floor(z/this.size)
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)yield* this.rows.get(this.key(i+a,k+b))??[]
  }
}

interface Rail {x:number;y:number;z:number;dx:number;dy:number;dz:number;keep:number}
/** The rails on a tile and just outside it. Lines that share a track count once. */
function railsOf(tile:Tile,rails:Rails){
  const i0=Math.floor(tile.x/CELL),k0=Math.floor(tile.z/CELL),found:Rail[]=[],from=new Squares<Rail>(.5)
  for(let i=i0-1;i<=i0+SIZE/CELL;i++)for(let k=k0-1;k<=k0+SIZE/CELL;k++){
    const row=rails.get(i,k)??[]
    for(const {points,first,end,keep} of row)for(let s=first;s<end;s++){
      const [x,y,z]=points.at(s),next=points.at(s+1),rail={x,y,z,dx:next[0]-x,dy:next[1]-y,dz:next[2]-z,keep}
      if(from.at(x,z)?.some(o=>o.x===x&&o.y===y&&o.z===z&&o.dx===rail.dx&&o.dy===rail.dy&&o.dz===rail.dz&&o.keep===rail.keep))continue
      from.add(rail,x,z)
      found.push(rail)
    }
  }
  return found
}

/**
 * Lay the banks a plough leaves on one tile. They follow the kerb and both
 * sides of the rails, and stay off crossings, platforms, paths and the rails.
 * `spans` are the streets on decks that no tile holds.
 * It pauses often, so that a frame can stop in the middle of a tile.
 */
export function* ploughTile(tile:Tile,rails:Rails,raised?:Raised,removed:ReturnType<Removed>=()=>false,spans:readonly Street[]=[],doors:readonly Doorway[]=[]):Generator<undefined,Heap[]>{
  const laid:Heap[]=[],near=railsOf(tile,rails),beside=new Squares<Rail>(8)
  // The widest heap keeps less than this from a rail.
  const x0=tile.x-4,z0=tile.z-4,x1=tile.x+SIZE+4,z1=tile.z+SIZE+4
  for(const r of near)beside.add(r,Math.max(x0,Math.min(r.x,r.x+r.dx)-3.5),Math.max(z0,Math.min(r.z,r.z+r.dz)-3.5),
    Math.min(x1,Math.max(r.x,r.x+r.dx)+3.5),Math.min(z1,Math.max(r.z,r.z+r.dz)+3.5))
  yield
  const zebras=tile.props.filter(p=>p[0]==='zebra'),entries=new Squares<Doorway>(8)
  if(cleared)for(const door of doors)entries.add(door,door.x,door.z)
  // Thousands of these run per tile, so read the ground alone and skip its height.
  const inside=(v:number)=>Math.floor(Math.min(SIZE,Math.max(0,v))*tile.factor)+1
  const id=(x:number,z:number)=>tile.ground[inside(z-tile.z)*tile.dim+inside(x-tile.x)]
  function clear(x:number,z:number,wide:number,y:number){
    for(const p of zebras)if(Math.hypot(Number(p[1])-x,Number(p[3])-z)<Number(p[5])*.5+2.4)return false
    for(const r of beside.at(x,z)??[]){
      if(Math.abs(r.y-y)>3)continue
      const l2=r.dx*r.dx+r.dz*r.dz||1,keep=r.keep+wide-.5
      const t=Math.min(1,Math.max(0,((x-r.x)*r.dx+(z-r.z)*r.dz)/l2))
      if((r.x+t*r.dx-x)**2+(r.z+t*r.dz-z)**2<keep*keep)return false
    }
    // A platform edge stays swept.
    return !ways.some(([u,v])=>id(x+u*1.1,z+v*1.1)===16)
  }
  // Stop platforms are slabs over the ground, so snow below one would poke through. None falls below a bridge.
  const covered=(x:number,z:number,wide:number,y:number)=>!!raised&&((raised(x,z,NaN)?.y??y)>y||[[0,0],[wide,0],[-wide,0],[0,wide],[0,-wide]].some(([u,v])=>
    raised(x+u,z+v,localSurface(tile,x+u,z+v).y)))
  /** The way from a door to the road. */
  function entry(x:number,z:number,wide:number){
    for(const d of entries.around(x,z)){
      const out=(x-d.x)*d.nx+(z-d.z)*d.nz
      if(out>-.5&&out<7.5&&Math.abs((x-d.x)*d.nz-(z-d.z)*d.nx)<.6+.4*wide)return true
    }
    return false
  }
  /** Where the blade lifts before a crossing it drops what it has pushed so far. */
  function dropped(x:number,z:number){
    let load=0
    for(const p of zebras){
      const past=Math.hypot(Number(p[1])-x,Number(p[3])-z)-Number(p[5])*.5-2.4
      if(past<3.2&&drift(Number(p[1])*.7+(x>Number(p[1])?5:0),Number(p[3])*.7+(z>Number(p[3])?9:0))>.42)load=Math.max(load,1-past/3.2)
    }
    return load
  }
  /** Where another street begins, the blade turns away and leaves the most: 1 right at the corner of `u`, `v`, the way out of the road. */
  function corner(x:number,z:number,u:number,v:number){
    for(const d of [3,5,7,9])for(const side of [-1,1])if([2.5,4.5].every(out=>road.has(id(x+u*out-v*d*side,z+v*out+u*d*side))))return 1-(d-3)/8
    return 0
  }
  function add(x:number,z:number,yaw:number,high:number,wide:number,street?:{x:number;z:number},room=Infinity,clean=false){
    if(cleared&&street){
      if(entry(x,z,wide))return
      const load=dropped(x,z)
      high*=1+.9*load
      wide=Math.min(wide*(1+.25*load),room)
    }
    const at=localSurface(tile,x,z)
    // Where a wall meets the street there is no ground to push the snow onto.
    if(street&&Math.abs(at.y-localSurface(tile,street.x,street.z).y)>.6)return
    if(!at.blocked&&clear(x,z,wide,at.y)&&!covered(x,z,wide,at.y)&&!removed(x,at.y,z))laid.push({x,y:at.y,z,yaw,wide,high,clean})
  }
  for(let a=.5;a<SIZE;a++){yield;for(let b=.5;b<SIZE;b++){
    const x=tile.x+a,z=tile.z+b
    if(!road.has(id(x,z)))continue
    let u=0,v=0,out=0
    for(const [c,s] of ways)if(!road.has(id(x+c*1.2,z+s*1.2))){u+=c;v+=s;out++}
    const l=Math.hypot(u,v)
    if(!out||out>5||l<.8)continue
    u/=l;v/=l
    let d=0
    while(d<1.6&&road.has(id(x+u*d,z+v*d)))d+=.12
    // Skip a thin kerb to see what lies behind it.
    const behind=id(x+u*(d+.55),z+v*(d+.55)),kind=soft.has(behind)?1:paved.has(behind)?0:-1
    if(kind<0||d>=1.6)continue
    const seed=drift(x*.7+7,z*.7),amount=drift(x*.055,z*.055+40)
    // Verges take the whole load. On a pavement only some stretches are heaped.
    if(!kind&&amount<(cleared?.08:.42))continue
    // Ploughs have no room to push the snow away from a narrow pavement, so it stands there closer and steeper.
    const narrow=cleared&&!kind&&!paved.has(id(x+u*(d+2.7),z+v*(d+2.7)))
    // On a traffic island the banks of both kerbs share the room, or one would come out below the other.
    let depth=0
    if(cleared)while(depth<3&&!road.has(id(x+u*(d+depth+.3),z+v*(d+depth+.3))))depth+=.3
    const heaped=cleared?1+.6*corner(x,z,u,v)*(.5+amount):1
    const high=cleared?heaped*(kind?.36+.3*amount+.12*seed:.26+.2*amount+.08*seed):kind?.26+.3*amount+.18*seed:.14+.26*amount*seed
    const wide=cleared?(kind?.66+.24*seed:(narrow?.4:.62)+.16*seed):kind?.5+.34*seed:.32+.16*seed,set=d+(cleared?-KERB*wide:kind?.5:.3)
    add(x+u*set,z+v*set,Math.atan2(u,v),high,wide,{x,z},depth<3?Math.max(.24,depth/3.2):Infinity)
  }}
  for(const [n,r] of near.entries()){
    if(n%16===0)yield
    const l=Math.hypot(r.dx,r.dz)
    if(l<.05||l>60)continue
    for(let t=.6;t<l;t+=1.25)for(const side of [-1,1]){
      const u=r.dx/l,v=r.dz/l,seed=drift((r.x+u*t)*.7,(r.z+v*t+side*9)*.7),wide=.42+.22*seed
      const out=r.keep+wide-.46,x=r.x+u*t-v*out*side,z=r.z+v*t+u*out*side
      if(x<tile.x||z<tile.z||x>=tile.x+SIZE||z>=tile.z+SIZE)continue
      const at=localSurface(tile,x,z)
      if(!soft.has(at.id)&&at.id!==20&&at.id!==9||Math.abs(at.y-r.y-r.dy*t/l)>.6)continue
      add(x,z,Math.atan2(-r.dz*side,r.dx*side),.15+.22*drift(x*.09,z*.09)+.08*seed,wide,undefined,Infinity,soft.has(at.id))
    }
  }
  const decks=[...streetsOf(tile.streets).filter(({flags})=>flags&DECK).map(street=>({street,east:tile.x,south:tile.z})),...spans.map(street=>({street,east:0,south:0}))]
  if(raised)for(const {street,east,south} of decks)for(let s=.6;s<street.length;s+=1.25){
    yield
    const p=street.at(s)
    for(const [side,edge] of [[-1,p.left],[1,p.right]]){
      const nx=side*p.nx,nz=side*p.nz,x=east+p.x+nx*edge,z=south+p.z+nz*edge,seed=drift(x*.7+7,z*.7),amount=drift(x*.055,z*.055+40)
      if(p.y===undefined||amount<.42||x<tile.x||z<tile.z||x>=tile.x+SIZE||z>=tile.z+SIZE)continue
      const y=p.y,at=(d:number)=>{
        const level=raised(x+nx*d,z+nz*d,y)
        return level&&!level.blocked&&Math.abs(level.y-y)<.4?level:null
      }
      const walk=at(.55),wide=.32+.16*seed
      if(walk&&walk.kind!=='walk'&&!(typeof walk.id==='number'&&paved.has(walk.id)))continue
      // Where nobody walks behind the kerb, the snow stays against the railing.
      const set=walk&&at(1.2)?.3:-1.9*wide,lie=at(set),X=x+nx*set,Z=z+nz*set
      if(lie&&clear(X,Z,wide,lie.y)&&!removed(X,lie.y,Z))laid.push({x:X,y:lie.y,z:Z,yaw:Math.atan2(nx,nz),wide,high:.14+.26*amount*seed})
    }
  }
  // Two street squares can find the same piece of kerb. Only one that stays
  // can push another out, or a run of close points would leave a hole.
  const same=(h:Heap,o:Heap)=>Math.cos(h.yaw-o.yaw)>.3&&Math.abs(h.y-o.y)<2
  const rank=(h:Heap)=>drift(h.x*97,h.z*97)
  yield
  const ranked=laid.map(h=>({h,rank:rank(h)})).sort((a,b)=>b.rank-a.rank),crest:Heap[]=[],close=new Squares<Heap>(STEP)
  for(const [n,{h}] of ranked.entries()){
    if(n%32===0)yield
    let free=true
    for(const o of close.around(h.x,h.z))if((o.x-h.x)**2+(o.z-h.z)**2<.49&&same(h,o)){free=false;break}
    if(!free)continue
    crest.push(h)
    close.add(h,h.x,h.z)
  }
  const behind=new Map<Heap,Heap>()
  // Every heap the ridge could run on to, nearest first.
  const onward=new Map<Heap,Heap[]>(),after=new Set<Heap>()
  for(const [n,h] of crest.entries()){
    if(n%16===0)yield
    const c=Math.cos(h.yaw),s=Math.sin(h.yaw),found:{o:Heap;cost:number}[]=[]
    for(const o of close.around(h.x,h.z)){
      const dx=o.x-h.x,dz=o.z-h.z
      if(Math.abs(dx)>STEP||Math.abs(dz)>STEP||!same(h,o))continue
      const along=dx*c-dz*s,across=Math.abs(dx*s+dz*c),long=Math.hypot(dx,dz)
      if(along<.3||long>STEP||across>along||Math.abs(o.y-h.y)>.6*long)continue
      // Between two good places the line may cut a little into a curve or the jagged edge of a kerb.
      const x=h.x+dx/2,z=h.z+dz/2
      if(long>1.8&&road.has(id(x,z))||!clear(x,z,Math.min(h.wide,o.wide)-.15,h.y))continue
      found.push({o,cost:along+2*across})
    }
    onward.set(h,found.sort((a,b)=>a.cost-b.cost).map(({o})=>o))
  }
  yield
  for(const h of crest){
    const ways=onward.get(h)??[]
    for(const o of ways)after.add(o)
    // A corner can hold a heap that leads nowhere.
    h.next=ways.find(o=>onward.get(o)?.length)??ways[0]
    if(h.next)behind.set(h.next,h)
  }
  // The ridge follows its neighbours and runs out into the ground at its ends.
  const heaps:Heap[]=[],set=new Map<Heap,Heap>(),tall=stature()
  const atEdge=(h:Heap)=>Math.min(h.x-tile.x,h.z-tile.z,tile.x+SIZE-h.x,tile.z+SIZE-h.z)<1.3
  /** Whether somebody cut the bank open there, for a door, a stop or a crossing. Elsewhere it runs out in a low tongue. */
  const sheer=(h:Heap)=>[...entries.around(h.x,h.z)].some(d=>{
    const out=(h.x-d.x)*d.nx+(h.z-d.z)*d.nz
    return out>-.5&&out<8&&Math.abs((h.x-d.x)*d.nz-(h.z-d.z)*d.nx)<2.6
  })||dropped(h.x,h.z)>.2||!!raised&&ways.some(([u,v])=>raised(h.x+u*1.8,h.z+v*1.8,h.y))
  /** From 0 at the end of a run to 1 a few heaps into it. */
  function taper(h:Heap){
    let least=RUN
    for(const step of [(o:Heap)=>o.next,(o:Heap)=>behind.get(o)]){
      let n=0,o:Heap|undefined=h,last=h
      while(n<least&&(o=step(last))){last=o;n++}
      if(cleared&&!o&&sheer(last))continue
      // On a cleared street the next tile carries the bank on.
      if(n<least&&!(cleared&&o===undefined&&atEdge(last)))least=n
    }
    const t=least/RUN
    return t*t*(3-2*t)
  }
  function settle(h:Heap):Heap{
    const known=set.get(h)
    if(known)return known
    const a=behind.get(h)??h,b=h.next??h,dx=b.x-a.x,dz=b.z-a.z
    // The next tile carries on from its edge.
    const edge=atEdge(h)
    const end=!edge&&!(onward.get(h)?.length&&after.has(h))
    // The blade sheds a load every few metres. Sink the lightest
    // stretches into the ground, keeping the links across the gaps.
    // High draws them long and low, and lets them run out softly.
    const long=!cleared&&!initialLevel.compact,often=long?.12:.39,thin=(long||cleared)&&!edge?taper(h):1,open=cleared&&end&&sheer(h)
    const [least,most]=cleared?[.02,.62]:[.21,.57],uneven=long?.35*drift(h.x*.55+3,h.z*.55+5)-.175:0,load=Math.min(1,Math.max(0,(drift(h.x*often+11,h.z*often-7)+uneven-least)/most))
    const out:Heap={...h,next:undefined,yaw:dx||dz?Math.atan2(-dz,dx):h.yaw,...cleared?
      // The ledge of a cleared street runs on in one piece, now higher and now lower.
      {high:open?CUT_OFF:end?0:Math.min(TALLEST,h.wide*.9,h.high*(.55+.85*load)*tall)*(.12+.88*thin),wide:h.wide*(open?.95:end?.74:.86+.22*load)}:
      long?{y:h.y-Math.max(0,.27-load)*tall,high:end?0:h.high*(.35+.85*load)*tall*thin,wide:h.wide*(end?.6:.6+(.12+.32*load)*thin)}:
      {y:h.y-Math.max(0,.27-load)*tall,high:end?0:h.high*(.46+1.15*load)*tall,wide:h.wide*(end?.74:.72+.28*load)}}
    set.set(h,out)
    return out
  }
  yield
  const within=(h:Heap)=>h.x>=tile.x&&h.x<tile.x+SIZE&&h.z>=tile.z&&h.z<tile.z+SIZE
  for(const h of crest)if(within(h)&&(h.next||behind.has(h))){
    const from=settle(h)
    if(h.next)from.next=settle(h.next)
    heaps.push(from)
  }
  return heaps
}
/** Metres. What is higher the city carts away, and what is steeper falls down. */
const TALLEST=.62
/** What somebody has shovelled aside on the way to a door: a low ridge on both sides, higher here and lower there. */
export function shovelled(tile:Tile):Heap[]{
  const out:Heap[]=[]
  for(const [x,z,dx,dz,length] of waysOf(tile))for(const side of [-1,1]){
    const n=Math.max(2,Math.round((length-1)/1.1)),off=1.02
    let before:Heap|undefined
    for(let i=0;i<=n;i++){
      const d=.8+(length-1)*i/n,X=x+dx*d-dz*off*side,Z=z+dz*d+dx*off*side,at=localSurface(tile,X,Z),load=drift(X*.6,Z*.6)
      if(at.blocked||!soft.has(Number(at.id))){
        if(before)before.high=0
        before=undefined
        continue
      }
      const heap:Heap={x:X,y:at.y,z:Z,yaw:Math.atan2(-dz*side,dx*side),wide:.34+.14*load,high:before&&i<n?.17+.26*load:0,clean:true}
      if(before)before.next=heap
      out.push(before=heap)
    }
  }
  return out
}
/** The banks of a tile, all at once. */
export function layBanks(tile:Tile,rails:Rails,raised?:Raised,removed?:ReturnType<Removed>,spans?:readonly Street[],doors?:readonly Doorway[]){
  const work=ploughTile(tile,rails,raised,removed,spans,doors)
  for(;;){
    const {done,value}=work.next()
    if(done)return value
  }
}

// Reuse the renderer's three arrays for the occasional footstep on a ploughed bank.
const profiles=new WeakMap<object,{from:Float32Array;to:Float32Array;form:Float32Array}>()
export function bankSurface(tile:object,x:number,y:number,z:number){
  const bed=profiles.get(tile)
  if(!bed)return y
  let top=y
  const {from,to,form}=bed,shape=contour(),[root,skirt]=initialLevel.compact?[.12,.1]:[ROOT,SKIRT]
  for(let i=0;i<from.length;i+=4){
    const u=x-from[i],v=z-from[i+2]
    if(Math.abs(u)>5||Math.abs(v)>5||Math.abs(y-from[i+1])>1)continue
    const a=to[i]-from[i],b=to[i+2]-from[i+2],t=(a*u+b*v)/(a*a+b*b||1)
    if(t<0||t>1)continue
    const angle=form[i],end=form[i+1],width=form[i+2]*(1-t)+form[i+3]*t
    const across=((u-t*a)*(Math.sin(angle)*(1-t)+Math.sin(end)*t)+(v-t*b)*(Math.cos(angle)*(1-t)+Math.cos(end)*t))/width
    if(across<shape[0][0]||across>shape[shape.length-1][0])continue
    for(let n=1;n<shape.length;n++){
      const [right,rise]=shape[n]
      if(across>right)continue
      const [left,low]=shape[n-1],h=low+(rise-low)*(across-left)/(right-left)
      const start=from[i+3],end=to[i+3]
      const crest=cleared?crestAt(start,end,t):start*(1-t)+end*t+(!start||!end?(start+end)*t*(1-t):0)
      top=Math.max(top,from[i+1]*(1-t)+to[i+1]*t+(cleared?upon(crest,across)-.02:(crest+root)*h-root-skirt*(1-h)**2))
      break
    }
  }
  return top
}

/** One step of the ridge: x runs along it, y is the height and z the way across, plough side first. */
function ridge(steps:number,profile:readonly (readonly [number,number])[]){
  const position:number[]=[],normal:number[]=[],index:number[]=[],m=profile.length
  for(let i=0;i<=steps;i++)for(const [j,[z,y]] of profile.entries()){
    const [a,b]=profile[Math.max(0,j-1)],[c,d]=profile[Math.min(m-1,j+1)]
    position.push(i/steps,y,z);normal.push(0,c-a,b-d)
    const p=i*m+j
    if(i<steps&&j+1<m)index.push(p,p+1,p+m,p+1,p+m+1,p+m)
  }
  return {position:new Float32Array(position),normal:new Float32Array(normal),index}
}
// Steep where the blade cut it, slumped on the far side.
const nearby:readonly (readonly [number,number])[]=[[-1,0],[-.84,.8],[-.62,1],[.1,1],[.42,.86],[.8,.36],[1.3,.3],[1.9,0]]
const plain:readonly (readonly [number,number])[]=[[-1,0],[-.72,.92],[.12,1],[1,.36],[1.9,0]]
// From afar a bank is a low roof. The others settle into this shape before it takes over.
const TOP=-.5,PEAK=.9
const far:readonly (readonly [number,number])[]=[[-1,0],[TOP,PEAK],[1.9,0]]
/** Metres from the eye where a bank begins to lose its clods, and where only the far shape is left. */
const NEAR={simple:[34,62],full:cleared?[62,96]:[46,72]} as const
/** On cleared streets shoe prints and clods are corners too, this close to the eye. */
const CLOSE=26
/** The corners of a bank close by, and how high it stands. Phones have too few corners for broken crust and keep a taller, plain heap. */
const contour=()=>initialLevel.compact?nearby:cleared?ledge:broken,stature=()=>initialLevel.compact?1:cleared?.62:.55

type V2=Node<'vec2'>
type V3=Node<'vec3'>
type Reach=ReturnType<typeof pair>
/** The snow used by the banks and the roof edges. */
export function snowMaterial(shared:Uniforms,heaped:boolean,reach:Reach=pair(...NEAR.full)){
  const one=float(1),grains=texture(shared.grains.value as T.Texture)
  const sample=(uv:V2)=>(grains.sample(uv) as unknown as Node<'vec4'>).xyz
  const at=varyingProperty('vec3','snowAt'),rise=varyingProperty('float','snowRise')
  // On phones the snow takes the light of the street lamps as the ground beside it does.
  const material=new LitMaterial(light=>addLamplight(light,at,vec3(0,1,0)))
  Object.assign(material,{loose:heaped})
  material.side=heaped?T.FrontSide:T.DoubleSide
  material.positionNode=heaped?Fn(()=>{
    const from=attribute<'vec4'>('ridgeFrom','vec4'),to=attribute<'vec4'>('ridgeTo','vec4'),form=attribute<'vec4'>('ridgeForm','vec4')
    const clods=(p:V2,size:number)=>(grains.sample(p.div(256*size)).level(float(0)) as unknown as Node<'vec4'>).xyz.sub(.5)
    const side=mix(vec2(sin(form.x),cos(form.x)),vec2(sin(form.y),cos(form.y)),positionGeometry.x).toVar()
    const t=positionGeometry.x,wide=mix(form.z,form.w,t).toVar(),crest=mix(from,to,t).toVar()
    // At a free end the plough leaves a rounded cap. Its slope is
    // horizontal at the join and steeper where it runs into the ground.
    const cap=select(from.w.equal(0).or(to.w.equal(0)),from.w.add(to.w).mul(t).mul(one.sub(t)),0)
    const high=crest.w.add(cap).add(.12).toVar()
    const away=smoothstep(reach.x,reach.y,length(crest.xz.sub(cameraPosition.xz))).toVar()
    const across=positionGeometry.z,front=across.add(1).div(TOP+1),back=across.sub(TOP).div(1.9-TOP)
    const p=vec3(positionGeometry.x,mix(positionGeometry.y,min(front,float(1).sub(back)).mul(PEAK),away),across).toVar()
    const roof=select(across.lessThan(TOP),mix(vec3(0,TOP+1,-PEAK),vec3(0,2.9,0),front),mix(vec3(0,2.9,0),vec3(0,1.9-TOP,PEAK),back))
    const n=mix(normalGeometry,roof,away).toVar()
    normalLocal.assign(normalize(vec3(side.x.mul(n.z).mul(high),n.y.mul(wide),side.y.mul(n.z).mul(high))))
    // Noise comes from the place, so neighbouring steps meet without a seam.
    const place=crest.xyz.add(vec3(side.x,0,side.y).mul(p.z).mul(wide)).toVar()
    // Lumps break off with a flat face and a step beside it.
    const loose=clods(place.xz,.39),slab=mix(loose,smoothstep(-.09,.09,loose).sub(.5),.7).toVar()
    const crust=min(1,crest.w.mul(4)).mul(one.sub(away)).toVar()
    // The blade shaves one face smooth. The other tumbles into
    // clods, some of them lying apart from the bank at the foot.
    const rough=crust.mul(smoothstep(-.63,1.27,p.z)).toVar()
    const height=p.y.mul(high).mul(rough.mul(slab.x).mul(1.76).add(1)).sub(.12).toVar()
    place.y.addAssign(height.sub(one.sub(p.y).mul(one.sub(p.y)).mul(.1)))
    place.xz.addAssign(side.mul(rough).mul(slab.y).mul(.25))
    at.assign(place)
    // Carry the wash line along the blade, fading it out over the back.
    rise.assign(height.add(smoothstep(-.76,.21,p.z).mul(.32)).add(slab.z.mul(.055)))
    return place
  })():Fn(()=>{
    const lifted=attribute<'float'>('rise','float')
    at.assign(positionLocal)
    rise.assign(lifted)
    if(cleared){
      // The wind takes the edge of a roof that it meets and builds a cornice on the other. The foot and the end on the roof stay where they are.
      const lee=dot(normalGeometry.xz.div(normalGeometry.xz.length().max(.001)),laidBy).toVar(),edge=select(lifted.greaterThan(.9),float(1),select(lifted.equal(.5),float(.8),float(0)))
      const uneven=(grains.sample(positionLocal.xz.mul(1.3/256)).level(float(0)) as unknown as Node<'vec4'>).x.mul(.9).add(.55)
      const out=laidBy.mul(lee.max(0)).mul(edge).mul(uneven).mul(.13)
      at.addAssign(vec3(out.x,edge.mul(select(lee.lessThan(0),lee.mul(.09),lee.mul(.05))),out.y))
    }
    return cleared?at:positionLocal
  })()
  // Unfold the steep faces, or the grain would run down them in streaks.
  const spread=at.xz.add(normalWorldGeometry.xz.mul(rise.mul(-1.4).add(.65)))
  material.colorNode=Fn(()=>{
    const coarse=sample(spread.mul(2.3/256*8)).x.toVar(),fine=sample(spread.mul(19/256*4)).y
    const tone=vec3(...SNOW).mul(coarse.mul(.36).add(.75).add(fine.mul(.16))).toVar()
    if(!heaped)return tone
    // The wheels throw grit and slush against the foot of a bank, and the plough turns some of it into the crest. In March the sand of the winter comes out all over.
    const spatter=coarse.mul(.22).add(fine.mul(.085)).sub(.153),old=sample(at.xz.mul(.37/256*8)).z.toVar()
    const dirt=smoothstep(.06,thawed.mul(.6).add(.4),rise.add(spatter)).oneMinus().mul(.86).max(smoothstep(.56,.8,old.add(coarse.sub(.5).mul(.35))).mul(.42))
    return mix(tone,vec3(.215,.19,.162).mul(coarse.mul(.7).add(.62)),dirt)
  })()
  if(heaped)material.normalNode=Fn(()=>{
    const crumb=sample(spread.mul(46/256)).add(sample(spread.mul(15/256))).sub(1) as V3
    return normalize(normalize(normalViewGeometry)
      .add(cameraViewMatrix.mul(vec4(crumb,0)).xyz.mul(.8).div(length(positionView).mul(.12).add(1))))
  })()
  return steady(material)
}

/** Banks stand on all ground that is loaded this close to the eye. A kerb is a pixel or two wide there on a phone. */
const REACH=260
/** Metres that a bank can stand above the ground, and seconds in which it comes up. */
const DEPTH=1.2,RISE=.8

type Snow=T.Mesh<T.InstancedBufferGeometry>
/** A part of a tile: its corner, and its banks from right beside them to afar. */
interface Part {x:number;z:number;forms:readonly Snow[]}
/** Parts along the side of a tile. Finer ones keep the most corners to the few metres that show them. */
const PARTS=cleared?6:2
/** The banks of one tile: still being laid while there is work left. `whole` is all of them from afar. */
interface Bed {tile:Tile;/** How many ways to doors were known when their snow was laid. Only on a bed of such ways. */ways?:number;work:Generator<undefined,Heap[]>|null;count:number;up:number;whole:Snow|null;parts:Part[]}

/** Ploughed snow around the eye. A tile is one draw, or one for each quarter close by, laid a little per frame and long before it matters. */
export function createBanks(shared:Winter,routes:Lines,raised?:Raised,removed?:Removed,spans?:(tile:Tile)=>readonly Street[],doors?:(tile:Tile)=>readonly Doorway[]|undefined){
  const group=new T.Group(),beds=new Map<string,Bed>(),reach=pair()
  group.name='Lumivallit'
  const [full,light,low,...finest]=[cleared?ridge(6,simpler):ridge(initialLevel.compact?5:8,contour()),ridge(2,plain),ridge(1,far),...cleared?[ridge(18,ledge)]:[]].map(({position,normal,index})=>({position:new T.BufferAttribute(position,3),normal:new T.BufferAttribute(normal,3),index:new T.BufferAttribute(new Uint16Array(index),1)}))
  /** How far away each form of a part gives way to the next. */
  const limits=()=>[...cleared?[CLOSE]:[],reach.value.y]
  let rails:Rails|undefined,material:T.Material|undefined,plainly:boolean|undefined,last=0
  const distance=({x,z}:{x:number;z:number},eye:{x:number;z:number},size=SIZE)=>
    Math.hypot(Math.max(0,Math.abs(x+size/2-eye.x)-size/2),Math.max(0,Math.abs(z+size/2-eye.z)-size/2))
  /** Give the laid heaps a shape. */
  function shape(bed:Bed,heaps:readonly Heap[]){
    const {x,z}=bed.tile,size=SIZE/PARTS,parts=Array.from({length:PARTS**2},(_,n)=>({x:x+n%PARTS*size,z:z+Math.floor(n/PARTS)*size,steps:[] as (readonly [Heap,Heap])[]}))
    const along=(d:number)=>Math.min(PARTS-1,Math.max(0,Math.floor(d/size)))
    for(const from of heaps){
      const {next}=from
      if(next&&(from.high>0||next.high>0))parts[along(from.x-x)+PARTS*along(from.z-z)].steps.push([from,next])
    }
    const steps=parts.flatMap(part=>part.steps)
    bed.count=steps.length
    if(!steps.length)return
    const from=new Float32Array(steps.length*4),to=new Float32Array(steps.length*4),form=new Float32Array(steps.length*4)
    for(const [n,[a,b]] of steps.entries()){
      from.set([a.x,a.y,a.z,a.high],n*4)
      to.set([b.x,b.y,b.z,b.high],n*4)
      form.set([a.yaw+(a.clean&&!initialLevel.compact&&!cleared?CLEAN:0),b.yaw,a.wide,b.wide],n*4)
    }
    if(!bed.ways)profiles.set(bed.tile,{from,to,form})
    /** Some of the banks, drawn as they look from nearby or from afar. */
    function make(ridges:readonly (typeof low)[],first:number,count:number,x:number,z:number,size:number){
      let lowest=Infinity,highest=-Infinity
      for(const [a,b] of steps.slice(first,first+count)){
        lowest=Math.min(lowest,a.y,b.y);highest=Math.max(highest,a.y+a.high,b.y+b.high)
      }
      const rows=Object.entries({ridgeFrom:from,ridgeTo:to,ridgeForm:form}).map(([name,row])=>[name,new T.InstancedBufferAttribute(row.subarray(4*first,4*(first+count)),4)] as const)
      const sphere=new T.Sphere(new T.Vector3(x+size/2,(lowest+highest)/2,z+size/2),size*.71+(highest-lowest)/2+STEP+DEPTH)
      return ridges.map(ridge=>{
        const g=new T.InstancedBufferGeometry()
        g.setAttribute('position',ridge.position)
        g.setAttribute('normal',ridge.normal)
        g.setIndex(ridge.index)
        for(const [name,row] of rows)g.setAttribute(name,row)
        g.instanceCount=count
        g.boundingSphere=sphere
        const mesh=new T.Mesh(g,material??=initialLevel.compact?snowMaterial(shared,true,reach):(cleared?ledgeMaterial:crustMaterial)(shared,reach,far))
        mesh.receiveShadow=true
        mesh.matrixAutoUpdate=false
        group.add(mesh)
        return mesh
      })
    }
    [bed.whole]=make([low],0,steps.length,x,z,SIZE)
    let first=0
    for(const {x,z,steps:{length}} of parts)if(length){
      bed.parts.push({x,z,forms:make(cleared?[...finest,full,low]:[plainly?light:full,low],first,length,x,z,size)})
      first+=length
    }
  }
  const drawn=({whole,parts}:Bed)=>[...whole?[whole]:[],...parts.flatMap(({forms})=>forms)]
  function drop(key:string,bed:Bed){
    if(!bed.ways)profiles.delete(bed.tile)
    for(const mesh of drawn(bed)){
      mesh.removeFromParent()
      // All banks share the ridge. Disposing of it here would take it from the others too.
      mesh.geometry.deleteAttribute('position').deleteAttribute('normal').setIndex(null)
      mesh.geometry.dispose()
    }
    beds.delete(key)
  }
  return {
    group,
    /** Reuse the track survey for street furniture as well as snow. */
    clearOfTracks(x:number,y:number,z:number){
      if(raised?.(x,z,y))return false
      rails??=railMap(routes)
      for(let i=Math.floor(x/CELL)-1;i<=Math.floor(x/CELL)+1;i++)for(let j=Math.floor(z/CELL)-1;j<=Math.floor(z/CELL)+1;j++){
        const tracks=rails.get(i,j)
        if(!tracks)continue
        for(const {points,first,end,keep} of tracks)for(let k=first;k<end;k++){
          const a=points.at(k),b=points.at(k+1),u=x-a[0],v=z-a[2],dx=b[0]-a[0],dz=b[2]-a[2]
          const t=Math.max(0,Math.min(1,(u*dx+v*dz)/(dx*dx+dz*dz||1)))
          const floor=a[1]+t*(b[1]-a[1])
          if((u-t*dx)**2+(v-t*dz)**2<(keep+1.2)**2&&Math.abs(y-floor)<3)return false
        }
      }
      return true
    },
    get heaps(){let n=0;for(const bed of beds.values())n+=bed.count;return n},
    update(eye:{x:number;z:number},active:ReadonlyMap<string,{tile:Tile}>,on:boolean,simple:boolean,now=performance.now(),/** How high they stand while a year goes by. */share=1){
      group.visible=on&&share>0
      if(plainly!==simple||!on){
        for(const [key,bed] of beds)drop(key,bed)
        plainly=simple
        const [from,to]=NEAR[simple?'simple':'full']
        reach.value.set(from,to)
        if(!on)return
      }
      for(const [key,bed] of beds)if(active.get(bed.tile.key)?.tile!==bed.tile||bed.ways&&bed.ways!==waysOf(bed.tile).length||distance(bed.tile,eye)>REACH+SIZE/2)drop(key,bed)
      const jumped=!beds.size,seconds=Math.min(.1,Math.max(0,now-last)/1000)
      last=now
      for(const [key,{tile}] of active)if(!beds.has(key)&&distance(tile,eye)<REACH)
        beds.set(key,{tile,work:ploughTile(tile,rails??=railMap(routes),raised,removed?.(tile),spans?.(tile),doors?.(tile)),count:0,up:0,whole:null,parts:[]})
      if(!initialLevel.compact)for(const [key,{tile}] of active){
        const {length}=waysOf(tile)
        if(length&&!beds.has(key+' ways')&&distance(tile,eye)<NEAR.simple[1])
          beds.set(key+' ways',{tile,ways:length,work:(function*(){yield;return shovelled(tile)})(),count:0,up:0,whole:null,parts:[]})
      }
      // After a jump the street around the eye is finished at once, and then the nearest tile a little per frame.
      const waiting=[...beds.values()].filter(bed=>bed.work).map(bed=>({bed,d:distance(bed.tile,eye)})).sort((a,b)=>a.d-b.d)
      const start=performance.now(),budget=simple?.8:1
      for(const {bed,d} of waiting){
        const whole=jumped&&d<NEAR.simple[1]
        while(bed.work&&(whole||performance.now()-start<budget)){
          const {done,value}=bed.work.next()
          if(!done)continue
          bed.work=null
          bed.up=whole?1:0
          shape(bed,value)
        }
      }
      for(const bed of beds.values()){
        const {whole,parts}=bed
        if(!whole)continue
        // Beyond this distance the clods have settled, so what is farther takes the plain shape.
        whole.visible=distance(bed.tile,eye)>=reach.value.y
        for(const part of parts){
          const away=distance(part,eye,SIZE/PARTS),form=whole.visible?-1:limits().filter(limit=>away>=limit).length
          part.forms.forEach((mesh,i)=>{mesh.visible=i===form})
        }
        const y=-DEPTH*(1-bed.up*share)**2
        bed.up=Math.min(1,bed.up+seconds/RISE)
        for(const mesh of drawn(bed))if(mesh.position.y!==y){
          mesh.position.y=y
          mesh.updateMatrix()
          mesh.updateMatrixWorld(true)
        }
      }
    },
    dispose(){
      for(const [key,bed] of beds)drop(key,bed)
      material?.dispose()
    }
  }
}
