// Build closed walks on OSM junctions. No line intersection, endpoint snapping,
// invented return leg or interpolation across tile gaps.
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {load,type WalkLoop} from './city.mjs'
import type {Pose} from '../../../web/core/route.js'
import type {Surface} from '../../../web/town/ground/spatial.js'

type Coordinate = [id: number, x: number, z: number]
type FootGraph = {ways: [id: number, crossing: boolean, chain: Coordinate[]][]; crossings: number[]; osm: string}
class Vertex {
  tree: Edge[] = []
  parent: Vertex|null = null
  root: Vertex = this
  depth = -1
  edge?: Edge
  constructor(readonly id: number,readonly x: number,readonly z: number,readonly point: Surface){}
}
interface Edge {a: Vertex; b: Vertex; length: number; way: number; cross: boolean; uses: number; lane?: number}

const [city,out]=process.argv.slice(2)
const {ways,crossings,osm}: FootGraph=JSON.parse(readFileSync(0,'utf8'))
const {ground,routes,hash}=load(city)
const marked=new Set(crossings),vertices=new Map<number,Vertex>(),edges: Edge[]=[]
const rails=new Map<number,Pose[]>(),bin=(x: number,z: number)=>Math.floor(x/8)+4096*Math.floor(z/8)
for(const route of Object.values(routes)){
  for(let s=0;s<route.length;s+=.65){
    const p=route.pose(s)
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const k=bin(p.x,p.z)+i+j*4096
      if(!rails.has(k))rails.set(k,[])
      rails.get(k)!.push(p)
    }
  }
}
function vertex([id,x,z]: Coordinate): Vertex{
  if(!vertices.has(id))vertices.set(id,new Vertex(id,x,z,ground.surface(x,z)))
  return vertices.get(id)!
}
function valid(a: Vertex,b: Vertex,length: number,cross: boolean){
  const n=Math.ceil(length/.4)
  let prev=a.point
  for(let i=0;i<=n;i++){
    const x=a.x+(b.x-a.x)*i/n,z=a.z+(b.z-a.z)*i/n
    const p=ground.surface(x,z)
    if(p.blocked||p.kind==='platform'||p.kind==='road'||Math.abs(p.y-prev.y)>.28)return false
    if(!cross&&(p.id===13||p.kind==='track'||rails.get(bin(x,z))?.some(q=>
      Math.abs(p.y-q.y)<2.5&&(q.x-x)**2+(q.z-z)**2<3.6)))return false
    prev=p
  }
  return true
}
for(const [way,tag,chain] of ways){
  let a=vertex(chain[0])
  for(let i=1;i<chain.length;i++){
    const b=vertex(chain[i]),length=Math.hypot(a.x-b.x,a.z-b.z)
    const cross=tag||length<18&&(marked.has(a.id)||marked.has(b.id))
    if(length>.08&&length<180&&valid(a,b,length,cross))
      edges.push({a,b,length,way,cross,uses:0})
    a=b
  }
}
console.log('valid edges',edges.length)
// A non-tree edge plus the two paths to the common ancestor is a simple
// circuit. Vary spanning trees to avoid concentrating traffic on one spine.
let seed=4531
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const loops: WalkLoop[]=[],seen=new Set<string>()
// Certify both directions of a passing lane. Taper to the shared node
// over two metres so every turn remains on the original junction.
function lane(f: Edge){
  if(f.lane!==undefined)return f.lane
  const {a,b,length}=f
  if(f.cross||length<3)return f.lane=0
  const n=Math.ceil(length/.4)
  for(let i=0;i<=n;i++){
    const x=a.x+(b.x-a.x)*i/n,z=a.z+(b.z-a.z)*i/n
    const base=ground.surface(x,z)
    for(const dir of [-1,1]){
      const r=dir*.42*Math.min(1,length*i/n/2,length*(n-i)/n/2)/length
      const u=x-(b.z-a.z)*r,v=z+(b.x-a.x)*r
      const p=ground.surface(u,v)
      if(p.blocked||p.kind!==base.kind||Math.abs(p.y-base.y)>.12||
         rails.get(bin(u,v))?.some(q=>Math.abs(p.y-q.y)<2.5&&(q.x-u)**2+(q.z-v)**2<3.6))
        return f.lane=0
    }
  }
  return f.lane=1
}
function ring(e: Edge){
  let a=e.a,b=e.b
  const left: Vertex[]=[],right: Vertex[]=[]
  let length=e.length
  while(a!==b){
    if(length>1050)return
    if(a.depth>=b.depth){left.push(a);length+=a.edge!.length;a=a.parent!}
    else{right.push(b);length+=b.edge!.length;b=b.parent!}
  }
  if(length<185||length>1050)return
  const nodes=[...left,a,...right.reverse()]
  const links=[...left.map(n=>n.edge!),...right.map(n=>n.edge!),e]
  let fresh=0,used=0,hot=false
  for(let i=0;i<nodes.length;i++){
    const p=nodes[(i+nodes.length-1)%nodes.length],q=nodes[i],r=nodes[(i+1)%nodes.length]
    if((p.x-q.x)*(r.x-q.x)+(p.z-q.z)*(r.z-q.z)>.81*links[(i+links.length-1)%links.length].length*links[i].length)return
    if(q.x>-265&&q.x<235&&q.z> -530&&q.z<0)hot=true
    const f=links[i]
    if(!f.uses)fresh+=f.length
    used+=f.length*f.uses
  }
  if(fresh<length*.16||used>length*(hot?2.8:1.55))return
  const id=nodes.map(n=>n.id).sort((a,b)=>a-b).join(',')
  if(seen.has(id))return
  seen.add(id)
  for(const f of links)f.uses++
  loops.push({hot,points:nodes.map(({x,z,id},i)=>[x,z,id,links[i].way,+links[i].cross,lane(links[i])])})
}
for(let pass=0;pass<14;pass++){
  for(const p of vertices.values()){p.parent=null;p.tree.length=0;p.depth=-1;p.root=p}
  for(let i=edges.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));[edges[i],edges[j]]=[edges[j],edges[i]]
  }
  function root(p: Vertex){while(p!==p.root){p.root=p.root.root;p=p.root}return p}
  const rest: Edge[]=[]
  for(const e of edges){
    const {a,b}=e,u=root(a),v=root(b)
    if(u===v){rest.push(e);continue}
    u.root=v
    a.tree.push(e);b.tree.push(e)
  }
  for(const p of vertices.values()){
    if(p.depth>=0||!p.tree.length)continue
    const stack=[p];p.depth=0
    while(stack.length){
      const a=stack.pop()!
      for(const e of a.tree){
        const b=e.a===a?e.b:e.a
        if(b.depth>=0)continue
        b.parent=a;b.edge=e;b.depth=a.depth+1;stack.push(b)
      }
    }
  }
  for(const e of rest)ring(e)
}
const data=gzipSync(JSON.stringify({version:1,osm,city:hash,loops}))
writeFileSync(out,data)
console.log({loops:loops.length,hot:loops.filter(l=>l.hot).length,bytes:data.length,osm,city:hash})
