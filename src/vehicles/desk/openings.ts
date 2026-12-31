import {ClampToEdgeWrapping,Data3DTexture,DataUtils,HalfFloatType,LinearFilter,RGBAFormat,type BufferGeometry} from 'three'
import type {Node} from 'three/webgpu'
import {texture3D,vec3} from 'three/tsl'
import type {Work} from '../../core/works.js'
import type {Opening} from './light.js'

type V3=Node<'vec3'>
/** The part of a cab that is looked at, in metres from its tip: its lowest corner, points of the grid along each axis and metres between them. */
const LOW=[-1.3,.3,-.1] as const,POINTS=[27,25,21] as const,GAP=.1
/** Metres between the places of the finer grid that knows what is solid. */
const FINE=.025
const RAYS=128
/** The ways out: up through the windscreen, down through it, and through the windows on the left and on the right. */
export const WAYS=4
/** A ray through the windscreen that climbs by more than this meets houses and sky, any other one the street. */
const CLIMB=.12

/** How far a ray goes until it leaves the cab, and through which of the ways, or nothing where a wall is in its way.
 * It is what `leaves` in light.ts does for the sun, with a hard edge. */
export function exitOf({rake,bow,width,foot,top,side}:Opening,[x,y,z]:readonly number[],[u,v,w]:readonly number[]):readonly [far:number,way:number]|undefined{
  const bend=(at:number)=>Math.min(at*at,width*width)*bow,flat=(curve:number)=>(z-rake*(y-.97)-curve)/(v*rake-w)
  if(w-v*rake<-.02){
    const t=flat(bend(x+u*flat(bend(x)))),h=y+v*t
    if(t>0&&Math.abs(x+u*t)<width&&h>foot&&h<top)return [t,v>CLIMB?0:1]
  }
  if(Math.abs(u)<.02)return
  const t=(width+.09-x*Math.sign(u))/Math.abs(u),h=y+v*t,along=z+w*t
  if(t>0&&h>side&&h<top&&along>rake*(h-.97)+bow*width*width+.09&&along<1.62)return [t,u<0?2:3]
}

/** Which of the small cubes of a cab hold something. */
function* solids(geometry:BufferGeometry):Work<(x:number,y:number,z:number)=>boolean>{
  const size=POINTS.map(n=>Math.ceil(n*GAP/FINE)),[a,b,c]=size,full=new Uint8Array(a*b*c),{position}=geometry.attributes,index=geometry.index
  const cell=(x:number,y:number,z:number)=>{
    const i=Math.floor((x-LOW[0])/FINE),j=Math.floor((y-LOW[1])/FINE),k=Math.floor((z-LOW[2])/FINE)
    return i<0||j<0||k<0||i>=a||j>=b||k>=c?-1:i+a*(j+b*k)
  }
  const count=index?.count??position.count,at=(n:number)=>{const i=index?index.getX(n):n;return [position.getX(i),position.getY(i),position.getZ(i)] as const}
  for(let n=0;n+2<count;n+=3){
    if(n%1500===0)yield
    const p=at(n),q=at(n+1),r=at(n+2),long=Math.max(Math.hypot(q[0]-p[0],q[1]-p[1],q[2]-p[2]),Math.hypot(r[0]-p[0],r[1]-p[1],r[2]-p[2]),Math.hypot(r[0]-q[0],r[1]-q[1],r[2]-q[2]))
    const steps=Math.max(1,Math.ceil(long/FINE*1.5))
    for(let i=0;i<=steps;i++)for(let j=0;j<=steps-i;j++){
      const s=i/steps,t=j/steps,o=1-s-t,to=cell(p[0]*o+q[0]*s+r[0]*t,p[1]*o+q[1]*s+r[1]*t,p[2]*o+q[2]*s+r[2]*t)
      if(to>=0)full[to]=1
    }
  }
  return (x:number,y:number,z:number)=>{const at=cell(x,y,z);return at>=0&&full[at]===1}
}

/** For places all over a cab, how much of the outside each of its windows shows there and in which direction. Worked out once from the shape of
 * the cab, so that light comes in only where there is glass, and it is dark below the desk and behind the seat. In XYZ stands the sum of all ways to
 * the light, by which a face that looks along `n` gets their product with `n`, and in W the share of the whole sphere. */
