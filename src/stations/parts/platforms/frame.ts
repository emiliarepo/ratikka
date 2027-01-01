import {projection,type Projection} from './projection.js'
import {paintedHall} from './hall-over.js'
import {initialLevel} from '../../../render/levels.js'
import {dress} from '../../../render/dress.js'
import {withOwnLight} from '../../../render/gpu/marks.js'
import {storingPanels} from '../../../render/packed.js'
import {normalSteps,panelSteps} from '../../../render/panels.js'
import {complete,type Work} from '../../../core/works.js'
import {Color,BufferAttribute,BufferGeometry,Float32BufferAttribute,Mesh,MeshBasicMaterial,MeshLambertMaterial,DoubleSide,Group,type Texture} from 'three'


export type Point=[number,number,number]
export interface Entrance {
  id:string
  x:number
  y:number
  z:number
  label:string
  landing:Point
  landings?:[Point|null,Point|null]
}
export interface Station {
  id:string
  fi:string
  sv:string
  platform:Point[]
  platforms?:[Point[],Point[]]
  entrances:Entrance[]
}

export function platformFor(station:Station,direction:0|1):Station{
  if(!station.platforms)return station
  const entrances=station.entrances.flatMap(e=>{
    const landing=e.landings?.[direction]
    return landing?[{...e,landing}]:[]
  })
  return {...station,platform:station.platforms[direction],entrances}
}
export interface Obstacle {stationId:string;x:number;z:number;radius:number}

const distance=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[2]-b[2])
const mix=(a:Point,b:Point,t:number):Point=>[a[0]+(b[0]-a[0])*t,a[1],a[2]+(b[2]-a[2])*t]

// x follows the island. z is a distance from its changing centre, positive on the southern track.
export function stationFrame(station:Station){
  const [a,b,c,d]=station.platform
  const start=mix(d,a,.5),end=mix(c,b,.5),length=distance(start,end)
  const half=(x:number)=>distance(mix(d,c,x/length),mix(a,b,x/length))/2
  const world=projection(p=>{
    const t=p[0]/length
    const x=d[0]+(c[0]-d[0])*t,z=d[2]+(c[2]-d[2])*t
    const dx=a[0]+(b[0]-a[0])*t-x,dz=a[2]+(b[2]-a[2])*t-z
    const across=.5+p[2]/Math.hypot(dx,dz)
    p[0]=x+dx*across
    p[1]=d[1]+p[1]
    p[2]=z+dz*across
    return p
  })
  function local(p:Point):Point{
    let low=0,high=length
    for(let i=0;i<20;i++){
      const x=(low+high)/2,u=mix(d,c,x/length),v=mix(a,b,x/length)
      if((p[0]-u[0])*(v[2]-u[2])>(p[2]-u[2])*(v[0]-u[0]))low=x
      else high=x
    }
    const x=(low+high)/2
    return [x,p[1]-a[1],distance(p,mix(d,c,x/length))-half(x)]
  }
  return {length,half,world,local,centre:world([length/2,0,0])}
}

export const kamppiWestEnd=-51.04
export const kamppiWestInset=(x:number)=>1.13*(Math.min(0,x)/kamppiWestEnd)**2

export function stationRoom(station:Station){
  const packed=stationFrame(station)
  const extend=(frame:ReturnType<typeof stationFrame>,x:number)=>{
    const west=(s:number)=>frame.world([x,0,s*frame.half(x)])
    return {...station,platform:[west(1),station.platform[1],station.platform[2],west(-1)]}
  }
  if(station.id==='1000101'&&packed.length<135){
    const shell=extend(packed,packed.length-135)
    return {shell,frame:stationFrame(shell)}
  }
  if(station.id==='1000105'||station.id==='1000106'){
    // The boarding polygon stops before the north lifts. The bore portals and island share their end wall.
    const end=station.id==='1000105'?143.73:135
    const north=(side:number)=>packed.world([end,0,side*packed.half(end)])
    const shell={...station,platform:[station.platform[0],north(1),north(-1),station.platform[3]]}
    return {shell,frame:stationFrame(shell)}
  }
  if(station.id==='1000102'){
    const world=([x,y,z]:Point)=>{
      const inset=kamppiWestInset(x)*Math.min(1,Math.max(0,(-z-8.4)/8.54))
      return packed.world([x,y,z+inset])
    }
    const frame={...packed,world}
    return {shell:extend(frame,kamppiWestEnd),frame}
  }
  return {shell:station,frame:packed}
}

interface Enclosure {
  floor:number
  roof?:{height:number;half:(x:number)=>number}
}

/** The colours of the stations as the shaders count them. There are a few hundred, on hundreds of thousands of panels. */
const tints=new Map<number,Color>()
function tintOf(hex:number){
  let tint=tints.get(hex)
  if(!tint)tints.set(hex,tint=new Color(hex))
  return tint
}
export const fullLight=[1,1,1,1]
const frontLight=[.58,.58,.87,.87],sideLight=[.4,.4,.66,.66],underLight=[.36,.36,.36,.36]

