import test from 'node:test'
import assert from 'node:assert/strict'
import {createTraffic,overlaps,type RoadStart} from '../web/life/traffic/index.js'

// Drivers on one lane, where it turns or shifts sideways. A long body swings there, so the one
// in front can be stuck against somebody right behind, who in turn waits for them.
type Data=Parameters<typeof createTraffic>[0]
type Edge=NonNullable<Data['modes']['car']>[number]
type Point=[number,number,number]
type Kind='car'|'bus'|'cycle'
const sizes={car:[2.4,.97],bus:[6,1.28],cycle:[1,.38]} as const
const start=60
/** A lane eastwards that bends after 60 m, given as points from there on. */
const bends:Record<string,readonly (readonly [number,number])[]>={
  shift:[[0,0],[.5,.3],[.8,.9],[1.1,2.4],[1.4,3],[1.9,3.3],[2.5,3.3]],
  'shift and back':[[0,0],[.5,.3],[.8,.9],[1.1,2.4],[1.4,3],[1.9,3.3],[2.5,3.3],[3.2,3.3],[3.8,3],[4.4,2.6],[6.1,1.1],[6.7,.6],[7.9,.1],[8.6,0]],
  slant:[[0,0],[1,.4],[3,2.6],[4,3]],
  corner:[[0,0],[2,.3],[3.7,1.3],[4.7,3],[5,5]],
  back:[[0,0],[3,.4],[5.4,2.2],[6.4,5],[5.4,7.8],[3,9.6],[0,10]]
}
function lane(bend:readonly (readonly [number,number])[]){
  const points:Point[]=[[-start,10,0],...bend.map(([x,z]):Point=>[x,10,z])],[a,b]=points.slice(-2)
  const d=Math.hypot(b[0]-a[0],b[2]-a[2])
  points.push([b[0]+(b[0]-a[0])*150/d,10,b[2]+(b[2]-a[2])*150/d])
  return points
}
function place(path:readonly Point[],s:number){
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],d=Math.hypot(b[0]-a[0],b[2]-a[2])
    if(s<=d)return {x:a[0]+(b[0]-a[0])*s/d,y:10,z:a[2]+(b[2]-a[2])*s/d,tx:(b[0]-a[0])/d,tz:(b[2]-a[2])/d}
    s-=d
  }
  throw Error('Beyond the end')
}
const remote:Point[]=[[5000,10,6000],[56000,10,6000]]
const edge=(p:Point[],i:number):Edge=>{
  const a=p[0],b=p[p.length-1]
  return {p,v:8.33,w:1+i,next:[[i,[b,[b[0]*9,10,b[2]*9+900],[a[0]*9,10,a[2]*9+900],a]]]}
}
interface Scene {bend:string;kinds:readonly Kind[];at:readonly number[];speed:number;block:number;asleep?:'front'|'rear'}
function play({bend,kinds,at,speed,block,asleep}:Scene){
  const path=lane(bends[bend]),modes:Partial<Record<Kind,Edge[]>>={}
  for(const kind of kinds)modes[kind]=[edge(path,0)]
  const cars=modes.car??=[]
  cars.push(edge(remote,cars.length))
  const starts=kinds.map((kind,i):RoadStart=>({id:19+10*i,kind,edge:0,s:at[i],speed}))
  if(asleep)for(let i=0;i<318;i++)starts.push({id:1000+i,kind:'car',edge:cars.length-1,s:10+9*i,speed:0})
  const sim=createTraffic({version:1,modes},{surface:()=>({y:10})},{},starts),centre={x:0,z:0}
  // One driver is close enough to be awake, the other is not yet.
  const [p,q]=at.map(s=>place(path,s)),d=Math.hypot(p.x-q.x,p.z-q.z)
  const [near,side]=asleep==='front'?[q,-388/d]:[p,388/d],far={x:near.x+side*(p.x-q.x),z:near.z+side*(p.z-q.z)}
  try{sim.advance(0,[],asleep?far:centre)}catch{return}
  if(asleep&&sim.inspect(centre,90).map(a=>a.id).join()!==(asleep==='front'?'29':'19'))return
  // They return only at the edge of the view. The player looks on from there, and comes closer once all are awake.
  const late=asleep==='front'?p:q,onlooker={x:late.x-328*(p.z-q.z)/d,z:late.z+328*(p.x-q.x)/d}
  let focus=asleep?onlooker:centre
  const stopped={...place(path,start+block),h:2.4,w:.97,speed:0},gone=new Set<number>()
  for(let i=0;i<900;i++){
    // Something stands in the way for a while, then it leaves.
    if(block)sim.around(i<200?[stopped]:[])
    const rows=sim.update({dt:.1,focus,limit:8,range:600})
    if(rows.length===kinds.length)focus=centre
    const boxes=rows.map(a=>({x:a.x,y:a.y,z:a.z,tx:-Math.sin(a.yaw),tz:-Math.cos(a.yaw),h:sizes[a.kind][0],w:sizes[a.kind][1]}))
    for(let a=0;a<boxes.length;a++)for(let b=0;b<a;b++)if(overlaps(boxes[a],boxes[b]))return 'touch'
    const end=path[path.length-1]
    // The road is straight after the bend, and 25 m on even the back of a bus is out of it.
    for(const a of rows)if(Math.hypot(a.x-end[0],a.z-end[2])<125)gone.add(a.id)
    if(gone.size===kinds.length)return 'clear'
  }
  return 'stuck'
}
function check(scenes:Iterable<Scene>,least:number){
  const faults:string[]=[]
  let n=0
  for(const scene of scenes){
    const end=play(scene)
    if(!end)continue
    n++
    if(end!=='clear')faults.push(end+' '+JSON.stringify(scene))
  }
  assert.ok(n>least,n+' scenes')
  assert.deepEqual(faults.slice(0,5),[],faults.length+' of '+n)
}
const pairs:readonly (readonly Kind[])[]=[['car','car'],['bus','car'],['car','bus'],['cycle','car'],['car','cycle']]
test('a queue that stops in a bend gets going again',()=>{
  function* scenes():Generator<Scene>{
    for(const bend of Object.keys(bends))for(const kinds of pairs)for(let block=4;block<=20;block+=2)
      yield {bend,kinds:[...kinds,'car'],at:[44,26,12],speed:6,block}
  }
  check(scenes(),200)
})
test('drivers who wake up behind each other in a bend get away',()=>{
  function* scenes():Generator<Scene>{
    for(const bend of Object.keys(bends))for(const kinds of pairs)for(const speed of [0,5])
      for(let a=60;a<=68;a++)for(const gap of [-.4,-.1,.2])for(const block of [0,8])for(const asleep of ['front','rear'] as const)
        yield {bend,kinds,at:[a,a-sizes[kinds[0]][0]-sizes[kinds[1]][0]-gap],speed,block,asleep}
  }
  check(scenes(),1500)
})
