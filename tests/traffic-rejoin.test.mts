import test from 'node:test'
import assert from 'node:assert/strict'
import {Route,type Point} from '../web/core/route.js'
import {createTraffic,overlaps,type RoadStart} from '../web/life/traffic/index.js'

type Data=Parameters<typeof createTraffic>[0]
type Edge=NonNullable<Data['modes']['car']>[number]
type XYZ=Edge['p'][number]
const car:XYZ[]=[
  [-806.96,17.02,269.86],[-812.88,17.09,266.81],[-814.12,17.1,266.14],
  [-814.68,17.11,265.78],[-815.2,17.11,265.38],[-815.67,17.12,264.93],
  [-816.09,17.13,264.41],[-816.44,17.15,263.8],[-816.79,17.16,263.11],[-835,17.2,229],
]
const cycle:XYZ[]=[
  [-817.39,16.85,274.85],[-816.29,16.89,273.61],[-815.01,16.97,270.97],
  [-814.51,17.05,268.08],[-814.68,17.09,266.43],[-814.77,17.11,265.77],
  [-814.92,17.12,265.16],[-815.24,17.14,264.3],[-815.66,17.16,263.41],[-823,17.2,241],
]
// Drivers return only at the edge of the view, so the player looks on from there.
const at={x:-814,z:268},player={x:at.x+332,z:at.z}
function lane(w:number,p:XYZ[],destination:number,speed:number):Edge{
  const first=p[0],last=p.at(-1)!
  return {w,p,v:speed,next:[[destination,[last,[last[0]-30,last[1],last[2]-30],
    [first[0]+30,first[1],first[2]+30],first]]]}
}
const carLength=Math.hypot(car[1][0]-car[0][0],car[1][2]-car[0][2])
function fixture(offset:number,bikeOffset:number,reversed:boolean,arrivalSpeed=4,riderElevation=0){
  const starts:RoadStart[]=[
    {id:12000363,kind:'car',edge:0,s:carLength+.01976196+offset,speed:arrivalSpeed},
    {id:12002707,kind:'cycle',edge:0,s:6.82965051+bikeOffset,speed:2.6},
  ]
  const roads=[lane(1041486965,car,0,5)]
  // 320 actors selects the same active/perimeter rings as the real city.
  // These remote cars never get close enough to participate.
  roads.push(lane(2,[[5000,17,6000],[56000,17,6000]],1,5))
  for(let i=0;i<318;i++)starts.push({id:i,kind:'car',edge:1,s:10+9*i,speed:0})
  const elevated=cycle.map(([x,y,z]):XYZ=>[x,y+riderElevation,z])
  const sim=createTraffic({version:1,modes:{car:roads,cycle:[lane(84235079,elevated,0,4)]}},
    {surface:(_x,_z,y)=>({y})},{},reversed?[...starts].reverse():starts)
  const [motor,rider]=starts
  // The bike is already active. The incoming motor is just outside its
  // 390 m ring. Upon returning to the crossing, it attempts to rejoin.
  const motorX=car[0][0]+(car[1][0]-car[0][0])*motor.s/carLength
  const motorZ=car[0][2]+(car[1][2]-car[0][2])*motor.s/carLength
  const bikeX=-814.63,bikeZ=268.76
  const d=Math.hypot(bikeX-motorX,bikeZ-motorZ)
  const far={x:bikeX+(bikeX-motorX)*389.4/d,z:bikeZ+(bikeZ-motorZ)*389.4/d}
  sim.advance(0,[],far)
  assert.deepEqual(sim.inspect(at,60).map(p=>p.id),[rider.id])
  return {sim,motor,rider}
}
for(const hz of [15,60])test('mixed approach does not strand a rider when a motor wakes at '+hz+' Hz',()=>{
  for(const oncoming of [-1.4,-1.05,-.8])for(const bikeOffset of [-.15,0,.15])
    for(const reversed of [false,true])for(const speed of [0,4,5]){
      const {sim,motor,rider}=fixture(oncoming,bikeOffset,reversed,speed)
      sim.advance(0,[],player)
      assert.deepEqual(sim.inspect(at,60).map(p=>p.id),[rider.id],'defer the incoming car, not the active rider')
      let moved=false
      for(let tick=0;tick<15*hz;tick++){
        const rows=sim.update({dt:1/hz,focus:player,limit:8,range:400})
        if(rows.length!==2)continue
        const boxes=rows.map(({kind,x,y,z,yaw})=>({x,y,z,tx:-Math.sin(yaw),tz:-Math.cos(yaw),
          h:kind==='cycle'?1:2.4,w:kind==='cycle'?.38:.97}))
        assert.ok(!overlaps(boxes[0],boxes[1]),'no rendered body contact')
        const c=rows.find(p=>p.id===motor.id)!, b=rows.find(p=>p.id===rider.id)!
        if(c.z<260&&b.z<260){moved=true;break}
      }
      assert.ok(moved,JSON.stringify({oncoming,bikeOffset,reversed,speed,roads:sim.inspect(at,60)}))
    }
})

