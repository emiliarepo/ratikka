import {paintedSteps} from './panels.js'
import {Slim,slimmed} from './slim.js'
import {complete} from '../core/works.js'
import * as T from 'three'
import type {Point,Pose} from '../core/route.js'

export type {Point}
export type LinePose=Pick<Pose,'x'|'y'|'z'|'tx'|'tz'>
export type Vertex=readonly [x:number,y:number,z:number,...detail:number[]]
export type Ink=T.ColorRepresentation | Pick<T.Color,'r'|'g'|'b'>

function withCleanup<O extends T.Object3D>(object:O,dispose:()=>void){
  const userData:Record<string,unknown> & {dispose:()=>void}=Object.assign(object.userData,{dispose})
  return Object.assign(object,{userData})
}

const up=new T.Vector3(0,1,0),v=new T.Vector3(),u=new T.Vector3()
const hex=new Map<number|string,T.Color>()
function rgb(c:Ink){
  if(typeof c==='object')return c
  let color=hex.get(c)
  if(!color)hex.set(c,color=new T.Color(c))
  return color
}
export const add=(a:Vertex,b:Vertex):Point=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]]
export const lerp3=(a:Vertex,b:Vertex,u:number):Point=>[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u,a[2]+(b[2]-a[2])*u]
export const xyz=(p:LinePose,r=0,h=0,along=0):Point=>[p.x-p.tz*r+p.tx*along,p.y+h,p.z+p.tx*r+p.tz*along]
export class Batch {
  private panels:number[]=[]
  private slim=new Slim()
  p:number[]=[]
  c:number[]=[]
  i:number[]=[]
  clear(){this.p=[];this.c=[];this.i=[];this.panels=[];this.slim.clear()}
  /** What has been drawn since vertex `from` runs from `a` to `b`. */
  private along(from:number,a:Vertex,b:Vertex){this.slim.note(this.p,from,this.p.length/3,a,b)}
  vertex(p:Vertex,color:Ink){
    this.p.push(p[0],p[1],p[2])
    const c=rgb(color)
    this.c.push(c.r,c.g,c.b)
  }
  quad(a:Vertex,b:Vertex,c:Vertex,d:Vertex,ink:Ink){
    const j=this.p.length/3
    this.vertex(a,ink);this.vertex(b,ink);this.vertex(c,ink);this.vertex(d,ink)
    this.panels.push(this.i.length)
    this.i.push(j,j+1,j+2,j,j+2,j+3)
  }
  stripe(a:LinePose,b:LinePose,l:number,r:number,top:number,color:Ink,bottom=top){
    this.quad(xyz(a,l,top),xyz(a,r,bottom),xyz(b,r,bottom),xyz(b,l,top),color)
  }
  axis(p:LinePose,x:number,y:number,z:number,width:number,height:number,depth:number,color:Ink){
    const lo=x-width*.5,hi=x+width*.5,h=y+height*.5,t=y-height*.5
    const l=z-depth*.5,r=z+depth*.5
    const A=xyz(p,lo,t,l), B=xyz(p,hi,t,l), C=xyz(p,hi,t,r),D=xyz(p,lo,t,r)
    const E=xyz(p,lo,h,l), F=xyz(p,hi,h,l), G=xyz(p,hi,h,r),H=xyz(p,lo,h,r),from=this.p.length/3
    this.quad(E,F,G,H,color);this.quad(D,C,B,A,color)
    this.quad(A,B,F,E,color);this.quad(B,C,G,F,color);this.quad(C,D,H,G,color);this.quad(D,A,E,H,color)
    // The longest side is the way it runs.
    if(height>=width&&height>=depth)this.along(from,xyz(p,x,t,z),xyz(p,x,h,z))
    else if(width>=depth)this.along(from,xyz(p,lo,y,z),xyz(p,hi,y,z))
    else this.along(from,xyz(p,x,y,l),xyz(p,x,y,r))
  }
  beam(a:Vertex,b:Vertex,w:number,h:number,color:Ink){
    const ax=v.fromArray(a),delta=u.fromArray(b).sub(ax)
    const len=delta.length()
    if(len<.0005)return
    delta.normalize()
    const right=wDir.crossVectors(delta,Math.abs(delta.y)>.995?fallback:up).normalize().multiplyScalar(w*.5)
    const above=hDir.crossVectors(right,delta).normalize().multiplyScalar(h*.5)
    const at=(p:Vertex,dx:number,dy:number):Point=>[
      p[0]+dx*right.x+dy*above.x,
      p[1]+dx*right.y+dy*above.y,
      p[2]+dx*right.z+dy*above.z]
    const A=at(a,-1,-1),B=at(a,1,-1),C=at(a,1,1),D=at(a,-1,1)
    const E=at(b,-1,-1),F=at(b,1,-1),G=at(b,1,1),H=at(b,-1,1),from=this.p.length/3
    this.quad(A,B,C,D,color);this.quad(E,H,G,F,color)
    this.quad(A,E,F,B,color);this.quad(B,F,G,C,color)
    this.quad(C,G,H,D,color);this.quad(D,H,E,A,color)
    this.along(from,a,b)
  }
  /** A post of `n` sides on `a`. It stands upright unless its top is somewhere else. */
  post(a:Vertex,r:number,height:number,color:Ink,topR=r,n=8,top:Vertex=[a[0],a[1]+height,a[2]]){
    const pts:[Point,Point][]=[],from=this.p.length/3
    for(let i=0;i<n;++i){
      const theta=i*Math.PI*2/n
      const x=Math.cos(theta),z=Math.sin(theta)
      pts.push([[a[0]+r*x,a[1],a[2]+r*z],[top[0]+topR*x,top[1],top[2]+topR*z]])
    }
    for(let i=0;i<n;++i){
      const [a,b]=pts[i],[c,d]=pts[(i+1)%n]
      this.quad(a,b,d,c,color)
    }
    this.along(from,a,top)
  }
  wire(a:Vertex,b:Vertex,r:number,color:Ink){
    const from=this.p.length/3
    this.quad([a[0],a[1]-r,a[2]],[b[0],b[1]-r,b[2]],[b[0],b[1]+r,b[2]],[a[0],a[1]+r,a[2]],color)
    const dx=b[0]-a[0],dz=b[2]-a[2],f=r/(Math.hypot(dx,dz)||1)
    this.quad([a[0]-dz*f,a[1],a[2]+dx*f],[b[0]-dz*f,b[1],b[2]+dx*f],
      [b[0]+dz*f,b[1],b[2]-dx*f],[a[0]+dz*f,a[1],a[2]-dx*f],color)
    this.along(from,a,b)
  }
  mesh<M extends T.Material | T.Material[]>(mat:M,name:string,shadow=false){
    return complete(this.meshing(mat,name,shadow))
  }
  /** The same mesh, made in steps. */
  *meshing<M extends T.Material | T.Material[]>(mat:M,name:string,shadow=false){
    if(!this.i.length)return null
    const thin=this.slim.corners(this.p.length/3),g=yield* paintedSteps({p:this.p,c:this.c,i:this.i,thin},this.panels,mat)
    if(!g.hasAttribute('thin'))slimmed(g,thin)
    this.clear()
    yield
    g.computeBoundingSphere()
    const o=new T.Mesh(g,mat)
    o.name=name;o.castShadow=shadow;o.receiveShadow=true
    return withCleanup(o,()=>g.dispose())
  }
  add<M extends T.Material | T.Material[]>(group:T.Object3D,mat:M,name:string,shadow=false){
    return complete(this.adding(group,mat,name,shadow))
  }
  *adding<M extends T.Material | T.Material[]>(group:T.Object3D,mat:M,name:string,shadow=false){
    const mesh=yield* this.meshing(mat,name,shadow)
    if(mesh)group.add(mesh)
    return mesh
  }
}
/** One patch per object, in the same frame as the object. */
export function footprint(batch:Batch,at:T.Matrix4,w:number,l:number,centre:number){
  const first=batch.p.length/3
  for(const [r,g] of [[0,0],[0,1],[1,1],[1,0]]){
    const p=new T.Vector3((2*r-1)*w,.028,(2*g-1)*l).applyMatrix4(at)
    batch.vertex([p.x,p.y,p.z],{r,g,b:centre})
  }
  batch.i.push(first,first+1,first+2,first,first+2,first+3)
}

const wDir=new T.Vector3(),hDir=new T.Vector3(),fallback=new T.Vector3(0,0,1)
export function group(name:string){
  const root=new T.Group()
  root.name=name
  return withCleanup(root,()=>{
    for(const child of root.children){
      const data:Record<string,unknown>=child.userData
      if(typeof data.dispose==='function')data.dispose()
    }
    root.clear()
  })
}
export function linePose(x:number,y:number,z:number,theta:number):LinePose{
  return {x,y,z,tx:Math.cos(theta),tz:Math.sin(theta)}
}
export const paint=(props:T.MeshLambertMaterialParameters={})=>new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,...props})
export const porcelain=()=>new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,shininess:39,specular:0x343737})
