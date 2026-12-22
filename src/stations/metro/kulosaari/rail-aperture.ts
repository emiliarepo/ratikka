import type {Batch,Point} from '../../../render/mesh.js'
import {corridorLimits,fitted,sl,underpassCeiling} from './native-underpass.js'
import type {EastDirection} from '../../../town/bridges/metro/east.js'

// These are the exact independently corrected rail rows flanking the
// registered public section, not generic nearest-platform guesses.
const controls=[
  [[16342.54015,3371.49595,12.155,-2092.01627],[16348.54047,3377.38076,12.155,-2093.18796]],
  [[5066.12234,3375.13975,12.155,-2103.04147],[5072.12656,3369.24281,12.155,-2101.91158]],
] as const
export function kulosaariFormationOwner(d:readonly EastDirection[]){
  return d.length===2&&d.every((v,i)=>v.id===i&&controls[i].every(row=>
    v.points.some(p=>row.every((value,j)=>value===p[j]))))
}

type Vertex={p:Point;s:number;d:number}
type Plane=(v:Vertex)=>number
const epsilon=1e-8
const begin=40.8,end=56.7,bottom=fitted.floor-.22
const at=(p:Point):Vertex=>{
  const [s,d]=sl(p[0],p[2])
  return {p,s,d}
}
function mix(a:Vertex,b:Vertex,t:number):Vertex{
  return {p:[a.p[0]+t*(b.p[0]-a.p[0]),a.p[1]+t*(b.p[1]-a.p[1]),a.p[2]+t*(b.p[2]-a.p[2])],
    s:a.s+t*(b.s-a.s),d:a.d+t*(b.d-a.d)}
}
function area(a:Vertex,b:Vertex,c:Vertex){
  const x=b.p[0]-a.p[0],y=b.p[1]-a.p[1],z=b.p[2]-a.p[2]
  const u=c.p[0]-a.p[0],v=c.p[1]-a.p[1],w=c.p[2]-a.p[2]
  return Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u)
}
const usable=(p:readonly Vertex[])=>p.some((b,i)=>i>0&&i+1<p.length&&area(p[0],b,p[i+1])>epsilon)
function subtract(poly:Vertex[],volume:readonly Plane[]){
  if(volume.some(f=>poly.every(p=>f(p)<=epsilon)))return [poly]
  let inner=poly
  const outside:Vertex[][]=[]
  for(const plane of volume){
    const next:Vertex[]=[],off:Vertex[]=[]
    for(let i=0;i<inner.length;i++){
      const a=inner[i],b=inner[(i+1)%inner.length],d=plane(a),e=plane(b)
      if(d>=0)next.push(a)
      if(d<=0)off.push(a)
      if(d*e<0){const q=mix(a,b,d/(d-e));next.push(q);off.push(q)}
    }
    if(!usable(next))return [poly]
    if(usable(off))outside.push(off)
    inner=next
  }
  return outside
}

// Follow the very same measured corridor/ceiling as the floor and walls.
// Cuts end 1.4 cm behind the concrete wall skins, not in the adjacent
// scenery; the 2 cm upper overlap is similarly behind the new soffit.
const breaks=[begin,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,end]
const scopes=breaks.slice(1).map((max,i)=>{
  const min=breaks[i],a=corridorLimits(min),b=corridorLimits(max)
  const top=underpassCeiling(min)+.02,last=underpassCeiling(max)+.02
  const pick=(s:number,x:number,y:number)=>x+(y-x)*(s-min)/(max-min)
  const f:Plane[]=[p=>p.s-min,p=>max-p.s,p=>p.d-pick(p.s,a[0],b[0])+.014,
    p=>pick(p.s,a[1],b[1])-p.d+.014,p=>p.p[1]-bottom,p=>pick(p.s,top,last)-p.p[1]]
  return {min,max,f}
})

// This receives only an eastLine's arbitrary-height decorative *vertical
// skirt*, never a ballast, beam, deck top, shoulder or rolling rail.
export function kulosaariFormationSkirt(mesh:Batch,corners:readonly [Point,Point,Point,Point],ink:number){
  const poly=corners.map(at)
  const min=Math.min(...poly.map(p=>p.s)),max=Math.max(...poly.map(p=>p.s))
  if(max<=begin||min>=end||poly.every(p=>p.d<=-5.01)||poly.every(p=>p.d>=3.20))return false
  const result=scopes.reduce<Vertex[][]>((rows,v)=>max<=v.min||min>=v.max?rows:rows.flatMap(p=>subtract(p,v.f)),[poly])
  if(result.length===1&&result[0]===poly)return false
  for(const row of result)for(let i=1;i+1<row.length;i++){
    if(area(row[0],row[i],row[i+1])<=epsilon)continue
    const start=mesh.p.length/3
    mesh.vertex(row[0].p,ink);mesh.vertex(row[i].p,ink);mesh.vertex(row[i+1].p,ink)
    mesh.i.push(start,start+1,start+2)
  }
  return true
}
