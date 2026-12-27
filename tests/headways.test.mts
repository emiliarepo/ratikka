import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Points,Route,angle} from '../web/core/route.js'
import {alignment,deckIndex,measurements,ride,stations,surfaces,terrain} from '../qa/headways.mjs'

test('terrain uses b-c diagonal at every mesh stride',()=>{
  for(const step of [1,2,4]){
    const h=new Int16Array(193**2)
    h[194*step]=100
    assert.equal(terrain(h,.5*step,.5*step,step),0)
    assert.equal(terrain(h,.8*step,.7*step,step),.5)
    h[0]=-100
    assert.equal(terrain(h,.25*step,.25*step,step),-.5)
  }
})

test('highest deck triangle wins across negative grid cells',()=>{
  const index=deckIndex()
  index.triangle([-3,1,-1],[1,3,-1],[-3,1,1],'ramp')
  index.triangle([-3,1.9,-1],[1,1.9,-1],[-3,1.9,1],'level')
  assert.deepEqual(index.top(-2,0),{id:'level',y:1.9})
  assert.deepEqual(index.top(-1,0),{id:'ramp',y:2})
  assert.equal(index.top(.5,.8).id,undefined)
})

const line=()=>new Route('12-0',{length:50,first:17,last:33,points:Array.from({length:51},(_,i)=>[i,0,0]),
  stops:[{name:'a',s:17,side:1},{name:'b',s:33,side:1}],speed:Array(51).fill(20)})

test('each running edge, check lip and centre blocks on near terrain alone',()=>{
  const route=line(),index=deckIndex()
  for(const side of [-.559,-.44,0,.44,.559]){
    const stats=measurements(route)
    const heights=(_x:number,z:number)=>[z===side?-.012:-.03,0,1]
    surfaces(route,{...route.pose(10),s:10},heights,index,stats)
    const {failures,lod}=stats.report()
    assert.deepEqual(lod,[1,1,1])
    assert.equal(failures.length,1)
    assert.equal(failures[0].name,'terrain0Mm')
    assert.equal(failures[0].detail,side)
  }
})

test('a deck obstruction reports its feature separately from clear ground',()=>{
  const route=line(),index=deckIndex(),stats=measurements(route)
  index.triangle([9,0,-1],[11,0,-1],[10,0,1],'deck')
  surfaces(route,{...route.pose(10),s:10},()=>[-.03,-.03,-.03],index,stats)
  const {failures}=stats.report()
  assert.equal(failures.length,1)
  assert.equal(failures[0].name,'deckMm')
  const detail=failures[0].detail
  assert.ok(detail&&typeof detail==='object')
  assert.equal(detail.id,'deck')
})

test('sweep covers both ends and flags a sideways kink and detached car',()=>{
  const route=line(),points=[...stations(route)]
  assert.equal(points[0].s,0)
  assert.equal(points.at(-1)?.s,route.length)
  assert.ok(points.slice(1).every((p,i)=>p.s-points[i].s<=.2))
  const measure=()=>{
    const stats=measurements(route),visit=alignment(route,angle,stats.check)
    for(const p of stations(route))visit(p)
    return stats.report().failures.map(f=>f.name)
  }
  assert.deepEqual(measure(),[])
  const kinked=[...route.points]
  kinked[25][2]=.5
  Object.assign(route,{points:Points.of(kinked)})
  const sections=route.sections.bind(route)
  route.sections=(s,lengths)=>{
    const cars=sections(s,lengths)
    if(s>30)cars[2].x+=.15
    return cars
  }
  const errors=measure()
  for(const key of ['sideStepMm','speedRatioError','turnRad','jointMm','carSpeedRatioError'])
    assert.ok(errors.includes(key),key)
})

test('ride rejects a jump even if traffic and rider jump together',()=>{
  const route=line(),stats=measurements(route)
  const run={uid:'scheduled',day:0,start:10,arrive:[10,11]}
  class Jump {
    clock=0;controlled='';ride=run
    train:{s:number;speed:number;acceleration?:number}={s:0,speed:0}
    traffic:{uid:string;s:number}[]=[]
    start(){this.clock=9;this.controlled=run.uid;this.ride=run;this.train={s:17,speed:0}}
    advance(dt:number){
      this.clock+=dt
      this.train={s:this.clock>=10?33:17,speed:0,acceleration:0}
      this.traffic=[{...this.train,uid:run.uid}]
    }
  }
  ride({line:route},'line',{runs:{line:[[run]]}},Jump,15,stats)
  assert.deepEqual(stats.report().failures.map(f=>f.name),['jumpMm15'])
})

test('ride rejects a new vehicle even on the same scheduled trip',()=>{
  const route=line(),stats=measurements(route)
  const run={uid:'scheduled',vehicle:'fleet-1',day:0,start:10,arrive:[10,11]}
  class Swap {
    clock=0;controlled='';ride=run
    train={s:0,speed:0}
    traffic:{uid:string;s:number}[]=[]
    start(){this.clock=9;this.controlled=run.vehicle;this.ride=run;this.train={s:17,speed:0}}
    advance(dt:number){
      this.clock+=dt
      this.controlled='fleet-2'
      this.traffic=[{...this.train,uid:this.controlled}]
    }
  }
  assert.throws(()=>ride({line:route},'line',{runs:{line:[[run]]}},Swap,15,stats),/changed vehicle/)
})

test('only the surveyed Helsinginkatu climb gets the packed grade tolerance',()=>{
  function rejected(x:number,z:number,grade:number){
    const route=line()
    Object.assign(route,{points:Points.of([...route.points].map(([u,,v])=>[u+x,u*grade,v+z]))})
    const stats=measurements(route),visit=alignment(route,angle,stats.check)
    for(const p of stations(route))visit(p)
    return stats.report().failures.some(f=>f.name==='grade')
  }
  assert.equal(rejected(-340,-1790,.0709),false)
  assert.equal(rejected(-340,-1790,.0721),true)
  assert.equal(rejected(-340,-1700,.0709),true)
})