export function* seenOutside(geometry:BufferGeometry,opening:Opening):Work<Float32Array>{
  const [a,b,c]=POINTS,out=new Float32Array(a*b*c*WAYS*4),solid=yield* solids(geometry)
  const rays=Array.from({length:RAYS},(_,i)=>{
    const h=(i+.5)/RAYS*2-1,r=Math.sqrt(1-h*h),turn=i*2.399963
    return [Math.cos(turn)*r,h,Math.sin(turn)*r] as const
  })
  for(let k=0;k<c;k++)for(let j=0;j<b;j++){
    for(let i=0;i<a;i++){
      const from=[LOW[0]+(i+.5)*GAP,LOW[1]+(j+.5)*GAP,LOW[2]+(k+.5)*GAP]
      for(const ray of rays){
        const exit=exitOf(opening,from,ray)
        if(!exit)continue
        const [far,way]=exit
        let clear=true
        // The seal and the frame of a window lie right beside its glass.
        for(let t=FINE*1.5;clear&&t<far-.04;t+=FINE)clear=!solid(from[0]+ray[0]*t,from[1]+ray[1]*t,from[2]+ray[2]*t)
        if(!clear)continue
        const at=(i+a*way+a*WAYS*(j+b*k))*4
        for(let n=0;n<3;n++)out[at+n]+=ray[n]*4/RAYS
        out[at+3]+=1/RAYS
      }
    }
    yield
  }
  return out
}

function grid(data:Uint16Array,a:number,b:number,c:number){
  const map=new Data3DTexture(data,a,b,c)
  Object.assign(map,{format:RGBAFormat,type:HalfFloatType,minFilter:LinearFilter,magFilter:LinearFilter,wrapS:ClampToEdgeWrapping,wrapT:ClampToEdgeWrapping,wrapR:ClampToEdgeWrapping,needsUpdate:true})
  return map
}
/** Stands in until a cab has its own. */
export const nothingSeen=grid(new Uint16Array(4),1,1,1)
export function* openingsMap(geometry:BufferGeometry,opening:Opening):Work<Data3DTexture>{
  const seen=yield* seenOutside(geometry,opening)
  return grid(Uint16Array.from(seen,DataUtils.toHalfFloat),POINTS[0]*WAYS,POINTS[1],POINTS[2])
}
/** Milliseconds of a picture that this work may take, and seconds until its light is all there. */
const SLICE=3,FADE=1
/** What the windows of one cab let in. It takes half a second to work out, so that is done a little in each picture once somebody sits in the cab, and
 * then the light fades in. Until then the cab has the light that all other steps have. */
export class Daylight {
  map=nothingSeen
  /** How much of its light is there, from 0 to 1. */
  readonly there={value:0}
  private work?:Work<Data3DTexture>
  private last=0
  constructor(geometry:BufferGeometry,opening:Opening){this.work=openingsMap(geometry,opening)}
  get done(){return this.there.value===1}
  /** Called in each picture that is seen from the cab. */
  bring(now:()=>number=()=>performance.now()){
    if(this.done)return
    const start=now()
    // A picture that took long does not make the light jump.
    if(!this.work)this.there.value=Math.min(1,this.there.value+Math.min(50,start-this.last)/1000/FADE)
    this.last=start
    while(this.work&&now()-start<SLICE){
      const step=this.work.next()
      if(!step.done)continue
      this.map=step.value
      this.work=undefined
    }
  }
  dispose(){
    this.work=undefined
    if(this.map!==nothingSeen)this.map.dispose()
  }
}

/** What `seenOutside` found at a place, for each of the ways. */
export const reader=(map:ReturnType<typeof texture3D>)=>(at:V3)=>{
  const cell=at.sub(vec3(...LOW)).div(GAP).clamp(vec3(.5),vec3(POINTS[0]-.5,POINTS[1]-.5,POINTS[2]-.5)).toVar()
  return Array.from({length:WAYS},(_,way)=>{
    const place=vec3(cell.x.add(way*POINTS[0]).div(POINTS[0]*WAYS),cell.y.div(POINTS[1]),cell.z.div(POINTS[2]))
    return (map.sample(place as never) as unknown as {level(l:number):Node<'vec4'>}).level(0)
  })
}
