import test from 'node:test'
import assert from 'node:assert/strict'
import {createTraffic,overlaps,type RoadStart} from '../web/life/traffic/index.js'

// Cars out of sight sleep, and wake up when the player comes closer. This tries every pair of
// ways through a four-way junction, with one driver under way and one that wakes up, at every
// place of a grid. Whoever wakes must leave both a way on, and nobody may touch.
type Data=Parameters<typeof createTraffic>[0]
type Edge=NonNullable<Data['modes']['car']>[number]
type Point=[number,number,number]
const reach=60,edge=8,side=1.9
const turn=([x,y,z]:Point,quarter:number):Point=>{
  for(let i=0;i<quarter;i++)[x,z]=[-z,x]
  return [x,y,z]
}
/** From the arm in the south to the right, straight on or to the left, then turned to another arm. */
function way(arm:number,to:number):Point[]{
  const into:Point=[side,10,edge],off=turn(into,to===0?3:to===1?0:1),points:Point[]=[[side,10,reach]]
  const out:Point=to===1?[side,10,-edge]:to===0?[edge,10,side]:[-edge,10,-side]
  assert.ok(off)
  // A curve that starts along one arm and ends along the other.
  const corner:Point=to===1?[side,10,0]:[side,10,to===0?side:-side]
  for(let i=0;i<=8;i++){
    const u=i/8,a=(1-u)**2,b=2*u*(1-u),c=u*u
    points.push([a*into[0]+b*corner[0]+c*out[0],10,a*into[2]+b*corner[2]+c*out[2]])
  }
  points.push(to===1?[side,10,-reach]:to===0?[reach,10,side]:[-reach,10,-side])
  return points.map(p=>turn(p,arm))
}
function place(path:readonly Point[],s:number){
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],d=Math.hypot(b[0]-a[0],b[2]-a[2])
    if(s<=d)return {x:a[0]+(b[0]-a[0])*s/d,z:a[2]+(b[2]-a[2])*s/d}
    s-=d
  }
  throw Error('Beyond the end')
}
const remote:Point[]=[[5000,10,6000],[56000,10,6000]],centre={x:0,z:0}
const lane=(p:Point[],i:number):Edge=>{
  const a=p[0],b=p[p.length-1]
  return {p,v:8.33,w:1+i,next:[[i,[b,[b[0]*9,10,b[2]*9],[a[0]*9,10,a[2]*9],a]]]}
}
type Kind='car'|'bus'|'cycle'
const sizes={car:[2.4,.97],bus:[6,1.28],cycle:[1,.38]} as const
interface Scene {ways:readonly [number,number,number];kinds:readonly [Kind,Kind];at:readonly [number,number];speeds:readonly [number,number]}
const first=19,second=29
function play({ways:[mine,arm,to],kinds,at,speeds}:Scene){
  const paths=[way(0,mine),way(arm,to)],[p,q]=paths.map((path,i)=>place(path,at[i])),d=Math.hypot(p.x-q.x,p.z-q.z)
  if(d<3)return
  const starts=[0,1].map((i):RoadStart=>({id:[first,second][i],kind:kinds[i],edge:kinds[0]===kinds[1]?i:0,s:at[i],speed:speeds[i]}))
  // The map only sorts drivers into near and far ones when there are many.
  const modes:Partial<Record<Kind,Edge[]>>={}
  for(const kind of new Set(kinds)){
    const own=paths.filter((_,i)=>kinds[i]===kind)
    modes[kind]=own.map(lane)
  }
  const cars=modes.car??=[]
  cars.push(lane(remote,cars.length))
  for(let i=0;i<318;i++)starts.push({id:1000+i,kind:'car',edge:cars.length-1,s:10+9*i,speed:0})
  const sim=createTraffic({version:1,modes},{surface:()=>({y:10})},{},starts)
  // One driver is close enough to be awake, the other is not yet.
  const far={x:p.x+388*(p.x-q.x)/d,z:p.z+388*(p.z-q.z)/d}
  // Places the controller refuses outright cannot come up.
  try{sim.advance(0,[],far)}catch{return}
  sim.advance(.2,[],far)
  if(sim.inspect(centre,90).map(a=>a.id).join()!==''+first)return
  // Drivers return only at the edge of the view. The player looks on from there, and comes closer once both are awake.
  let focus={x:q.x-328*(p.z-q.z)/d,z:q.z+328*(p.x-q.x)/d}
  sim.advance(0,[],focus)
  const woke=sim.inspect(centre,90).length===2
  const gone=new Set<number>()
  for(let i=0;i<400;i++){
    const rows=sim.update({dt:.1,focus,limit:8,range:600})
    if(rows.length===2)focus=centre
    const boxes=rows.map(a=>({x:a.x,y:a.y,z:a.z,tx:-Math.sin(a.yaw),tz:-Math.cos(a.yaw),h:sizes[a.kind][0],w:sizes[a.kind][1]}))
    if(boxes.length===2&&overlaps(boxes[0],boxes[1]))return {woke,fault:'touch'}
    for(const a of rows){
      const [x,,z]=paths[a.id===first?0:1].at(-1)!
      if(Math.hypot(a.x-x,a.z-z)<34)gone.add(a.id)
    }
    if(gone.size===2)return {woke}
  }
  return {woke,fault:'stuck'}
}
test('whoever wakes up at a junction leaves everyone a way on',()=>{
  const faults:string[]=[]
  let scenes=0,woken=0
  for(const mine of [0,1,2])for(const arm of [1,2,3])for(const to of [0,1,2])
    for(const kinds of [['car','car'],['bus','car'],['car','bus'],['cycle','car'],['car','cycle']] as const)
      for(const speeds of [[6.5,5],[0,0]] as const)
        for(let a=40;a<=64;a+=kinds.some(k=>k==='bus')?4:8)for(let b=44;b<=60;b+=4){
          const scene:Scene={ways:[mine,arm,to],kinds,at:[a,b],speeds},end=play(scene)
          if(!end)continue
          scenes++
          if(end.woke)woken++
          if(end.fault)faults.push(end.fault+(end.woke?' ':' asleep ')+JSON.stringify(scene))
        }
  assert.ok(scenes>3000&&woken>scenes*.9,scenes+' scenes, '+woken+' woke')
  assert.deepEqual(faults.slice(0,5),[],faults.length+' of '+scenes)
})
