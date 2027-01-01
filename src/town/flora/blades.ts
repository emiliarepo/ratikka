import {complete,type Work} from '../../core/works.js'
import {Points,type Lines} from '../../core/route.js'
import {groundTint} from '../ground/colours.js'
import {trodden} from '../../render/wear.js'
import {slabsOf} from '../yards/approach.js'
import {mown} from './mown.js'
import * as T from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {Fn,attribute,cameraPosition,cos,distance,dot,float,fract,length,max,mix,normalLocal,normalViewGeometry,normalize,positionGeometry,positionWorld,
  select,sin,smoothstep,step,texture,vec2,vec3} from 'three/tsl'
import {SUNKEN,hollowAt} from '../../render/hollows.js'
import {localSurface,surfaceId,SIZE,type Tile} from '../ground/spatial.js'
import {LitMaterial,type Light} from '../../render/gpu/lit.js'
import type {Dry} from '../../render/gpu/lamplight.js'
import {number,steady} from '../../render/gpu/nodes.js'
import {blow,wind} from '../../render/wind.js'
import {lays,rush,stirs} from '../../render/stir/air.js'
import {rockAt} from '../ground/rock/field.js'
import {initialLevel} from '../../render/levels.js'
import type {Season} from './atlas.js'
import type {Low,LowPlants} from './low.js'
import {bladeColour as colour,bladeTip as tip,drawn,skyOnGrass,lampOnGrass,swardPosition,swardSteps,tuftShape} from './sward.js'

export const CELL=12
const TUFT=6,REACH=46,DENSITY=120
// Paving is looked up at points this far apart. Grass keeps at least as far away from it.
const PAVED=.5
/** Patches along a side of a cell where the blades reach only a few metres, as on a phone. */
const PATCHES=3
// Milliseconds a frame to look where stations have taken the ground.
const SURVEY=2
/** Milliseconds a frame to plant the next cell, and with bare ground closer than `SHY` of the reach, where a player would see it. */
const PLANT=4,HURRY=12,SHY=.7
/** An eye that is this many metres further on, beside what it makes in a millisecond, has leapt. No train and no fall from above is as fast. */
const LEAP=60,FASTEST=.15,STILL=3
/** Metres of bare gravel on each side of the middle of a train track. */
const GRAVEL=2
/** The floor that people walk on at a place, on the level nearest to a height. */
export type Walked=(x:number,z:number,y:number)=>{y:number,id?:number|string}|null
/** Metres above the sea that waves keep bare, and where nothing with a stalk grows. */
const SHORE=.1,BANK=.4
/** Whether a station has taken the ground of a tile away at a place. */
export type Removed=(tile:Tile)=>(x:number,y:number,z:number)=>boolean
interface Patch {mesh:T.Mesh<T.InstancedBufferGeometry>;box:T.Box3;count:number}
interface Cell {patches:Patch[];x:number;z:number;low?:Low}

// Blade height in metres and share of the full density for each ground identity.
const growth:Record<number,readonly [height:number,share:number]>={
  0:[.21,.62],1:[.078,1],2:[.27,.42],3:[.10,.95]
}
type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
interface Shared {grains:{value:T.Texture};t:F;autumn:F;late:F;rain:F;snow:F;night:F;cloud:F;sunDir:V3}

