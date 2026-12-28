import {elevation} from '../../ground/spatial.js'
import {DataTexture,type BufferGeometry} from 'three'

const maps=new WeakMap<BufferGeometry,Uint8Array>()
export function openingMap(geometry:BufferGeometry,atlas:number[]){
  const height=Math.ceil(atlas.length/1024)
  const data=new Uint8Array(height*1024)
  data.set(atlas)
  maps.set(geometry,data)
  const map=new DataTexture(data,256,height)
  map.needsUpdate=true
  return map
}

export function openingData(geometry:BufferGeometry){
  return maps.get(geometry)
}

export type Point=readonly [number,number]
export type Triangle=readonly [Point,Point,Point]
interface Edge {x:number;end:number;m:number;b:number}
const eps=1e-8
const at=(e:Edge,x:number)=>e.m*x+e.b

// Between vertices and edge crossings the vertical ordering cannot change.
// Each connected run of the union is a trapezoid. A rectangle crossing a
// strip must fit the same run at both ends, including the lintel and jambs.
export function wallCoverage(triangles:readonly Triangle[]){
  // Two triangles sharing a rectangle's diagonal need no edge sweep.
  if(triangles.length===2){
    const [a,b]=triangles
    const x=Math.min(a[0][0],a[1][0],a[2][0]),end=Math.max(a[0][0],a[1][0],a[2][0])
    const low=Math.min(a[0][1],a[1][1],a[2][1]),high=Math.max(a[0][1],a[1][1],a[2][1])
    const corner=([u,v]:Point)=>{
      if(u!==x&&u!==end||v!==low&&v!==high)return 0
      return 1<<((u===end?2:0)+(v===high?1:0))
    }
    const corners=(t:Triangle)=>corner(t[0])|corner(t[1])|corner(t[2])
    const first=corners(a),second=corners(b),shared=first&second
    // All four corners, with opposite corners shared (2+4 or 1+8).
    if(end-x>=eps&&(first|second)===15&&(shared===6||shared===9))
      return (left:number,right:number,bottom:number,top:number)=>
        left>=x-eps&&right<=end+eps&&right>left&&top>bottom&&
        (x>=right-eps||end<=left+eps||bottom>=low-eps&&top<=high+eps)
  }
  const cuts=new Set<number>(),edges:Edge[]=[]
  const faces:Edge[][]=[]
  for(const tri of triangles){
    const face:Edge[]=[]
    for(let i=0;i<3;i++){
      let [x,y]=tri[i],[end,h]=tri[(i+1)%3]
      cuts.add(x)
      if(x===end)continue
      if(x>end){[x,end]=[end,x];[y,h]=[h,y]}
      const m=(h-y)/(end-x),b=y-m*x
      for(const e of edges){
        if(e.end<=x||end<=e.x||m===e.m)continue
        const u=(e.b-b)/(m-e.m)
        if(u>Math.max(x,e.x)+eps&&u<Math.min(end,e.end)-eps)cuts.add(u)
      }
      const edge={x,end,m,b}
      edges.push(edge)
      face.push(edge)
    }
    faces.push(face)
  }
  const xs=[...cuts].sort((a,b)=>a-b)
  const strips:{x:number;end:number;union:{lo:Edge;hi:Edge}[]}[]=[]
  for(let i=1;i<xs.length;i++){
    const x=xs[i-1],end=xs[i],mid=(x+end)*.5
    if(end-x<eps)continue
    const runs:{lo:Edge;hi:Edge}[]=[]
    for(const face of faces){
      let a:Edge|undefined,b:Edge|undefined
      for(const e of face)if(mid>e.x&&mid<e.end){
        if(!a)a=e
        else{b=e;break}
      }
      if(!a||!b)continue
      runs.push(at(a,mid)<at(b,mid)?{lo:a,hi:b}:{lo:b,hi:a})
    }
    runs.sort((a,b)=>at(a.lo,mid)-at(b.lo,mid))
    const union:typeof runs=[]
    for(const run of runs){
      const prev=union.at(-1)
      if(!prev||at(prev.hi,mid)+eps<at(run.lo,mid))union.push(run)
      else if(at(prev.hi,mid)<at(run.hi,mid))prev.hi=run.hi
    }
    strips.push({x,end,union})
  }
  return (left:number,right:number,bottom:number,top:number)=>{
    if(!strips.length||left<xs[0]-eps||right>xs[xs.length-1]+eps||right<=left||top<=bottom)return false
    for(const {x,end,union} of strips){
      if(x>=right-eps)break
      if(end<=left+eps)continue
      const a=Math.max(x,left),b=Math.min(end,right)
      if(!union.some(({lo,hi})=>Math.max(at(lo,a),at(lo,b))<=bottom+eps&&Math.min(at(hi,a),at(hi,b))>=top-eps))return false
    }
    return true
  }
}

