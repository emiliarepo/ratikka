import test from 'node:test'
import assert from 'node:assert/strict'
import {Route,type Point} from '../web/core/route.js'
import {createTraffic,overlaps,type RoadStart} from '../web/life/traffic/index.js'

type Edge=NonNullable<Parameters<typeof createTraffic>[0]['modes']['car']>[number]
type Plan=[number,number]
function street(points:Plan[],index:number,v:number):Edge{
  const p=points.map(([x,z]):Point=>[x,0,z])
  return {p,v,w:index,next:[[index,[p.at(-1)!,[200,0,200],p[0]]]]}
}
function track(z:number,slope=.27){
  const points=Array.from({length:101},(_,i):Point=>[i-50,0,z-(i-50)*slope])
  return new Route(String(z),{length:100,first:0,last:100,points,speed:points.map(()=>40),stops:[]})
}
function checkBodies(sim:ReturnType<typeof createTraffic>,count:number){
  const rows=sim.inspect({x:0,z:0},Infinity).map(a=>({...a,y:0,h:a.kind==='cycle'?1:a.kind==='bus'?6:2.4,w:a.kind==='cycle'?.38:a.kind==='bus'?1.28:.97}))
  assert.equal(rows.length,count)
  for(const a of rows)for(const b of rows)if(a.id<b.id)assert.ok(!overlaps(a,b,.2),'body clearance')
  return rows
}

// The first cyclist turns back alongside the queue. A car turning
// inside that bend would stop behind the last cyclist, across the
// first cyclist's exit. A through car temporarily occupies the bend.
const stem:Plan[]=[[6,-6],[5,-5.7],[1,-3.2],[0,-2.2],[-.35,-1],[-.1,-.2],[4,4.7],[8,7.6]]
const cycle=[
  street([...stem,[9,8],[10,7.8],[11,7],[12,4],[12,2],[8,-5.4],[7,-7],[5,-8.5],[1,-10],[-200,-40]],0,5),
  street([...stem,[10,8.7],[200,12]],1,5)
]
const car=[
  street([[-20,20],[-5,11],[5,9],[9,8],[10,7],[11,4],[11,2.5],[7,-6.7],[2,-9],[-1,-9.6],[-3,-7],[-150,-210]],0,7),
  street([[45,0],[12,2.5],[4,4],[0,6],[-200,130]],1,7)
]
const routes={a:track(4.3),b:track(8)}

for(const hz of [15,60])for(const through of [true,false])for(const s of [22,23,24]){
  test('a turning car leaves the cycle queue an exit, '+hz+' Hz, through '+through+', start '+s,()=>{
    const starts:RoadStart[]=[
      {id:1,kind:'car',edge:0,s,speed:5},
      {id:3,kind:'cycle',edge:0,s:9.2,speed:0},
      {id:4,kind:'cycle',edge:1,s:4.9,speed:0},
      {id:5,kind:'cycle',edge:1,s:.65,speed:0}
    ]
    if(through)starts.push({id:2,kind:'car',edge:1,s:28,speed:7})
    const sim=createTraffic({version:1,modes:{car,cycle}},{surface:()=>null},routes,starts)
    const inspect=()=>sim.inspect({x:0,z:0},Infinity)
    sim.advance(0,[])
    for(let i=0;i<35*hz;i++){
      sim.advance(1/hz,[])
      checkBodies(sim,starts.length)
    }
    const work=sim.profile()
    assert.ok(work.peakCells<=starts.length*(starts.length-1)/2*37*37)
    assert.ok(inspect().every(a=>Math.hypot(a.x,a.z)>30),JSON.stringify(inspect()))
  })
}

// A circle crosses two parallel tracks twice. The eastern car's rear
// occupies the last metre of the western car's exit. Moving the near
// track outward leaves too little room to move up to the stop line.
function vertical(x:number){
  const points=Array.from({length:101},(_,i):Point=>[x,0,i-50])
  return new Route(String(x),{length:100,first:0,last:100,points,speed:points.map(()=>40),stops:[]})
}
const circle=Array.from({length:140},(_,i):Plan=>{
  const angle=(48-i)*Math.PI/40
  return [7.4*Math.cos(angle),7.4*Math.sin(angle)]
})
const turns=[60,140].map((n,i)=>street([...circle.slice(0,n),[3,-12],[4,-250]],i,7))
for(const hz of [15,60])for(const x of [1.6,2.4])for(const s of [30.75,31]){
  test('a queue on a circle can use only the room before the rail, '+hz+' Hz, track '+x+', start '+s,()=>{
    const sim=createTraffic({version:1,modes:{car:turns}},{surface:()=>null},{a:vertical(-1.6),b:vertical(x)},[
      {id:1,kind:'car',edge:0,s:1.55,speed:0},
      {id:2,kind:'car',edge:0,s:8.5,speed:0},
      {id:3,kind:'car',edge:1,s,speed:0}
    ])
    const inspect=()=>sim.inspect({x:0,z:0},Infinity)
    sim.advance(0,[])
    const initial=inspect()
    for(let i=0;i<35*hz;i++){
      sim.advance(1/hz,[])
      const [tail,,east]=checkBodies(sim,3)
      if(tail.x===initial[0].x)assert.ok(east.x-east.h*Math.abs(east.tx)-east.w*Math.abs(east.tz)>x+1.98)
    }
    if(x===2.4)assert.ok(inspect().every(a=>a.speed===0),'queue stays off occupied exits')
    else assert.ok(inspect().every(a=>a.z < -30),JSON.stringify(inspect()))
  })
}

