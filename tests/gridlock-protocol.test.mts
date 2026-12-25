// Roads where cars used to hold each other for minutes, or for good, with the whole controller.
//
// Queues drive from all four sides into a roundabout or a one-way block that is mapped as several ways,
// with and without a tram track across it. More drivers come than fit, so somebody has to see that it is
// full. Then two cars at a junction in the city turn onto the track of a tram and drive towards it, one
// behind the other. The one behind used to drive up to where only the one in front could let it out,
// while that one waited for it. The tram never got through.
//
// Each scene locks without one of the rules, as qa/mutations/gridlock.json shows. A random search with
// far more drivers than on a real day still finds full roundabouts with a track on both sides that lock.
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createTraffic} from '../web/life/traffic/index.js'
import {Route} from '../web/core/route.js'
import {onTheTrack} from './fixtures/on-the-track.mjs'

type Point=[number,number,number]
interface Lane {p:Point[];v:number;w:number;next:[number,Point[]][]}
interface Loop {shape:'circle'|'square';length:number;rail?:number}
/** Four roads into a one-way loop and out of it. Every piece of the loop is a way of its own. */
function loop({shape,length}:Loop):Lane[]{
  const quarter=length/4,side=shape==='circle'?5:4,half=length/8,radius=length/2/Math.PI
  const at=(s:number):Point=>{
    s=(s+length)%length
    if(shape==='circle')return [radius*Math.cos(s/radius),10,radius*Math.sin(s/radius)]
    const k=Math.floor(s/quarter),d=s-k*quarter-half,[x,z]=([[half,d],[-d,half],[-half,-d],[d,-half]] as const)[k]
    return [x,10,z]
  }
  const piece=(from:number,to:number)=>{
    const n=Math.max(1,Math.round((to-from)/1.5))
    return Array.from({length:n+1},(_,i)=>at(from+(to-from)*i/n))
  }
  const lanes:Lane[]=[],middle=(k:number)=>k*quarter+(shape==='square'?half:0)
  for(let k=0;k<4;k++){
    const m=middle(k),[x,,z]=at(m),r=Math.hypot(x,z),u=x/r,v=z/r
    const beside=(d:number,right:number):Point=>[x+u*d-v*right,10,z+v*d+u*right]
    lanes.push({p:piece(m+side+1,m+quarter-side-1),v:7,w:4*k,next:[]},{p:piece(m-side+1,m+side-1),v:7,w:4*k+1,next:[]},
      {p:[beside(80,3),beside(8,3)],v:8,w:4*k+2,next:[]},{p:[beside(8,-3),beside(2000,-3)],v:8,w:4*k+3,next:[]})
  }
  const a:Point=[90000,10,90000],b:Point=[99000,10,90000]
  lanes.push({p:[a,b],v:8,w:99,next:[[16,[b,[95000,10,95000],a]]]})
  const turn=(from:number,to:number,corner:Point)=>{lanes[from].next.push([to,[lanes[from].p[lanes[from].p.length-1],corner,lanes[to].p[0]]])}
  for(let k=0;k<4;k++){
    const next=(k+1)%4,out=at(middle(next)-side),into=at(middle(k)+side)
    turn(4*k,4*next+1,out)
    turn(4*k,4*next+3,out)
    turn(4*k+1,4*k,into)
    turn(4*k+2,4*k,into)
    turn(4*k+3,16,b)
  }
  return lanes
}
const track=(x:number)=>new Route('line',{length:400,first:0,last:400,points:Array.from({length:401},(_,i):Point=>[x,10,i-200]),
  speed:Array<number>(401).fill(45),stops:[]})
interface Scene extends Loop {queues:readonly (readonly [id:number,road:number,s:number,bus?:string])[]}
const middle={x:0,z:0}
function drive({queues,...road}:Scene){
  const lanes=loop(road)
  return createTraffic({version:1,modes:{car:lanes,bus:lanes}},{surface:()=>({y:10})},road.rail===undefined?{}:{line:track(road.rail)},
    queues.map(([id,k,s,bus])=>({id,kind:bus?'bus' as const:'car' as const,edge:4*k+2,s,speed:0})))
}
/** Whether somebody still moves after a while, or all are gone. */
function flows(scene:Scene){
  const sim=drive(scene)
  for(let i=0;i<1000;i++)sim.advance(.1,[],middle)
  const left=sim.inspect(middle,45)
  assert.ok(!left.length||left.some(a=>a.speed>.05||a.wait<20),left.map(a=>a.id+' waits for '+a.blockedBy).join(', '))
}
test('a roundabout that is mapped as several ways does not fill up',()=>flows(
  {shape:'circle',length:78,queues:[[1407400,0,69.42,'bus'],[4202905,0,51.63,'bus'],[7602151,1,60.68,'bus'],[7561039,1,44.48,'bus'],[2798905,2,64.97,'bus'],[8442499,2,47.51,'bus'],[1088806,3,67.35,'bus'],[7148761,3,52.58]]}))