function bladePosition({grains,t,autumn,rain,snow}:Shared,pixel:F,reach:F){
  const at=(map:T.Texture,uv:V2)=>(texture(map,uv) as unknown as TextureNode).level(float(0)) as unknown as Node<'vec4'>
  const grain=(p:V2)=>at(grains.value,p.div(256)).x,one=float(1)
  return Fn(()=>{
    const root=attribute<'vec4'>('root','vec4'),kind=attribute<'vec2'>('kind','vec2'),shape=positionGeometry
    const strand=shape.z,up=shape.y
    const own=fract(root.w.mul(13.7).add(strand.mul(.618))).toVar(),pick=fract(own.mul(7.31)).toVar(),turn=own.mul(39.7).toVar()
    const across=vec2(cos(turn),sin(turn)).toVar(),away=distance(root.xyz,cameraPosition).toVar()
    const calm=smoothstep(5,24,away).toVar(),level=one.sub(calm.mul(.8)).mul(.42).toVar()
    normalLocal.assign(normalize(vec3(across.y.negate().mul(level),1,across.x.mul(level))))
    const swirl=strand.mul(2.4).add(root.w.mul(50)).toVar()
    const p=root.xz.add(vec2(cos(swirl),sin(swirl)).mul(strand).mul(.024)).toVar()
    // Lose the outer strands of a tuft first.
    const last=select(strand.lessThan(.5),1e4,select(strand.lessThan(2.5),26,13)).toVar()
    const spare=one.sub(smoothstep(last.mul(.62),last,away.add(pick.mul(2))))
    // In the short phone radius the cab hides the first few metres.
    // Keep blades upright until they clear the sill, then taper to zero.
    const short=one.sub(smoothstep(6,11,reach)).toVar()
    const kept=one.sub(smoothstep(reach.mul(mix(.42,.73,short)),reach.mul(mix(.93,.99,short)),away.add(pick.mul(reach).mul(mix(.19,.07,short))))).mul(spare).toVar()
    const lush=smoothstep(.3,.72,grain(p.mul(1.7)).mul(.6).add(grain(p.mul(.43)).mul(.4)))
    // In autumn some blades lie down as fallen leaves, in drifts. On the ground itself the grass would hide them.
    const patina=grain(hollowAt(p).mul(SUNKEN)).toVar(),stain=grain(p.mul(.049)).mul(.5).add(patina.mul(.5)).toVar()
    const fallen=step(mix(1.01,.72,autumn.mul(smoothstep(.34,.66,stain))),fract(own.mul(29.3))).toVar()
    const tall=mix(kind.x.mul(fract(own.mul(3.17)).mul(.75).add(.45)).mul(lush.mul(.95).add(.62)),pick.mul(.03).add(.045),fallen).mul(kept).mul(smoothstep(pick.mul(.7),pick.mul(.7).add(.3),snow).oneMinus()).toVar()
    // A blade never gets thinner than its pixel. Far rows stay calm.
    const breadth=max(mix(pick.mul(.0055).add(.0065),.024,fallen),away.mul(pixel).mul(.7)).mul(step(.001,kept)).mul(step(snow,.999))
    // A gust lays the grass down where it runs over it. Every blade trembles in its own time.
    const blows=blow(p).toVar(),sway=blows.mul(sin(t.mul(own.mul(3).add(4)).add(own.mul(90))).mul(.24).add(1)).div(blows.mul(.6).add(1))
    const lean=vec2(across.y.negate(),across.x).mul(fract(own.mul(11.3)).mul(.5).add(.18)).add(wind.way.mul(sway.mul(1.15).sub(.12))).toVar()
    // The wake of a tram lays it down for a moment, and its tips whip.
    const flat=float(0).toVar(),flutter=float(0).toVar()
    if(stirs()){
      const gale=rush(p).toVar(),whip=sin(t.mul(own.mul(6).add(13)).add(own.mul(90))).mul(gale.z).mul(.2)
      lean.addAssign(lays(gale).add(across.mul(whip)))
      flat.assign(length(lays(gale)).mul(.5).min(.7))
      // A leaf that lies on the grass flaps in it.
      flutter.assign(sin(t.mul(own.mul(9).add(16)).add(own.mul(70))).mul(.5).add(.5).mul(gale.z.mul(.035).min(.09)))
    }
    const bend=up.mul(up).toVar(),out=across.mul(shape.x).mul(breadth).add(lean.mul(bend).mul(tall)).toVar()

    const base=groundTint(kind.y).toVar()
    const m=grain(p.mul(.71)).toVar()
    base.assign(select(kind.y.lessThan(.5),base.mul(mix(vec3(.77,.90,.68),vec3(1.08,1.11,.84),stain)),
      mix(base.mul(vec3(.77,.84,.71)),base.mul(vec3(1.33,1.15,.88)),stain).mul(mix(.80,1.17,m))))
    const beyond=smoothstep(6,20,away).toVar()
    const dry=smoothstep(.35,.76,m.mul(.48).add(patina.mul(.32)).add(mix(pick,.5,beyond).mul(.20)))
    base.mulAssign(mix(vec3(.80,.95,.92),vec3(1.12,1.04,.80),dry))
    // Some straw, and fresher tips.
    base.assign(mix(base,vec3(.36,.31,.15),step(.93,fract(own.mul(23.9))).mul(.55).mul(one.sub(beyond))))
    // The swatches are pale and bluish. Grass that grows in the sun is a warm green, and a little darker in the woods.
    base.mulAssign(mix(vec3(.62,.67,.48),vec3(1.1,.86,.5),step(1.5,kind.y).mul(step(kind.y,2.5))))
    base.assign(mix(base,base.mul(vec3(1.3,.95,.74)),autumn))
    const reed=mix(vec3(.026,.089,.023),vec3(.32,.208,.069),autumn)
    const head=smoothstep(.72,1,up).mul(pick)
    base.assign(mix(base,mix(reed,vec3(.31,.245,.097),head),step(.31,kind.x)))
    base.assign(mix(base,mix(mix(vec3(.47,.31,.045),vec3(.36,.135,.03),step(.55,turn.fract())),vec3(.17,.092,.044),step(.72,pick)),fallen))
    const top=smoothstep(0,1,up).toVar()
    // Far blades are finer than a pixel. Bring them to one shade so
    // they do not sparkle as the tram moves.
    const shade=mix(mix(.42,1.45,top).mul(fract(own.mul(17.7)).mul(.42).add(.80)),1.02,calm.mul(.85))
    colour.assign(base.mul(shade).mul(one.sub(rain.mul(.18))))
    tip.assign(top)
    // A leaf rests on the grass, so it stands at the height of the mown tips and hardly rises.
    const rise=mix(up.mul(tall).mul(one.sub(bend.mul(flat.add(.22)))),kind.x.min(.09).mul(.8).mul(kept).add(up.mul(.012)).add(flutter.mul(kept)),fallen)
    out.addAssign(vec2(across.y.negate(),across.x).mul(fallen).mul(up).mul(.055))
    return vec3(p.x.add(out.x),root.y.add(rise).sub(.012),p.y.add(out.y))
  })()
}