test('a grade-separated rider does not veto rejoining road traffic',()=>{
  const {sim,motor,rider}=fixture(-1.05,0,false,4,4)
  sim.advance(0,[],at)
  assert.deepEqual(sim.inspect(at,60).map(p=>p.id),[motor.id,rider.id])
})


// A simplified Eira intersection from the packed wake lock. The motor
// approaches the curve with an active lease; the second motor joins on
// the far side where its *current* tangent is not opposing.
const crossingRoad:XYZ[]=[
  [-308.85,7.37,1323.19],[-295.34,7.71,1321.99],[-278.09,8.11,1320.3],
  [-277.3,8.41,1320.22],[-275.72,8.66,1320.08],[-269.89,8.77,1319.64],
  [-269.08,8.78,1319.55],[-268.2,8.79,1319.4],[-267.3,8.81,1319.19],
  [-266.44,8.82,1318.91],[-265.68,8.83,1318.56],[-265.06,8.84,1318.14],
  [-264.64,8.84,1317.65],[-264.49,8.84,1317.09],[-264.66,8.83,1316.45],
  [-271.6,8.6,1302.6],[-272.12,8.57,1300.43],[-272.37,8.56,1299.29],
  [-272.52,8.56,1298.13]
]
const wakingRoad:XYZ[]=[
  [-261.15,8.9,1329.14],[-262.49,8.93,1324.27],[-264.07,8.86,1317.99],
  [-264.35,8.85,1317.35],[-264.8,8.83,1316.89],[-265.38,8.82,1316.6],
  [-266.07,8.8,1316.43],[-266.85,8.79,1316.37],[-267.67,8.77,1316.39],
  [-270.13,8.74,1316.6],[-276.37,8.66,1317.07],[-277.16,8.55,1317.15],
  [-277.96,8.21,1317.22],[-278.36,8.17,1317.26],[-294.65,7.77,1318.86],
  [-309.12,7.37,1320.15],[-319.08,7.17,1321.03]
]
const trackPoints:Point[]=[
  [-273.0177,8.5857,1285.6293],[-274.617,8.5727,1289.2922],[-275.7134,8.5693,1293.1347],
  [-276.0634,8.5762,1297.1116],[-275.7213,8.5941,1301.0929],[-274.7444,8.6241,1304.9644],
  [-273.0003,8.6667,1308.5554],[-270.5259,8.723,1311.6877],[-267.3893,8.7935,1314.1513],
  [-263.7854,8.8781,1315.8734],[-259.996,8.9767,1317.1469],[-256.0548,9.0888,1317.7836],
  [-252.0577,9.2135,1317.7184],[-248.0665,9.3494,1317.4628],[-244.0811,9.4942,1317.126],
  [-240.0961,9.6451,1316.7842],[-236.1111,9.7996,1316.4421],[-232.1261,9.9553,1316.0995]
]
const activeId=12000152,wakingId=12000170,focus={x:-266,z:1321}
const onlooker={x:focus.x+332,z:focus.z}
function crossingWake(delay:number,control?:'overpass'|'parallel'){
  const length=trackPoints.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p[0]-trackPoints[i][0],p[2]-trackPoints[i][2]),0)
  const rail=new Route('3-1',{length,first:0,last:length,points:trackPoints,
    speed:trackPoints.map(()=>40),stops:[]})
  const waking:XYZ[]=control==='parallel'?[[-264,8.9,1319],[-236,8.9,1319],[-218,8.9,1320]]:
    wakingRoad.map(([x,y,z])=>[x,control==='overpass'?y+4:y,z])
  const roads=[crossingRoad,waking,[[5000,8,6000],[56000,8,6000]] as XYZ[]].map((p,i):Edge=>{
    const first=p[0],last=p.at(-1)!
    return {w:[22873090,123825337,3][i],v:8.33,p,next:[[i,[last,[last[0]-60,8,last[2]+60],
      [first[0]-60,8,first[2]+60],first]]]}
  })
  const starts:RoadStart[]=[
    {id:activeId,kind:'car',edge:0,s:31.136,speed:7.348},
    {id:wakingId,kind:'car',edge:1,s:.762,speed:0},
    ...Array.from({length:318},(_,id):RoadStart=>({id,kind:'car',edge:2,s:10+9*id,speed:0})),
  ]
  const sim=createTraffic({version:1,modes:{car:roads}},{surface:(_x,_z,y)=>({y})},{'3-1':rail},starts)
  const far={x:-654,z:1320}
  sim.advance(0,[],far)
  for(let i=0;i<delay;i++)sim.advance(.1,[],far)
  const [approach]=sim.inspect(focus,60)
  assert.equal(approach?.id,activeId)
  assert.ok(approach.committed,'the moving car has an exit lease')
  sim.advance(0,[],onlooker)
  return sim
}
for(const hz of [15,60])test('an active curve keeps its exit when a second car wakes at '+hz+' Hz',()=>{
  for(const phase of [11,12,13]){
    const sim=crossingWake(phase)
    assert.deepEqual(sim.inspect(focus,60).map(a=>a.id),[activeId],'do not wake into the committed exit')
    let rejoined=false
    for(let i=0;i<18*hz;i++){
      const rows=sim.update({dt:1/hz,focus:onlooker,limit:8,range:400})
      if(rows.length!==2)continue
      rejoined=true
      const boxes=rows.map(({x,y,z,yaw})=>({x,y,z,tx:-Math.sin(yaw),tz:-Math.cos(yaw),h:2.4,w:.97}))
      assert.ok(!overlaps(boxes[0],boxes[1]),'no rendered body contact')
    }
    const actors=sim.inspect(focus,Infinity).filter(a=>a.id===activeId||a.id===wakingId)
    assert.ok(rejoined&&actors.length===2&&actors.every(a=>a.x< -300&&a.speed>2),'both vehicles drive out')
  }
})
test('unrelated parallel and grade-separated cars can still wake beside a leased exit',()=>{
  for(const control of ['overpass','parallel'] as const){
    const sim=crossingWake(12,control)
    assert.deepEqual(sim.inspect(focus,60).map(a=>a.id),[activeId,wakingId],control)
  }
})

