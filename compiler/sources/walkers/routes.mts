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
interface Edge {a: Vertex; b: Vertex; length: number; way: number; cross: boolean; uses: number; lane?: number; square?: boolean; want?: number}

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
/** How many walks a stretch should have: one where it is quiet, three in the busiest places. */
const wanted=(e: Edge)=>e.want??=1+Math.round(2*busyAt((e.a.x+e.b.x)/2,(e.a.z+e.b.z)/2))
const least=185,most=1050,sharp=.9
/** Whether a walk would turn back on itself at `q`. */
const back=(p: Vertex,q: Vertex,r: Vertex)=>(p.x-q.x)*(r.x-q.x)+(p.z-q.z)*(r.z-q.z)>sharp*Math.hypot(p.x-q.x,p.z-q.z)*Math.hypot(r.x-q.x,r.z-q.z)
/** Keep a circuit, unless `enough` finds that it adds too little. Each link leads from its node to the next one. */
function keep(nodes: Vertex[],links: Edge[],length: number,enough: (busy: number)=>boolean){
  const n=nodes.length
  if(nodes.some((q,i)=>back(nodes[(i+n-1)%n],q,nodes[(i+1)%n])))return false
  const busy=nodes.reduce((sum,q,i)=>sum+busyAt(q.x,q.z)*links[i].length,0)/length
  if(!enough(busy))return false
  const id=nodes.map(n=>n.id).sort((a,b)=>a-b).join(',')
  if(seen.has(id))return false
  seen.add(id)
  for(const f of links)f.uses++
  loops.push({hot: busy>=.5,busy: Math.round(busy*100)/100,points:nodes.map(({x,z,id},i)=>[cm(x),cm(z),id,links[i].way,+links[i].cross,lane(links[i])])})
  return true
}
function ring(e: Edge){
  let a=e.a,b=e.b
  const left: Vertex[]=[],right: Vertex[]=[]
  let length=e.length
  while(a!==b){
    if(length>most)return
    if(a.depth>=b.depth){left.push(a);length+=a.edge!.length;a=a.parent!}
    else{right.push(b);length+=b.edge!.length;b=b.parent!}
  }
  if(length<least||length>most)return
  const links=[...left.map(n=>n.edge!),...right.map(n=>n.edge!).reverse(),e]
  let fresh=0,used=0
  for(const f of links){
    if(!f.uses)fresh+=f.length
    used+=f.length*f.uses
  }
  keep([...left,a,...right.reverse()],links,length,busy=>fresh>=length*.16&&used<=length*(1.55+1.25*busy))
}
// The pavements get their walks first, as if there were no squares.
const pavements=every.slice(0,paths)
for(let pass=0;pass<14;pass++){
  for(const p of vertices.values()){p.parent=null;p.tree.length=0;p.depth=-1;p.root=p}
  for(let i=pavements.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));[pavements[i],pavements[j]]=[pavements[j],pavements[i]]
  }
  function root(p: Vertex){while(p!==p.root){p.root=p.root.root;p=p.root}return p}
  const rest: Edge[]=[]
  for(const e of pavements){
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
// Then whatever still needs people gets a walk of its own, back through other places that need them.
const from=new Map<Vertex,Edge[]>()
for(const e of every)for(const p of [e.a,e.b]){
  const list=from.get(p)
  if(list)list.push(e)
  else from.set(p,[e])
}
// No round leads over an edge that alone joins two parts, such as a dead end.
const alone=new Set<Edge>()
{
  const order=new Map<Vertex,number>(),low=new Map<Vertex,number>()
  for(const start of from.keys()){
    if(order.has(start))continue
    const path: {at: Vertex; by?: Edge; next: number}[]=[{at: start,next: 0}]
    order.set(start,order.size);low.set(start,order.get(start)!)
    while(path.length){
      const top=path[path.length-1],{at,by}=top,e=from.get(at)![top.next++]
      if(!e){
        path.pop()
        const before=path.at(-1)?.at
        if(before){
          low.set(before,Math.min(low.get(before)!,low.get(at)!))
          if(low.get(at)!>order.get(before)!)alone.add(by!)
        }
        continue
      }
      if(e===by)continue
      const b=e.a===at?e.b:e.a
      if(order.has(b))low.set(at,Math.min(low.get(at)!,order.get(b)!))
      else{order.set(b,order.size);low.set(b,order.get(b)!);path.push({at: b,by: e,next: 0})}
    }
  }
}
interface Step {at: Vertex; cost: number; length: number; by: Edge; last: Vertex; before?: Step}
function close(e: Edge,noise: number){
  const heap: Step[]=[],done=new Set<Vertex>([e.b])
  function push(step: Step){
    let i=heap.push(step)-1
    while(i){
      const up=(i-1)>>1
      if(heap[up].cost<=step.cost)break
      heap[i]=heap[up];i=up
    }
    heap[i]=step
  }
  function pop(){
    const top=heap[0],step=heap.pop()!
    let i=0
    for(;heap.length;){
      let next=2*i+1
      if(next+1<heap.length&&heap[next+1].cost<heap[next].cost)next++
      if(next>=heap.length||heap[next].cost>=step.cost)break
      heap[i]=heap[next];i=next
    }
    if(heap.length)heap[i]=step
    return top
  }
  function leave(at: Vertex,last: Vertex,cost: number,length: number,before?: Step){
    for(const by of from.get(at)!){
      const next=by.a===at?by.b:by.a
      if(by===e||alone.has(by)||done.has(next)||length+by.length+Math.hypot(next.x-e.a.x,next.z-e.a.z)>most||back(last,at,next))continue
      const spare=Math.max(0,by.uses+1-wanted(by))
      push({at: next,cost: cost+by.length*(1+1.5*spare)*(1+noise*random()),length: length+by.length,by,last: at,before})
    }
  }
  leave(e.b,e.a,0,e.length)
  while(heap.length){
    const step=pop()
    if(done.has(step.at))continue
    done.add(step.at)
    if(step.at!==e.a){leave(step.at,step.last,step.cost,step.length,step);continue}
    if(step.length<least)return false
    const nodes=[e.a],links=[e]
    const steps: Step[]=[]
    for(let s: Step|undefined=step;s;s=s.before)steps.unshift(s)
    for(const s of steps){nodes.push(s.last);links.push(s.by)}
    return keep(nodes,links,step.length,()=>true)
  }
  return false
}
// Where no round is found once, none is looked for again.
const hopeless=new Set(alone)
for(let walks=1;walks<=3;walks++)for(const e of every){
  if(hopeless.has(e)||e.uses>=Math.min(walks,wanted(e)))continue
  if(![0,2,8,30].some(noise=>close(e,noise)))hopeless.add(e)
}
const data=gzipSync(JSON.stringify({version:1,osm,city:hash,loops}))
writeFileSync(out,data)
console.log({loops:loops.length,hot:loops.filter(l=>l.hot).length,
  overSquares:every.filter(e=>e.square&&e.uses).length,bytes:data.length,osm,city:hash})
