import type {Point} from '../../parts/platforms/frame.js'

export type Face=[Point,Point,Point]
const EPS=1e-6
const sameLevel=.18
const cross=([ax,,az]:Point,[bx,,bz]:Point,x:number,z:number)=>(bx-ax)*(z-az)-(bz-az)*(x-ax)

export function triangleHeight([a,b,c]:Face,x:number,z:number){
  const area=cross(a,b,c[0],c[2])
  if(Math.abs(area)<EPS)return undefined
  const p=cross(b,c,x,z)/area,q=cross(c,a,x,z)/area,r=1-p-q
  return Math.min(p,q,r)>=-EPS?p*a[1]+q*b[1]+r*c[1]:undefined
}

function edgeDistance(a:Point,b:Point,x:number,z:number){
  const u=b[0]-a[0],v=b[2]-a[2]
  const t=Math.max(0,Math.min(1,((x-a[0])*u+(z-a[2])*v)/(u*u+v*v)))
  return Math.hypot(x-a[0]-u*t,z-a[2]-v*t)
}

// Single elevated sheet; NOT a replacement for terrain or a state
// transition from the ordinary walk scene. Use the same surveyed faces
// for drawing and height. Never select this merely because it is higher.
export function makeHelmaSurface(faces:Face[]){
  if(!faces.length)throw Error('No Helmakuja faces')
  const seams=new Map<string,{ab:[Point,Point];count:number}>()
  const key=(p:Point)=>Math.round(p[0]*1000)+':'+Math.round(p[2]*1000)
  for(const [a,b,c] of faces){
    if(![...a,...b,...c].every(Number.isFinite)||Math.abs(cross(a,b,c[0],c[2]))<EPS)
      throw Error('Invalid Helmakuja triangle')
    for(const [u,v] of [[a,b],[b,c],[c,a]] as [Point,Point][]){
      const U=key(u),V=key(v),p=U<V?u:v,q=U<V?v:u,k=U<V?U+'|'+V:V+'|'+U,edge=seams.get(k)
      if(!edge){seams.set(k,{ab:[p,q],count:1});continue}
      if(++edge.count>2||Math.abs(edge.ab[0][1]-p[1])>.005||Math.abs(edge.ab[1][1]-q[1])>.005)
        throw Error('Incompatible Helmakuja seam')
    }
  }
  const perimeter=[...seams.values()].filter(e=>e.count===1).map(e=>e.ab)
  if(!perimeter.length)throw Error('Helmakuja surface has no boundary')
  function height(x:number,z:number){
    let h:number|undefined
    for(const f of faces){
      const y=triangleHeight(f,x,z)
      if(y===undefined)continue
      if(h!==undefined&&Math.abs(h-y)>.005)return undefined
      h=y
    }
    return h
  }
  function contact([x,y,z]:Point,radius=.32){
    if(![x,y,z,radius].every(Number.isFinite)||radius<0)return
    const h=height(x,z)
    if(h===undefined||Math.abs(h-y)>sameLevel)return
    if(perimeter.some(([a,b])=>edgeDistance(a,b,x,z)<radius+EPS))return
    return h
  }
  function move(from:Point,x:number,z:number,radius=.32):Point|undefined{
    let y=contact(from,radius)
    const length=Math.hypot(x-from[0],z-from[2])
    if(y===undefined||!Number.isFinite(length)||length>2)return
    const n=Math.max(1,Math.ceil(length/.08))
    for(let i=1;i<=n;i++){
      const t=i/n,h=contact([from[0]+(x-from[0])*t,y,from[2]+(z-from[2])*t],radius)
      if(h===undefined||Math.abs(h-y)>length/n*.1+EPS)return // conservative study slope bound, not an access claim
      y=h
    }
    return [x,y,z]
  }
  return {faces,perimeter,height,contact,move}
}