// Two actual receiving-lane approaches from the fixed-focus 16:40 replay.
// Remove unrelated network edges but retain the node geometry, moving car
// speed and waking car pose. The remote filler keeps activation culling on.
{
  const first:XYZ[]=[[-366.2,10.06,819.77],[-362.16,10.06,816.95],[-360.55,10.06,815.77]]
  const second:XYZ[]=[[-316.67,12.21,875.57],[-320.11,11.95,870.66],[-328.53,11.33,858.46],[-334.38,10.97,849.81],[-338.84,10.73,843.66],[-346.57,10.41,832.96],[-353.37,10.21,823.57],[-358.26,10.08,816.67]]
  const receiving:XYZ[]=[[-362.19,10,811.12],[-367.26,9.89,803.92],[-382.58,9.6,781.68],[-394.37,9.47,764.56],[-405.88,9.51,747.85],[-427.08,9.79,717.06]]
  const turn:XYZ[]=[first.at(-1)!,[-360.13,10.05,815.25],[-360.05,10.05,814.64],[-360.25,10.04,813.96],[-360.64,10.03,813.23],receiving[0]]
  const remote:XYZ[]=[[5000,10,6000],[56000,10,6000]]
  const checkpoint={x:-359,z:817},player={x:-692,z:817}, aID=12000135,bID=12000455
  function at(path:readonly XYZ[],s:number){
   for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],d=Math.hypot(b[0]-a[0],b[2]-a[2])
    if(s<=d)return [a[0]+(b[0]-a[0])*s/d,a[2]+(b[2]-a[2])*s/d]
    s-=d
   }
   throw Error('bad test chainage')
  }
  function fixture(mode:'trap'|'parallel'|'early'|'overpass'='trap',offset=0){
   const parallel=second.map(([x,y,z]):XYZ=>[x-5,y,z])
   const approach=mode==='parallel'?parallel:first
   const active=mode==='overpass'?second.map(([x,y,z]):XYZ=>[x,y+4,z]):second
   const bS=mode==='early'?66.5761530349:69.22685173220502+offset
   const aS=mode==='parallel'?69.22685173220502:5.913827933864252
   const starts:RoadStart[]=[
    {id:aID,kind:'car',edge:0,s:aS,speed:4.818618232},
    {id:bID,kind:'car',edge:1,s:bS,speed:3.132202635},
    ...Array.from({length:318},(_,id):RoadStart=>({id,kind:'car',edge:3,s:10+9*id,speed:0}))
   ]
   const edges:Edge[]=[
    {w:1552577714,p:approach,v:8.33,next:[[2,mode==='parallel'?[approach.at(-1)!,receiving[0]]:turn]]},
    {w:30001902,p:active,v:8.33,next:[[2,[active.at(-1)!,receiving[0]]]]},
    {w:195828013,p:receiving,v:8.33,next:[[2,[receiving.at(-1)!,[-500,10,610],[-570,10,910],receiving[0]]]]},
    {w:3,p:remote,v:8.33,next:[[3,[remote.at(-1)!,[6000,10,6100],remote[0]]]]}
   ]
   const sim=createTraffic({version:1,modes:{car:edges}},{surface:(_x,_z,y)=>({y})},{},starts)
   const [ax,az]=at(approach,aS),[bx,bz]=at(active,bS),d=Math.hypot(bx-ax,bz-az)
   sim.advance(0,[],{x:bx+389*(bx-ax)/d,z:bz+389*(bz-az)/d})
   const activeRows=sim.inspect(checkpoint,60)
   assert.deepEqual(activeRows.map(a=>a.id),[bID])
   assert.equal(activeRows[0].committed,false,'active approach has no crossing lease')
   sim.advance(0,[],player)
   return sim
  }
  for(const hz of [15,60])test(`an unleased approach clears the shared receiving lane before a trapping wake (${hz} Hz)`,()=>{
   for(const offset of [-.2,0,.2]){
    const sim=fixture('trap',offset)
    assert.deepEqual(sim.inspect(checkpoint,60).map(a=>a.id),[bID])
    const departed=new Set<number>()
    for(let i=0;i<15*hz;i++){
     const rows=sim.update({dt:1/hz,focus:player,limit:8,range:400})
     if(rows.length===2){
      const boxes=rows.map(({x,y,z,yaw})=>({x,y,z,tx:-Math.sin(yaw),tz:-Math.cos(yaw),h:2.4,w:.97}))
      assert.equal(overlaps(boxes[0],boxes[1]),false,'no rendered physical contact')
     }
     for(const row of sim.inspect(checkpoint,160))if(row.way===195828013&&row.z<795&&row.speed>2)departed.add(row.id)
    }
    assert.deepEqual([...departed].sort((a,b)=>a-b),[aID,bID])
   }
  })
  for(const caseName of ['parallel','early','overpass'] as const)test(`admit a nontrapping ${caseName} approach without unnecessary yield`,()=>{
   const sim=fixture(caseName)
   assert.deepEqual(sim.inspect(checkpoint,60).map(a=>a.id),[aID,bID])
  })

}

