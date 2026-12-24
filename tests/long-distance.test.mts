import test from 'node:test'
import assert from 'node:assert/strict'
import {Route,type Point,type Routes} from '../web/core/route.js'
import {spacingTo} from '../web/travel/separation.js'
import {trains} from '../web/vehicles/train-type.js'
import {createFarTrains} from '../web/vehicles/long-distance/index.js'
import {vehicle} from '../web/travel/step-aside.js'
import {ahead,atPlatforms,behind,doorsOf,farSections,vehiclesOf} from '../web/vehicles/long-distance/spec.js'

const line=(key:string,more:object)=>new Route(key,{length:4000,first:58,last:3700,line:'IC',vehicle:'sm5',
  points:Array.from({length:2001},(_,i):Point=>[0,0,-i*2]),speed:Array<number>(2001).fill(160),
  stops:[{s:58,side:1,name:'Helsinki'},{s:3700,side:1,name:'Tampere',edge:true}],...more})
const out=line('N32-0',{far:true})
const into=line('N51-1',{far:true,stops:[{s:58,side:1,name:'Tampere',edge:true},{s:3700,side:1,name:'Helsinki'}]})
const routes:Routes={'N32-0':out,'N51-1':into,'R-0':line('R-0',{line:'R'})}
const run={trip:{cars:'Sr3 Ed Ed Eds ERd CEd Edo',length:178}}

test('a train of any length stands at the same place by the buffers',()=>{
  for(const length of [160,178,355]){
    const far={trip:{length}}
    assert.equal(behind(out,far),54)
    assert.equal(ahead(into,far),54)
    assert.equal(ahead(out,far)+behind(out,far),length)
  }
})

test('the carriages follow each other from the locomotive to the driving trailer',()=>{
  const list=vehiclesOf(run.trip.cars),parts=farSections(out,1000,run)
  assert.deepEqual(list.map(v=>v.kind),['loco','deck','deck','deck','diner','deck','driving'])
  assert.deepEqual(list.map(v=>v.cab),[0,0,0,0,0,0,-1])
  // The front is ahead of the place on the route, and the line runs towards -z.
  assert.ok(Math.abs(-parts[0].z+list[0].length/2-(1000+124))<.5)
  for(let i=1;i<parts.length;i++)
    assert.ok(Math.abs(parts[i].z-parts[i-1].z-(list[i].length+list[i-1].length)/2)<.01)
  // Two Pendolino units have a cab at each end of both.
  assert.deepEqual(vehiclesOf(Array(12).fill('Sm3').join(' ')).map(v=>v.cab),[1,0,0,0,0,-1,1,0,0,0,0,-1])
})

test('spacing counts the side of the train that faces the other one',()=>{
  const far={key:'N32-0',s:0,run},near={key:'R-0',s:0,run:{stock:'sm7'}},{half}=trains.sm7
  assert.ok(Math.abs(spacingTo(routes,far,near)-(124+half+4.8))<.01)
  assert.ok(Math.abs(spacingTo(routes,near,far)-(half+54+4.8))<.01)
  assert.equal(spacingTo(routes,near,far),spacingTo(routes,far,near,-1))
})

test('every carriage is a body that people keep clear of',()=>{
  const body=vehicle(out,{s:1000,speed:40,stock:'kauko',run})
  assert.equal(body.train,true)
  assert.equal(body.blocks(0).length,7)
  assert.equal(body.half,124)
})

test('a platform hears one warning before each train that goes past',()=>{
  const train={key:'N32-0',s:1000,speed:40,uid:'ic',stock:'kauko',run},on={x:3.4,y:.55,z:-1400}
  const far=createFarTrains(),warns=(more={},walker=on)=>far.warns({routes,traffic:[{...train,...more}]},walker)
  assert.equal(warns({s:800}),false,'too far away')
  assert.equal(warns({speed:14}),false,'slowing down to stop here')
  assert.equal(warns({s:1450}),false,'already past')
  assert.equal(warns({},{...on,x:30}),false,'in the street beside the railway')
  assert.equal(warns({stock:'sm5'}),false)
  assert.equal(warns(),true)
  assert.equal(warns({s:1100}),false,'only once')
  assert.equal(warns({uid:'next'}),true)
})

test('the doors of a waiting train are beside the platform and stay where they are',()=>{
  const at=(more={})=>doorsOf(out,{s:58,uid:'ic',stop:0,doors:1,doorSide:1,run,...more})
  const here=at()
  assert.ok(here)
  // A locomotive has no doors for passengers and neither has the restaurant.
  assert.equal(here.doors.length,10)
  assert.equal(here.leaves,true)
  assert.equal(here.ends,false)
  for(const {x,out:[dx,dz],open} of here.doors){
    assert.ok(Math.abs(x-1.6)<.01)
    assert.ok(Math.abs(dx-1)<.01&&Math.abs(dz)<.01)
    assert.equal(open,1)
  }
  assert.ok(at({doorSide:-1})?.doors.every(d=>d.x<0&&d.out[0]<0))
  assert.equal(at({stop:-1}),null,'on the way')
  assert.equal(at({stop:1}),null,'beyond the edge of the map')
  assert.equal(doorsOf(into,{s:3700,uid:'ic',stop:1,doors:1,run})?.ends,true)
})

test('only long-distance trains at a platform are listed for the passengers',()=>{
  const base={uid:'a',speed:0,doors:1,run},at=atPlatforms(routes)
  const list=at([{...base,key:'N32-0',s:58,stop:0},{...base,uid:'b',key:'N32-0',s:900,stop:-1},{...base,uid:'c',key:'R-0',s:58,stop:0}])
  assert.deepEqual(list.map(t=>t.uid),['a'])
  // The doors shut where they are, and move with the train.
  const z=list[0].doors[0].z,shut=at([{...base,key:'N32-0',s:58,stop:0,doors:0}])
  assert.ok(shut[0].doors.every(d=>d.open===0)&&shut[0].doors[0].z===z)
  assert.ok(Math.abs(at([{...base,key:'N32-0',s:60,stop:0}])[0].doors[0].z-z+2)<.01)
  assert.deepEqual(at([]),[])
})