interface Wall {
  dx:number;dz:number;nx:number;nz:number;distance:number
}

// Tile-local metres. A linear trace reaches its maximum at an endpoint,
// grid edge or the NE–SW triangle diagonal. Never clamp onto a neighbour.
export function crest(h:Int16Array,x:number,z:number,u:number,v:number){
  if(h.length!==193*193||!(Math.min(x,z,u,v)>=0&&Math.max(x,z,u,v)<=192))return NaN
  let high=Math.max(elevation(h,x,z),elevation(h,u,v))
  for(let k=0;k<3;k++){
    const a=k===0?x:k===1?z:x+z,b=k===0?u:k===1?v:u+v
    for(let i=Math.floor(Math.min(a,b))+1;i<Math.max(a,b);i++){
      const t=(i-a)/(b-a)
      high=Math.max(high,elevation(h,x+t*(u-x),z+t*(v-z)))
    }
  }
  return high
}

// Ground height just outside a wall, by the coordinate along its tangent.
// Beyond the tile it repeats the height at the edge.
export function groundLine(h:ArrayLike<number>,p:Wall,repeat=true){
  const det=p.dx*p.nz-p.dz*p.nx,d=p.distance*.01+.3,inside=(v:number)=>Math.max(0,Math.min(192,v))
  if(h.length!==193*193||!(Math.abs(det)>.99))return
  return (u:number)=>{
    const x=96+(u*p.nz-d*p.dz)/det,z=96+(d*p.dx-u*p.nx)/det
    if(!repeat&&(x<0||x>192||z<0||z>192))return NaN
    return elevation(h,inside(x),inside(z))
  }
}

// The shader projects onto a rounded tangent. Invert that projection on
// the actual vertical survey plane, whose signed distance is in centimetres.
function wallCrests(h:Int16Array,p:Wall,center:number,radius:number,threshold:number){
  const det=p.dx*p.nz-p.dz*p.nx
  if(!(Math.abs(det)>.99&&radius>0&&radius<4))return
  const d=p.distance*.01
  const x=96+(center*p.nz-d*p.dz)/det,z=96+(d*p.dx-center*p.nx)/det
  const a=radius*p.nz/det,b=-radius*p.nx/det
  const high=crest(h,x-a,z-b,x+a,z+b)
  if(!(high>threshold))return
  // Confirm contact outside the wall too. A retaining edge, missing
  // neighbour or a wholly buried floor gives no useful sill estimate.
  const dx=.2*p.nx,dz=.2*p.nz
  const outer=crest(h,x-a+dx,z-b+dz,x+a+dx,z+b+dz)
  if(Math.abs(high-outer)<.25)return {high,outer}
}

// Highest pavement in front of a bay, in metres.
export function pavement(h:ArrayLike<number>,p:Wall,center:number,radius:number){
  const line=groundLine(h,p)
  return line?Math.max(line(center-radius),line(center),line(center+radius)):-Infinity
}

// A new ground pane needs positive evidence of the same exposed storey
// on both sides of the trace, including the sill cap and jambs.
export function exposedBase(h:Int16Array,p:Wall,center:number,radius:number,floor:number,bottom:number){
  const peaks=wallCrests(h,p,center,radius,floor-.5)
  return !!peaks&&peaks.outer>floor-.5&&Math.max(peaks.high,peaks.outer)+.05<bottom
}

export function uphillSill(h:Int16Array,p:Wall,center:number,radius:number,
  floor:number,step:number,sill:number,head:number,trim:boolean){
  if(!(step>0))return sill
  const glass=floor+step*sill
  const peaks=wallCrests(h,p,center,radius,glass+.05)
  if(!peaks||!(peaks.outer>glass))return sill
  const {high,outer}=peaks
  const raised=Math.ceil(((Math.max(high,outer)+.05-floor)/step+(trim?.085:.03))*255)/255
  return (head-raised)*step>=.6?raised:sill
}
