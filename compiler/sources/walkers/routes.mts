// Build closed walks on OSM junctions. No line intersection, endpoint snapping,
// invented return leg or interpolation across tile gaps. Only open squares, which
// the map draws as areas, get routes of their own between the junctions at their edge.
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {load,type WalkLoop} from './city.mjs'
import {busyness,calls,type Draw} from './busy.mjs'
import {inside,walks,type Area} from './squares.mjs'
import {Solids} from '../../../web/town/ground/solids.js'
import {setPieceSites} from '../../../web/life/encounters/setpieces.js'
import type {Pose} from '../../../web/core/route.js'
import {SIZE,type Surface} from '../../../web/town/ground/spatial.js'

type Coordinate = [id: number, x: number, z: number]
type FootGraph = {ways: [id: number, crossing: boolean, chain: Coordinate[]][]; crossings: number[]; squares: Area[]; draws: Draw[]; osm: string}
class Vertex {
  tree: Edge[] = []
  parent: Vertex|null = null
  root: Vertex = this
  depth = -1
  edge?: Edge
  private ground?: Surface
  constructor(readonly id: number,readonly x: number,readonly z: number){}
  get point(){return this.ground??=ground.surface(this.x,this.z)}
}
interface Edge {a: Vertex; b: Vertex; length: number; way: number; cross: boolean; uses: number; lane?: number; square?: boolean}