const korppaanmaki:XYZ[][]=[
  [[-2972.18,2.1,-3662.39],[-2967.86,2.07,-3659.88],[-2964.2,1.96,-3657.76],
    [-2961.69,1.89,-3654.21],[-2961.15,1.88,-3653.66],[-2960.47,1.87,-3653.29],
    [-2959.72,1.86,-3653.13],[-2958.95,1.84,-3653.18],[-2958.22,1.84,-3653.46],[-2920,2,-3676]],
  [[-2953.98,1.84,-3657.21],[-2958.78,1.86,-3654.41],[-2959.49,1.87,-3654.21],
    [-2959.86,1.87,-3654.29],[-2960.22,1.88,-3654.37],
    [-2960.79,1.89,-3654.85],[-2963.44,1.96,-3658.59],[-2970.26,2.12,-3662.55],[-2971.63,2.11,-3663.34],
    [-2971.8,2.11,-3663.73],[-2971.59,2.12,-3664.1],[-2930,2,-3683]]
]
for(const hz of [15,60])test('opposing cyclists pass the Korppaanmäki bend at '+hz+' Hz',()=>{
  const focus={x:-2965,z:-3660}
  const cycle=korppaanmaki.map((p,i)=>lane(1268239388,p,i,4.8))
  for(const s of [0,.5,1,1.5,2]){
    const sim=createTraffic({version:1,modes:{cycle}},{surface:(_x,_z,y)=>({y})},{},[
      {id:1,kind:'cycle',edge:0,s,speed:0},
      {id:2,kind:'cycle',edge:1,s:4.7,speed:0}
    ])
    for(let i=0;i<18*hz;i++){
      const rows=sim.update({dt:1/hz,focus,limit:2})
      assert.equal(rows.length,2)
      const [a,b]=rows.map(({x,y,z,yaw})=>({x,y,z,tx:-Math.sin(yaw),tz:-Math.cos(yaw),h:1,w:.38}))
      assert.ok(!overlaps(a,b),'cyclist contact')
    }
    const [east,west]=sim.inspect(focus,150)
    assert.ok(east.x>-2957&&west.z < -3665,JSON.stringify({s,east,west}))
  }
})

