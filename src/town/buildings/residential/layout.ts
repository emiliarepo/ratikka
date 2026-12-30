import type {Building} from '../../ground/spatial.js'

export type ResidenceKind=
  |'apartment'|'waterfront'|'modern'|'office'
  |'classic'|'jugend'|'functional'|'timber'|'campus'|'civic'
export interface Residence {
  tri:Building['tri'];rings:Building['rings'];kind:ResidenceKind;seed:number;base:number;top:number
  mesh?:boolean;floors?:number|null;year?:number|null
}
interface Point {x:number;y:number;z:number}
type FacePoint=Point & {id:string}
type WallPoint=FacePoint & {u:number}
export interface Plane {
  dx:number;dz:number;lo:number;hi:number;top:number
  faces:WallPoint[][];count:number;pitch:number
}
interface Lantern extends Point {r:number;dx:number;dz:number}

// Mirror fillBuilding's plane key and floor estimate, including short faces.
// Work in metres relative to the tile centre until the instance is placed.
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(x,b))
function hash(v:number){
  v=Math.imul(v^v>>>16,0x7feb352d)
  v=Math.imul(v^v>>>15,0x846ca68b)
  return (v^v>>>16)>>>0
}

export function layout(b:Omit<Residence,'tri'> & {tri:Int16Array|Int32Array},bayOverride?:number){
  const a=b.tri,planes=new Map<number,Plane>(),edges=new Set<string>()
  let lantern:Lantern|null=null
  for(let q=0;q<a.length;q+=9){
    const ux=a[q+3]-a[q],uy=a[q+4]-a[q+1],uz=a[q+5]-a[q+2]
    const vx=a[q+6]-a[q],vy=a[q+7]-a[q+1],vz=a[q+8]-a[q+2]
    const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx
    const l=Math.hypot(nx,ny,nz)
    if(l<1)continue
    const pts:FacePoint[]=[]
    for(let i=q;i<q+9;i+=3)pts.push({x:a[i]*.01,y:a[i+1]*.01,z:a[i+2]*.01,id:a[i]+','+a[i+1]+','+a[i+2]})
    if(Math.abs(ny)>.29*l){
      if(pts.some(v=>v.y<b.base+9))continue
      for(let j=0;j<3;j++){
        const s=pts[j].id,t=pts[(j+1)%3].id
        edges.add(s+'|'+t);edges.add(t+'|'+s)
      }
      // The incircle guarantees support across the entire lantern footprint.
      if(pts.some(v=>v.y<b.top-.16)||Math.abs(ny)<.99996*l)continue
      const w=pts.map((_,j)=>{
        const s=pts[(j+1)%3],t=pts[(j+2)%3]
        return Math.hypot(s.x-t.x,s.z-t.z)
      })
      const perimeter=w[0]+w[1]+w[2],r=Math.abs(ny)*.0001/perimeter
      if(r>2.65&&(!lantern||lantern.r<r)){
        const centre=(k:keyof Point)=>pts.reduce((a,v,i)=>a+v[k]*w[i],0)/perimeter
        lantern={x:centre('x'),z:centre('z'),y:centre('y'),r,dx:ux*.01/w[2],dz:uz*.01/w[2]}
      }
      continue
    }
    const theta=Math.round(Math.atan2(nx,nz)*38)
    const dx=Math.cos(theta/38),dz=-Math.sin(theta/38)
    const key=theta*100000+Math.round((-a[q]*dz+a[q+2]*dx)/58)
    let p=planes.get(key)
    if(!p){
      p={dx,dz,lo:Infinity,hi:-Infinity,top:-Infinity,faces:[],count:0,pitch:0}
      planes.set(key,p)
    }
    const projected=pts.map(v=>({...v,u:v.x*dx+v.z*dz}))
    for(const v of projected){
      p.lo=Math.min(p.lo,v.u);p.hi=Math.max(p.hi,v.u);p.top=Math.max(p.top,v.y)
    }
    if(Math.abs(ny)<.003*l)p.faces.push(projected)
  }
  const estimate=(b.top-b.base)*(b.mesh?.865:1)
  const floors=clamp(Number(b.floors)||Math.round(estimate/3.18),1,55)
  const h=clamp(estimate/floors,3.18*.9,3.18*1.14)
  const defaultBay:Record<ResidenceKind,number>={
    apartment:3.35,waterfront:3.15,modern:3.42,office:3.45,
    classic:2.97,jugend:2.79,functional:3.1,timber:2.55,campus:3.55,civic:3.54,
  }
  const bay=(bayOverride??defaultBay[b.kind])*(.964+hash(b.seed+4)%12*.007)
  let height=estimate,longest=0
  for(const p of planes.values()){
    const width=p.hi-p.lo
    if(width>longest&&p.top>b.base+estimate*.63){height=p.top-b.base;longest=width}
    p.count=Math.max(1,Math.round(width/bay))
    p.pitch=width/p.count
  }
  const levels=clamp(Math.round(height/clamp(height/floors,h*.9,h*1.11)),1,60)
  return {planes,edges,lantern,levels,step:clamp(height/levels,2.64,5.25)}
}

