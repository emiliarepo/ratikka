import test from 'node:test'
import assert from 'node:assert/strict'
import {findSpots,interest,taken,type Pavement} from '../web/life/walkers/windows.js'
import {createWalkers} from '../web/life/walkers/index.js'
import {Ground} from '../web/town/ground/spatial.js'
import type {StreetRow} from '../web/town/buildings/shopfronts/model.js'

// A wall along x. The street is on the side of +z.
const row=(extra:Partial<StreetRow>={}):StreetRow=>({wall:[0,0,30,0],doors:[],
  shops:[{id:'n1',name:'Kukka',kind:'florist',x:15,y:0,width:15}],...extra})
const street=(extra:Partial<Pavement>={}):Pavement=>({surface:()=>({y:0,kind:'pavement'}),crossing:()=>Infinity,ways:()=>[],...extra})

test('people stand on the pavement, face the window and keep off doors, stops, crossings and walking lines',()=>{
  const spots=findSpots([row()],street())!
  assert.equal(spots.length,4)
  for(const {x,z,yaw} of spots){
    assert.ok(z>.8&&z<1.1&&x>7&&x<23)
    // Forward is (-sin yaw, -cos yaw), and the wall is towards -z.
    assert.ok(Math.abs(Math.sin(yaw))<1e-9&&Math.cos(yaw)>.999)
  }
  assert.deepEqual(findSpots([row()],street()),spots)
  const none:Partial<Pavement>[]=[
    {surface:(_,z)=>({y:0,kind:z>2?'asphalt cycleway':'pavement'})},
    {surface:(_,z)=>({y:0,kind:'pavement',blocked:z>2})},
    {surface:(_,z)=>({y:0,kind:z>2.6?'platform':'pavement'})},
    {surface:(_,z)=>({y:z>2?.4:0,kind:'pavement'})},
    {crossing:()=>2},
    {entrances:[10,15,20].map(x=>({x,z:0}))},
    {ways:()=>[[0,2,30,2]]},
  ]
  for(const extra of none)assert.deepEqual(findSpots([row()],street(extra)),[])
  assert.equal(findSpots([row()],street({ways:()=>[[0,2.3,30,2.3]]}))!.length,4)
  const doors=[7,10,13,16,19,22].map(x=>({x:x+.5,y:0,label:'A'}))
  assert.deepEqual(findSpots([row({doors})],street()),[])
  assert.equal(findSpots([row()],street({surface:()=>({y:-2,blocked:true,missing:true})})),null)
})

test('nobody looks into a shop at night, and more people do after work',()=>{
  for(const kind of ['florist','pub','cafe','supermarket'])assert.equal(interest(kind,3),0)
  assert.equal(interest('florist',21),0)
  assert.ok(interest('pub',21)>0)
  assert.ok(interest('florist',17)>interest('florist',12))
})

test('nobody comes or goes in plain sight, and the limit of walkers holds',()=>{
  const ground=new Ground({cells:[]},{bridges:[],platforms:[]})
  const walkers=createWalkers({version:1,loops:[]},ground,{},{platforms:[]})
  const windows=findSpots(Array.from({length:12},(_,i)=>row({wall:[i*30-180,0,i*30-150,0],shops:[{...row().shops[0],id:'n'+i}]})),street())!
  const focus={x:0,y:0,z:20},forward={x:0,z:-1},noon=16*3600+840
  const ids=(clock:number,extra={})=>walkers.update({clock,focus,forward,windows,...extra}).map(p=>p.id).sort()
  const first=ids(noon)
  assert.ok(first.length>2)
  const next=windows.filter(w=>taken(w,noon+120)&&Math.abs(w.x)<100).map(w=>w.id).sort()
  assert.notDeepEqual(next,first)
  for(let t=1;t<=120;t++)assert.deepEqual(ids(noon+t),first)
  // Looking away for a moment lets the street change.
  assert.deepEqual(ids(noon+121,{focus:{...focus,z:-60}}),[])
  assert.deepEqual(ids(noon+122).filter(id=>next.includes(id)),next)
  assert.equal(ids(noon+123,{limit:2}).length,2)
  walkers.dispose()
})
