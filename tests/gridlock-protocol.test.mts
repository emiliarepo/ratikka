// Roads where cars used to hold each other for minutes, or for good, with the whole controller.
//
// Queues drive from all four sides into a roundabout or a one-way block that is mapped as several ways,
// with and without a tram track across it. More drivers come than fit, so somebody has to see that it is
// full. In some, trams pass the way out. Then two cars at a junction in the city turn onto the track of a tram and drive towards it, one
// behind the other. The one behind used to drive up to where only the one in front could let it out,
// while that one waited for it. The tram never got through.
//
// Each scene locks without one of the rules, as qa/mutations/gridlock.json shows. A random search with
// far more drivers than on a real day still finds about one full loop in eighty that locks.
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
test('nobody stops where the corner of a car would graze somebody',()=>flows(
  {shape:'square',length:90,rail:6.6,queues:[[229351,0,57.8],[677295,0,35],[9058962,1,69.3,'bus'],[8824819,1,55.9],[3383594,1,47.2],[8963603,1,35.2],[2514506,1,26.8],[5809662,2,62.6,'bus'],[2954742,2,47.6],[3266382,2,36.1],[6719940,2,28.1],[6247695,2,13.1,'bus'],[2092337,3,47.7,'bus'],[535710,3,32.2],[9658557,3,20.3]]}))
test('whoever has a free way does not wait for somebody who is stuck',()=>flows(
  {shape:'circle',length:105,rail:6.6,queues:[[2547777,0,69.25],[3739463,0,60.09],[8338246,0,49],[8486034,0,38.98],[4764652,1,68.74],[3771453,1,59.18],[2118806,1,50.99],[6616168,1,40.27],[8259418,2,59.72],[4725639,2,48.66,'bus'],[401422,2,37.12],[9016057,2,22.72,'bus'],[3387924,3,65.66,'bus'],[2026917,3,50.53],[3901601,3,42.59],[5699670,3,33.2]]}))
