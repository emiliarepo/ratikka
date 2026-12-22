import {storingPanels} from '../../view/packed.js'
import {panelSteps} from '../../view/panels.js'
import {complete,type Steps} from '../../view/works.js'
import {Color,BufferAttribute,BufferGeometry,Float32BufferAttribute,Mesh,MeshBasicMaterial,DoubleSide,Group,type Object3D,type Texture} from 'three'

const touch=typeof matchMedia==='function'?matchMedia('(pointer:coarse)'):undefined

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
  function world([x,y,z]:Point):Point{
    const p=mix(mix(d,c,x/length),mix(a,b,x/length),.5+z/(2*half(x)))
    return [p[0],p[1]+y,p[2]]
  }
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

const pendingPaint=new WeakMap<Texture,()=>Steps|void>()

export function paintPending(map:Texture){
  complete(paintSteps(map))
}

/** Paint a deferred picture, a sign at a time where its painter allows that. */
export function* paintSteps(map:Texture):Steps{
  const paint=pendingPaint.get(map)
  if(!paint)return
  const steps=paint()
  if(steps)yield* steps
  map.needsUpdate=true
  pendingPaint.delete(map)
  yield
}

const artwork=new WeakMap<Object3D,Texture[]>()

/** Paint everything a mesh is waiting for. */
export function* paintShape(mesh:Object3D):Steps{
  for(const map of artwork.get(mesh)??[])yield* paintSteps(map)
}

export function bindArtwork(mesh:Mesh,map?:Texture,reflection?:Texture){
  artwork.set(mesh,[map,reflection].filter(m=>m!==undefined))
  if(!(map&&pendingPaint.has(map))&&!(reflection&&pendingPaint.has(reflection)))return
  mesh.onBeforeRender=function(){
    if(map)paintPending(map)
    if(reflection)paintPending(reflection)
    this.onBeforeRender=Mesh.prototype.onBeforeRender
  }
}

const fullLight=[1,1,1,1],frontLight=[.58,.58,.87,.87],sideLight=[.4,.4,.66,.66],underLight=[.36,.36,.36,.36]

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

export class Batch {
  private tint=new Color()
  static paintOnFirstDraw(map:Texture,paint:()=>Steps|void){
    pendingPaint.set(map,paint)
  }

  private quads=0
  private buffers=empty
  private polished=false
  static platformFloor(world:(p:Point)=>Point,map:Texture,projectUV?:(p:Point)=>[number,number]){
    const batch=new Batch(world,map,undefined,projectUV)
    batch.polished=true
    return batch
  }
  private uv:number[]=[]
  constructor(private world:(p:Point)=>Point,private map?:Texture,private enclosure?:Enclosure,
              private projectUV?:(p:Point)=>[number,number]){}
  quad(a:Point,b:Point,c:Point,d:Point,color:number|readonly [number,number,number,number],light=fullLight,u=1,v=1,offset=0,startU=0){
    const at=this.quads++*12,base=this.tint
    if(at===this.buffers.positions.length){
      // Keep local coordinates and corner shades at full precision until clipping is complete.
      const size=Math.max(12*16,at*2)
      const next=spare.get(size)?.pop()??{positions:new Float64Array(size),colors:new Float64Array(size)}
      next.positions.set(this.buffers.positions)
      next.colors.set(this.buffers.colors)
      recycle(this.buffers)
      this.buffers=next
    }
    const {positions,colors}=this.buffers
    if(typeof color==='number')base.setHex(color)
    positions.set(a,at)
    positions.set(b,at+3)
    positions.set(c,at+6)
    positions.set(d,at+9)
    for(let j=0;j<4;j++){
      if(typeof color!=='number')base.setHex(color[j])
      const k=at+j*3
      colors[k]=base.r*light[j]
      colors[k+1]=base.g*light[j]
      colors[k+2]=base.b*light[j]
    }
    if(this.map&&this.projectUV)for(const p of [a,b,c,d])this.uv.push(...this.projectUV(p))
    else if(this.map)this.uv.push(startU,offset,u,offset,u,v+offset,startU,v+offset)
  }
  box(x:number,y:number,z:number,w:number,h:number,depth:number,color:number){
    const l=x-w/2,r=x+w/2,f=z-depth/2,b=z+depth/2,t=y+h
    const a:Point=[l,y,f],c:Point=[r,y,f],d:Point=[r,y,b],e:Point=[l,y,b]
    const A:Point=[l,t,f],C:Point=[r,t,f],D:Point=[r,t,b],E:Point=[l,t,b]
    this.quad(a,c,C,A,color,frontLight)
    this.quad(e,d,D,E,color,frontLight)
    this.quad(a,e,E,A,color,sideLight)
    this.quad(c,d,D,C,color,sideLight)
    // Continuous finishes own the contact plane, even in a different material batch.
    const roof=this.enclosure?.roof
    if(!roof||Math.fround(t)!==Math.fround(roof.height)||Math.max(-f,b)>Math.min(roof.half(l),roof.half(r))){
      this.quad(A,C,D,E,color)
    }
    if(y!==this.enclosure?.floor)this.quad(a,c,d,e,color,underLight)
  }
  finish(group:Group,opacity=1,reflection?:Texture){
    return complete(this.finishing(group,opacity,reflection))
  }
  /** The same mesh, made in steps. */
  *finishing(group:Group,opacity=1,reflection?:Texture):Steps<()=>void>{
    const material=new MeshBasicMaterial({map:this.map??null,vertexColors:true,side:DoubleSide,fog:false,
      transparent:opacity<1,opacity,depthWrite:opacity===1,forceSinglePass:true})
    if(this.polished)material.userData.platformFloor=true
    const count=this.quads
    const p=this.buffers.positions.subarray(0,count*12),c=this.buffers.colors.subarray(0,count*12)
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
    const geometry=(yield* panelSteps({p,c,i,project:this.world},count,material))??new BufferGeometry()
    if(!geometry.index){
      const position=new Float32Array(p.length)
      const from:Point=[0,0,0]
      for(let j=0;j<p.length;j+=3){
        if(j%36000===35988)yield
        from[0]=p[j];from[1]=p[j+1];from[2]=p[j+2]
        const at=this.world(from)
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
    yield
    if(touch?.matches)yield* storingPanels(geometry)
    // Station callbacks can retain the builder after the mesh takes ownership.
    recycle(this.buffers)
    this.buffers=empty
    this.quads=this.uv.length=0
    const mesh=new Mesh(geometry,material)
    bindArtwork(mesh,this.map,reflection)
    group.add(mesh)
    yield
    return ()=>{geometry.dispose();material.dispose()}
  }
}

export function* finishEach(batches:readonly Batch[],group:Group):Steps<(()=>void)[]>{
  const release:(()=>void)[]=[]
  for(const batch of batches)release.push(yield* batch.finishing(group))
  return release
}
