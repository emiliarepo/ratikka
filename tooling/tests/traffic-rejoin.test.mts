import test from 'node:test'
import assert from 'node:assert/strict'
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