test('at a fork a cyclist can leave a long shared track for a side street',()=>{
  function ride(height:number){
    const points=Array.from({length:161},(_,i):Point=>[i-40,height,0])
    const rail=new Route('1-0',{length:160,first:0,last:160,points,speed:points.map(()=>40),stops:[]})
    const cycle:Edge[]=[
      {w:1,p:[[-30,0,0],[0,0,0]],v:4,next:[[1,[[0,0,0],[2,0,0]]],[2,[[0,0,0],[0,0,2]]]]},
      lane(2,[[2,0,0],[100,0,0]],1,4),
      lane(3,[[0,0,2],[0,0,100]],2,4),
    ]
    const sim=createTraffic({version:1,modes:{cycle}},{surface:(_x,_z,y)=>({y})},{'1-0':rail},
      [{id:1,kind:'cycle',edge:0,s:20,speed:4}])
    const focus={x:0,z:0}
    for(let i=0;i<80;i++)sim.advance(.1,[],focus)
    return sim.inspect(focus,80)[0].way
  }
  assert.equal(ride(5),2,'a tram on a bridge leaves the straight road free')
  assert.equal(ride(0),3)
})

test('a cyclist in front of a tram rides on when a standing queue closes the way off the rails',()=>{
  function ride(held:boolean,full=false){
    const points=Array.from({length:161},(_,i):Point=>[i-40,0,0])
    const rail=new Route('1-0',{length:160,first:0,last:160,points,speed:points.map(()=>40),stops:[]})
    const cycle:Edge[]=[
      {w:1,p:[[-30,0,0],[0,0,0]],v:4,next:[[1,[[0,0,0],[2,0,0]]],[2,[[0,0,0],[0,0,2]]]]},
      lane(2,[[2,0,0],[100,0,0]],1,4),
      lane(3,[[0,0,2],[0,0,100]],2,4),
    ]
    const sim=createTraffic({version:1,modes:{cycle}},{surface:(_x,_z,y)=>({y})},{'1-0':rail},
      [{id:1,kind:'cycle',edge:0,s:20,speed:4}])
    const focus={x:0,z:0},tram={uid:'t',key:'1-0',stock:'x54' as const,s:20,speed:0}
    const queue=[{id:444,x:0,y:0,z:4,tx:1,tz:0,h:2.25,w:.95,speed:0}]
    if(full)queue.push({...queue[0],id:446,x:8,z:0})
    sim.advance(0,[],focus)
    sim.around(queue)
    for(let i=0;i<150;i++){
      sim.advance(.1,held&&i>=40?[tram]:[],focus)
      const [{x,z,tx,tz}]=sim.inspect(focus,80)
      for(const b of queue)assert.ok(!overlaps({x,y:0,z,tx,tz,h:.9,w:.3},b),'contact with the queue')
    }
    return sim.inspect(focus,80)[0]
  }
  assert.ok(ride(true).x>10,'the tram gets its track back')
  assert.equal(ride(false).speed,0,'nobody waits for this cyclist')
  assert.equal(ride(true,true).speed,0,'the other way is not free either')
})