const [city,out]=process.argv.slice(2)
const {ways,crossings,squares,draws,osm}: FootGraph=JSON.parse(readFileSync(0,'utf8'))
const {ground,routes,timetable,hash}=load(city)
const busyAt=busyness([...draws,...calls(routes,timetable)])
const marked=new Set(crossings),vertices=new Map<number,Vertex>(),every: Edge[]=[]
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
  if(!vertices.has(id))vertices.set(id,new Vertex(id,x,z))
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
// Neighbours are checked together, because only the tiles in use are in memory. The order of the edges stays.
const strip=(x: number,z: number)=>{const i=Math.floor(x/SIZE),k=Math.floor(z/SIZE);return i*4096+(i%2?-k:k)}
const legs: (Edge&{ok?: boolean})[]=[]
for(const [way,tag,chain] of ways){
  let a=vertex(chain[0])
  for(let i=1;i<chain.length;i++){
    const b=vertex(chain[i]),length=Math.hypot(a.x-b.x,a.z-b.z)
    const cross=tag||length<18&&(marked.has(a.id)||marked.has(b.id))
    if(length>.08&&length<180)legs.push({a,b,length,way,cross,uses:0})
    a=b
  }
}
for(const e of legs.map(e=>({e,at:strip(e.a.x,e.a.z)})).sort((p,q)=>p.at-q.at).map(p=>p.e)){
  e.ok=valid(e.a,e.b,e.length,e.cross)
  if(e.ok)lane(e)
}
for(const {ok,...e} of legs)if(ok)every.push(e)
console.log('valid edges',every.length)
const paths=every.length
// Fixed scenes, such as the market tents, keep their own ground.
const solids=new Solids(ground),sites=setPieceSites.filter(s=>!s.water),scene=8,aside=.45
const paved=new Map<number,{p: Vertex; ways: number}[]>(),near=(x: number,z: number)=>Math.floor(x/64)+4096*Math.floor(z/64)
{
  const degree=new Map<Vertex,number>()
  for(const {a,b} of every)for(const p of [a,b])degree.set(p,(degree.get(p)??0)+1)
  for(const [p,ways] of degree){
    const key=near(p.x,p.z),cell=paved.get(key)
    if(cell)cell.push({p,ways})
    else paved.set(key,[{p,ways}])
  }
}
let made=0
for(const area of squares.sort((a,b)=>strip(...a.outer[0])-strip(...b.outer[0]))){
  const rim=new Set(area.outer.map(([x,z])=>x+' '+z)),xs=area.outer.map(p=>p[0]),zs=area.outer.map(p=>p[1])
  const [l,r,t,b]=[Math.min(...xs)-3,Math.max(...xs)+3,Math.min(...zs)-3,Math.max(...zs)+3]
  const entries: Vertex[]=[]
  for(let i=Math.floor(l/64);i<=Math.floor(r/64);i++)for(let k=Math.floor(t/64);k<=Math.floor(b/64);k++)
    for(const {p,ways} of paved.get(i+4096*k)??[]){
      if(p.x<l||p.x>r||p.z<t||p.z>b)continue
      // A path that meets the edge, or one that ends on the square or just before it.
      if(rim.has(p.x+' '+p.z)||ways===1&&(inside(p.x,p.z,area.outer)||area.outer.some(([x,z])=>Math.hypot(x-p.x,z-p.z)<3)))entries.push(p)
    }
  const free=(x: number,z: number)=>{
    const p=ground.surface(x,z)
    if(p.blocked||p.kind==='platform'||p.kind==='road'||p.kind==='track'||p.id===13)return false
    if(sites.some(s=>Math.hypot(s.x-x,s.z-z)<scene))return false
    return [[0,0],[aside,0],[-aside,0],[0,aside],[0,-aside]].every(([u,v])=>solids.free({x:x+u,y:p.y,z:z+v}))
  }
  for(const {a,b,points} of walks(area,entries,free)){
    // Long legs are cut, because no edge may be longer than a ground check allows.
    const chain=[a]
    points.slice(1).forEach(([x,z],i)=>{
      const [u,v]=points[i],n=Math.ceil(Math.hypot(x-u,z-v)/170)
      for(let j=1;j<=n;j++)chain.push(i===points.length-2&&j===n?b:vertex([-++made,u+(x-u)*j/n,v+(z-v)*j/n]))
    })
    const legs=chain.slice(1).map((q,i)=>({a: chain[i],b: q,length: Math.hypot(q.x-chain[i].x,q.z-chain[i].z)}))
    const clear=(e: typeof legs[number])=>{
      for(let s=1;s<e.length-1;s+=.5)if(!free(e.a.x+(e.b.x-e.a.x)*s/e.length,e.a.z+(e.b.z-e.a.z)*s/e.length))return false
      return true
    }
    if(legs.every(e=>e.length>.08&&valid(e.a,e.b,e.length,false)&&clear(e)))
      for(const leg of legs){
        const e: Edge={...leg,way: area.id,cross: false,uses: 0,square: true}
        lane(e)
        every.push(e)
      }
  }
}
console.log('squares',squares.length,'square edges',every.length-paths)
// A non-tree edge plus the two paths to the common ancestor is a simple
// circuit. Vary spanning trees to avoid concentrating traffic on one spine.
let seed=4531
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const cm=(n: number)=>Math.round(n*100)/100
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
/** `least` is the share of a walk that nobody walks yet. In busy places people also share their ways. */
function ring(e: Edge,least: number,shared: number){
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
  let fresh=0,used=0,crowd=0,square=0
  for(let i=0;i<nodes.length;i++){
    const p=nodes[(i+nodes.length-1)%nodes.length],q=nodes[i],r=nodes[(i+1)%nodes.length]
    if((p.x-q.x)*(r.x-q.x)+(p.z-q.z)*(r.z-q.z)>.81*links[(i+links.length-1)%links.length].length*links[i].length)return
    const f=links[i]
    crowd+=busyAt(q.x,q.z)*f.length
    if(f.square&&!f.uses)square+=f.length
    if(!f.uses)fresh+=f.length
    used+=f.length*f.uses
  }
  const busy=crowd/length
  // A walk over a square may follow known pavements on the way back.
  if(fresh<length*least*(1-busy)||used>length*(shared+1.25*busy+(square>12?1:0)))return
  const id=nodes.map(n=>n.id).sort((a,b)=>a-b).join(',')
  if(seen.has(id))return
  seen.add(id)
  for(const f of links)f.uses++
  loops.push({hot: busy>=.5,busy: Math.round(busy*100)/100,points:nodes.map(({x,z,id},i)=>[cm(x),cm(z),id,links[i].way,+links[i].cross,lane(links[i])])})
}
// The pavements get their walks first, as if there were no squares.
const pavements=every.slice(0,paths)
for(let pass=0;pass<22;pass++){
  const edges=pass<14?pavements:every
  for(const p of vertices.values()){p.parent=null;p.tree.length=0;p.depth=-1;p.root=p}
  for(let i=edges.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));[edges[i],edges[j]]=[edges[j],edges[i]]
  }
  function root(p: Vertex){while(p!==p.root){p.root=p.root.root;p=p.root}return p}
  const rest: Edge[]=[]
  // An edge outside the tree closes a circuit, so whatever nobody walks yet waits until the tree is there.
  if(pass>=14)edges.sort((a,b)=>+!a.uses-+!b.uses)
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
  for(const e of rest)ring(e,pass<14?.16:.05,pass<14?1.55:2.2)
}
const data=gzipSync(JSON.stringify({version:1,osm,city:hash,loops}))
writeFileSync(out,data)
console.log({loops:loops.length,hot:loops.filter(l=>l.hot).length,
  overSquares:every.filter(e=>e.square&&e.uses).length,bytes:data.length,osm,city:hash})
