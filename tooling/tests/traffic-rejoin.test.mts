import test from 'node:test'
import assert from 'node:assert/strict'
import {Route,type Point} from '../web/core/route.js'
import {createTraffic,overlaps,type RoadStart} from '../web/traffic/index.js'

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
const at={x:-814,z:268}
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
    for(const reversed of [false,true]){
      const {sim,motor,rider}=fixture(oncoming,bikeOffset,reversed)
      sim.advance(0,[],at)
      assert.deepEqual(sim.inspect(at,60).map(p=>p.id),[rider.id],'defer the incoming car, not the active rider')
      let moved=false
      for(let tick=0;tick<15*hz;tick++){
        const rows=sim.update({dt:1/hz,focus:at,limit:8})
        if(rows.length!==2)continue
        const boxes=rows.map(({kind,x,y,z,yaw})=>({x,y,z,tx:-Math.sin(yaw),tz:-Math.cos(yaw),
          h:kind==='cycle'?1:2.4,w:kind==='cycle'?.38:.97}))
        assert.ok(!overlaps(boxes[0],boxes[1]),'no rendered body contact')
        const c=rows.find(p=>p.id===motor.id)!, b=rows.find(p=>p.id===rider.id)!
        if(c.z<260&&b.z<260){moved=true;break}
      }
      assert.ok(moved,'both road users leave the crossing')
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
  sim.advance(0,[],focus)
  return sim
}
for(const hz of [15,60])test('an active curve keeps its exit when a second car wakes at '+hz+' Hz',()=>{
  for(const phase of [11,12,13]){
    const sim=crossingWake(phase)
    assert.deepEqual(sim.inspect(focus,60).map(a=>a.id),[activeId],'do not wake into the committed exit')
    let rejoined=false
    for(let i=0;i<18*hz;i++){
      const rows=sim.update({dt:1/hz,focus,limit:8})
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
