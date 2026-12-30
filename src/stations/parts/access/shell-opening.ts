import {ShapeUtils,Vector2} from 'three'
import type {Building,Tile} from '../../../town/ground/spatial.js'
type Point=readonly [number,number,number]

type Box=readonly [min:Point,max:Point]
interface Prism {vertices:readonly (readonly [number,number])[];y:readonly [number,number]}
export interface Boundary {normal:Point;offset:number}
const dot=(a:Point,b:Point)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const inside=(p:Point,plane:Boundary)=>dot(p,plane.normal)-plane.offset
interface ExactMesh {
  owner:string
  tile:string
  sourceFaces:number
  sourceSha256?:string
  distinctFacesSha256?:string
  regionalSha256?:string
  /** The hash with every height at zero, for a shell that the compiler may make lower or taller. */
  planSha256?:string
  /** The same house by the finest survey, whose faces have other numbers. */
  upright?:{faces:number;sha256:string;faceIds?:readonly number[]}
  boxes?:readonly Box[]
  prisms?:readonly Prism[]
  faceIds?:readonly number[]
  /** What the station builds in front of the wall. The wall stays, and shop fronts and trim make room. */
  screens?:readonly Box[]
}
const axes=[0,1,2] as const
const eps=1e-8
const area=(a:Point,b:Point,c:Point)=>{
  const p=b.map((x,i)=>x-a[i]),q=c.map((x,i)=>x-a[i])
  return Math.hypot(p[1]*q[2]-p[2]*q[1],p[2]*q[0]-p[0]*q[2],p[0]*q[1]-p[1]*q[0])
}
function split(poly:readonly Point[],plane:Boundary){
  const kept:Point[]=[],discarded:Point[]=[]
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length],d=inside(a,plane),e=inside(b,plane)
    if(d>=0)kept.push(a)
    if(d<=0)discarded.push(a)
    if(d*e<0){
      const t=d/(d-e)
      const q=axes.map(k=>a[k]+(b[k]-a[k])*t) as [number,number,number]
      kept.push(q);discarded.push(q)
    }
  }
  return {kept,discarded}
}
const usable=(poly:readonly Point[])=>poly.some((b,i)=>i>0&&i<poly.length-1&&area(poly[0],b,poly[i+1])>eps)
export function subtractVolume(poly:readonly Point[],volume:readonly Boundary[]){
  if(volume.some(plane=>poly.every(p=>inside(p,plane)<=eps)))return [poly]
  let middle=poly
  const side:Point[][]=[]
  for(const boundary of volume){
    const {kept,discarded}=split(middle,boundary)
    if(!usable(kept))return [poly]
    if(usable(discarded))side.push(discarded)
    middle=kept
  }
  return side
}
export function subtractShellVolumes(source:Building,boxes:readonly Box[],cx:number,cz:number,prisms:readonly Prism[]=[],faceIds?:readonly number[],screens:readonly Box[]=[]){
  const local=(p:Point):Point=>[(p[0]-cx)*100,p[1]*100,(p[2]-cz)*100]
  const axial=(i:typeof axes[number],sign:number,value:number):Boundary=>
    ({normal:axes.map(j=>i===j?sign:0) as [number,number,number],offset:value*sign})
  const bounds=([a,b]:Box):Boundary[]=>{
    const lo=local(a),hi=local(b)
    if(axes.some(i=>!Number.isFinite(lo[i])||!Number.isFinite(hi[i])||hi[i]<=lo[i]))
      throw Error('Invalid bounded shell opening')
    return axes.flatMap(i=>[axial(i,1,lo[i]),axial(i,-1,hi[i])])
  }
  const volumes=boxes.map(bounds)
  for(const {vertices,y:[lo,hi]} of prisms){
    if(vertices.length<3||!Number.isFinite(lo)||!Number.isFinite(hi)||hi<=lo||
       vertices.some(v=>!v.every(Number.isFinite)))throw Error('Invalid polygonal shell opening')
    const points=vertices.map(([x,z])=>local([x,0,z]))
    const triangles=ShapeUtils.triangulateShape(points.map(([x,,z])=>new Vector2(x,z)),[])
    if(!triangles.length)throw Error('Invalid polygonal shell opening')
    for(const f of triangles){
      const shape=f.map(i=>points[i]),volume=[axial(1,1,lo*100),axial(1,-1,hi*100)]
      for(let i=0;i<3;i++){
        const a=shape[i],b=shape[(i+1)%3],c=shape[(i+2)%3],dx=b[0]-a[0],dz=b[2]-a[2]
        const length=Math.hypot(dx,dz),sign=Math.sign(dx*(c[2]-a[2])-dz*(c[0]-a[0]))
        if(!length||!sign)throw Error('Degenerate polygonal shell opening')
        const normal:Point=[-dz*sign/length,0,dx*sign/length]
        volume.push({normal,offset:dot(a,normal)})
      }
      volumes.push(volume)
    }
  }
  if(!volumes.length)throw Error('Empty shell opening')
  // Continue from the existing render fragments (e.g. roof/wall repairs),
  // not from the uncut source. Original face IDs retain material tuning.
  const mesh=source.renderTri??source.tri,indices=source.renderSource,out:number[]=[],rows:number[]=[]
  const scoped=faceIds&&new Set(faceIds)
  if(scoped&&(!scoped.size||[...scoped].some(i=>!Number.isInteger(i)||i<0||i>=source.tri.length/9)))throw Error('Invalid original shell face scope')
  const taken=[...volumes,...screens.map(bounds)]
  let touched=false
  for(let i=0;i<mesh.length;i+=9){
    const row=(j:number):Point=>[mesh[i+j],mesh[i+j+1],mesh[i+j+2]]
    const tri=[row(0),row(3),row(6)],index=indices?.[i/9]??i/9
    const polys=scoped&&!scoped.has(index)?[tri]:
      volumes.reduce<readonly (readonly Point[])[]>((current,box)=>current.flatMap(p=>subtractVolume(p,box)),[tri])
    const unchanged=polys.length===1&&polys[0]===tri
    touched||=!unchanged
    for(const poly of polys)for(let k=1;k+1<poly.length;k++){
      if(!unchanged&&area(poly[0],poly[k],poly[k+1])<=eps)continue
      out.push(...poly[0],...poly[k],...poly[k+1]);rows.push(index)
    }
  }
  if(!touched||!rows.length)throw Error('Shell opening does not cut a bounded part of the existing mesh')
  return {...source,renderTri:Float64Array.from(out),renderSource:Uint32Array.from(rows),
    decorationCut(corners:readonly Point[]){
      // A later face-only cap fit must not drop the earlier exact doorway
      // decoration treatment, or remove unrelated generated trim itself.
      if(scoped)return source.decorationCut?.(corners)??false
      const points=corners.map(local)
      return taken.some(volume=>volume.every(plane=>points.some(p=>inside(p,plane)>eps)))
    },
  }
}