// Slice the actual triangulation, merging adjacent triangles along a vertical.
// Plane quantisation alone can group disconnected or slightly offset walls.
export function slice(p:Plane,u:number,y:number){
  const spans:[Point,Point][]=[]
  for(const face of p.faces){
    const hits:Point[]=[]
    for(let i=0;i<3;i++){
      const a=face[i],b=face[(i+1)%3]
      if((a.u<=u)===(b.u<=u))continue
      const f=(u-a.u)/(b.u-a.u)
      hits.push({x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f,y:a.y+(b.y-a.y)*f})
    }
    if(hits.length===2){const [a,b]=hits;spans.push(a.y<=b.y?[a,b]:[b,a])}
  }
  spans.sort((a,b)=>a[0].y-b[0].y)
  let start:Point|undefined,end:Point|undefined
  for(const [a,b] of spans){
    if(a.y>y&&(!end||a.y>end.y+.025))break
    if(!end||a.y>end.y+.025||Math.hypot(a.x-end.x,a.z-end.z)>.05)start=a
    end=b
  }
  if(start&&end&&start.y<=y&&end.y>=y&&Math.hypot(start.x-end.x,start.z-end.z)<.06)
    return {x:start.x,z:start.z,top:end.y}
}

export function inside(b:Pick<Residence,'rings'>,x:number,z:number){
  return b.rings.some(poly=>{
    let hit=false
    for(const ring of poly){
      let [a,c]=ring[ring.length-1]
      for(const [u,v] of ring){
        if((v>z)!==(c>z)&&x<(a-u)*(z-v)/(c-v)+u)hit=!hit
        a=u;c=v
      }
    }
    return hit
  })
}

export interface WallSpan {
  readonly x:number
  readonly z:number
  readonly dx:number
  readonly dz:number
  readonly w:number
  readonly top:number
}

// Verify a horizontal wall span [u-halfWidth, u+halfWidth] is backed by
// continuous wall triangulation across [yBottom, yTop], with no corner/setback clip.
export function fitsWallSpan(
  b:Pick<Residence,'rings'>,
  p:Plane,
  cx:number,
  cz:number,
  u:number,
  halfWidth:number,
  yBottom:number,
  yTop:number,
):WallSpan|null{
  if(halfWidth<=.05||yTop<=yBottom)return null
  const a=slice(p,u-halfWidth,yBottom)
  const c=slice(p,u+halfWidth,yBottom)
  const m=slice(p,u,yBottom)
  if(!a||!c||!m)return null
  if(Math.hypot(m.x-(a.x+c.x)/2,m.z-(a.z+c.z)/2)>.045)return null
  const top=Math.min(a.top,c.top,m.top)
  if(top<yTop)return null
  const w=Math.hypot(c.x-a.x,c.z-a.z)
  if(w<halfWidth*1.9)return null
  const x=cx+m.x,z=cz+m.z
  let dx=(c.x-a.x)/w,dz=(c.z-a.z)/w
  if(inside(b,x-dz*.28,z+dx*.28)){dx=-dx;dz=-dz}
  if(!inside(b,x+dz*.28,z-dx*.28))return null
  return {x,z,dx,dz,w,top}
}