type TrackMap=(i:number,k:number)=>number[]
/** Track centres near a cell. Mown turf stays below the railheads. */
export function trackMap(routes:Lines){return complete(trackSteps(routes))}

/** The same map, made in steps. All tracks of the region would hold up the frame that first sees a lawn. */
export function* trackSteps(routes:Lines):Work<TrackMap>{
  // Keep contiguous runs of track in each city tile. Copying every segment into
  // a separate grass cell stalls the first frame that sees a lawn.
  const tiles=new Map<number,{points:Points;vehicle?:string;from:number;end:number}[]>()
  const key=(x:number,z:number)=>Math.floor(x/SIZE)+65536*Math.floor(z/SIZE)
  for(const {points:survey,vehicle} of Object.values(routes)){
    yield
    const points=Points.of(survey)
    for(let from=0;from+1<points.length;){
      const tile=key(points.x(from),points.z(from))
      let end=from+1
      while(end+1<points.length&&key(points.x(end),points.z(end))===tile)end++
      yield
      const row=tiles.get(tile),run={points,vehicle,from,end}
      if(row)row.push(run)
      else tiles.set(tile,[run])
      from=end
    }
  }
  return (i:number,k:number)=>{
    const near:number[]=[]
    for(let a=i-1;a<=i+1;a++)for(let b=k-1;b<=k+1;b++){
      for(const {points,vehicle,from,end} of tiles.get(key(a*CELL,b*CELL))??[]){
        for(let j=from;j<end;j++){
          const x=points.x(j),z=points.z(j)
          if(Math.floor(x/CELL)!==a||Math.floor(z/CELL)!==b)continue
          near.push(x,z,points.x(j+1),points.z(j+1),vehicle==='sm5'?(points.y(j)+points.y(j+1))/2:NaN)
        }
      }
    }
    return near
  }
}

// The grid of a cell begins one step outside it.
const side=CELL/PAVED+3
/** Notes in a grid of `side` by `side` where the ground is still there (1) and where it is gone (2), until the time is up.
 * The text of a station's openings takes a while to read. Gives the first point that is left. */
export function survey(tile:Tile,i:number,k:number,removed:ReturnType<Removed>,taken:Uint8Array,from=0,until=Infinity){
  let n=from
  for(;n<taken.length&&(n%16||performance.now()<until);n++){
    const x=i*CELL+(n%side-1)*PAVED,z=k*CELL+(Math.floor(n/side)-1)*PAVED
    if(growth[surfaceId(tile,x,z)])taken[n]=removed(x,localSurface(tile,x,z).y,z)?2:1
  }
  return n
}

