import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Vector3} from 'three'
import {metroFleet} from '../web/scene/metro-fleet.js'
import {MetroJourney} from '../web/travel/metro/journey.js'
import {works} from '../web/core/works.js'
import {geometry,geometryDir} from './fixtures/metro-geometry.mjs'

/** An eye that can stand any distance from one train on its open-air stretch. One step is made a frame. */
function meet(){
  const {service}=geometry([]),j=new MetroJourney(service,[])
  const layer=new Group(),fleet=metroFleet(j,layer,'light',2,0)
  j.clock=43200
  const route=service.routes[0],row=j.frames(0).find(f=>f.s>route.direction.bore![1])!
  const {x,y,z}=route.pose(row.s)
  function look(metres:number){
    fleet.updateCars(new Vector3(x+metres,y+2,z))
    return [...fleet.cars.values()].find(car=>car.frame.run===row.run)
  }
  return {fleet,layer,look}
}

test('an approaching train is made in steps, and is always on screen whole',{skip:!geometryDir},t=>{
  const {fleet,layer,look}=meet()
  t.after(()=>fleet.dispose())
  assert.equal(look(445),undefined)
  const models=new Set<object>()
  for(let metres=444;metres>=0;metres-=.5){
    const car=look(metres)
    if(metres>310)assert.equal(car,undefined,'hidden at '+metres)
    else{
      assert.ok(car,'shown at '+metres)
      models.add(car.model)
      assert.equal(car.model.group.parent,layer)
      assert.equal(car.model.group.children.length,car.model.geometry.stock==='M100'?4:car.model.geometry.stock==='M200'?6:7)
      if(metres>=86)assert.equal(car.near,false,'coarse at '+metres)
      if(metres<25)assert.equal(car.near,true,'detailed at '+metres)
      if(car.near)assert.ok(car.riders?.people.length)
    }
    assert.equal(layer.children.length,fleet.cars.size)
  }
  assert.equal(models.size,2)
  for(let metres=0;metres<=310;metres+=2)assert.ok(look(metres),'still shown at '+metres)
  const far=look(310)
  assert.equal(far?.near,false)
  assert.equal(look(330),undefined)
  assert.equal(look(300),far)
})

test('after a jump every train in view is there at once',{skip:!geometryDir},t=>{
  const {fleet,look}=meet()
  t.after(()=>fleet.dispose())
  assert.equal(look(2000),undefined)
  assert.equal(look(300)?.near,false)
  assert.equal(look(60)?.near,true)
})

test('nothing of a train on its way is left behind',{skip:!geometryDir},t=>{
  const {fleet,layer,look}=meet()
  t.after(()=>fleet.dispose())
  for(let metres=440;metres>330;metres-=10)look(metres)
  for(let metres=330;metres<2000;metres+=50)look(metres)
  fleet.dispose()
  assert.equal(layer.children.length,0)
  assert.equal(fleet.cars.size,0)
})

test('trains under a station hall come in steps, and are there on the platform',{skip:!geometryDir},t=>{
  const {service}=geometry([]),j=new MetroJourney(service,[])
  const fleet=metroFleet(j,new Group(),'light',2,0)
  t.after(()=>fleet.dispose())
  j.clock=43200
  const route=service.routes[0],end=route.direction.bore![1],row=j.frames(0).find(f=>f.s>310&&f.s<end-310)!
  const {x,y,z}=route.pose(row.s),there=()=>[...fleet.cars.values()].some(car=>car.frame.run===row.run)
  fleet.updateCars(new Vector3(x+30,y+14,z))
  assert.equal(there(),false,'not all at once')
  for(let i=0;i<400&&!there();i++)fleet.updateCars(new Vector3(x+30,y+14,z))
  assert.ok(there(),'ready while the way down is still long')
  const other=metroFleet(j,new Group(),'light',2,0)
  t.after(()=>other.dispose())
  other.updateCars(new Vector3(x+30,y+3,z))
  assert.ok([...other.cars.values()].some(car=>car.frame.run===row.run),'on the platform it is there at once')
})

test('the detail of a train waits for its shaders, but not when the train is beside the eye',{skip:!geometryDir},t=>{
  const {fleet,look}=meet()
  let sent=0,given=0,ready=false
  works.prepare=function*(){
    sent++
    try{while(!ready)yield 'wait'}finally{given++}
  }
  t.after(()=>{works.prepare=undefined;fleet.dispose()})
  look(2000)
  look(120)
  for(let i=0;i<400;i++)look(110-i*.1)
  assert.ok(sent,'on its way to the graphics card')
  assert.equal(look(60)?.near,false,'the plain train stands in for it')
  assert.equal(look(20)?.near,true,'no longer')
  assert.equal(given,sent,'nothing goes on being prepared')
  ready=true
})

test('the dark saloon of the player’s train waits for its shaders, but not behind the loading cover',{skip:!geometryDir},t=>{
  const {service}=geometry([])
  let given=0,ready=false
  works.prepare=function*(){
    try{while(!ready)yield 'wait'}finally{given++}
  }
  t.after(()=>{works.prepare=undefined;works.settling=false})
  const board=()=>{
    const j=new MetroJourney(service,[]),fleet=metroFleet(j,new Group(),'high',2)
    j.start({mode:'ride',index:3,direction:0,line:'M1',time:43200})
    t.after(()=>fleet.dispose())
    const {own}=fleet.updateCars(),dark:number[]=[],light=own!.model.saloonLight
    own!.model.saloonLight=by=>{dark.push(by);light(by)}
    return {fleet,own:own!,dark}
  }
  const {fleet,own,dark}=board()
  fleet.darken(own,0)
  assert.ok(own.shading&&own.shading!==true,'ordered while it is still light')
  fleet.darken(own,.5)
  fleet.updateCars()
  fleet.darken(own,.5)
  assert.deepEqual(dark,[0,0,0])
  ready=true
  fleet.updateCars()
  fleet.darken(own,.5)
  assert.equal(dark.at(-1),.5)
  ready=false
  const covered=board()
  covered.fleet.darken(covered.own,0)
  covered.fleet.updateCars()
  const before=given
  works.settling=true
  covered.fleet.darken(covered.own,.5)
  assert.deepEqual(covered.dark,[0,.5])
  assert.equal(given,before+1,'nothing goes on being prepared')
})
