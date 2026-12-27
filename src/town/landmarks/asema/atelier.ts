import {complete} from '../../../core/works.js'
import {paintedSteps} from '../../../render/panels.js'
import * as T from 'three'

// Wall coordinates are metres right, up and out, as seen from the street.
// Keep batches independent of wall frames so even small ornaments share a draw.
export const stone=0xc5a08e, light=0xdfbdab, shade=0x997970, plinth=0x866963
export const brass=0xb59465, bronze=0x473b32, ink=0x282731, slate=0x505664
export const copper=0x77b09f, edge=0xb4d5ba, seam=0x365957, cream=0xf2dda8
export const {PI,sin,cos,sqrt}=Math
export const noise=(i: number)=>.5+.5*sin(78.23*sin(17.553*i+.3))

export type Point3 = readonly [x: number,y: number,z: number,shade?: number]
export type LoftSlice = readonly [x: number,y: number,z: number,radius: number,depth?: number]
/** An opening in a wall: its middle, half its width, its sill and its head. */
export type Opening=readonly [x:number,half:number,sill:number,head:number]
interface Batch {xyz: number[]; rgb: number[]; idx: number[]; panels:number[]}

export function atelier(group: T.Group){
  const parts=new Map<string,Batch>(), tint=new T.Color()
  let ox=0,oz=0,u=1,v=0
  function wall(x: number,z: number,angle=0){ox=x;oz=z;u=cos(angle);v=sin(angle)}
  function point(x: number,y: number,z: number): [number,number,number]{return [ox+x*u-z*v,y,oz+x*v+z*u]}
  function batch(name: string): Batch{
    const existing=parts.get(name)
    if(existing)return existing
    const created: Batch={xyz:[],rgb:[],idx:[],panels:[]}
    parts.set(name,created)
    return created
  }
  function face(c: number,a: Point3,b: Point3,d: Point3,e: Point3 | null=null,layer='stone'){
    const {xyz,rgb,idx,panels}=batch(layer),i=xyz.length/3
    tint.setHex(c)
    for(const [x,y,z,k=1] of e?[a,b,d,e]:[a,b,d]){
      xyz.push(ox+x*u-z*v,y,oz+x*v+z*u)
      rgb.push(tint.r*k,tint.g*k,tint.b*k)
    }
    if(e)panels.push(idx.length)
    idx.push(i,i+1,i+2)
    if(e)idx.push(i,i+2,i+3)
  }
  function panel(x: number,w: number,y: number,h: number,z: number,c: number,layer?: string,lo=1,hi=lo){
    const l=x-w/2,r=x+w/2
    face(c,[l,y,z,lo],[r,y,z,lo],[r,h,z,hi],[l,h,z,hi],layer)
  }
  /** A panel with openings side by side. */
  function pierced(l: number,r: number,y: number,h: number,z: number,c: number,openings: readonly Opening[],layer?: string){
    let at=l
    const strip=(a: number,b: number,low: number,high: number)=>{if(b-a>.001&&high-low>.001)panel((a+b)/2,b-a,low,high,z,c,layer)}
    for(const [x,half,sill,head] of [...openings].sort((a,b)=>a[0]-b[0])){
      strip(at,x-half,y,h)
      strip(x-half,x+half,y,Math.max(y,sill))
      strip(x-half,x+half,head,h)
      at=x+half
    }
    strip(at,r,y,h)
  }
  // Returns to the wall on all four sides. The back is optional for freestanding parts.
  function block(x: number,w: number,y: number,h: number,z: number,t: number,c: number,closed=false){
    const l=x-w/2,r=x+w/2
    panel(x,w,y,h,z,c)
    face(c,[l,y,t,.56],[l,y,z],[l,h,z],[l,h,t,.56])
    face(c,[r,y,z],[r,y,t,.56],[r,h,t,.56],[r,h,z])
    face(c,[l,h,z],[r,h,z],[r,h,t],[l,h,t])
    face(c,[l,y,t,.58],[r,y,t,.58],[r,y,z,.82],[l,y,z,.82])
    if(closed)panel(x,w,y,h,t,c)
  }
  function bar(x: number,y: number,X: number,Y: number,w: number,z: number,c: number,layer?: string){
    const r=w/(2*Math.hypot(X-x,Y-y)),a=(Y-y)*r,b=(x-X)*r
    face(c,[x+a,y+b,z],[X+a,Y+b,z],[X-a,Y-b,z],[x-a,y-b,z],layer)
  }
  function ring(x: number,y: number,r: number,R: number,z: number,t: number,c: number,n=32,start=0,end=2*PI,layer?: string){
    const p=(a: number,k: number,d: number): Point3=>[x+k*cos(a),y+k*sin(a),d]
    for(let i=0;i<n;i++){
      const a=start+(end-start)*i/n,b=start+(end-start)*(i+1)/n
      face(c,p(a,r,z),p(a,R,t),p(b,R,t),r?p(b,r,z):null,layer)
    }
  }
  // Horizontal elliptical sections, specified from the ground up.
  function loft(rows: readonly LoftSlice[],c: number,n=12,layer?: string,phase=PI/n){
    const p=([x,y,z,r,d=r]: LoftSlice,a: number): Point3=>[x+r*cos(a),y,z+d*sin(a)]
    for(let j=1;j<rows.length;j++)for(let i=0;i<n;i++){
      const a=i*2*PI/n+phase,b=(i+1)*2*PI/n+phase
      const lower=rows[j-1],upper=rows[j]
      if(!upper[3])face(c,p(lower,a),p(upper,a),p(lower,b),null,layer)
      else face(c,p(lower,a),p(upper,a),p(upper,b),lower[3]?p(lower,b):null,layer)
    }
  }
  function finish(mode:'render'|'solids'='render'){return complete(finishing(mode))}
  function* finishing(mode:'render'|'solids'='render'){
    const materials: Partial<Record<string,T.MeshLambertMaterial>>={}
    for(const [name,{xyz,rgb,idx,panels}] of parts){
      const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
      const geo=yield* paintedSteps({p:xyz,c:rgb,i:idx},mode==='render'?panels:[],mat)
      const mesh=new T.Mesh(geo,mat)
      mesh.name='Asema · '+name
      mesh.castShadow=mesh.receiveShadow=name==='stone'
      group.add(mesh)
      materials[name]=mat
    }
    parts.clear()
    return materials
  }
  return {wall,point,face,panel,pierced,block,bar,ring,loft,finish,finishing}
}
