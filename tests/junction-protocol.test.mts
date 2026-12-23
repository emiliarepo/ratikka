import test from 'node:test'
import assert from 'node:assert/strict'
import {createTraffic,overlaps,type RoadStart} from '../web/life/traffic/index.js'

// Three or four drivers who meet at a four-way junction, each from an arm of their own or behind
// another, going any way. Every pair of them can pass, but all of them together could wait in a
// circle. They must all get away within a minute and a half, and nobody may touch.
type Data=Parameters<typeof createTraffic>[0]
type Edge=NonNullable<Data['modes']['car']>[number]
type Point=[number,number,number]
type Kind='car'|'bus'|'cycle'
const sizes={car:[2.4,.97],bus:[6,1.28],cycle:[1,.38]} as const
const reach=70,side=1.9
const turn=([x,y,z]:Point,quarter:number):Point=>{
  for(let i=0;i<quarter;i++)[x,z]=[-z,x]
  return [x,y,z]
}
/** Out here everybody turns round far away, so nobody comes back in time. */
function away(b:Point,edges:readonly Edge[],arm:number):Edge['next']{
  return [[arm,[b,[b[0]*12,10,b[2]*12],[b[0]*12+90,10,b[2]*12+90],edges[arm].p[0]]]]
}
/** Four roads that meet, `edge` metres from the middle: four approaches, four exits and twelve turns. */
function crossroads(edge:number):Edge[]{
  /** From an arm to the right (0), straight on (1) or to the left (2). */
  function way(arm:number,to:number):Point[]{
    const into:Point=[side,10,edge]
    const out:Point=to===1?[side,10,-edge]:to===0?[edge,10,side]:[-edge,10,-side]
    const corner:Point=to===1?[side,10,0]:[side,10,to===0?side:-side]
    const points:Point[]=[]
    for(let i=0;i<=8;i++){
      const u=i/8,a=(1-u)**2,b=2*u*(1-u),c=u*u
      points.push([a*into[0]+b*corner[0]+c*out[0],10,a*into[2]+b*corner[2]+c*out[2]])
    }
    return points.map(p=>turn(p,arm))
  }
  const edges:Edge[]=[]
  for(let arm=0;arm<4;arm++)edges.push({p:[turn([side,10,reach],arm),turn([side,10,edge],arm)],v:8.33,w:1+arm,
    next:[0,1,2].map(to=>[4+(arm+(to===0?3:to===1?2:1))%4,way(arm,to)])})
  for(let arm=0;arm<4;arm++){
    const b=turn([-side,10,reach],arm)
    edges.push({p:[turn([-side,10,edge],arm),b],v:8.33,w:5+arm,next:away(b,edges,arm)})
  }
  return edges
}
/** A one-way circle of `radius` metres with an entry and an exit at each of four arms. */
function roundabout(radius:number,arm0=6):Edge[]{
  const on=(angle:number):Point=>[radius*Math.sin(angle),10,radius*Math.cos(angle)]
  const arc=(from:number,to:number)=>[0,1,2,3,4].map(i=>on(from+(to-from)*i/4))
  const edges:Edge[]=[],gap=.42,quarter=Math.PI/2
  // 0-3 approaches, 4-7 exits, 8-11 the circle past each arm, 12-15 from one arm to the next.
  for(let arm=0;arm<4;arm++){
    const a=turn([side,10,radius+arm0],arm),angle=-arm*quarter
    edges.push({p:[turn([side,10,reach],arm),a],v:8.33,w:1+arm,next:[[12+arm,[a,on(angle+gap)]]]})
  }
  for(let arm=0;arm<4;arm++){
    const b=turn([-side,10,reach],arm)
    edges.push({p:[turn([-side,10,radius+arm0],arm),b],v:8.33,w:5+arm,next:away(b,edges,arm)})
  }
  for(let arm=0;arm<4;arm++){
    const angle=-arm*quarter
    edges.push({p:arc(angle-gap,angle+gap),v:6,w:9,next:[[12+arm,[on(angle+gap)]]]})
  }
  for(let arm=0;arm<4;arm++){
    const angle=-arm*quarter,after=(arm+3)%4
    edges.push({p:arc(angle+gap,angle+quarter-gap),v:6,w:9,
      next:[[8+after,[on(angle+quarter-gap)]],[4+after,[on(angle+quarter-gap),turn([-side,10,radius+arm0],after)]]]})
  }
  return edges
}
const layouts:Record<string,()=>Edge[]>={crossroads:()=>crossroads(8),'tight crossroads':()=>crossroads(5),roundabout:()=>roundabout(9),'small roundabout':()=>roundabout(6.5),'narrow roundabout':()=>roundabout(9,2.5),'wide narrow':()=>roundabout(14,2.5)}
interface Driver {kind:Kind;arm:number;s:number}
function play(layout:string,drivers:readonly Driver[],seed:number,shut=-1){
  const starts=drivers.map(({kind,arm,s},i):RoadStart=>({id:seed+i,kind,edge:arm,s,speed:6}))
  const sim=createTraffic({version:1,modes:{car:layouts[layout](),bus:layouts[layout](),cycle:layouts[layout]()}},{surface:()=>({y:10})},{},starts),centre={x:0,z:0},left=new Set<number>()
  const [x,,z]=turn([-side,10,20],Math.max(0,shut)),[tx,,tz]=turn([0,0,1],Math.max(0,shut))
  const stopped={x,y:10,z,tx,tz,h:2.4,w:.97,speed:0}
  for(let i=0;i<1200;i++){
    // For a while nobody gets out by one of the exits.
    if(shut>=0)sim.around(i<300?[stopped]:[])
    const rows=sim.update({dt:.1,focus:centre,limit:12,range:200})
    const boxes=rows.map(a=>({x:a.x,y:a.y,z:a.z,tx:-Math.sin(a.yaw),tz:-Math.cos(a.yaw),h:sizes[a.kind][0],w:sizes[a.kind][1]}))
    for(let a=0;a<boxes.length;a++)for(let b=0;b<a;b++)if(overlaps(boxes[a],boxes[b]))return 'touch'
    for(const a of rows){
      // On the way out, past the junction.
      const out=Math.max(Math.abs(a.x),Math.abs(a.z)),away=-Math.sin(a.yaw)*a.x-Math.cos(a.yaw)*a.z
      if(out>24&&away>0)left.add(a.id)
    }
    if(left.size===drivers.length)return 'clear'
  }
  return 'stuck'
}
// A driver's number decides which way they go, so different numbers give every mix of ways.
function* scenes(count:number):Generator<[Driver[],number]>{
  let n=count*7919
  const next=(below:number)=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return Math.floor(n/4294967296*below)}
  for(let i=0;i<Number(process.env.SCENES??1500);i++){
    const drivers:Driver[]=[],last=[54,54,54,54]
    for(let j=0;j<count;j++){
      const kind=(['car','car','car','bus','cycle'] as const)[next(5)],arm=j<4&&count<=4?j:next(4)
      const s=last[arm]-sizes[kind][0]-next(count>6?8:24)
      if(s<8)continue
      last[arm]=s-sizes[kind][0]-9
      drivers.push({kind,arm,s})
    }
    yield [drivers,1000+next(1e6)]
  }
}
for(const layout of Object.keys(layouts))for(const count of [4,8,12].filter(c=>!process.env.COUNT||c===+process.env.COUNT))test(count+' drivers at a '+layout+' never wait for each other in a circle',()=>{
  const faults:string[]=[]
  let n=0
  for(const [drivers,seed] of scenes(count)){
    const end=play(layout,drivers,seed,seed%4)
    n++
    if(end!=='clear')faults.push(end+' '+seed+' '+JSON.stringify(drivers))
  }
  assert.deepEqual(faults.slice(0,2),[],faults.length+' of '+n)
})