// Only test a tuft against rails that can reach its two-metre square. At a junction a
// cell can have hundreds of segments, repeated for every service using the tracks.
function railSquares(x:number,z:number,near:readonly number[]){
  const size=2,width=CELL/size,squares=Array.from({length:width*width},():number[]=>[])
  for(let s=0;s<near.length;s+=5){
    const ax=near[s]-x,az=near[s+1]-z,bx=near[s+2]-x,bz=near[s+3]-z
    // Allow the same tenth of a segment beyond each end as the projection below.
    // Coincident ends give zero offset everywhere in that test.
    const margin=ax===bx&&az===bz?Infinity:GRAVEL
    const mx=margin+Math.abs(bx-ax)*.1,mz=margin+Math.abs(bz-az)*.1
    const left=Math.max(0,Math.floor((Math.min(ax,bx)-mx)/size)),right=Math.min(width-1,Math.floor((Math.max(ax,bx)+mx)/size))
    const top=Math.max(0,Math.floor((Math.min(az,bz)-mz)/size)),bottom=Math.min(width-1,Math.floor((Math.max(az,bz)+mz)/size))
    for(let b=top;b<=bottom;b++)for(let a=left;a<=right;a++)squares[b*width+a].push(s)
  }
  return (px:number,pz:number)=>squares[Math.floor((pz-z)/size)*width+Math.floor((px-x)/size)]
}

/** What a station or a place has laid over the ground of one cell, or has taken away from it. */
export function coverOf(tile:Tile,i:number,k:number,walked:Walked,removed:ReturnType<Removed>,taken:Uint8Array){
  const x=i*CELL,z=k*CELL
  const known=new Uint8Array(side*side)
  /** Whether something is laid over the ground at one point of the grid, which begins one step outside the cell. */
  function covered(a:number,b:number){
    const n=b*side+a
    if(!known[n]){
      const at=localSurface(tile,x+(a-1)*PAVED,z+(b-1)*PAVED),floor=walked(at.x,at.z,at.y),over=floor?floor.y-at.y:NaN
      known[n]=over>-.02&&over<1&&(over>.02||floor?.id!==at.id)?2:1
    }
    return known[n]===2
  }
  function paved(px:number,pz:number){
    const a=Math.floor((px-x)/PAVED),b=Math.floor((pz-z)/PAVED)
    for(let i=a;i<a+4;i++)for(let k=b;k<b+4;k++)if(covered(i,k))return true
    return false
  }
  /** Whether the ground is gone here or up to half a metre away. Asking for every tuft would be slow. */
  function gone(px:number,pz:number){
    const a=Math.floor((px-x)/PAVED)+1,b=Math.floor((pz-z)/PAVED)+1
    for(const n of [b*side+a,b*side+a+1,(b+1)*side+a,(b+1)*side+a+1]){
      if(!taken[n]){
        const at=localSurface(tile,x+(n%side-1)*PAVED,z+(Math.floor(n/side)-1)*PAVED)
        taken[n]=removed(at.x,at.y,at.z)?2:1
      }
      if(taken[n]===2)return true
    }
    return false
  }
  return {paved,gone}
}

