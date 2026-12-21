// Closed-sided boxes standing on a roof: lift machine rooms and chimneys.
// Coordinates are tile-local centimetres.
import type {Cap} from './pitched.js'

type Tri=Int16Array|Int32Array
interface Stand {
  // Centre and size along and across the ridge of the cap.
  readonly u:number;readonly v:number;readonly length:number;readonly width:number
  readonly low:number;readonly high:number
}

export function onCap(tri:Tri,cap:Cap,x:number,z:number){
  return cap.triangles.some(q=>{
    let sign=0
    for(let j=0;j<9;j+=3){
      const e=q+(j+3)%9,s=(tri[e]-tri[q+j])*(z-tri[q+j+2])-(tri[e+2]-tri[q+j+2])*(x-tri[q+j])
      if(s&&sign*s<0)return false
      if(s)sign=s
    }
    return true
  })
}

export function stand(tri:Tri,cap:Cap,items:readonly Stand[]){
  const out:number[]=[]
  for(const {u,v,length,width,low,high} of items){
    const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{
      const s=cap.u+u+a*length/2,t=cap.v+v+b*width/2
      return [Math.round(s*cap.dx-t*cap.dz),Math.round(s*cap.dz+t*cap.dx)]
    })
    if(!corners.every(([x,z])=>onCap(tri,cap,x,z)))continue
    corners.forEach(([x,z],i)=>{
      const [a,c]=corners[(i+1)%4]
      out.push(x,low,z,x,high,z,a,high,c,x,low,z,a,high,c,a,low,c)
    })
    const [p,q,r,s]=corners
    out.push(p[0],high,p[1],r[0],high,r[1],q[0],high,q[1],p[0],high,p[1],s[0],high,s[1],r[0],high,r[1])
  }
  return new Int32Array(out)
}
