import assert from 'node:assert/strict'
import {test} from 'node:test'
import {orientedLift} from '../web/metro/access/lift-car.js'
import {journeyCommand} from '../web/ui/journey-command.js'
import type {Point} from '../web/metro/stations/frame.js'

test('A lift only prompts for a key that works now',t=>{
  const car=orientedLift({cx:0,cz:0,width:1,depth:1.1,door:.69,levels:[10,0],upperSide:1,travel:6,
    glazed:true,atBottom:true,name:'Test',cab:'Car',destinations:['A · Street','B · Metro']},[0,0],[1,0])
  t.after(()=>car.dispose())
  const {contact}=car
  // The upper doors open toward positive x, the lower ones the other way.
  const upstairs:Point=[1.8,10,0],downstairs:Point=[-1.8,0,0]
  const cue=(p:Point)=>contact.interaction!(p)
  const run=(p:Point,seconds:number)=>{
    let y=p[1]
    for(let i=0;i<seconds*15;i++)y=contact.advanceSupport!([p[0],y,p[2]],1/15)??y
    return [p[0],y,p[2]] as Point
  }
  assert.equal(cue(downstairs),undefined,'the open car needs no key')
  assert.equal(cue(upstairs)?.label,'Call lift')
  assert.ok(contact.interaction!(upstairs,true)?.handled)
  for(let i=0;i<90;i++){
    contact.advanceSupport!(upstairs,1/15)
    if(car.state().phase!=='ready')assert.equal(cue(upstairs),undefined,'waiting')
  }
  run(upstairs,3)
  assert.equal(cue(upstairs),undefined,'the car has arrived')
  assert.equal(cue([0,10,0])?.label,'Ride lift')
  assert.ok(contact.interaction!([0,10,0],true)?.handled)
  assert.equal(cue([0,10,0]),undefined,'moving')
  assert.equal(run([0,10,0],9)[1],0)
  assert.equal(cue([0,0,0])?.label,'Ride lift')
})

test('E stays quiet in a hall and still explains itself on the platform',()=>{
  const hall={lift:()=>undefined,walking:true,board:()=>false,aboveMappedPlatform:true}
  const press=(journey:object)=>journeyCommand('transfer',{} as Parameters<typeof journeyCommand>[1],
    {journey} as Parameters<typeof journeyCommand>[2])
  assert.deepEqual(press(hall),{})
  assert.match(press({...hall,aboveMappedPlatform:false})?.message??'',/open train door/)
})