/** Places the tufts of one cell. Tracks nearby come as pairs of points, each with the height of a gravel bed or NaN for a lawn. */
export function* sowSteps(tile:Tile,i:number,k:number,near:readonly number[],walked:Walked,removed:ReturnType<Removed>=()=>false,taken=new Uint8Array(side*side),density=DENSITY,fine=false){
  const x=i*CELL,z=k*CELL,total=CELL*CELL*density,root=new Float32Array(total*4),kind=new Float32Array(total*2)
  const {paved,gone}=coverOf(tile,i,k,walked,removed,taken)
  const rails=near.length?railSquares(x,z,near):undefined
  // The mower leaves the grass at the foot of trees and posts. Feet wear it down inside the corners of paths.
  const worn=fine?Float32Array.from({length:side*side},(_,n)=>trodden((x,z)=>surfaceId(tile,x,z),x+(n%side-1)*PAVED,z+(Math.floor(n/side)-1)*PAVED)):undefined
  const feet=fine?[...tile.plants.filter(([,,,h,kind])=>h>3&&kind!=='bush').map(([x,,z,h])=>[x,z,.16+h*.022]),
    ...tile.props.map(([kind,x,,z,,size])=>[x,z,kind==='trod'?size:.2]),...slabsOf(tile)].filter(([a,b])=>a>x-1&&a<x+CELL+1&&b>z-1&&b<z+CELL+1):[]
  let seed=Math.imul(i,73856093)^Math.imul(k,19349663)|1,n=0,low=Infinity,high=-Infinity
  const random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296}
  for(let j=0;j<total;j++){
    if(j&&j%512===0)yield
    const px=x+random()*CELL,pz=z+random()*CELL,chance=random(),pick=random()
    const type=growth[surfaceId(tile,px,pz)]
    if(!type||chance>type[1])continue
    // Keep off kerbs, where the drawn edge is smoother than these samples.
    const clear=(x:number,z:number)=>{
      const id=surfaceId(tile,x,z)
      return growth[id]||id===9&&pick>.32
    }
    if(!clear(px+.3,pz)||!clear(px-.3,pz)||!clear(px,pz+.3)||!clear(px,pz-.3))continue
    const at=localSurface(tile,px,pz)
    if(at.blocked||rockAt(tile,px,pz)>.35)continue
    let tall=at.id===0&&mown(tile,px,pz)?growth[1][0]:type[0],rail=false
    if(rails)for(const s of rails(px,pz)){
      const ax=near[s],az=near[s+1],dx=near[s+2]-ax,dz=near[s+3]-az,l2=dx*dx+dz*dz||1
      const along=((px-ax)*dx+(pz-az)*dz)/l2
      if(along<-.1||along>1.1)continue
      const off=Math.abs((px-ax)*dz-(pz-az)*dx)/Math.sqrt(l2)
      // Trains run on gravel. A lawn may lie above their tunnel or below their bridge.
      if(off<GRAVEL&&Math.abs(at.y-near[s+4])<1){rail=true;break}
      if(off<1.7)tall=Math.min(tall,.075)
      if(Math.abs(off-.53)<.2){rail=true;break}
    }
    if(rail||gone(px,pz)||paved(px,pz))continue
    if(worn&&at.id!==3){
      const share=(worn[(Math.round((pz-z)/PAVED)+1)*side+Math.round((px-x)/PAVED)+1]-.47)/.2
      if(share>pick*1.1)continue
      if(share>0)tall*=1-.55*share
    }
    for(const [a,b,r] of feet){
      const off=Math.hypot(px-a,pz-b)-r
      if(off<.22+.16*chance){tall=Math.max(tall,(.15+.13*pick)*(1-Math.max(0,off)*1.4));break}
    }
    // Wetlands share the meadow code. Only raise clusters on the
    // low fringe touching open water, using the blades already here.
    let rx=px,rz=pz,y=at.y
    if(at.id===1&&y>.2&&y<.72&&tall===type[0]){
      const u=Math.round(px-tile.x),v=Math.round(pz-tile.z),stride=SIZE+1,p=u+v*stride
      const dx=u>=2&&tile.h[p-2]<0?-1:u<=SIZE-2&&tile.h[p+2]<0?1:0
      const dz=v>=2&&tile.h[p-2*stride]<0?-1:v<=SIZE-2&&tile.h[p+2*stride]<0?1:0
      if(dx||dz){
        const patch=Math.sin(px*2+pz)*Math.cos(pz*2.7-px*.4)
        if(patch+pick*.34>.38){
          tall=.48+pick*.26+patch*.34
          // Move part of each clump out to the flooded side of the bank.
          if(chance<.42){
            const step=1.1+chance*2
            const toe=localSurface(tile,px+dx*step,pz+dz*step)
            if(toe.y<0&&!toe.blocked){rx=toe.x;rz=toe.z;y=-.09}
          }
        }
      }
    }
    root.set([rx,y,rz,pick],n*4)
    kind[n*2]=tall;kind[n*2+1]=at.id
    low=Math.min(low,y);high=Math.max(high,y+tall)
    n++
  }
  return {n,root,kind,low,high}
}

export function sow(...args:Parameters<typeof sowSteps>){return complete(sowSteps(...args))}

/** Grass fades by 3D distance. From a tunnel, skip a cell only when even
 * its lowest corner is out of reach. Shifted triangles can use the next
 * metre of ground, and low reeds can stand up to 81 cm below it. */
export function aboveReach(tile:Tile,i:number,k:number,eyeY:number,reach:number){
  const x=i*CELL-tile.x,z=k*CELL-tile.z,limit=(eyeY+reach+1)*100
  for(let b=Math.max(0,z-1);b<=Math.min(SIZE,z+CELL+1);b++){
    const row=b*(SIZE+1)
    for(let a=Math.max(0,x-1);a<=Math.min(SIZE,x+CELL+1);a++)if(tile.h[row+a]<=limit)return false
  }
  return true
}

