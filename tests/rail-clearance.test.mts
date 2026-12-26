import assert from 'node:assert/strict'
import test from 'node:test'
import {clearance,Obstacles,panel,type Point} from '../qa/rail-clearance.mjs'

const track:Point[]=[[0,10,0],[0,10,60],[40,10,100]]
const flat=()=>9.6
/** A level slab from one corner to the other. */
const slab=(x0:number,z0:number,x1:number,z1:number,y:number)=>[x0,y,z0,x1,y,z0,x1,y,z1,x0,y,z0,x1,y,z1,x0,y,z1]

test('only what reaches into the outline of a train is found',()=>{
  const obstacles=new Obstacles()
  obstacles.add('platform',slab(1.6,0,5,50,10.55))
  obstacles.add('bridge',slab(-20,20,20,26,14.5))
  obstacles.add('roof below',slab(-20,20,20,26,9.5))
  assert.deepEqual(clearance(track,obstacles,flat),[])
  obstacles.add('wide platform',slab(1.2,0,5,50,10.55))
  obstacles.add('low bridge',slab(-20,30,20,36,13))
  const hits=clearance(track,obstacles,flat)
  assert.deepEqual(hits.map(h=>h.what).sort(),['low bridge','wide platform'])
  const [platform,bridge]=['wide platform','low bridge'].map(what=>hits.find(h=>h.what===what))
  assert.ok(platform&&bridge)
  assert.ok(Math.abs(platform.reach-.3)<1e-9&&platform.to-platform.from>40)
  assert.ok(bridge.reach===1.5&&bridge.from>=28&&bridge.to<=38)
})

test('ground over the rails and walls across a slanted track are found',()=>{
  const bank=(x:number,z:number)=>z>10&&z<20&&x>1?12:9.6
  const [hit,...rest]=clearance(track,new Obstacles(),bank)
  assert.equal(rest.length,0)
  assert.ok(hit.what==='ground'&&hit.from>=10&&hit.to<=20)
  const obstacles=new Obstacles()
  obstacles.add('wall',[10,8,90, 30,8,70, 30,16,70, 10,8,90, 30,16,70, 10,16,90])
  assert.deepEqual(clearance(track,obstacles,flat).map(h=>h.what),['wall'])
})

test('the wall of a passage stands between its top and its foot',()=>{
  const reaches=(top:number,foot:number)=>{
    const obstacles=new Obstacles()
    obstacles.add('wall',panel([-5,top,30],[5,top,30],foot))
    return clearance(track,obstacles,flat).length>0
  }
  // The passage under the track, one far above it, and a wall that stands in the way.
  assert.ok(!reaches(9.6,5)&&!reaches(49,44.9)&&reaches(12,8))
})