test('cyclists take the last fork before a chain of streets leads onto rails',()=>{
  const points=Array.from({length:101},(_,i):Point=>[80+i,0,0])
  const rail=new Route('1-0',{length:100,first:0,last:100,points,speed:points.map(()=>40),stops:[]})
  const cycle:Edge[]=[
    {w:1,p:[[-30,0,0],[0,0,0]],v:4,next:[[1,[[0,0,0],[2,0,0]]],[2,[[0,0,0],[0,0,2]]]]},
    {w:2,p:[[2,0,0],[68,0,0]],v:4,next:[[3,[[68,0,0],[70,0,0]]]]},
    lane(3,[[0,0,2],[0,0,100]],2,4),
    {w:4,p:[[70,0,0],[78,0,0]],v:4,next:[[4,[[78,0,0],[80,0,0]]]]},
    lane(5,[[80,0,0],[180,0,0]],4,4),
  ]
  const sim=createTraffic({version:1,modes:{cycle}},{surface:(_x,_z,y)=>({y})},{'1-0':rail},
    [{id:1,kind:'cycle',edge:0,s:20,speed:4}])
  const focus={x:0,z:0}
  for(let i=0;i<80;i++)sim.advance(.1,[],focus)
  assert.equal(sim.inspect(focus,80)[0].way,3)
})