test('a small one-way block does not fill up',()=>flows(
  {shape:'square',length:93,queues:[[219528,0,64.15,'bus'],[5281215,0,49.85],[7645711,0,37.8],[262980,1,62.99,'bus'],[5130564,1,49.93],[5880700,1,35.32,'bus'],[1744275,2,60.05,'bus'],[6093594,2,45.21],[955425,2,32.38,'bus'],[3183448,3,67.57],[9979398,3,56.18],[4586404,3,46.15]]}))
test('a roundabout with a tram track does not fill up',()=>flows(
  {shape:'circle',length:89,rail:4.9,queues:[[8937540,0,63.41,'bus'],[2647715,0,46.91,'bus'],[1405907,1,59.82],[4101934,1,50.26],[9003584,2,65.86],[9954674,2,53.96,'bus'],[2595932,3,70.26],[8077429,3,58.86]]}))
test('nobody stops where the corner of a car would graze a bus',()=>flows(
  {shape:'circle',length:80,queues:[[6556569,0,65.21],[6806864,0,56.86],[8454590,0,47.52],[1639758,1,66.99],[1669643,1,58.33],[9647116,1,44.77,'bus'],[4614636,2,69.3],[6958240,2,56.87,'bus'],[8050242,2,41.78,'bus'],[569835,3,68.5],[2937025,3,57.96],[516334,3,49.1]]}))
test('whoever has a free way does not wait for somebody who is stuck',()=>flows(
  {shape:'circle',length:105,rail:6.6,queues:[[2547777,0,69.25],[3739463,0,60.09],[8338246,0,49],[8486034,0,38.98],[4764652,1,68.74],[3771453,1,59.18],[2118806,1,50.99],[6616168,1,40.27],[8259418,2,59.72],[4725639,2,48.66,'bus'],[401422,2,37.12],[9016057,2,22.72,'bus'],[3387924,3,65.66,'bus'],[2026917,3,50.53],[3901601,3,42.59],[5699670,3,33.2]]}))

for(const hz of [10,60])test('two cars on the track of a tram get out of its way, '+hz+' Hz',()=>{
  const {roads,drivers,track:points}=onTheTrack,far=roads.length,a:Point=[90000,10,90000],b:Point=[99000,10,90000]
  const lanes=[...roads.map(r=>{
    if(r.next.length)return r
    const [q,p]=r.p.slice(-2),d=Math.hypot(p[0]-q[0],p[2]-q[2])/2000,end:Point=[p[0]+(p[0]-q[0])/d,p[1],p[2]+(p[2]-q[2])/d]
    return {...r,p:[...r.p,end],next:[[far,[end,a]]] as [number,Point[]][]}
  }),{p:[a,b],v:8,w:-1,next:[[far,[b,[95000,10,95000],a]]] as [number,Point[]][]}]
  const length=points.reduce((sum,p,i)=>i?sum+Math.hypot(p[0]-points[i-1][0],p[2]-points[i-1][2]):0,0)
  const line=new Route('line',{length,first:0,last:length,points,speed:Array<number>(points.length).fill(45),stops:[]})
  for(const back of [0,10,20])for(const wait of [14,22]){
    const sim=createTraffic({version:1,modes:{car:lanes}},{surface:(_x,_z,y)=>({y})},{line},drivers.map((d,i)=>i?d:{...d,s:d.s-back}))
    const tram={key:'line',uid:'a',s:60,speed:0}
    for(let i=0;i<90*hz;i++){
      if(i>wait*hz){
        sim.room.claim(tram,1)
        tram.speed=Math.min(8,tram.speed+1.2/hz,Math.sqrt(2*Math.max(0,sim.room(tram,1)-.5)))
        tram.s=Math.min(length-1,tram.s+tram.speed/hz)
      }
      sim.advance(1/hz,[tram],middle)
    }
    assert.ok(tram.s>length-2,JSON.stringify({back,wait,tram:tram.s,waits:sim.inspect(middle,60).map(d=>d.id+' for '+d.blockedBy)}))
  }
})

test('two cars that both wait for a tram say so, instead of waiting for each other',()=>{
  const sim=drive({shape:'circle',length:87,rail:11.2,queues:[[1,0,45.9],[4,3,52.5]]}),tram={key:'line',uid:'a',s:174.7,speed:0}
  let both=0
  for(let i=0;i<150;i++){
    sim.room.claim(tram,1)
    if(i>50){
      tram.speed=Math.min(8,tram.speed+.12,Math.sqrt(2*Math.max(0,sim.room(tram,1)-.5)))
      tram.s=Math.min(399,tram.s+tram.speed/10)
    }
    sim.advance(.1,[tram],middle)
    const waits=sim.inspect(middle,60).filter(a=>a.speed<.05)
    if(waits.length<2)continue
    assert.ok(!waits.every(a=>waits.some(b=>b.id===a.blockedBy)),'tick '+i)
    if(waits.every(a=>a.blockerTramUid==='a'))both++
  }
  assert.ok(both>30,both+' ticks')
})