/** Metres that a blade can stand out from its root, bent by the wind. */
const LEAN=1.2
function boxOf(root:Float32Array,kind:Float32Array,n:number){
  const box=new T.Box3(),at=new T.Vector3()
  for(let i=0;i<n;i++){
    box.expandByPoint(at.fromArray(root,i*4))
    at.y+=kind[i*4]
    box.expandByPoint(at)
  }
  return box
}
/** Share the tufts of a cell out between squares, `side` along each side. They keep their random order. The box holds the roots and
 * the height of the blades. */
export function patchesOf(root:Float32Array<ArrayBuffer>,kind:Float32Array<ArrayBuffer>,n:number,x:number,z:number,side:number){
  const place=new Uint8Array(n),counts=new Array<number>(side*side).fill(0),at=(v:number)=>Math.min(side-1,Math.max(0,Math.floor(v/CELL*side)))
  for(let i=0;i<n;i++)counts[place[i]=at(root[i*4]-x)*side+at(root[i*4+2]-z)]++
  const patches=counts.map(count=>({count:0,root:new Float32Array(count*4),kind:new Float32Array(count*2),box:new T.Box3()}))
  for(let i=0;i<n;i++){
    const patch=patches[place[i]],k=patch.count++,{min,max}=patch.box,u=root[i*4],y=root[i*4+1],w=root[i*4+2]
    for(let j=0;j<4;j++)patch.root[k*4+j]=root[i*4+j]
    patch.kind[k*2]=kind[i*2];patch.kind[k*2+1]=kind[i*2+1]
    min.set(Math.min(min.x,u),Math.min(min.y,y),Math.min(min.z,w))
    max.set(Math.max(max.x,u),Math.max(max.y,y+kind[i*2]),Math.max(max.z,w))
  }
  return patches.filter(({count})=>count)
}

/** Side, height and strand number for every vertex of one tuft. */
function plainShape(){
  const outline=[-1,0, 1,0, -.86,.36, .86,.36, -.55,.72, .55,.72, 0,1],shape=new Float32Array(TUFT*21),index:number[]=[]
  for(let i=0;i<TUFT;i++){
    for(let j=0;j<7;j++)shape.set([outline[2*j],outline[2*j+1],i],i*21+j*3)
    index.push(...[0,1,2,2,1,3,2,3,4,4,3,5,4,5,6].map(v=>v+i*7))
  }
  return {shape,index}
}