test('a returning cyclist leaves a moving driver braking room',()=>{
  function join(x:number,z:number,speed:number,tx=1,tz=0,turn=0,offset=0){
    const cycle=[lane(1,[[-100,10,0],[100,10,0]],0,4),lane(2,[[5000,10,6000],[56000,10,6000]],1,4)]
    const starts:RoadStart[]=[{id:1,kind:'cycle',edge:0,s:100,speed:3}]
    for(let i=0;i<319;i++)starts.push({id:i+2,kind:'cycle',edge:1,s:10+9*i,speed:0})
    const sim=createTraffic({version:1,modes:{cycle}},{surface:(_x,_z,y)=>({y})},{},starts)
    const focus={x:0,z:330},visible=()=>sim.inspect({x:0,z:0},30).length
    sim.advance(0,[],{x:0,z:500})
    sim.around([{id:444,x,y:10,z,tx,tz,h:2.25,w:.95,speed,turn,
      through:()=>[{x:0,y:10,z:offset,tx:-1,tz:0,h:2.25,w:.95}]}])
    sim.advance(.1,[],focus)
    const first=visible()
    sim.around([])
    sim.advance(.1,[],focus)
    assert.equal(visible(),1,'the cyclist joins as soon as the car clears')
    return first
  }
  for(const speed of [0,3])for(const side of [-1,1]){
    assert.equal(join(14,side*10,speed,-1,0,30),0,'an oncoming turn already occupies the return point')
    assert.equal(join(14,side*10,speed,-1,0,30,side*3),1,'a separate path stays open')
  }
  assert.equal(join(9,5,3,0,-1),0,'the driver has started crossing the returning rider’s path')
  assert.equal(join(9,5,3,0,1),1,'the driver has already crossed')
  assert.equal(join(7,1,4,-1),0,'the rider would meet a turning car head on')
  assert.equal(join(7,2,4,-1),1,'an oncoming car in a separate lane')
  assert.equal(join(-6,1.25,9.35),0,'too close to stop')
  assert.equal(join(-6,1.25,0),1,'standing car')
  assert.equal(join(-16,1.25,9.35),1,'room to stop')
  assert.equal(join(6,1.25,9.35),1,'moving away')
  assert.equal(join(-6,4,9.35),1,'separate path')
})

test('a cyclist beside a stopped car can pass without cutting through its body',()=>{
  function ride(offset:number){
    const cycle=[lane(1,[[-100,10,0],[100,10,0]],0,4)]
    const sim=createTraffic({version:1,modes:{cycle}},{surface:(_x,_z,y)=>({y})},{},
      [{id:1,kind:'cycle',edge:0,s:100,speed:0}])
    const focus={x:0,z:0}
    sim.advance(0,[],focus)
    sim.around([{id:444,x:0,y:10,z:offset,tx:1,tz:0,h:2.25,w:.95,speed:0}])
    for(let i=0;i<50;i++)sim.advance(.1,[],focus)
    return sim.inspect(focus,40)[0].x
  }
  assert.ok(ride(1.45)>5,'the cycle path clears the parked car')
  assert.equal(ride(1.36),0,'too close for the rider to pass')
})

test('a straight cycle path can cross the nose of a turning oncoming car',()=>{
  for(const tz of [-.6,-.5]){
    const cycle=[lane(1,[[-100,10,0],[100,10,0]],0,4)]
    const sim=createTraffic({version:1,modes:{cycle}},{surface:(_x,_z,y)=>({y})},{},
      [{id:1,kind:'cycle',edge:0,s:90,speed:4}])
    const focus={x:0,z:0}
    sim.advance(0,[],focus)
    sim.around([{id:444,x:0,y:10,z:1,tx:-Math.sqrt(1-tz*tz),tz,h:2.25,w:.95,speed:0}])
    for(let i=0;i<50;i++)sim.advance(.1,[],focus)
    const rider=sim.inspect(focus,40)[0]
    assert.ok(rider.x< -3&&rider.speed===0,JSON.stringify(rider))
    // The driver is still there after twenty seconds. The bicycle must
    // not inch towards the bonnet each time the wait counter resets.
    for(let i=0;i<420;i++){
      sim.advance(.1,[],focus)
      assert.equal(sim.inspect(focus,40)[0].x,rider.x)
    }
    sim.around([])
    for(let i=0;i<50;i++)sim.advance(.1,[],focus)
    assert.ok(sim.inspect(focus,40)[0].x>0)
  }
})