// An approach alongside the tracks joins the narrow end of a loop.
// The first gap after the merge still leads to a second crossing.
// Three drivers are circulating when the fourth reaches the gate.
const lane=(points:Plan[])=>points.map(([x,z]):Point=>[x,0,z])
const bend=lane([[3,-5],[1,-5],[-1.5,-3.5],[-3,-2],[-4,0],[-4,3],[-3,7],[-1,9],[2.5,10.5],[5,11],[7.8,10.2],[9.7,8.8],[11.2,7.2],[12,5]])
const back=lane([[12.4,3],[12.4,2],[12,.5],[11,-2],[8,-4.5],[6,-5]])
const entry=lane([[33,-21],[14,-7.5],[11,-6.5],[6,-5.7]])
const out=street([[15,2],[280,-180]],2,7)
const loop:Edge[]=[
  {w:0,p:bend,v:7,next:[[1,[bend.at(-1)!,back[0]]],[2,[bend.at(-1)!,out.p[0]]]]},
  {w:1,p:back,v:7,next:[[0,[back.at(-1)!,bend[0]]]]},
  out,
  {w:3,p:entry,v:7,next:[[0,[entry.at(-1)!,bend[0]]]]}
]
for(const hz of [15,60])for(const s of [20,20.5]){
  test('a fourth car waits for room beyond the second crossing, '+hz+' Hz, start '+s,()=>{
    const sim=createTraffic({version:1,modes:{car:loop}},{surface:()=>null},{a:track(2.7,.67),b:track(5.8,.67)},[
      {id:1,kind:'car',edge:3,s:31,speed:2.7},
      {id:2,kind:'car',edge:0,s:9.5,speed:0},
      {id:3,kind:'car',edge:0,s:33,speed:0},
      {id:4,kind:'car',edge:3,s,speed:0}
    ])
    const inspect=()=>sim.inspect({x:0,z:0},Infinity)
    sim.advance(0,[])
    for(let i=0;i<60*hz;i++){
      sim.advance(1/hz,[])
      checkBodies(sim,4)
    }
    assert.ok(inspect().every(a=>a.x>30),JSON.stringify(inspect()))
  })
}

// A through car briefly limits the bus's grant. The bus crosses the
// front of the queue, then turns back across the rear car's approach.
const returningBus=street([
  [-11.15,4.15],[-3.63,4.04],[-2.86,4.03],[-1.29,3.9],[-.54,3.77],[.16,3.56],
  [.79,3.26],[1.33,2.86],[1.76,2.35],[2.06,1.7],[3.31,-2.27],[4.93,-6.45],
  [5.09,-7.15],[5.03,-7.83],[4.78,-8.48],[4.36,-9.09],[3.81,-9.64],[3.15,-10.14],
  [2.4,-10.56],[1.61,-10.91],[.52,-11.22],[-.03,-11.32],[-.82,-11.37],[-220,-11]
],0,4.2)
const approachRoad=street([
  [11,-23.5],[5.05,-13.55],[4.26,-12.2],[3.26,-10.29],[2.81,-9.3],[2.07,-7.52],
  [.43,-3.28],[-.84,.74],[-1.35,2.57],[-1.62,3.96],[-1.75,5.02],[-1.82,6.56],[-2,220]
],0,11)
for(const hz of [15,60])for(const through of [true,false]){
  test('a braking queue leaves room for a returning bus, '+hz+' Hz, through '+through,()=>{
    const modes={bus:[returningBus],car:[approachRoad,street([[0,4],[250,4]],1,11)]}
    const starts:RoadStart[]=[
      {id:1,kind:'bus',edge:0,s:2,speed:3.166},
      {id:2,kind:'car',edge:0,s:23,speed:2},
      {id:3,kind:'car',edge:0,s:7.5,speed:6.5}
    ]
    if(through)starts.push({id:4,kind:'car',edge:1,s:3,speed:2})
    const sim=createTraffic({version:1,modes},{surface:()=>null},{},starts)
    for(let i=0;i<20*hz;i++){
      sim.advance(1/hz,[])
      checkBodies(sim,starts.length)
    }
    const rows=sim.inspect({x:0,z:0},Infinity)
    assert.ok(rows.every(a=>Math.hypot(a.x,a.z)>30),'all drivers clear the junction')
  })
}

