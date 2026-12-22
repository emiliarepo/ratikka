import assert from 'node:assert/strict'
import {test} from 'node:test'
import {orientedLift} from '../web/stations/parts/access/lift-car.js'
import {eastMeshProbe} from '../web/stations/metro/admission/mesh-probe.js'
import {journeyCommand} from '../web/ui/journey-command.js'
import type {Point} from '../web/stations/parts/platforms/frame.js'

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

test('A glazed shaft shows a pit that is no place to stand',t=>{
  const car=orientedLift({cx:0,cz:0,width:1,depth:1.1,door:.69,levels:[10,0],upperSide:1,travel:6,
    glazed:true,name:'Test',cab:'Car',destinations:['A','B']},[0,0],[1,0])
  t.after(()=>car.dispose())
  assert.equal(car.state().y,10)
  const probe=eastMeshProbe(car.group)
  for(const x of [-.5,0,.5])for(const z of [-.5,0,.5]){
    assert.equal(car.contact.floor([x,0,z],x,z),undefined)
    assert.equal(probe.renderedFloor([x,0,z],x,z),undefined,'floor in the empty shaft')
    const pit=probe.renderedFloor([x,-1.1,z],x,z)
    assert.ok(pit!==undefined&&pit<-1,'the shaft has a bottom')
  }
})

for(const hz of [15,60])test('One ride reaches any of three floors at '+hz+' Hz',t=>{
  const car=orientedLift({cx:0,cz:0,width:1,depth:1.1,door:.69,levels:[10,0],upperSide:1,travel:6,
    name:'Test',cab:'Car',destinations:['A','B'],intermediate:{y:5,names:['street','platform','shops']}},[0,0],[1,0])
  t.after(()=>car.dispose())
  const {contact}=car,at:Point=[0,10,0]
  const cue=(apply?:boolean)=>contact.interaction!(at,apply)
  const wait=(seconds:number)=>{for(let i=0;i<Math.round(seconds*hz);i++)at[1]=contact.advanceSupport!(at,1/hz)??at[1]}
  const names=new Map([[10,'street'],[0,'platform'],[5,'shops']])
  for(const target of [5,0,5,10,0,10]){
    const first=cue()!.label,direct=first==='Ride to '+names.get(target)
    assert.ok(cue(true)?.handled)
    assert.equal(car.state().doors[0]===1||car.state().doors[1]===1,true,'the doors wait for a choice')
    if(!direct){
      wait(2)
      assert.equal(cue()?.label,'Change to '+names.get(target))
      assert.ok(cue(true)?.handled)
      wait(2)
      assert.equal('Ride'+cue()!.label.slice(6),first,'a third press goes back to the first floor')
    }
    wait(direct?2.6:.6)
    assert.equal(cue(),undefined,'too late to change')
    const seen=at[1]
    wait(9)
    assert.equal(at[1],target,'from '+seen)
  }
})

test('E stays quiet with nothing to do',()=>{
  const hall={lift:()=>undefined,walking:true,board:()=>false,aboveMappedPlatform:true}
  const press=(journey:object)=>journeyCommand('transfer',{} as Parameters<typeof journeyCommand>[1],
    {journey} as Parameters<typeof journeyCommand>[2])
  assert.deepEqual(press(hall),{})
  assert.deepEqual(press({...hall,aboveMappedPlatform:false}),{})
})
