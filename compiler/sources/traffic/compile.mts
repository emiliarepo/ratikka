import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {meta,ground,cityHash,out,packRoads,paths} from './city.mjs'
import type {Road} from '../../../web/life/traffic/flow/map.js'

type Vec2 = [number,number]
type Vec3 = [number,number,number]
export interface GraphEdge {w: number; a: number; b: number; p: Vec2[]; offset: number; v: number; d?: number; next: number[]}
interface Survey {xyz: Vec3[]; length: number}
interface Edge extends GraphEdge {line: Vec2[]; road: Survey|null; links: (Survey & {to: number})[]}
export interface TrafficRecord {w: number; a: number; b: number; v: number; d?: number; p: Vec3[]; next: [number,Vec3[]][]}
export type Graph = {origin: Vec2; osm: string; modes: Record<string,GraphEdge[]>; roads: Road[]}

const graph: Graph=JSON.parse(readFileSync(out+'graph.json','utf8'))
if(String(graph.origin)!==String(meta.origin))throw Error('OSM origin mismatch')
const distance=(a: Vec2,b: Vec2)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const mix=(a: Vec2,b: Vec2,t: number): Vec2=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
const unit=(a: Vec2,b: Vec2): Vec2=>[(b[0]-a[0])/distance(a,b),(b[1]-a[1])/distance(a,b)]
const dot=(a: Vec2,b: Vec2)=>a[0]*b[0]+a[1]*b[1]
const move=(a: Vec2,d: Vec2,s: number): Vec2=>[a[0]+d[0]*s,a[1]+d[1]*s]
const round=(n: number)=>Math.round(n*100)/100

function lane(e: GraphEdge,kind: string): Vec2[]{
  const {p}=e
  // Koirasaaret inner bend. Leave swing room for the rear corner of
  // a northbound bus passing the opposing lane on the loop.
  const offset=e.offset+(kind==='bus'&&e.w===754999583&&e.a===5526343552?1.1:0)
  const dir=p.slice(1).map((b,i)=>unit(p[i],b))
  const points=p.map<Vec2>((a,i)=>{
    const u=dir[i-1]||dir[i],v=dir[i]||u
    const scale=offset/Math.max(.7,1+dot(u,v))
    return [a[0]-(u[1]+v[1])*scale,a[1]+(u[0]+v[0])*scale]
  })
  const a=points[0],b=points.at(-1)!,u=points[1],v=points.at(-2)!
  const trim=kind==='cycle'?1.9:kind==='bus'?9:5
  points[0]=mix(a,u,Math.min(.41,trim/distance(a,u)))
  points[points.length-1]=mix(b,v,Math.min(.41,trim/distance(b,v)))
  return points
}

// Sample cubic turn connectors separately so all exits share an exact end pose.
function bend(a: Vec2[],b: Vec2[]): Vec2[]|null{
  const p=a.at(-1)!,q=b[0],u=unit(a.at(-2)!,p),v=unit(q,b[1])
  const d=distance(p,q)
  if(d<.08||dot(unit(p,q),u)<-.05||dot(unit(p,q),v)<-.05)return null
  const r=move(p,u,d*.37),s=move(q,v,-d*.37)
  const n=Math.ceil(d/.75),line=[p]
  for(let i=1;i<n;i++){
    const t=i/n,h=1-t
    const axis=(j: 0|1)=>h**3*p[j]+3*h*h*t*r[j]+3*h*t*t*s[j]+t**3*q[j]
    line.push([axis(0),axis(1)])
  }
  return [...line,q]
}
function survey(line: Vec2[]|null,kind: string): Survey|null{
  if(!line)return null
  const xyz: Vec3[]=[]
  let bad=0,length=0,prev: Vec3|undefined
  for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i],d=distance(a,b),n=Math.ceil(d/.4)
    if(!n)return null
    const width=kind==='bus'?1.26:kind==='car'?.94:.34
    const [tx,tz]=unit(a,b)
    for(let j=i===1?0:1;j<=n;j++){
      const [x,z]=mix(a,b,j/n).map(round)
      const s=ground.surface(x,z)
      const y=round(s.y)
      if(!Number.isFinite(y)||s.blocked||['platform','water','divider','ballast','track'].includes(s.kind))return null
      if(kind!=='cycle'&&['cycle','walk'].includes(s.kind)&&s.object)return null
      // Survey the swept strip, including both flanks of the body.
      if(kind!=='cycle')for(const r of [-width,width]){
        const edge=ground.surface(x-r*tz,z+r*tx,y)
        if(edge.blocked||edge.kind==='platform'||Math.abs(edge.y-y)>.45)return null
      }
      if(prev){
        const ds=Math.hypot(x-prev[0],z-prev[2])
        if(Math.abs(y-prev[1])>.13+ds*.22)return null
        length+=ds
        const id = typeof s.id==='number'?s.id:NaN
        if(![7,8,11,13,18,19,22].includes(id)&&!s.object&&
           !(kind==='cycle'&&[6,9,10,12].includes(id)))bad+=ds
      }
      prev=[x,y,z]
      xyz.push(prev)
    }
  }
  if(bad>Math.max(3,length*.18))return null
  return {xyz,length}
}