// Opposite turns on ways 36732496 and 76040740. The first car holds
// the bus briefly. Its follower must leave room for the bus's nose.
const innerBend=street([
  [-70.95,-24.38],[-35.2,-11.69],[-10.93,-3.08],[-1.01,.53],[-.35,.85],[.19,1.27],
  [.62,1.77],[.94,2.35],[1.18,3],[1.41,4.08],[1.52,5.24],[1.56,6.32],[1.58,8.49],
  [1.62,9.29],[2.42,21.64],[6,200]
],0,4.2)
const outerBend=street([
  [5.73,25.44],[4.4,5.1],[4.33,4.3],[4.21,3.52],[3.95,2.37],[3.58,1.28],[3.26,.59],
  [3.08,.28],[2.89,-.04],[2.45,-.63],[1.95,-1.16],[1.38,-1.63],[1.06,-1.83],
  [.74,-2.02],[.03,-2.34],[-9.9,-5.95],[-34.18,-14.56],[-200,-73]
],0,4.2)
for(const hz of [15,60])test('an opposing queue leaves the bus room to turn at '+hz+' Hz',()=>{
  for(const busFirst of [true,false]){
    const modes={bus:[innerBend],car:[outerBend]}
    const sim=createTraffic({version:1,modes},{surface:()=>null},{},[
      {id:busFirst?1:2,kind:'bus',edge:0,s:70.207,speed:0},
      {id:busFirst?2:1,kind:'car',edge:0,s:14.569,speed:0},
      {id:3,kind:'car',edge:0,s:30,speed:2}
    ])
    for(let i=0;i<20*hz;i++){
      sim.advance(1/hz,[])
      checkBodies(sim,3)
    }
    const rows=sim.inspect({x:0,z:0},Infinity)
    assert.ok(rows.every(a=>Math.hypot(a.x,a.z)>30),JSON.stringify(rows))
  }
})

// Translated turns from way 73849836. Neither car blocks the other yet,
// but one simultaneous step closes both exits across the parallel rails.
const opposingTurns=[
  street([[15.06,3.24],[6.81,-3.82],[4.3,-6.09],[3.64,-6.59],[2.99,-6.98],
    [2.36,-7.22],[1.76,-7.29],[1.19,-7.12],[.67,-6.7],[-4.73,-.43],[-5.07,.15],
    [-5.15,.73],[-5,1.32],[-4.67,1.91],[-4.19,2.5],[-3.6,3.08],[-2.95,3.65],
    [-.98,5.22],[70,65]],0,6),
  street([[-9.84,10.17],[-5.55,5.2],[2.99,-4.71],[3.34,-5.29],[3.43,-5.89],
    [3.3,-6.49],[2.99,-7.1],[2.54,-7.7],[1.98,-8.31],[-.48,-10.61],[-70,-80]],1,6)
]
for(const hz of [15,60])for(const id of [1,2])for(const speed of [3.8,6]){
  test('simultaneous rail approaches retain an exit at '+hz+' Hz, first '+id+', speed '+speed,()=>{
    const sim=createTraffic({version:1,modes:{car:opposingTurns}},{surface:()=>null},
      {a:track(-3.83,-.85),b:track(.03,-.85)},[
        {id,kind:'car',edge:0,s:8.91,speed:5.22},
        {id:3-id,kind:'car',edge:1,s:5.36,speed}
      ])
    for(let i=0;i<15*hz;i++){
      sim.advance(1/hz,[])
      checkBodies(sim,2)
    }
    const cars=checkBodies(sim,2)
    assert.ok(cars.every(a=>Math.abs(a.z)>20),JSON.stringify(cars))
  })
}

for(const hz of [15,60])for(const id of [1,2]){
  test('the clear turn passes a tram-held approach at '+hz+' Hz, first '+id,()=>{
    const sim=createTraffic({version:1,modes:{car:opposingTurns}},{surface:()=>null},
      {a:track(-3.83,-.85),b:track(.03,-.85)},[
        {id,kind:'car',edge:0,s:8.91,speed:0},
        {id:3-id,kind:'car',edge:1,s:5.36,speed:0}
      ])
    const tram={key:'b',s:23,speed:0,doors:1,stock:'x54' as const}
    for(let i=0;i<10*hz;i++){
      sim.advance(1/hz,[tram])
      checkBodies(sim,2)
    }
    const cars=checkBodies(sim,2)
    assert.equal(cars.find(a=>a.id===id)?.blockedBy,'b')
    assert.ok(cars.some(a=>a.id!==id&&a.z< -20),JSON.stringify(cars))
    for(let i=0;i<10*hz;i++){
      sim.advance(1/hz,[])
      checkBodies(sim,2)
    }
    assert.ok(checkBodies(sim,2).some(a=>a.id===id&&a.z>20))
  })
}