test('others keep the road free for whoever has to let somebody drive across first',()=>{for(const scene of [
  {shape:'square',length:100,queues:[[1103842,0,64.4],[4735286,0,39.3],[4960127,0,24.9,'bus'],[5075306,0,10.3,'bus'],[9650250,1,56.5],[7001903,1,45.6],[6993404,1,18.2],[6669762,2,45.5,'bus'],[7384635,2,31.6],[8555719,2,22.5],[1961749,3,69.8],[1288959,3,52.2],[2336151,3,40.2],[4643687,3,28.8]]},
  {shape:'circle',length:71,rail:4,queues:[[6269244,0,67.2],[4770467,0,58.6],[9202807,0,32.8],[8312611,1,62.7,'bus'],[3720420,1,47.8],[7365971,1,36.3],[3389689,1,20],[9689310,2,61.9,'bus'],[1940399,2,49.7],[9575758,2,39.9],[2619444,2,31.9],[8494811,2,23],[1602559,3,65.1],[9436490,3,54.3],[4612539,3,39,'bus'],[2435157,3,23.6,'bus']]}
] as const)flows(scene)})
test('nobody rolls past the place where the others count on them',()=>{for(const scene of [
  {shape:'circle',length:83,rail:4.8,queues:[[2853358,0,70,'bus'],[2450151,0,56.9],[9404554,0,38.8],[5107862,0,24.3,'bus'],[3573186,1,65.3],[4610922,1,57.4],[456581,1,48.2],[7379990,1,36.1],[90959,1,20.5,'bus'],[4270980,2,60.8,'bus'],[6107687,2,32],[5507274,3,68.6],[7113228,3,60.5],[9480067,3,40.7]]},
  {shape:'circle',length:91,rail:6.7,queues:[[176810,0,60.4],[6281885,0,43.4],[4431486,0,34.7],[4914235,0,26.2],[6407928,1,59.1,'bus'],[32185,1,33.8],[5412540,1,24.7],[6662533,1,13.1],[7767688,2,64.4],[920862,2,55],[7301140,2,47.3],[2753519,3,61.7],[2091229,3,48.2,'bus'],[126154,3,23.9],[3701168,3,11.9]]},
  {shape:'square',length:86,queues:[[8920334,0,61.7],[2931044,0,52.7],[7714089,0,43.2],[7011776,0,32.5],[1775758,0,22.5],[2552615,1,70],[9777933,1,59.1],[5953397,1,47.9,'bus'],[6342445,1,23.3],[9171569,2,69.5,'bus'],[3237498,2,54.6,'bus'],[9871536,2,36.5,'bus'],[1000798,2,21.2],[2663720,3,65.3],[2884385,3,57.8]]}
] as const)flows(scene)})
test('whoever is still on the way to their stop is not driven into a corner',()=>{for(const scene of [
  {shape:'square',length:82,rail:2.7,queues:[[4708618,0,64.5],[4501580,0,48.7,'bus'],[1349468,0,35],[3817982,0,24,'bus'],[1873756,1,69.9],[7679943,1,49.8],[5494053,1,38.3],[8160588,1,29.3],[2689496,2,59.5],[301310,2,49.9],[7234283,2,40.4],[3088869,2,30],[6761082,2,21.4],[2798490,3,60.2,'bus'],[8479612,3,46.4],[2558620,3,30.8,'bus'],[2087865,3,16.4],[2230174,3,7.4]]},
  {shape:'circle',length:83,rail:7.4,queues:[[1740605,0,70.3],[8933212,0,59.1,'bus'],[2977109,0,45.6],[3120216,0,34.3],[3382336,0,20.5,'bus'],[9011780,1,59.2],[452498,1,48.1],[3444286,1,35.9,'bus'],[2244596,1,20.5],[5191350,1,8.7],[7666525,2,64.5],[5565069,2,53.2,'bus'],[3171966,2,41.6],[8382766,2,28.7,'bus'],[4758734,2,12,'bus'],[2537923,3,54.2],[1781073,3,39.3,'bus'],[8919309,3,26.3],[214533,3,17]]}
] as const)flows(scene)})
/** The same while one tram after another passes, until 70 s. */
function flowsPast(from:number,scene:Scene){
  const sim=drive(scene),tram={key:'line',uid:'a',s:from,speed:0}
  for(let i=0;i<1300;i++){
    if(tram.s>=399&&i<700){tram.s=0;tram.speed=8;tram.uid+='a'}
    const there=tram.s<399
    if(there){
      sim.room.claim(tram,1)
      tram.speed=Math.min(8,tram.speed+.12,Math.sqrt(2*Math.max(0,sim.room(tram,1)-.5)))
      tram.s=Math.min(399,tram.s+tram.speed/10)
    }
    sim.advance(.1,there?[tram]:[],middle)
  }
  const left=sim.inspect(middle,45)
  assert.ok(tram.s>=399,'tram at '+tram.s)
  assert.ok(!left.length||left.some(a=>a.speed>.05||a.wait<20),left.map(a=>a.id+' waits for '+a.blockedBy).join(', '))
}
test('a passing tram does not take the way out of a roundabout from anybody',()=>{
  flowsPast(83,{shape:'square',length:104,rail:20.5,queues:[[2508679,0,42.9,'bus'],[2035934,0,28.8],[8345605,1,59.2],[6525531,1,39.2],[7574376,1,30],[3710270,2,66.5],[4540629,2,55],[8418827,2,47.4],[8699956,2,37.5],[2742610,3,49.1],[9850211,3,27]]})
  flowsPast(68,{shape:'circle',length:94,rail:18.1,queues:[[969581,0,64.2],[9117011,0,55.6],[5450606,0,44.7],[666674,1,50.2],[7399243,1,42.4],[7673060,1,30.7],[3209459,2,67,'bus'],[3051648,2,50.7,'bus'],[4148231,2,27.3],[5318195,3,62.4],[2616509,3,52.8]]})
  flowsPast(92,{shape:'circle',length:91,rail:17.6,queues:[[2708239,0,67.2],[7841455,0,55.2],[4760894,1,60.1,'bus'],[3255694,1,39.5],[6960110,1,25.8,'bus'],[7631648,2,62.7],[2664593,2,51.8],[5989021,2,39.6,'bus'],[8214032,3,62.4],[2733967,3,50.3],[2926452,3,42.4]]})
})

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