// Reuse a few pairs per capacity during synchronous station construction. A
// station draws several materials at once.
// Finished meshes own separate packed attributes.
const empty={positions:new Float64Array(0),colors:new Float64Array(0)}
const spare=new Map<number,(typeof empty)[]>()
function recycle(buffers:typeof empty){
  if(buffers===empty)return
  if(!spare.size)queueMicrotask(()=>spare.clear())
  const size=buffers.positions.length,kept=spare.get(size)
  if(!kept)spare.set(size,[buffers])
  else if(kept.length<6)kept.push(buffers)
}

/** Number of slabs in one repeat of the artwork, and how much of the room it reflects. */
export interface Paving {tiles:readonly [number,number];stagger?:boolean;polish:number}
export const pavingOf=new WeakMap<Texture,Paving>()

/** The most light a painted wall throws back. No real plaster is brighter, however white it looks. */
const WHITEST=.75
/** Takes linear colours down to that, each corner by itself and in its own hue. */
function likePlaster(c:Float64Array){
  for(let i=0;i<c.length;i+=3){
    const share=WHITEST/(.2126*c[i]+.7152*c[i+1]+.0722*c[i+2])
    if(share<1)for(let k=0;k<3;k++)c[i+k]*=share
  }
}

/** Stations whose lamps are followed on Ultra, by the frame they are built in. */
const followed=new WeakSet<Projection>()
/** Everything built in this frame keeps its plain paint, for its light is traced. Lamps keep their glow. */
export const followLight=(world:Projection)=>{followed.add(world)}
/** Painted light makes a pale floor dark. Under traced light worn terrazzo needs its own tone. */
const TERRAZZO=.62
/** From this much light on a surface is a lamp itself. */
export const LAMP=1.24
/** One node for all halls, so that they share their shaders. */
const ownLight=initialLevel.passes===3?withOwnLight():undefined
export class Batch {
  private quads=0
  /** Is a picture on this batch a stone and no sign? */
  private stone=false
  /** Tells that the picture on this batch is a stone, which shows the light of its room. */
  ofRoom(){this.stone=true;return this}
  private get plain(){return followed.has(this.world)&&(!this.map||this.stone)}
  private buffers=empty
  private polished=false
  static platformFloor(world:(p:Point)=>Point,map:Texture,projectUV?:(p:Point)=>[number,number],finish?:Paving){
    if(finish)pavingOf.set(map,finish)
    const batch=new Batch(world,map,undefined,projectUV)
    batch.polished=batch.stone=true
    return batch
  }
  private street=false
  /** The outside of a building, which the sun, the sky and the street lamps light. Every other batch carries the light of its room in its colours and
   * looks the same day and night, so keep signs and lamps in one of those. */
  static streetWall(world:Projection,map?:Texture,projectUV?:(p:Point)=>[number,number]){
    const batch=new Batch(world,map,undefined,projectUV)
    batch.street=initialLevel.passes>=2
    return batch
  }
  private uv:number[]=[]
  get empty(){return !this.quads}
  constructor(readonly world:Projection,readonly map?:Texture,private enclosure?:Enclosure,
              readonly projectUV?:(p:Point)=>[number,number]){}
  quad(a:Point,b:Point,c:Point,d:Point,color:number|readonly [number,number,number,number],light=fullLight,u=1,v=1,offset=0,startU=0){
    const at=this.quads++*12
    let base=tintOf(typeof color==='number'?color:color[0])
    if(at===this.buffers.positions.length){
      // Keep local coordinates and corner shades at full precision until clipping is complete.
      const size=Math.max(12*16,at*2)
      const next=spare.get(size)?.pop()??{positions:new Float64Array(size),colors:new Float64Array(size)}
      next.positions.set(this.buffers.positions)
      next.colors.set(this.buffers.colors)
      recycle(this.buffers)
      this.buffers=next
    }
    if(this.plain){
      // A white thing on a platform is the glass of a lamp.
      if(color===0xffffff&&!this.map)light=[1.5,1.5,1.5,1.5]
      else if(this.polished)light=[TERRAZZO,TERRAZZO,TERRAZZO,TERRAZZO]
      else if(this.map||Math.min(...light)<LAMP)light=fullLight
    }
    const {positions,colors}=this.buffers
    // Copying so few numbers with `set` takes longer than one by one.
    positions[at]=a[0];positions[at+1]=a[1];positions[at+2]=a[2]
    positions[at+3]=b[0];positions[at+4]=b[1];positions[at+5]=b[2]
    positions[at+6]=c[0];positions[at+7]=c[1];positions[at+8]=c[2]
    positions[at+9]=d[0];positions[at+10]=d[1];positions[at+11]=d[2]
    for(let j=0;j<4;j++){
      if(typeof color!=='number')base=tintOf(color[j])
      const k=at+j*3
      colors[k]=base.r*light[j]
      colors[k+1]=base.g*light[j]
      colors[k+2]=base.b*light[j]
    }
    if(this.map&&this.projectUV)for(const p of [a,b,c,d])this.uv.push(...this.projectUV(p))
    else if(this.map)this.uv.push(startU,offset,u,offset,u,v+offset,startU,v+offset)
  }
  /** `even` leaves out the shade of the sides, for a strip or sign that is lit itself. */
  box(x:number,y:number,z:number,w:number,h:number,depth:number,color:number,even=false){
    const l=x-w/2,r=x+w/2,f=z-depth/2,b=z+depth/2,t=y+h
    const a:Point=[l,y,f],c:Point=[r,y,f],d:Point=[r,y,b],e:Point=[l,y,b]
    const A:Point=[l,t,f],C:Point=[r,t,f],D:Point=[r,t,b],E:Point=[l,t,b]
    const front=even?fullLight:frontLight,side=even?fullLight:sideLight
    this.quad(a,c,C,A,color,front)
    this.quad(e,d,D,E,color,front)
    this.quad(a,e,E,A,color,side)
    this.quad(c,d,D,C,color,side)
    // Continuous finishes own the contact plane, even in a different material batch.
    const roof=this.enclosure?.roof
    if(!roof||Math.fround(t)!==Math.fround(roof.height)||Math.max(-f,b)>Math.min(roof.half(l),roof.half(r))){
      this.quad(A,C,D,E,color)
    }
    if(y!==this.enclosure?.floor)this.quad(a,c,d,e,color,underLight)
  }
  finish(group:Group,opacity=1){
    return complete(this.finishing(group,opacity))
  }
  /** The same mesh, made in steps. */
  *finishing(group:Group,opacity=1):Work<()=>void>{
    const {street}=this,plain=this.plain&&opacity===1,solid=street||plain
    const material=solid?new MeshLambertMaterial({map:this.map??null,vertexColors:true,side:DoubleSide}):
      new MeshBasicMaterial({map:this.map??null,vertexColors:true,side:DoubleSide,fog:false,
        transparent:opacity<1,opacity,depthWrite:opacity===1,forceSinglePass:true})
    if(this.polished)material.userData.platformFloor=true
    if(plain)material.userData.ofRoom=true
    if(material instanceof MeshBasicMaterial&&opacity===1&&ownLight)dress(material,{outputNode:ownLight})
    const count=this.quads
    const p=this.buffers.positions.subarray(0,count*12),c=this.buffers.colors.subarray(0,count*12)
    if(street&&!this.map)likePlaster(c)
    const i=count*4>65535?new Uint32Array(count*6):new Uint16Array(count*6)
    yield
    for(let j=0,n=0;j<i.length;j+=6,n+=4){
      if(j%60000===59994)yield
      i[j]=i[j+3]=n
      i[j+1]=n+1
      i[j+2]=i[j+4]=n+2
      i[j+5]=n+3
    }
    // Resolve shared faces before the island's taper or track curvature separates their vertices.
    yield
    const project=this.world.inPlace??this.world
    const geometry=(yield* panelSteps({p,c,i,project},count,material))??new BufferGeometry()
    if(!geometry.index){
      const position=new Float32Array(p.length)
      const from:Point=[0,0,0]
      for(let j=0;j<p.length;j+=3){
        if(j%36000===35988)yield
        from[0]=p[j];from[1]=p[j+1];from[2]=p[j+2]
        const at=project(from)
        position[j]=at[0];position[j+1]=at[1];position[j+2]=at[2]
      }
      yield
      geometry.setAttribute('position',new BufferAttribute(position,3))
      geometry.setAttribute('color',new Float32BufferAttribute(c,3))
      geometry.setIndex(new BufferAttribute(i,1))
    }
    yield
    if(this.map)geometry.setAttribute('uv',new Float32BufferAttribute(this.uv,2))
    yield
    if(solid)yield* normalSteps(geometry)
    if(initialLevel.compact)yield* storingPanels(geometry)
    // Station callbacks can retain the builder after the mesh takes ownership.
    recycle(this.buffers)
    this.buffers=empty
    this.uv=[]
    this.quads=0
    geometry.userData.stationPanels=!street
    const mesh=new Mesh(geometry,material)
    mesh.receiveShadow=street
    mesh.visible=count>0
    group.add(mesh)
    const forget=material instanceof MeshBasicMaterial&&opacity===1&&ownLight?paintedHall(mesh):undefined
    yield
    return ()=>{forget?.();geometry.dispose();material.dispose()}
  }
}

export function* finishEach(batches:readonly Batch[],group:Group):Work<(()=>void)[]>{
  const release:(()=>void)[]=[]
  for(const batch of batches)release.push(yield* batch.finishing(group))
  return release
}