test('a rider brakes before the first crossing if the car cannot stop before the second',()=>{
  const cycle=[lane(1,[[-100,10,0],[100,10,0]],0,4)],focus={x:0,z:0}
  for(const distance of [7,9])for(const gap of [6,7,8])for(const side of [-1,1])for(const speed of [0,4,8]){
    const sim=createTraffic({version:1,modes:{cycle}},{surface:(_x,_z,y)=>({y})},{},
      [{id:1,kind:'cycle',edge:0,s:100-distance,speed:4}])
    sim.advance(0,[],focus)
    // The car crosses at 12 m and turns back across the cycle path at 0 m.
    // Only at 8 m/s does its braking distance reach the second crossing.
    const car={id:444,x:12,y:10,z:-side*gap,tx:0,tz:side,h:2.25,w:.95,speed}
    sim.around([{...car,through:()=>[car,{...car,x:0,z:0,tz:-side}]}])
    sim.advance(.1,[],focus)
    const [rider]=sim.inspect(focus,40)
    assert.equal(rider.speed<4,speed===8)
    assert.equal(rider.blockedBy,speed===8?car.id:undefined)
  }
})

test('the first rider in a queue clears a planned turn but never a parked bonnet',()=>{
  const cycle=[lane(1,[[-100,10,0],[100,10,0]],0,4)],focus={x:0,z:0}
  for(const distance of [7,8,9])for(const side of [-1,1])for(const occupied of [false,true])for(const waiting of [false,true]){
    const sim=createTraffic({version:1,modes:{cycle}},{surface:(_x,_z,y)=>({y})},{},
      [{id:1,kind:'cycle',edge:0,s:100-distance,speed:4}])
    sim.advance(0,[],focus)
    const car={id:444,x:12,y:10,z:occupied?0:-side*7,tx:0,tz:side,h:2.25,w:.95,speed:0,turn:25}
    sim.around([{...car,waitingFor:waiting?2:undefined,
      through:(_,rider)=>rider===1?[]:[car,{...car,x:0,z:0,tz:-side}]}])
    sim.advance(.1,[],focus)
    const [rider]=sim.inspect(focus,40)
    assert.equal(rider.speed<4,occupied||!waiting,JSON.stringify({distance,side,occupied,waiting,rider}))
  }
})

test('a cyclist does not ride into a turn towards a bus that stands on their way out of it',()=>{
  const turn:XYZ[]=[[395.3,0,-1738.7],[397.6,0,-1742.1],[400.4,0,-1745.1],[404.3,0,-1748.7],[407.8,0,-1752.4],[410.1,0,-1756.6],[410.5,0,-1760.4]]
  const sweep=turn.slice(1).map(([x,,z],i)=>{
    const dx=x-turn[i][0],dz=z-turn[i][2],d=Math.hypot(dx,dz)
    return {x:x-dx/2,y:0,z:z-dz/2,tx:dx/d,tz:dz/d,h:d/2,w:1.28}
  })
  const p:XYZ[]=[[450,0,-1755.4],[409.3,0,-1754.5],[405.9,0,-1753.7],[391.2,0,-1735.7],[370,0,-1708]]
  const cycle:Edge[]=[{w:1,p,v:4,next:[[0,[p[4],[450,0,-1700],p[0]]]]}]
  for(const waitingFor of [1,undefined]){
    const sim=createTraffic({version:1,modes:{cycle}},{surface:(_x,_z,y)=>({y})},{},[{id:1,kind:'cycle',edge:0,s:1,speed:4}])
    const focus={x:400,z:-1745}
    for(let i=0;i<200;i++){
      sim.around([{id:444,x:391.2,y:0,z:-1732,tx:.28,tz:-.96,h:6,w:1.28,speed:0,waitingFor,through:()=>sweep}])
      sim.advance(.1,[],focus)
    }
    const [bike]=sim.inspect(focus,200)
    assert.equal(bike.speed,0)
    // The bus can only leave through the turn. A driver who waits for somebody else is not known that early.
    assert.equal(sweep.some(b=>overlaps({...bike,y:0,h:1,w:.38},b,.2)),waitingFor===undefined,`${bike.x},${bike.z}`)
  }
})