// Short grass around the eye. Every blade stands on the compiled
// ground, but not where a platform or other paving is drawn over it. Cells are
// filled a few at a time as the eye moves and take their colour from the same
// swatches and noise as the turf below them.
export function createBlades(shared:Shared,routes:Lines,cut:Removed,walked:Walked,low?:LowPlants,/** How high the sea stands. Nothing grows below it. */sea=-Infinity){
  const removed:Removed=tile=>{
    const gone=cut(tile)
    return (x,y,z)=>y<sea+SHORE||gone(x,y,z)
  }
  const group=new T.Group()
  group.name='grass blades'
  const cells=new Map<string,Cell>()
  // Ultra is built with the graphics it starts with, and so are its blades.
  const rich=initialLevel.deep,{shape,index}=rich?tuftShape():plainShape()
  const reach=number(0),pixel=number(.001),material=new LitMaterial((light:Light)=>{
    const {directDiffuse}=light
    if(!initialLevel.compact)skyOnGrass(light,float(1),shared)
    // Thin leaves glow when the sun is behind them. At night the lamps light them, and those stand elsewhere.
    const behind=max(0,dot(normalize(positionWorld.sub(cameraPosition)),shared.sunDir)).mul(shared.night.oneMinus()).toVar()
    directDiffuse.mulAssign(vec3(1.1,1.25,.45).mul(tip.max(0)).mul(behind.mul(behind)).mul(1.5).add(1))
    if(rich)lampOnGrass(light,shared.snow.oneMinus(),shared.night,select(tip.lessThan(0),1,tip))
  })
  Object.assign(material,{dry:true} satisfies Dry)
  material.side=T.DoubleSide
  material.positionNode=rich?swardPosition(shared,p=>(texture(shared.grains.value,p.div(256)) as unknown as TextureNode).level(float(0)).x as unknown as F,pixel,reach):bladePosition(shared,pixel,reach)
  // Both faces of a leaf see the same light.
  material.normalNode=normalViewGeometry
  material.colorNode=colour
  steady(material)
  let rails:TrackMap|undefined,laying:Work<TrackMap>|undefined
  // Keep the random sequence and coverage tests for a partly planted cell.
  let next={key:'',tile:undefined as Tile|undefined,taken:new Uint8Array(0),done:0}

  let planting:ReturnType<typeof fill>|undefined
  // Under the snow stand only the stalks, and none of the low plants. Another season needs every cell anew.
  let winter=false

  function* tracks():Work<TrackMap>{
    // The eye can leave a cell meanwhile. The next one carries on with the same map.
    while(!rails){
      const step=(laying??=trackSteps(routes)).next()
      if(step.done)rails=step.value
      else yield
    }
    laying=undefined
    return rails
  }
  function plant(cell:Cell,roots:Float32Array<ArrayBuffer>,kinds:Float32Array<ArrayBuffer>,box:T.Box3,count:number,ways?:Float32Array<ArrayBuffer>){
    const g=new T.InstancedBufferGeometry()
    g.setAttribute('position',new T.BufferAttribute(shape,3))
    // The shader makes its own normals. Three still asks for this attribute.
    g.setAttribute('normal',new T.BufferAttribute(new Float32Array(shape.length),3))
    g.setIndex(index)
    g.setAttribute('root',new T.InstancedBufferAttribute(roots,4))
    g.setAttribute('kind',new T.InstancedBufferAttribute(kinds,ways?4:2))
    if(ways)g.setAttribute('way',new T.InstancedBufferAttribute(ways,4))
    g.instanceCount=count
    // Blades lean out of their patch, up to about their own height.
    g.boundingSphere=box.getBoundingSphere(new T.Sphere())
    g.boundingSphere.radius+=LEAN
    const mesh=new T.Mesh(g,material)
    mesh.receiveShadow=true
    mesh.matrixAutoUpdate=false
    cell.patches.push({mesh,box,count})
    group.add(mesh)
  }
  function* fill(i:number,k:number,tile:Tile,taken:Uint8Array<ArrayBuffer>){
    const x=i*CELL,z=k*CELL,cell:Cell={patches:[],x:x+CELL/2,z:z+CELL/2}
    if(low&&!winter&&reach.value===REACH){
      const {paved,gone}=coverOf(tile,i,k,walked,removed(tile),taken),map=yield* tracks()
      // The hedges of a neighbour are asked for too, beyond what the notes of this cell hold.
      cell.low=yield* low.plant(tile,i,k,map(i,k),(px,pz)=>px>=x&&pz>=z&&px<x+CELL&&pz<z+CELL?gone(px,pz)||paved(px,pz)||localSurface(tile,px,pz).y<sea+BANK:false)
    }
    // Skip paved cells before placing anything.
    let green=false
    for(let a=.5;a<CELL&&!green;a+=1)for(let b=.5;b<CELL;b+=1)if(growth[surfaceId(tile,x+a,z+b)]){green=true;break}
    if(!green)return cell
    if(rich){
      const map=(yield* tracks())(i,k),grown=yield* swardSteps(tile,i,k,coverOf(tile,i,k,walked,removed(tile),taken),map,map.length?railSquares(x,z,map):undefined,GRAVEL,winter)
      if(grown.n)plant(cell,grown.root.slice(0,grown.n*4),grown.kind.slice(0,grown.n*4),boxOf(grown.root,grown.kind,grown.n),grown.n,grown.way.slice(0,grown.n*4))
      return cell
    }
    const {n,root,kind}=yield* sowSteps(tile,i,k,(yield* tracks())(i,k),walked,removed(tile),taken,reach.value===REACH?DENSITY:68,!initialLevel.compact)
    if(!n)return cell
    for(const {count,root:roots,kind:kinds,box} of patchesOf(root,kind,n,x,z,reach.value===REACH?1:PATCHES))plant(cell,roots,kinds,box,count)
    return cell
  }
  function drop(key:string,cell:Cell){
    for(const {mesh} of cell.patches){
      mesh.removeFromParent()
      mesh.geometry.dispose()
    }
    cell.low?.dispose()
    cells.delete(key)
  }
  function clear(){planting=undefined;next.tile=undefined;for(const [key,cell] of cells)drop(key,cell)}

  const last={eye:new T.Vector3(Infinity),at:0,covered:false},landed=new T.Vector3()
  /** Whether all of it may come in one picture. That takes seconds, so never on the way. */
  let atOnce=true
  function update(camera:T.Camera,active:ReadonlyMap<string,{tile:Tile}>,radius:number,season?:Season,/** The loading cover is up, or a recording waits. */covered=false){
    const now=performance.now(),leapt=!(camera.position.distanceTo(last.eye)<LEAP+(now-last.at)*FASTEST)
    if(leapt)landed.copy(camera.position)
    if(leapt||covered)atOnce=true
    // Who leaps and flies on, as on the way down from above, is still on the way. So the picture of the leap itself lays nothing.
    else if(last.covered||cells.size||camera.position.distanceTo(landed)>STILL)atOnce=false
    last.eye.copy(camera.position)
    last.at=now
    last.covered=covered
    if(radius!==reach.value){clear();reach.value=radius}
    if(winter!==(season==='winter')){clear();winter=!winter;atOnce=true}
    group.visible=radius>0&&(rich||!winter)
    low?.show(group.visible&&!winter&&radius===REACH)
    if(!group.visible){clear();return}
    const eye=camera.position
    pixel.value=2/(camera.projectionMatrix.elements[5]*Math.max(1,innerHeight*devicePixelRatio))
    const ci=Math.floor(eye.x/CELL),ck=Math.floor(eye.z/CELL),n=Math.ceil(radius/CELL)
    const wanted:[number,number,number][]=[]
    for(let i=ci-n;i<=ci+n;i++)for(let k=ck-n;k<=ck+n;k++){
      const d=Math.hypot(Math.max(0,Math.abs((i+.5)*CELL-eye.x)-CELL/2),Math.max(0,Math.abs((k+.5)*CELL-eye.z)-CELL/2))
      const cell=cells.get(i+'_'+k)
      if(d<radius&&!cell)wanted.push([d,i,k])
    }
    wanted.sort((a,b)=>a[0]-b[0])
    const whole=atOnce&&!cells.size&&radius>=REACH
    let budget=radius<REACH?1:leapt&&!covered?0:whole?Infinity:2
    const until=whole?Infinity:performance.now()+SURVEY
    const began=until===Infinity?Infinity:performance.now()
    for(const [d,i,k] of wanted){
      if(budget<=0)break
      const tile=active.get(Math.floor((i+.5)*CELL/192)+'_'+Math.floor((k+.5)*CELL/192))?.tile
      if(!tile||aboveReach(tile,i,k,eye.y,radius))continue
      const key=i+'_'+k
      if(next.key!==key||next.tile!==tile){
        next={key,tile,taken:new Uint8Array(side*side),done:0}
        planting=undefined
      }
      next.done=survey(tile,i,k,removed(tile),next.taken,next.done,until)
      if(next.done<next.taken.length)break
      planting??=fill(i,k,tile,next.taken)
      const finish=began+(d<radius*SHY?HURRY:PLANT)
      let step=planting.next()
      while(!step.done&&performance.now()<finish)step=planting.next()
      if(!step.done)break
      const cell=step.value
      planting=undefined
      cells.set(key,cell)
      if(cell.low)group.add(cell.low.group)
      if(cell.patches.length||cell.low)budget--
    }
    for(const [key,cell] of cells){
      const d=Math.hypot(cell.x-eye.x,cell.z-eye.z)
      if(d>radius+CELL*1.6){drop(key,cell);continue}
      if(cell.low){
        cell.low.group.visible=!winter
        cell.low.update(eye)
      }
      for(const {mesh,box,count} of cell.patches){
        // The shader takes a blade down to nothing at the end of its reach.
        mesh.visible=radius<REACH?box.distanceToPoint(eye)<radius:d<radius+CELL*.75
        // Blades are in random order, so a prefix is an even thinning.
        const edge=d-CELL*.75
        mesh.geometry.setDrawRange(0,rich?drawn(edge):15*(radius<REACH?6:edge<13?TUFT:edge<26?3:1))
        mesh.geometry.instanceCount=radius<REACH?count:Math.ceil(count*(1-.72*T.MathUtils.smoothstep(d,8,REACH)))
      }
    }
  }
  function dispose(){
    clear()
    material.dispose()
  }
  return {group,update,dispose}
}