// Kosaraju on legal lane transitions. A dead end is never joined to its nearest
// neighbour. Retain sizeable recurrent components, with no escaping transition.
function components(edges: Edge[]){
  const order: number[]=[],seen=new Set<number>(),back=edges.map<number[]>(()=>[])
  for(const [i,e] of edges.entries())for(const c of e.links)back[c.to].push(i)
  for(let i=0;i<edges.length;i++){
    if(seen.has(i))continue
    const stack=[i]
    while(stack.length){
      const j=stack.pop()!
      if(j<0){order.push(~j);continue}
      if(seen.has(j))continue
      seen.add(j)
      stack.push(~j)
      for(const c of edges[j].links)stack.push(c.to)
    }
  }
  const groups=[]
  for(const i of order.reverse()){
    if(!seen.has(i))continue
    const group=[],stack=[i]
    while(stack.length){
      const j=stack.pop()!
      if(!seen.delete(j))continue
      group.push(j)
      for(const k of back[j])stack.push(k)
    }
    const length=group.reduce((s,j)=>s+(edges[j].road?.length||0),0)
    if(length>430&&group.length>2)groups.push({group,length})
  }
  return groups.sort((a,b)=>b.length-a.length)
}

// Reduce straight samples only after testing every surface. Bound plan and
// vertical interpolation error independently of vertex spacing.
function simplify(p: Vec3[]): Vec3[]{
  const keep=[p[0]]
  function visit(i: number,j: number){
    const a=p[i],b=p[j],v=b.map((x,k)=>x-a[k])
    const d=v[0]**2+v[2]**2||1
    let best=1,split: number|undefined
    for(let k=i+1;k<j;k++){
      const q=p[k],t=Math.max(0,Math.min(1,((q[0]-a[0])*v[0]+(q[2]-a[2])*v[2])/d))
      const error=Math.max(...q.map((x,l)=>Math.abs(x-a[l]-t*v[l])/(l===1?.035:.018)))
      if(error>best){best=error;split=k}
    }
    if(split){visit(i,split);visit(split,j)}
    else keep.push(b)
  }
  visit(0,p.length-1)
  return keep
}
const corridor=Object.values(paths.routes).flatMap(r=>r.points.filter((_,i)=>i%20===0))
function compile(kind: string,input: GraphEdge[]){
  const edges: Edge[]=input.map(e=>{
    const line=lane(e,kind)
    return Object.assign(e,{line,road:survey(line,kind),links:[]})
  })
  for(const e of edges){
    if(!e.road)continue
    for(const to of e.next){
      const f=edges[to]
      if(!f.road)continue
      const turn=survey(bend(e.line,f.line),kind)
      if(turn)e.links.push({to,...turn})
    }
  }
  const result: TrafficRecord[]=[]
  console.log(kind,'surveyed',edges.filter(e=>e.road).length)
  for(const {group,length} of components(edges)){
    if(length<900||!group.some(i=>edges[i].p.some(([x,z])=>
      corridor.some(([u,,v])=>(x-u)**2+(z-v)**2<400**2))))continue
    const index=new Map(group.map((id,j)=>[id,result.length+j]))
    console.log('  component',group.length,Math.round(length),'m',Math.round(Math.min(...group.map(i=>edges[i].p[0][0]))),'to',Math.round(Math.max(...group.map(i=>edges[i].p[0][0]))))
    for(const i of group){
      const {w,a,b,v,d,road,links}=edges[i]
      const record: TrafficRecord={w,a,b,v,p:simplify(road!.xyz),next:links.filter(c=>index.has(c.to)).map(c=>[index.get(c.to)!,simplify(c.xyz)])}
      if(typeof d==='number'&&Number.isFinite(d)&&d!==1)record.d=d
      result.push(record)
    }
  }
  return result
}
const data={version:1,osm:graph.osm,city:cityHash,origin:meta.origin,modes:{} as Record<string,TrafficRecord[]>,ways:packRoads(graph.roads)}
for(const [kind,edges] of Object.entries(graph.modes))data.modes[kind]=compile(kind,edges)
writeFileSync(out+'traffic.rc',gzipSync(JSON.stringify(data),{level:9}))
