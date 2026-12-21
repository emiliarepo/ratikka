import {panelGeometry} from '../../view/panels.js'
import {Color,BufferAttribute,BufferGeometry,Float32BufferAttribute,Mesh,MeshBasicMaterial,DoubleSide,Group,type Texture} from 'three'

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

const pendingPaint=new WeakMap<Texture,()=>void>()

export function paintPending(map:Texture){
  const paint=pendingPaint.get(map)
  if(!paint)return
  paint()
  map.needsUpdate=true
  pendingPaint.delete(map)
}

export function bindArtwork(mesh:Mesh,map?:Texture,reflection?:Texture){
  if(!(map&&pendingPaint.has(map))&&!(reflection&&pendingPaint.has(reflection)))return
  mesh.onBeforeRender=function(){
    if(map)paintPending(map)
    if(reflection)paintPending(reflection)
    this.onBeforeRender=Mesh.prototype.onBeforeRender
  }
}

const fullLight=[1,1,1,1],frontLight=[.58,.58,.87,.87],sideLight=[.4,.4,.66,.66],underLight=[.36,.36,.36,.36]

export class Batch {
  private tint=new Color()
  static paintOnFirstDraw(map:Texture,paint:()=>void){
    pendingPaint.set(map,paint)
  }

  private positions:number[]=[]
  private panels:number[]=[]
  private polished=false
  static platformFloor(world:(p:Point)=>Point,map:Texture,projectUV?:(p:Point)=>[number,number]){
    const batch=new Batch(world,map,undefined,projectUV)
    batch.polished=true
    return batch
  }
  private colors:number[]=[]
  private uv:number[]=[]
  private indices:number[]=[]
  constructor(private world:(p:Point)=>Point,private map?:Texture,private enclosure?:Enclosure,
              private projectUV?:(p:Point)=>[number,number]){}
  quad(a:Point,b:Point,c:Point,d:Point,color:number|readonly [number,number,number,number],light=fullLight,u=1,v=1,offset=0,startU=0){
    const i=this.positions.length/3,base=this.tint
    if(typeof color==='number')base.setHex(color)
    if(!this.map)this.panels.push(this.indices.length)
    this.positions.push(a[0],a[1],a[2],b[0],b[1],b[2],c[0],c[1],c[2],d[0],d[1],d[2])
    for(let j=0;j<4;j++){
      if(typeof color!=='number')base.setHex(color[j])
      this.colors.push(base.r*light[j],base.g*light[j],base.b*light[j])
    }
    if(this.map&&this.projectUV)for(const p of [a,b,c,d])this.uv.push(...this.projectUV(p))
    else if(this.map)this.uv.push(startU,offset,u,offset,u,v+offset,startU,v+offset)
    this.indices.push(i,i+1,i+2,i,i+2,i+3)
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
    const material=new MeshBasicMaterial({map:this.map??null,vertexColors:true,side:DoubleSide,fog:false,
      transparent:opacity<1,opacity,depthWrite:opacity===1,forceSinglePass:true})
    if(this.polished)material.userData.platformFloor=true
    const p=this.positions
    // Resolve shared faces before the island's taper or track curvature separates their vertices.
    const geometry=panelGeometry({p,c:this.colors,i:this.indices,project:this.world},this.panels,material)??new BufferGeometry()
    if(!geometry.index){
      const position=new Float32Array(p.length)
      for(let j=0;j<p.length;j+=3)position.set(this.world([p[j],p[j+1],p[j+2]]),j)
      geometry.setAttribute('position',new BufferAttribute(position,3))
      geometry.setAttribute('color',new Float32BufferAttribute(this.colors,3))
      geometry.setIndex(this.indices)
    }
    if(this.map)geometry.setAttribute('uv',new Float32BufferAttribute(this.uv,2))
    // Station callbacks can retain the builder after the mesh takes ownership.
    this.positions.length=this.colors.length=this.indices.length=this.panels.length=this.uv.length=0
    const mesh=new Mesh(geometry,material)
    bindArtwork(mesh,this.map,reflection)
    group.add(mesh)
    return ()=>{geometry.dispose();material.dispose()}
  }
}