export async function cutStreetShell(tile:Tile,door:ExactMesh):Promise<Tile>{
  if(tile.key!==door.tile)return tile
  const source=tile.buildings.find(b=>b.id===door.owner)
  if(!source)throw Error('Missing public door shell: '+door.owner)
  const {upright,...coarse}=door
  const opening:Omit<ExactMesh,'upright'>=source.tri.length===(upright?.faces??0)*9&&upright
    ?{owner:door.owner,tile:door.tile,boxes:door.boxes,prisms:door.prisms,screens:door.screens,
      sourceFaces:upright.faces,sourceSha256:upright.sha256,faceIds:upright.faceIds??door.faceIds}
    :coarse
  let count=source.tri.length/9
  const corners=opening.planSha256?source.tri.map((n,i)=>i%3===1?0:n):source.tri
  let bytes=new Uint8Array(corners.buffer,corners.byteOffset,corners.byteLength)
  if(opening.distinctFacesSha256){
    // Volume cuts ignore repeated triangles. A numbered cut still needs the exact face order.
    if(opening.faceIds)throw Error('Numbered cuts require an ordered shell')
    const faces=new Set<string>()
    for(let i=0;i<corners.length;i+=9)faces.add(corners.subarray(i,i+9).join(','))
    count=faces.size
    bytes=new TextEncoder().encode([...faces].sort().join(';'))
  }
  if(count!==opening.sourceFaces)throw Error('Unexpected public door shell: '+opening.owner)
  const digest=await globalThis.crypto.subtle.digest('SHA-256',bytes)
  const hash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')
  if(hash!==opening.distinctFacesSha256&&hash!==opening.sourceSha256&&hash!==opening.regionalSha256&&hash!==opening.planSha256)throw Error('Public door shell revision changed: '+opening.owner)
  const cut=subtractShellVolumes(source,opening.boxes??[],tile.x+96,tile.z+96,opening.prisms,opening.faceIds,opening.screens)
  return {...tile,buildings:tile.buildings.map(b=>b===source?cut:b)}
}
